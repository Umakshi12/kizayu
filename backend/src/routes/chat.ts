import { Router } from "express";
import type { Server } from "socket.io";
import { z } from "zod";
import { prisma } from "../db";
import { HttpError, assertInCircle, parse, publicUser, wrap } from "../util";
import { circleMatesOf, notify } from "../services/notify";
import { deleteStoredFile } from "../services/files";
import { blockedIds } from "./moderation";
import { isOnline } from "../services/presence";

export const chatRouter = Router();

let io: Server | null = null;
export const setIo = (server: Server) => { io = server; };
export const roomOf = (circleId: string) => `circle:${circleId}`;
/** Push a realtime event to everyone currently connected in a circle (chat, shared lists). */
export const emitToCircle = (circleId: string, event: string, payload: unknown) => { io?.to(roomOf(circleId)).emit(event, payload); };

const replySelect = { select: { id: true, text: true, imageUrl: true, audioUrl: true, lat: true, user: { select: { id: true, name: true } } } } as const;
const reactionsSelect = { select: { userId: true, emoji: true } } as const;
const include = { user: { select: publicUser }, circle: { select: { name: true } }, replyTo: replySelect, reactions: reactionsSelect } as const;

export async function sendMessage(circleId: string, userId: string, text?: string, imageUrl?: string, opts: { silent?: boolean; audioUrl?: string; audioSec?: number; lat?: number; lng?: number; replyToId?: string } = {}) {
  if (!text && !imageUrl && !opts.audioUrl && opts.lat === undefined) throw new HttpError(400, "Message is empty");
  const { circle, ...m } = await prisma.message.create({ data: { circleId, userId, text, imageUrl, audioUrl: opts.audioUrl, audioSec: opts.audioSec, lat: opts.lat, lng: opts.lng, replyToId: opts.replyToId }, include });
  io?.to(roomOf(circleId)).emit("message", m);
  if (!opts.silent) {
    const mutedIds = (await prisma.circleMember.findMany({ where: { circleId, muted: true }, select: { userId: true } })).map(r => r.userId);
    await notify((await circleMatesOf(userId, circleId)).filter(id => !mutedIds.includes(id)), {
      from: userId, kind: "chat", title: `${m.user.name} in ${circle.name}`, body: text ?? (opts.audioUrl ? "🎤 Voice note" : opts.lat !== undefined ? "📍 Location" : "📷 Photo"), data: { screen: "chat", circleId },
    });
  }
  return m;
}

chatRouter.get("/circles/:id/messages", wrap(async (req, res) => {
  await assertInCircle(req.userId, req.params.id);
  const before = req.query.before ? new Date(String(req.query.before)) : undefined;
  const items = await prisma.message.findMany({
    where: { circleId: req.params.id, userId: { notIn: await blockedIds(req.userId) }, ...(before ? { createdAt: { lt: before } } : {}) },
    orderBy: { createdAt: "desc" }, take: 50, include: { user: { select: publicUser }, replyTo: replySelect, reactions: reactionsSelect },
  });
  res.json(items.reverse());
}));

chatRouter.post("/circles/:id/messages", wrap(async (req, res) => {
  await assertInCircle(req.userId, req.params.id);
  const b = parse(z.object({
    text: z.string().trim().max(2000).optional(), imageUrl: z.string().url().optional(), audioUrl: z.string().url().optional(), audioSec: z.number().int().min(1).max(300).optional(),
    lat: z.number().min(-90).max(90).optional(), lng: z.number().min(-180).max(180).optional(), replyToId: z.string().optional(),
  }).refine(v => (v.lat === undefined) === (v.lng === undefined), "Send both lat and lng"), req.body);
  if (b.replyToId && !(await prisma.message.findFirst({ where: { id: b.replyToId, circleId: req.params.id }, select: { id: true } }))) throw new HttpError(400, "That message isn't in this chat");
  res.status(201).json(await sendMessage(req.params.id, req.userId, b.text || undefined, b.imageUrl, { audioUrl: b.audioUrl, audioSec: b.audioUrl ? b.audioSec : undefined, lat: b.lat, lng: b.lng, replyToId: b.replyToId }));
}));

/** Mark a chat as read up to now (clears its unread badge). */
chatRouter.post("/circles/:id/read", wrap(async (req, res) => {
  await assertInCircle(req.userId, req.params.id);
  const at = new Date();
  await prisma.circleMember.updateMany({ where: { circleId: req.params.id, userId: req.userId }, data: { lastReadAt: at } });
  emitToCircle(req.params.id, "read", { circleId: req.params.id, userId: req.userId, at });
  res.status(204).end();
}));

const kindOf = (m: { imageUrl: string | null; audioUrl: string | null; lat: number | null }) => m.audioUrl ? "voice" : m.imageUrl ? "photo" : m.lat !== null ? "location" : "text";

/** One call for the Chats list: each chat's last message and how many from others you haven't read. */
chatRouter.get("/chats/summary", wrap(async (req, res) => {
  const blocked = await blockedIds(req.userId);
  const mine = await prisma.circleMember.findMany({ where: { userId: req.userId }, select: { circleId: true, lastReadAt: true, pinned: true, muted: true } });
  res.json(await Promise.all(mine.map(async ({ circleId, lastReadAt, pinned, muted }) => {
    const [last, unread] = await Promise.all([
      prisma.message.findFirst({ where: { circleId, userId: { notIn: blocked } }, orderBy: { createdAt: "desc" }, include: { user: { select: { id: true, name: true } } } }),
      prisma.message.count({ where: { circleId, userId: { notIn: [...blocked, req.userId] }, createdAt: { gt: lastReadAt } } }),
    ]);
    return { circleId, unread, pinned, muted, last: last ? { id: last.id, kind: kindOf(last), text: last.text, createdAt: last.createdAt, user: last.user } : null };
  })));
}));

