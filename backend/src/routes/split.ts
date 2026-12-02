import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { HttpError, assertInCircle, parse, publicUser, wrap } from "../util";
import { notify } from "../services/notify";

// Shared family bills inside a circle: who paid, who it was split between, and who owes whom.
export const splitRouter = Router();
const rupees = (m: number) => `₹${(m / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** Splits an amount into n parts that add up exactly (the first people get the extra paise). */
export function evenShares(totalMinor: number, n: number) {
  const base = Math.floor(totalMinor / n), extra = totalMinor - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
}

/** Fewest payments that settle everyone: the biggest debtor pays the biggest creditor, repeatedly. */
export function simplify(net: Map<string, number>) {
  const debt = [...net].filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v })).sort((a, b) => b.v - a.v);
  const cred = [...net].filter(([, v]) => v > 0).map(([id, v]) => ({ id, v })).sort((a, b) => b.v - a.v);
  const out: { from: string; to: string; amountMinor: number }[] = [];
  let i = 0, j = 0;
  while (i < debt.length && j < cred.length) {
    const pay = Math.min(debt[i].v, cred[j].v);
    if (pay > 0) out.push({ from: debt[i].id, to: cred[j].id, amountMinor: pay });
    debt[i].v -= pay; cred[j].v -= pay;
    if (!debt[i].v) i++;
    if (!cred[j].v) j++;
  }
  return out;
}

splitRouter.get("/split", wrap(async (req, res) => {
  const { circleId } = parse(z.object({ circleId: z.string() }), req.query);
  await assertInCircle(req.userId, circleId);
  const [members, bills, settlements] = await Promise.all([
    prisma.circleMember.findMany({ where: { circleId }, include: { user: { select: publicUser } } }),
    prisma.splitExpense.findMany({ where: { circleId }, include: { shares: true }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 200 }),
    prisma.splitSettlement.findMany({ where: { circleId }, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  // Positive = others owe you; negative = you owe.
  const net = new Map<string, number>(members.map(m => [m.userId, 0]));
  const add = (id: string, v: number) => net.set(id, (net.get(id) ?? 0) + v);
  for (const b of bills) { add(b.paidById, b.amountMinor); for (const s of b.shares) add(s.userId, -s.shareMinor); }
  for (const s of settlements) { add(s.fromId, s.amountMinor); add(s.toId, -s.amountMinor); }
  const users = new Map(members.map(m => [m.userId, m.user]));
  const who = (id: string) => users.get(id) ?? { id, name: "Former member", username: "", avatarUrl: null, status: "ok" };
  res.json({
    members: members.map(m => m.user),
    balances: [...net].map(([id, v]) => ({ user: who(id), net: v / 100 })).sort((a, b) => b.net - a.net),
    myNet: (net.get(req.userId) ?? 0) / 100,
    suggestions: simplify(net).map(s => ({ from: who(s.from), to: who(s.to), amount: s.amountMinor / 100 })),
    bills: bills.map(b => ({
      id: b.id, title: b.title, amount: b.amountMinor / 100, date: b.date, paidBy: who(b.paidById), createdById: b.createdById,
      myShare: (b.shares.find(s => s.userId === req.userId)?.shareMinor ?? 0) / 100, people: b.shares.length,
    })),
    settlements: settlements.slice(0, 20).map(s => ({ id: s.id, from: who(s.fromId), to: who(s.toId), amount: s.amountMinor / 100, createdAt: s.createdAt })),
  });
}));

splitRouter.post("/split", wrap(async (req, res) => {
  const b = parse(z.object({
    circleId: z.string(), title: z.string().trim().min(1).max(60), amount: z.number().positive().max(10_000_000),
    paidById: z.string().optional(), among: z.array(z.string()).min(1).max(50),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  }), req.body);
  await assertInCircle(req.userId, b.circleId);
  const memberIds = new Set((await prisma.circleMember.findMany({ where: { circleId: b.circleId }, select: { userId: true } })).map(m => m.userId));
  const payer = b.paidById ?? req.userId;
  const among = [...new Set(b.among)];
  if (!memberIds.has(payer) || among.some(id => !memberIds.has(id))) throw new HttpError(400, "Everyone in a split must be in this circle");
  const total = Math.round(b.amount * 100);
  if (total < among.length) throw new HttpError(400, "That amount is too small to split");
  const parts = evenShares(total, among.length);
  const s = await prisma.splitExpense.create({
    data: { circleId: b.circleId, paidById: payer, createdById: req.userId, title: b.title, amountMinor: total, date: b.date ?? req.today, shares: { create: among.map((userId, i) => ({ userId, shareMinor: parts[i] })) } },
  });
  const me = await prisma.user.findUniqueOrThrow({ where: { id: req.userId }, select: { name: true } });
  const others = among.filter(id => id !== req.userId && id !== payer);
  if (others.length) await notify(others, { from: req.userId, kind: "money", title: `${me.name} added ${b.title}`, body: `${rupees(total)} split ${among.length} ways. Your share is ${rupees(parts[0])}.`, data: { screen: "/split", circleId: b.circleId } });
  res.status(201).json({ id: s.id });
}));

splitRouter.delete("/split/:id", wrap(async (req, res) => {
  const s = await prisma.splitExpense.findUnique({ where: { id: req.params.id } });
  if (!s) throw new HttpError(404, "Bill not found");
  await assertInCircle(req.userId, s.circleId);
  if (s.createdById !== req.userId && s.paidById !== req.userId) throw new HttpError(403, "Only the person who added or paid it can delete it");
  await prisma.splitExpense.delete({ where: { id: s.id } });
  res.status(204).end();
}));

// "I paid you back": recorded by the person paying.
splitRouter.post("/split/settle", wrap(async (req, res) => {
  const b = parse(z.object({ circleId: z.string(), toId: z.string(), amount: z.number().positive().max(10_000_000) }), req.body);
  await assertInCircle(req.userId, b.circleId);
  if (b.toId === req.userId) throw new HttpError(400, "You can't pay yourself");
  if (!(await prisma.circleMember.findFirst({ where: { circleId: b.circleId, userId: b.toId } }))) throw new HttpError(400, "They aren't in this circle");
  const minor = Math.round(b.amount * 100);
  await prisma.splitSettlement.create({ data: { circleId: b.circleId, fromId: req.userId, toId: b.toId, amountMinor: minor } });
  const me = await prisma.user.findUniqueOrThrow({ where: { id: req.userId }, select: { name: true } });
  await notify([b.toId], { from: req.userId, kind: "money", title: `${me.name} paid you back`, body: `${rupees(minor)} marked as settled.`, data: { screen: "/split", circleId: b.circleId } });
  res.status(201).json({ ok: true });
}));
