import express, { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { HttpError, parse, wrap } from "../util";
import { looksLikeImage } from "../services/storage";
import { estimateFood, foodVisionConfigured } from "../services/foodvision";
import { addDays } from "./habits";

export const foodRouter = Router();

const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const view = (f: { id: string; name: string; kcal: number; proteinG: number | null; carbsG: number | null; fatG: number | null; meal: string; date: string; estimated: boolean; note: string | null; createdAt: Date }) => ({
  id: f.id, name: f.name, kcal: f.kcal, proteinG: f.proteinG, carbsG: f.carbsG, fatG: f.fatG, meal: f.meal, date: f.date, estimated: f.estimated, note: f.note, createdAt: f.createdAt,
});
const totals = (rows: { kcal: number; proteinG: number | null; carbsG: number | null; fatG: number | null }[]) => ({
  kcal: rows.reduce((s, r) => s + r.kcal, 0), proteinG: rows.reduce((s, r) => s + (r.proteinG ?? 0), 0),
  carbsG: rows.reduce((s, r) => s + (r.carbsG ?? 0), 0), fatG: rows.reduce((s, r) => s + (r.fatG ?? 0), 0),
});

// Photo scans cost money, so each person gets a daily allowance and the server reads two photos at a time at most.
const perDay = () => Number(process.env.FOOD_SCANS_PER_DAY ?? 30);
const used = new Map<string, { day: string; n: number }>();
let reading = 0;

/** A rough estimate from a photo. The photo itself is not stored. */
foodRouter.post("/food/scan", express.json({ limit: "8mb" }), wrap(async (req, res) => {
  const b = parse(z.object({ data: z.string().min(100) }), req.body);
  if (!foodVisionConfigured()) { res.json({ configured: false, found: false }); return; }
  const buf = Buffer.from(b.data.replace(/^data:[^;]+;base64,/, ""), "base64");
  if (buf.length > 6 * 1024 * 1024) throw new HttpError(413, "That photo is too large");
  if (!looksLikeImage(buf)) throw new HttpError(400, "That isn't a photo");
  const u = used.get(req.userId);
  const n = u && u.day === req.today ? u.n : 0;
  if (n >= perDay()) throw new HttpError(429, "You've reached today's limit of photo scans. You can still type the meal in.");
  if (reading >= 2) throw new HttpError(429, "Busy reading other meals. Try again in a few seconds.");
  reading++;
  try {
    used.set(req.userId, { day: req.today, n: n + 1 });
    const guess = await estimateFood(`data:image/jpeg;base64,${buf.toString("base64")}`);
    res.json({ configured: true, found: !!guess, ...(guess ?? {}) });
  } catch (e) {
    console.warn("[food] scan failed:", (e as Error).message);
    throw new HttpError(502, "Couldn't read that photo. You can type the meal in instead.");
  } finally { reading--; }
}));

foodRouter.post("/food", wrap(async (req, res) => {
  const b = parse(z.object({
    name: z.string().trim().min(1).max(60), kcal: z.number().int().min(1).max(5000),
    proteinG: z.number().int().min(0).max(500).optional(), carbsG: z.number().int().min(0).max(800).optional(), fatG: z.number().int().min(0).max(500).optional(),
    meal: z.enum(MEALS), date: date.optional(), estimated: z.boolean().default(false), note: z.string().trim().max(140).optional(),
  }), req.body);
  const day = b.date ?? req.today;
  if (day > addDays(req.today, 1) || day < addDays(req.today, -60)) throw new HttpError(400, "Pick a day within the last 60 days");
  const row = await prisma.foodLog.create({ data: { userId: req.userId, name: b.name, kcal: b.kcal, proteinG: b.proteinG, carbsG: b.carbsG, fatG: b.fatG, meal: b.meal, date: day, estimated: b.estimated, note: b.note || null } });
  res.status(201).json(view(row));
}));

/** One day's meals and totals (today by default). */
foodRouter.get("/food", wrap(async (req, res) => {
  const q = parse(z.object({ date: date.optional() }), req.query);
  const day = q.date ?? req.today;
  const rows = await prisma.foodLog.findMany({ where: { userId: req.userId, date: day }, orderBy: { createdAt: "asc" } });
  res.json({ date: day, items: rows.map(view), totals: totals(rows) });
}));

/** The last two weeks, newest first, for the Health Vault. */
foodRouter.get("/food/recent", wrap(async (req, res) => {
  const rows = await prisma.foodLog.findMany({ where: { userId: req.userId, date: { gte: addDays(req.today, -13) } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 200 });
  const days = new Map<string, typeof rows>();
  for (const r of rows) days.set(r.date, [...(days.get(r.date) ?? []), r]);
  res.json([...days].map(([d, list]) => ({ date: d, totals: totals(list), items: list.map(view) })));
}));

foodRouter.delete("/food/:id", wrap(async (req, res) => {
  const r = await prisma.foodLog.deleteMany({ where: { id: String(req.params.id), userId: req.userId } });
  if (!r.count) throw new HttpError(404, "Not found");
  res.status(204).end();
}));