// Delete your own chat message; everyone in the circle sees it disappear.
chatRouter.delete("/messages/:id", wrap(async (req, res) => {
  const m = await prisma.message.findUnique({ where: { id: req.params.id } });
  if (!m || m.userId !== req.userId) throw new HttpError(404, "Message not found");
  await prisma.message.delete({ where: { id: m.id } });
  await deleteStoredFile(m.imageUrl);
  await deleteStoredFile(m.audioUrl);
  io?.to(roomOf(m.circleId)).emit("messageDeleted", { id: m.id, circleId: m.circleId });
  res.status(204).end();
}));

/** When each other member last read this chat; the app turns that into "seen" ticks. */
chatRouter.get("/circles/:id/reads", wrap(async (req, res) => {
  await assertInCircle(req.userId, req.params.id);
  const rows = await prisma.circleMember.findMany({ where: { circleId: req.params.id, userId: { not: req.userId } }, select: { userId: true, lastReadAt: true } });
  res.json(rows);
}));

const EMOJI = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

/** React to a message with one emoji (send emoji: null to remove yours). Everyone in the chat sees it live. */
chatRouter.post("/messages/:id/react", wrap(async (req, res) => {
  const b = parse(z.object({ emoji: z.string().nullable() }), req.body);
  if (b.emoji !== null && !EMOJI.includes(b.emoji)) throw new HttpError(400, "Pick one of the standard reactions");
  const m = await prisma.message.findUnique({ where: { id: req.params.id }, select: { id: true, circleId: true } });
  if (!m) throw new HttpError(404, "Message not found");
  await assertInCircle(req.userId, m.circleId);
  if (b.emoji === null) await prisma.reaction.deleteMany({ where: { messageId: m.id, userId: req.userId } });
  else await prisma.reaction.upsert({ where: { messageId_userId: { messageId: m.id, userId: req.userId } }, create: { messageId: m.id, userId: req.userId, emoji: b.emoji }, update: { emoji: b.emoji } });
  const reactions = await prisma.reaction.findMany({ where: { messageId: m.id }, select: { userId: true, emoji: true } });
  emitToCircle(m.circleId, "reaction", { messageId: m.id, circleId: m.circleId, reactions });
  res.json({ reactions });
}));

/** Pin a chat to the top of your list, or mute its notifications. Only yours; nobody else sees it. */
chatRouter.put("/circles/:id/chat-prefs", wrap(async (req, res) => {
  await assertInCircle(req.userId, req.params.id);
  const b = parse(z.object({ pinned: z.boolean().optional(), muted: z.boolean().optional() }), req.body);
  await prisma.circleMember.updateMany({ where: { circleId: req.params.id, userId: req.userId }, data: b });
  const row = await prisma.circleMember.findFirst({ where: { circleId: req.params.id, userId: req.userId }, select: { pinned: true, muted: true } });
  res.json(row);
}));

/** Which of the people you share a circle with are online right now. */
chatRouter.get("/presence", wrap(async (req, res) => {
  res.json({ online: (await circleMatesOf(req.userId)).filter(isOnline) });
}));

/** Open (or create) a private chat with someone you already share a circle with. */
chatRouter.post("/chats/direct", wrap(async (req, res) => {
  const b = parse(z.object({ userId: z.string() }), req.body);
  if (b.userId === req.userId) throw new HttpError(400, "You can't chat with yourself");
  if (!(await circleMatesOf(req.userId)).includes(b.userId)) throw new HttpError(403, "You can only message people in your circles");
  if ((await blockedIds(req.userId)).includes(b.userId)) throw new HttpError(403, "You blocked this person");
  const existing = await prisma.circle.findFirst({ where: { type: "Direct", AND: [{ members: { some: { userId: req.userId } } }, { members: { some: { userId: b.userId } } }] }, select: { id: true } });
  if (existing) { res.json({ id: existing.id }); return; }
  const c = await prisma.circle.create({ data: { name: "Direct", type: "Direct", members: { create: [{ userId: req.userId }, { userId: b.userId }] } }, select: { id: true } });
  res.status(201).json({ id: c.id });
}));

/** Start a group chat with people you already share a circle with. */
chatRouter.post("/chats/group", wrap(async (req, res) => {
  const b = parse(z.object({ name: z.string().trim().min(1).max(60), memberIds: z.array(z.string()).min(1).max(50) }), req.body);
  const mates = new Set(await circleMatesOf(req.userId));
  const ids = [...new Set(b.memberIds)].filter(id => id !== req.userId);
  if (!ids.length || ids.some(id => !mates.has(id))) throw new HttpError(403, "You can only add people from your circles");
  const c = await prisma.circle.create({ data: { name: b.name, type: "Friends", members: { create: [{ userId: req.userId, role: "owner" }, ...ids.map(userId => ({ userId }))] } }, select: { id: true } });
  res.status(201).json({ id: c.id });
}));

/** The other person's phone number in a private chat, so the call button can open the dialer. Null if they haven't added one. */
chatRouter.get("/circles/:id/call", wrap(async (req, res) => {
  await assertInCircle(req.userId, req.params.id);
  const c = await prisma.circle.findUnique({ where: { id: req.params.id }, include: { members: { include: { user: { select: { name: true, phone: true } } } } } });
  const other = c?.type === "Direct" ? c.members.find(m => m.userId !== req.userId)?.user : null;
  res.json({ name: other?.name ?? null, phone: other?.phone ?? null });
}));
