import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { assertInCircle, parse, publicUser, wrap } from "../util";
import { circleMatesOf, notify } from "../services/notify";
import { localDate, localMinutes, parseHHMM } from "../services/time";

// Daily "I'm OK" check-in, made for grandparents living alone: one big tap a day. If it doesn't come within an hour of
// the chosen time, everyone in their circles is told.
export const okRouter = Router();
const GRACE_MIN = 60;
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 09:00");

okRouter.get("/ok", wrap(async (req, res) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.userId }, select: { okTime: true, okLastDate: true } });
  res.json({ time: u.okTime, doneToday: u.okLastDate === req.today, lastDate: u.okLastDate });
}));

okRouter.put("/ok/settings", wrap(async (req, res) => {
  const { time } = parse(z.object({ time: hhmm.nullable() }), req.body);
  const u = await prisma.user.update({ where: { id: req.userId }, data: { okTime: time }, select: { okTime: true, okLastDate: true } });
  res.json({ time: u.okTime, doneToday: u.okLastDate === req.today, lastDate: u.okLastDate });
}));

okRouter.post("/ok", wrap(async (req, res) => {
  const before = await prisma.user.findUniqueOrThrow({ where: { id: req.userId }, select: { name: true, okLastDate: true, okAlertedDate: true } });
  await prisma.user.update({ where: { id: req.userId }, data: { okLastDate: req.today } });
  // If the family was already worried today, tell them it's fine now.
  if (before.okAlertedDate === req.today && before.okLastDate !== req.today) {
    await notify(await circleMatesOf(req.userId), { from: req.userId, kind: "care", title: `${before.name} is OK`, body: "They checked in just now.", data: { screen: "/care" } });
  }
  res.json({ doneToday: true, lastDate: req.today });
}));

// Who in this circle uses the daily check-in, and whether they've done it today (in their own timezone).
okRouter.get("/ok/family", wrap(async (req, res) => {
  const { circleId } = parse(z.object({ circleId: z.string() }), req.query);
  await assertInCircle(req.userId, circleId);
  const now = new Date();
  const members = await prisma.circleMember.findMany({ where: { circleId, user: { okTime: { not: null } } }, include: { user: { select: { ...publicUser, okTime: true, okLastDate: true, tzOffsetMin: true } } } });
  res.json(members.map(m => {
    const today = localDate(now, m.user.tzOffsetMin), due = parseHHMM(m.user.okTime)!;
    const done = m.user.okLastDate === today;
    return {
      user: { id: m.user.id, name: m.user.name, username: m.user.username, avatarUrl: m.user.avatarUrl },
      time: m.user.okTime, doneToday: done, late: !done && localMinutes(now, m.user.tzOffsetMin) >= due + GRACE_MIN,
    };
  }));
}));

/** Scheduler: alert the family once when a check-in is an hour late. */
export async function runOkCheckins(now = new Date()) {
  const users = await prisma.user.findMany({ where: { okTime: { not: null } }, select: { id: true, name: true, okTime: true, okLastDate: true, okAlertedDate: true, tzOffsetMin: true } });
  let sent = 0;
  for (const u of users) {
    const today = localDate(now, u.tzOffsetMin), due = parseHHMM(u.okTime);
    if (due === null || u.okLastDate === today || u.okAlertedDate === today) continue;
    if (localMinutes(now, u.tzOffsetMin) < due + GRACE_MIN) continue;
    const c = await prisma.user.updateMany({ where: { id: u.id, OR: [{ okAlertedDate: null }, { okAlertedDate: { not: today } }] }, data: { okAlertedDate: today } });
    if (!c.count) continue;
    const mates = await circleMatesOf(u.id);
    if (mates.length) await notify(mates, { from: u.id, kind: "care", title: `${u.name} hasn't checked in today`, body: `Their daily "I'm OK" was due at ${u.okTime}. Maybe give them a call.`, data: { screen: "/care", userId: u.id }, urgent: true });
    await notify([u.id], { kind: "system", title: "Tap I'm OK", body: "Your family hasn't heard from you today. Open Kizayu and tap I'm OK.", data: { screen: "/ok" } });
    sent++;
  }
  return sent;
}
