import { Router } from "express";
import type { Server } from "socket.io";
import { z } from "zod";
import { prisma } from "../db";
import { HttpError, assertInCircle, parse, publicUser, wrap } from "../util";
import { circleMatesOf, notify } from "../services/notify";
import { deleteStoredFile } from "../services/files";
import { blockedIds } from "./moderation";

export const chatRouter = Router();

let io: Server | null = null;
export const setIo = (server: Server) => { io = server; };
export const roomOf = (circleId: string) => `circle:${circleId}`;
/** Push a realtime event to everyone currently connected in a circle (chat, shared lists). */
export const emitToCircle = (circleId: string, event: string, payload: unknown) => { io?.to(roomOf(circleId)).emit(event, payload); };

const replySelect = { select: { id: true, text: true, imageUrl: true, audioUrl: true, lat: true, user: { select: { id: true, name: true } } } } as const;
const include = { user: { select: publicUser }, circle: { select: { name: true } }, replyTo: replySelect } as const;

export async function sendMessage(circleId: string, userId: string, text?: string, imageUrl?: string, opts: { silent?: boolean; audioUrl?: string; audioSec?: number; lat?: number; lng?: number; replyToId?: string } = {}) {
  if (!text && !imageUrl && !opts.audioUrl && opts.lat === undefined) throw new HttpError(400, "Message is empty");
  const { circle, ...m } = await prisma.message.create({ data: { circleId, userId, text, imageUrl, audioUrl: opts.audioUrl, audioSec: opts.audioSec, lat: opts.lat, lng: opts.lng, replyToId: opts.replyToId }, include });
  io?.to(roomOf(circleId)).emit("message", m);
  if (!opts.silent) {
    await notify(await circleMatesOf(userId, circleId), {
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
    orderBy: { createdAt: "desc" }, take: 50, include: { user: { select: publicUser }, replyTo: replySelect },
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
  await prisma.circleMember.updateMany({ where: { circleId: req.params.id, userId: req.userId }, data: { lastReadAt: new Date() } });
  res.status(204).end();
}));

const kindOf = (m: { imageUrl: string | null; audioUrl: string | null; lat: number | null }) => m.audioUrl ? "voice" : m.imageUrl ? "photo" : m.lat !== null ? "location" : "text";

/** One call for the Chats list: each chat's last message and how many from others you haven't read. */
chatRouter.get("/chats/summary", wrap(async (req, res) => {
  const blocked = await blockedIds(req.userId);
  const mine = await prisma.circleMember.findMany({ where: { userId: req.userId }, select: { circleId: true, lastReadAt: true } });
  res.json(await Promise.all(mine.map(async ({ circleId, lastReadAt }) => {
    const [last, unread] = await Promise.all([
      prisma.message.findFirst({ where: { circleId, userId: { notIn: blocked } }, orderBy: { createdAt: "desc" }, include: { user: { select: { id: true, name: true } } } }),
      prisma.message.count({ where: { circleId, userId: { notIn: [...blocked, req.userId] }, createdAt: { gt: lastReadAt } } }),
    ]);
    return { circleId, unread, last: last ? { id: last.id, kind: kindOf(last), text: last.text, createdAt: last.createdAt, user: last.user } : null };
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
