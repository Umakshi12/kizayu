import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { HttpError, parse, wrap } from "../util";
import { notify } from "../services/notify";
import { localDate, localMinutes } from "../services/time";
import { addDays } from "./habits";

export const fridgeRouter = Router();

/** How many days things usually stay good in a home fridge once bought. A guide, not a promise: people can change it. */
export const SHELF: { name: string; emoji: string; days: number }[] = [
  { name: "Banana", emoji: "🍌", days: 4 }, { name: "Apple", emoji: "🍎", days: 14 }, { name: "Orange", emoji: "🍊", days: 10 },
  { name: "Grapes", emoji: "🍇", days: 6 }, { name: "Mango", emoji: "🥭", days: 4 }, { name: "Papaya", emoji: "🍈", days: 3 },
  { name: "Strawberries", emoji: "🍓", days: 3 }, { name: "Pomegranate", emoji: "🍎", days: 14 }, { name: "Watermelon", emoji: "🍉", days: 4 },
  { name: "Guava", emoji: "🍐", days: 4 }, { name: "Pear", emoji: "🍐", days: 5 }, { name: "Kiwi", emoji: "🥝", days: 7 },
  { name: "Pineapple", emoji: "🍍", days: 4 }, { name: "Chikoo", emoji: "🥔", days: 4 }, { name: "Lemon", emoji: "🍋", days: 14 },
  { name: "Spinach", emoji: "🥬", days: 3 }, { name: "Coriander", emoji: "🌿", days: 4 }, { name: "Tomato", emoji: "🍅", days: 6 },
  { name: "Cucumber", emoji: "🥒", days: 6 }, { name: "Carrot", emoji: "🥕", days: 12 }, { name: "Capsicum", emoji: "🫑", days: 6 },
  { name: "Milk", emoji: "🥛", days: 3 }, { name: "Curd", emoji: "🥣", days: 5 }, { name: "Paneer", emoji: "🧀", days: 4 },
  { name: "Leftovers", emoji: "🍲", days: 2 },
];

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
type Row = { id: string; name: string; emoji: string; qty: string | null; addedOn: string; eatBy: string; status: string; doneAt: Date | null };
const view = (r: Row, today: string) => ({
  id: r.id, name: r.name, emoji: r.emoji, qty: r.qty, addedOn: r.addedOn, eatBy: r.eatBy, status: r.status,
  daysLeft: Math.round((Date.parse(`${r.eatBy}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000),
});

/** What's in the fridge now (soonest to spoil first), plus how much was eaten or tossed in the last 30 days. */
fridgeRouter.get("/fridge", wrap(async (req, res) => {
  const items = await prisma.fridgeItem.findMany({ where: { userId: req.userId, status: "fresh" }, orderBy: [{ eatBy: "asc" }, { createdAt: "asc" }] });
  const since = new Date(Date.now() - 30 * 86_400_000);
  const done = await prisma.fridgeItem.groupBy({ by: ["status"], where: { userId: req.userId, status: { in: ["eaten", "tossed"] }, doneAt: { gte: since } }, _count: { _all: true } });
  const n = (s: string) => done.find(d => d.status === s)?._count._all ?? 0;
  res.json({ items: items.map(i => view(i, req.today)), eaten: n("eaten"), tossed: n("tossed"), shelf: SHELF });
}));

/** Put something in the fridge. Give `days` (or `eatBy`); otherwise the usual shelf life for that name is used. */
fridgeRouter.post("/fridge", wrap(async (req, res) => {
  const b = parse(z.object({
    name: z.string().trim().min(1).max(40), emoji: z.string().trim().min(1).max(8).optional(), qty: z.string().trim().max(20).optional(),
    days: z.number().int().min(0).max(60).optional(), eatBy: date.optional(),
  }), req.body);
  const known = SHELF.find(s => s.name.toLowerCase() === b.name.toLowerCase());
  const eatBy = b.eatBy ?? addDays(req.today, b.days ?? known?.days ?? 5);
  if (eatBy < req.today || eatBy > addDays(req.today, 90)) throw new HttpError(400, "Pick an eat-by date within the next 90 days");
  const open = await prisma.fridgeItem.count({ where: { userId: req.userId, status: "fresh" } });
  if (open >= 200) throw new HttpError(400, "Your fridge list is full. Mark some things as eaten first.");
  const row = await prisma.fridgeItem.create({ data: { userId: req.userId, name: b.name, emoji: b.emoji ?? known?.emoji ?? "🍽️", qty: b.qty || null, addedOn: req.today, eatBy } });
  res.status(201).json(view(row, req.today));
}));

/** Mark eaten or tossed, or move the eat-by date. */
fridgeRouter.patch("/fridge/:id", wrap(async (req, res) => {
  const b = parse(z.object({ status: z.enum(["eaten", "tossed"]).optional(), eatBy: date.optional() }).refine(v => v.status || v.eatBy, "Nothing to change"), req.body);
  const cur = await prisma.fridgeItem.findFirst({ where: { id: String(req.params.id), userId: req.userId } });
  if (!cur) throw new HttpError(404, "Not found");
  if (b.eatBy && (b.eatBy < req.today || b.eatBy > addDays(req.today, 90))) throw new HttpError(400, "Pick an eat-by date within the next 90 days");
  const row = await prisma.fridgeItem.update({ where: { id: cur.id }, data: { ...(b.status ? { status: b.status, doneAt: new Date() } : {}), ...(b.eatBy ? { eatBy: b.eatBy } : {}) } });
  res.json(view(row, req.today));
}));

fridgeRouter.delete("/fridge/:id", wrap(async (req, res) => {
  const r = await prisma.fridgeItem.deleteMany({ where: { id: String(req.params.id), userId: req.userId } });
  if (!r.count) throw new HttpError(404, "Not found");
  res.status(204).end();
}));

const list = (names: string[]) => (names.length <= 2 ? names.join(" and ") : `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`).toLowerCase();

/**
 * Two reminders a day, only when something needs eating soon. Morning (9 to 11): what must be eaten today or is already
 * past its date, and what is due tomorrow. Evening (6:30 to 8:30 PM): a nudge only for what is still there and due today or overdue.
 */
export async function runFridgeReminders(now = new Date()) {
  let sent = 0;
  const users = await prisma.user.findMany({ where: { pushTokens: { some: {} }, fridgeItems: { some: { status: "fresh" } } }, select: { id: true, tzOffsetMin: true, fridgeAmDate: true, fridgePmDate: true } });
  for (const u of users) {
    const today = localDate(now, u.tzOffsetMin), mins = localMinutes(now, u.tzOffsetMin);
    const morning = mins >= 9 * 60 && mins < 11 * 60, evening = mins >= 18 * 60 + 30 && mins < 20 * 60 + 30;
    if (!(morning && u.fridgeAmDate !== today) && !(evening && u.fridgePmDate !== today)) continue;
    const items = await prisma.fridgeItem.findMany({ where: { userId: u.id, status: "fresh", eatBy: { lte: addDays(today, 1) } }, orderBy: { eatBy: "asc" } });
    const now0 = items.filter(i => i.eatBy <= today).map(i => i.name), soon = items.filter(i => i.eatBy > today).map(i => i.name);
    if (morning && u.fridgeAmDate !== today) {
      const c = await prisma.user.updateMany({ where: { id: u.id, OR: [{ fridgeAmDate: null }, { fridgeAmDate: { not: today } }] }, data: { fridgeAmDate: today } });
      if (c.count && (now0.length || soon.length)) {
        await notify([u.id], { kind: "nudge", title: now0.length ? "Eat these today" : "Use these tomorrow", body: now0.length ? `Your ${list(now0)} should be eaten today.${soon.length ? ` ${list(soon)} next.` : ""}` : `Your ${list(soon)} will be past their best tomorrow.`, data: { screen: "/fridge" } });
        sent++;
      }
    } else if (evening && u.fridgePmDate !== today) {
      const c = await prisma.user.updateMany({ where: { id: u.id, OR: [{ fridgePmDate: null }, { fridgePmDate: { not: today } }] }, data: { fridgePmDate: today } });
      if (c.count && now0.length) {
        await notify([u.id], { kind: "nudge", title: "Still in your fridge", body: `Your ${list(now0)} should be eaten today. Have some now?`, data: { screen: "/fridge" } });
        sent++;
      }
    }
  }
  return sent;
}
