import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { parse, wrap } from "../util";

export const prefsRouter = Router();

const FLAGS = ["chat", "comments", "events", "care", "nudges", "fitness", "chores", "study", "money"] as const;

// The app tells the server its timezone on every launch, so "today", reminders and nudges use the user's real day.
prefsRouter.put("/prefs/timezone", wrap(async (req, res) => {
  const { offsetMin } = parse(z.object({ offsetMin: z.number().int().min(-840).max(840) }), req.body);
  if (offsetMin !== req.tz) await prisma.user.update({ where: { id: req.userId }, data: { tzOffsetMin: offsetMin } });
  res.json({ offsetMin });
}));

prefsRouter.get("/prefs/notifications", wrap(async (req, res) => {
  const p = await prisma.notifyPrefs.findUnique({ where: { userId: req.userId } });
  res.json(Object.fromEntries(FLAGS.map(f => [f, p ? p[f] : true])));
}));

prefsRouter.put("/prefs/notifications", wrap(async (req, res) => {
  const b = parse(z.object(Object.fromEntries(FLAGS.map(f => [f, z.boolean().optional()]))), req.body);
  const p = await prisma.notifyPrefs.upsert({ where: { userId: req.userId }, update: b, create: { userId: req.userId, ...b } });
  res.json(Object.fromEntries(FLAGS.map(f => [f, p[f]])));
}));

// Sex, height and weight for the Health tab (used for a calorie estimate). All optional, only you can see them.
const BODY = { gender: true, heightCm: true, weightKg: true } as const;
prefsRouter.get("/prefs/body", wrap(async (req, res) => {
  res.json(await prisma.user.findUniqueOrThrow({ where: { id: req.userId }, select: BODY }));
}));
prefsRouter.put("/prefs/body", wrap(async (req, res) => {
  const b = parse(z.object({
    gender: z.enum(["Female", "Male", "Other"]).nullable().optional(),
    heightCm: z.number().int().min(50).max(250).nullable().optional(),
    weightKg: z.number().int().min(10).max(300).nullable().optional(),
  }), req.body);
  res.json(await prisma.user.update({ where: { id: req.userId }, data: b, select: BODY }));
}));

// How the app looks and behaves for this person: picked during onboarding, changeable in Profile.
const UI_FIELDS = { role: true, textSize: true, simpleMode: true, language: true, onboarded: true } as const;

prefsRouter.get("/prefs/ui", wrap(async (req, res) => {
  res.json(await prisma.user.findUniqueOrThrow({ where: { id: req.userId }, select: UI_FIELDS }));
}));

prefsRouter.put("/prefs/ui", wrap(async (req, res) => {
  const b = parse(z.object({
    role: z.enum(["parent", "student", "worker", "elder", "other"]).optional(), textSize: z.enum(["normal", "large"]).optional(),
    simpleMode: z.boolean().optional(), language: z.enum(["en", "hi"]).optional(), onboarded: z.boolean().optional(),
  }), req.body);
  res.json(await prisma.user.update({ where: { id: req.userId }, data: b, select: UI_FIELDS }));
}));
