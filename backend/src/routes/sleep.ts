import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { HttpError, parse, wrap } from "../util";
import { addDays } from "./habits";

export const sleepRouter = Router();

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const view = (r: { date: string; minutes: number; quality: number | null }) => ({ date: r.date, minutes: r.minutes, quality: r.quality });

/** Log (or correct) last night's sleep. One entry per morning, so saving again replaces it. */
sleepRouter.post("/sleep", wrap(async (req, res) => {
  const b = parse(z.object({ minutes: z.number().int().min(30).max(1080), quality: z.number().int().min(1).max(5).optional(), date: date.optional() }), req.body);
  const day = b.date ?? req.today;
  if (day > req.today || day < addDays(req.today, -60)) throw new HttpError(400, "Pick a day within the last 60 days");
  const row = await prisma.sleepLog.upsert({
    where: { userId_date: { userId: req.userId, date: day } },
    create: { userId: req.userId, date: day, minutes: b.minutes, quality: b.quality },
    update: { minutes: b.minutes, quality: b.quality ?? null },
  });
  res.status(201).json(view(row));
}));

/** The last 7 mornings (oldest first, gaps filled with null) plus the average of the nights that were logged. */
sleepRouter.get("/sleep", wrap(async (req, res) => {
  const days = Array.from({ length: 7 }, (_, i) => addDays(req.today, i - 6));
  const rows = await prisma.sleepLog.findMany({ where: { userId: req.userId, date: { in: days } } });
  const by = new Map(rows.map(r => [r.date, r]));
  const logged = rows.length;
  res.json({
    days: days.map(d => ({ date: d, minutes: by.get(d)?.minutes ?? null, quality: by.get(d)?.quality ?? null })),
    avgMinutes: logged ? Math.round(rows.reduce((s, r) => s + r.minutes, 0) / logged) : null,
    last: by.get(req.today) ? view(by.get(req.today)!) : null,
  });
}));

sleepRouter.delete("/sleep/:date", wrap(async (req, res) => {
  const r = await prisma.sleepLog.deleteMany({ where: { userId: req.userId, date: String(req.params.date) } });
  if (!r.count) throw new HttpError(404, "Not found");
  res.status(204).end();
}));
