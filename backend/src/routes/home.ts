import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { circleIdsOf, parse, wrap } from "../util";
import { localMinutes, parseHHMM } from "../services/time";
import { addDays, dueOn, streakOf } from "./habits";
import { nextOccurrence } from "./events";

export const homeRouter = Router();

type Item = { kind: string; id: string; title: string; sub: string | null; at: string | null; done: boolean; href: string; urgent?: boolean };

/** Everything that matters today in one list, in time order: meetings, appointments, medicines, classes, deadlines, family events. */
homeRouter.get("/home/today", wrap(async (req, res) => {
  const now = new Date();
  const today = req.today;
  const dayStart = new Date(Date.parse(`${today}T00:00:00Z`) + req.tz * 60_000); // local midnight, in UTC
  const dayEnd = new Date(dayStart.getTime() + 86400e3);
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const nowMin = localMinutes(now, req.tz);
  const atLocal = (min: number) => new Date(dayStart.getTime() + min * 60_000).toISOString();
  const circleIds = await circleIdsOf(req.userId);

  const [checkIn, meetings, appts, meds, slots, assignments, events, tasks, habits, brain] = await Promise.all([
    prisma.checkIn.findFirst({ where: { userId: req.userId, status: "active" }, orderBy: { createdAt: "desc" } }),
    prisma.meeting.findMany({ where: { userId: req.userId, allDay: false, startsAt: { gte: new Date(now.getTime() - 30 * 60_000), lt: dayEnd } }, orderBy: { startsAt: "asc" }, take: 6 }),
    prisma.appointment.findMany({ where: { userId: req.userId, startsAt: { gte: now, lt: dayEnd } }, orderBy: { startsAt: "asc" }, take: 4 }),
    prisma.medication.findMany({ where: { userId: req.userId } }),
    prisma.timetableSlot.findMany({ where: { userId: req.userId, OR: [{ date: today }, { weekday }] }, orderBy: { startMin: "asc" } }),
    prisma.assignment.findMany({ where: { userId: req.userId, done: false, dueDate: { not: null, lte: today } }, orderBy: { dueDate: "asc" }, take: 5 }),
    circleIds.length ? prisma.familyEvent.findMany({ where: { circleId: { in: circleIds } }, include: { circle: { select: { name: true } } } }) : Promise.resolve([]),
    prisma.task.findMany({ where: { userId: req.userId }, select: { id: true, title: true, subtitle: true, dueTime: true, doneDate: true, doneCount: true, targetCount: true } }),
    prisma.habit.findMany({ where: { userId: req.userId, archived: false }, include: { logs: { where: { date: today }, select: { count: true } } } }),
    prisma.brainResult.findMany({ where: { userId: req.userId, date: { gte: addDays(today, -400) } }, select: { date: true } }),
  ]);

  const items: Item[] = [];
  const me = await prisma.user.findUniqueOrThrow({ where: { id: req.userId }, select: { okTime: true, okLastDate: true } });
  const okDue = parseHHMM(me.okTime);
  if (okDue !== null && me.okLastDate !== today) items.push({ kind: "ok", id: "ok", title: "Tap I'm OK", sub: "Let your family know you're fine", at: atLocal(okDue), done: false, href: "/ok", urgent: nowMin >= okDue });
  if (checkIn) items.push({ kind: "checkin", id: checkIn.id, title: "Safe walk is on", sub: "Tap I'm safe when you arrive", at: checkIn.dueAt.toISOString(), done: false, href: "/checkin", urgent: true });
  for (const m of meetings) items.push({ kind: "meeting", id: m.id, title: m.title, sub: m.location ?? (m.link ? "Online meeting" : null), at: m.startsAt.toISOString(), done: m.startsAt < now, href: "/meetings" });
  for (const k of tasks) {
    const done = k.doneDate === today && k.doneCount >= k.targetCount, due = parseHHMM(k.dueTime);
    if (done || due === null) continue; // tasks with a time appear in the day plan; untimed ones stay on My Day
    items.push({ kind: "task", id: k.id, title: k.title, sub: k.subtitle ?? "My Day", at: atLocal(due), done: false, href: "/my-day", urgent: due + 30 < nowMin });
  }
  for (const a of appts) items.push({ kind: "appointment", id: a.id, title: a.title, sub: "Appointment", at: a.startsAt.toISOString(), done: false, href: "/health/me" });
  for (const m of meds) {
    const due = parseHHMM(m.remindAt);
    if (due === null) continue;
    const taken = m.takenDate === today;
    items.push({ kind: "medicine", id: m.id, title: m.name, sub: taken ? "Taken" : m.schedule, at: atLocal(due), done: taken, href: "/health/me", urgent: !taken && due + 30 < nowMin });
  }
  for (const s of slots) if (s.endMin > nowMin) items.push({ kind: "class", id: s.id, title: s.title, sub: s.startMin <= nowMin ? "Happening now" : "Study time", at: atLocal(s.startMin), done: false, href: "/study-timetable" });
  for (const a of assignments) items.push({ kind: "assignment", id: a.id, title: a.title, sub: a.dueDate! < today ? "Overdue" : "Due today", at: null, done: false, href: "/study-assignments", urgent: a.dueDate! < today });
  for (const e of events) {
    const occ = nextOccurrence(e, e.allDay ? new Date(`${today}T00:00:00Z`) : dayStart);
    if (!occ) continue;
    const isToday = e.allDay ? occ.toISOString().slice(0, 10) === today : occ >= dayStart && occ < dayEnd;
    if (!isToday) continue;
    const label = e.kind === "birthday" ? "Birthday" : e.kind === "anniversary" ? "Anniversary" : e.circle.name;
    items.push({ kind: "event", id: e.id, title: e.title, sub: label, at: e.allDay ? null : occ.toISOString(), done: !e.allDay && occ < now, href: "/calendar" });
  }

  // Urgent first, then by time (things without a time go last), finished things at the end.
  items.sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent) || Number(a.done) - Number(b.done) || (a.at ?? "~").localeCompare(b.at ?? "~"));
  const days = [...new Set(brain.map(b => b.date))].map(date => ({ date, count: 1 }));
  res.json({
    date: today, items: items.slice(0, 8), more: Math.max(0, items.length - 8),
    counts: {
      tasksTotal: tasks.length,
      tasksOpen: tasks.filter(t => !(t.doneDate === today && t.doneCount >= t.targetCount)).length,
      habitsOpen: habits.filter(h => dueOn(h.days, today) && (h.logs[0]?.count ?? 0) < h.target).length, habitsTotal: habits.filter(h => dueOn(h.days, today)).length,
      brainStreak: streakOf(days, 1, today), brainPlayed: days.some(d => d.date === today),
    },
  });
}));

// ------------------------------------------------------------------ search across your own things
homeRouter.get("/search", wrap(async (req, res) => {
  const { q } = parse(z.object({ q: z.string().trim().min(2).max(60) }), req.query);
  const like = { contains: q, mode: "insensitive" as const };
  const circleIds = await circleIdsOf(req.userId);
  const [people, notes, assignments, subjects, meetings, events, lists] = await Promise.all([
    circleIds.length ? prisma.user.findMany({ where: { id: { not: req.userId }, memberships: { some: { circleId: { in: circleIds } } }, OR: [{ name: like }, { username: like }] }, select: { id: true, name: true, username: true, avatarUrl: true }, take: 5 }) : Promise.resolve([]),
    prisma.studyNote.findMany({ where: { userId: req.userId, OR: [{ title: like }, { body: like }] }, take: 5, orderBy: { createdAt: "desc" } }),
    prisma.assignment.findMany({ where: { userId: req.userId, title: like }, take: 5, orderBy: { createdAt: "desc" } }),
    prisma.subject.findMany({ where: { userId: req.userId, name: like }, take: 3 }),
    prisma.meeting.findMany({ where: { userId: req.userId, title: like }, take: 5, orderBy: { startsAt: "asc" } }),
    circleIds.length ? prisma.familyEvent.findMany({ where: { circleId: { in: circleIds }, title: like }, take: 5 }) : Promise.resolve([]),
    circleIds.length ? prisma.sharedList.findMany({ where: { circleId: { in: circleIds }, title: like }, take: 5 }) : Promise.resolve([]),
  ]);
  res.json([
    ...people.map(p => ({ type: "person", id: p.id, title: p.name, sub: `@${p.username}`, href: `/health/${p.id}`, avatarUrl: p.avatarUrl })),
    ...meetings.map(m => ({ type: "meeting", id: m.id, title: m.title, sub: "Meeting", href: "/meetings" })),
    ...events.map(e => ({ type: "event", id: e.id, title: e.title, sub: "Family calendar", href: "/calendar" })),
    ...assignments.map(a => ({ type: "assignment", id: a.id, title: a.title, sub: a.done ? "Assignment, done" : "Assignment", href: "/study-assignments" })),
    ...subjects.map(s => ({ type: "subject", id: s.id, title: s.name, sub: "Syllabus", href: "/study-syllabus" })),
    ...notes.map(n => ({ type: "note", id: n.id, title: n.title, sub: "Study material", href: "/study-materials" })),
    ...lists.map(l => ({ type: "list", id: l.id, title: l.title, sub: "Family list", href: "/lists" })),
  ]);
}));
