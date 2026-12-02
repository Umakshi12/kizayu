import express, { Router } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../db";
import { JWT_SECRET, PUBLIC_URL } from "../config";
import { HttpError, parse, wrap } from "../util";
import { notify } from "../services/notify";
import { fmtTime } from "../services/time";
import { issueCode, consumeCode } from "../services/codes";
import { connectCalendar, consentUrl, googleCalendarConfigured, revokeCalendar, syncCalendar } from "../services/gcal";
import { E164, callsAvailable, codeTwiml, outcomeOf, placeCall, reminderTwiml, validTwilioSignature, voiceConfigured } from "../services/voice";

export const meetingsRouter = Router();
export const meetingsPublicRouter = Router();

const CALLS_PER_DAY = 10, VERIFY_CALLS_PER_DAY = 5;
// Render sets RENDER_EXTERNAL_URL itself, so calls started by the scheduler (no request) still get a public callback address.
const baseUrl = (req?: express.Request) => PUBLIC_URL ?? process.env.RENDER_EXTERNAL_URL ?? (req ? `${req.protocol}://${req.get("host")}` : "http://localhost:4000");
const redirectUri = (req?: express.Request) => `${baseUrl(req)}/google/callback`;
const statusUrl = (req?: express.Request) => `${baseUrl(req)}/calls/status`;
const mask = (p: string | null) => (p ? `${p.slice(0, 3)} ••••• ${p.slice(-3)}` : null);

const callsToday = (userId: string, kinds: string[]) =>
  prisma.reminderCall.count({ where: { userId, kind: { in: kinds }, createdAt: { gte: new Date(Date.now() - 86400e3) } } });

async function logCall(userId: string, kind: string, to: string, twiml: string, req?: express.Request, meetingId?: string) {
  try {
    const r = await placeCall(to, twiml, statusUrl(req));
    return prisma.reminderCall.create({ data: { userId, kind, to, meetingId, providerSid: r.sid, status: r.simulated ? "simulated" : "initiated" } });
  } catch (e) {
    console.warn("[call] failed:", (e as Error).message);
    return prisma.reminderCall.create({ data: { userId, kind, to, meetingId, status: "failed", outcome: "failed" } });
  }
}

// ------------------------------------------------------------------ overview
meetingsRouter.get("/meetings", wrap(async (req, res) => {
  const now = new Date();
  const [u, link, meetings, calls] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: req.userId }, select: { meetingAlerts: true, reminderCallsOn: true, callPhone: true, callPhoneVerifiedAt: true } }),
    prisma.calendarLink.findUnique({ where: { userId: req.userId }, select: { email: true, lastSyncAt: true, syncError: true, connectedAt: true } }),
    prisma.meeting.findMany({ where: { userId: req.userId, startsAt: { gte: new Date(now.getTime() - 3600e3) } }, orderBy: { startsAt: "asc" }, take: 50 }),
    prisma.reminderCall.findMany({ where: { userId: req.userId }, orderBy: { createdAt: "desc" }, take: 20, include: { meeting: { select: { title: true } } } }),
  ]);
  res.json({
    googleAvailable: googleCalendarConfigured(), callsAvailable: callsAvailable(),
    connected: !!link, email: link?.email ?? null, lastSyncAt: link?.lastSyncAt ?? null, needsReconnect: link?.syncError === "reconnect",
    settings: { meetingAlerts: u.meetingAlerts, reminderCalls: u.reminderCallsOn, phone: mask(u.callPhone), phoneVerified: !!u.callPhoneVerifiedAt },
    meetings: meetings.map(m => ({ id: m.id, title: m.title, startsAt: m.startsAt, endsAt: m.endsAt, allDay: m.allDay, location: m.location, link: m.link, notified: !!m.notifiedAt, callState: m.callState })),
    calls: calls.map(c => ({ id: c.id, kind: c.kind, status: c.status, outcome: c.outcome, durationSec: c.durationSec, createdAt: c.createdAt, meeting: c.meeting?.title ?? null })),
  });
}));

// ------------------------------------------------------------------ Google connect
meetingsRouter.post("/meetings/google/start", wrap(async (req, res) => {
  if (!googleCalendarConfigured()) throw new HttpError(501, "Google Calendar isn't set up on the server yet");
  const state = jwt.sign({ sub: req.userId, p: "gcal" }, JWT_SECRET, { expiresIn: "10m" });
  res.json({ url: consentUrl(state, redirectUri(req)) });
}));

const resultPage = (ok: boolean, text: string) => `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kizayu</title>
<body style="font-family:system-ui,sans-serif;max-width:480px;margin:60px auto;padding:0 20px;text-align:center;color:#0B1220">
<h2>${ok ? "Calendar connected" : "Couldn't connect"}</h2><p>${text}</p><p><a href="kizayu://meetings" style="color:#0088B8;font-weight:700">Back to Kizayu</a></p></body>`;

// Google sends the user back here after they allow (or refuse) access.
meetingsPublicRouter.get("/google/callback", async (req, res) => {
  const code = String(req.query.code ?? ""), state = String(req.query.state ?? "");
  let userId: string;
  try {
    const p = jwt.verify(state, JWT_SECRET) as { sub: string; p: string };
    if (p.p !== "gcal") throw new Error("wrong purpose");
    userId = p.sub;
  } catch { return void res.status(400).type("html").send(resultPage(false, "This link has expired. Go back to the app and try again.")); }
  if (!code) return void res.redirect(302, "kizayu://meetings?connected=0"); // the user pressed Cancel on Google's screen
  try {
    await connectCalendar(userId, code, redirectUri(req));
    await syncCalendar(userId).catch(e => console.warn("[gcal] first sync failed:", (e as Error).message));
    res.redirect(302, "kizayu://meetings?connected=1");
  } catch (e) {
    console.warn("[gcal] connect failed:", (e as Error).message);
    res.status(400).type("html").send(resultPage(false, "Google didn't give Kizayu access. Please try again from the app."));
  }
});

meetingsRouter.post("/meetings/sync", wrap(async (req, res) => {
  const link = await prisma.calendarLink.findUnique({ where: { userId: req.userId } });
  if (!link) throw new HttpError(400, "Connect your Google Calendar first");
  if (link.lastSyncAt && Date.now() - link.lastSyncAt.getTime() < 20_000) throw new HttpError(429, "Synced a moment ago");
  try { res.json({ count: await syncCalendar(req.userId) }); }
  catch { throw new HttpError(502, link.syncError === "reconnect" ? "Google access has ended. Please reconnect." : "Couldn't reach Google Calendar. Try again in a minute."); }
}));

meetingsRouter.delete("/meetings/google", wrap(async (req, res) => {
  await revokeCalendar(req.userId);
  res.status(204).end();
}));

// ------------------------------------------------------------------ settings and phone
meetingsRouter.put("/meetings/settings", wrap(async (req, res) => {
  const b = parse(z.object({ meetingAlerts: z.boolean().optional(), reminderCalls: z.boolean().optional() }), req.body);
  if (b.reminderCalls) {
    const u = await prisma.user.findUniqueOrThrow({ where: { id: req.userId }, select: { callPhoneVerifiedAt: true } });
    if (!callsAvailable()) throw new HttpError(501, "Reminder calls aren't set up on the server yet");
    if (!u.callPhoneVerifiedAt) throw new HttpError(400, "Verify your phone number first");
  }
  const u = await prisma.user.update({ where: { id: req.userId }, data: { meetingAlerts: b.meetingAlerts, reminderCallsOn: b.reminderCalls }, select: { meetingAlerts: true, reminderCallsOn: true } });
  res.json({ meetingAlerts: u.meetingAlerts, reminderCalls: u.reminderCallsOn });
}));

// We only ever call a number the user has proved is theirs: we call it and speak a code they type back.
meetingsRouter.post("/meetings/phone", wrap(async (req, res) => {
  const { phone } = parse(z.object({ phone: z.string().trim().regex(E164, "Use the full number with country code, like +919876543210") }), req.body);
  if (!callsAvailable()) throw new HttpError(501, "Reminder calls aren't set up on the server yet");
  if ((await callsToday(req.userId, ["verify"])) >= VERIFY_CALLS_PER_DAY) throw new HttpError(429, "Too many verification calls today. Try again tomorrow.");
  const code = await issueCode("call_verify", `${req.userId}:${phone}`);
  await prisma.user.update({ where: { id: req.userId }, data: { callPhone: phone, callPhoneVerifiedAt: null, reminderCallsOn: false } });
  const call = await logCall(req.userId, "verify", phone, codeTwiml(code), req);
  if (call.status === "failed") throw new HttpError(502, "We couldn't call that number. Check it and try again.");
  res.json({ ok: true, ...(call.status === "simulated" ? { devCode: code } : {}) });
}));

meetingsRouter.post("/meetings/phone/verify", wrap(async (req, res) => {
  const { code } = parse(z.object({ code: z.string().trim().regex(/^\d{6}$/, "Enter the 6 digit code") }), req.body);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.userId }, select: { callPhone: true } });
  if (!u.callPhone) throw new HttpError(400, "Add your phone number first");
  await consumeCode("call_verify", `${req.userId}:${u.callPhone}`, code);
  await prisma.user.update({ where: { id: req.userId }, data: { callPhoneVerifiedAt: new Date() } });
  res.json({ phoneVerified: true });
}));

meetingsRouter.post("/meetings/test-call", wrap(async (req, res) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.userId }, select: { name: true, callPhone: true, callPhoneVerifiedAt: true } });
  if (!u.callPhone || !u.callPhoneVerifiedAt) throw new HttpError(400, "Verify your phone number first");
  if ((await callsToday(req.userId, ["reminder", "test"])) >= CALLS_PER_DAY) throw new HttpError(429, "That's the most calls for today");
  const call = await logCall(req.userId, "test", u.callPhone, reminderTwiml(u.name.split(" ")[0], "Your test meeting", "this time"), req);
  if (call.status === "failed") throw new HttpError(502, "The call didn't go through. Try again in a minute.");
  res.status(201).json({ id: call.id, status: call.status });
}));

// ------------------------------------------------------------------ Twilio status updates (public, signed)
meetingsPublicRouter.post("/calls/status", express.urlencoded({ extended: false, limit: "20kb" }), async (req, res) => {
  const params = Object.fromEntries(Object.entries(req.body ?? {}).map(([k, v]) => [k, String(v)]));
  if (!validTwilioSignature(statusUrl(req), params, req.get("x-twilio-signature"))) return void res.status(403).end();
  const sid = params.CallSid, status = params.CallStatus;
  if (sid && status) {
    const duration = params.CallDuration ? Number(params.CallDuration) : null;
    await prisma.reminderCall.updateMany({ where: { providerSid: sid }, data: { status, durationSec: duration, outcome: outcomeOf(status, duration) } });
  }
  res.type("text/xml").send("<Response/>");
});

// ------------------------------------------------------------------ scheduler jobs
/** Keeps connected calendars fresh: each one at most every 10 minutes, 20 per run. */
export async function runCalendarSync(now = new Date()) {
  const due = await prisma.calendarLink.findMany({
    where: { OR: [{ syncError: null }, { syncError: { not: "reconnect" } }], AND: [{ OR: [{ lastSyncAt: null }, { lastSyncAt: { lt: new Date(now.getTime() - 10 * 60_000) } }] }] },
    select: { userId: true }, take: 20,
  });
  let n = 0;
  for (const d of due) { try { await syncCalendar(d.userId, now); n++; } catch (e) { console.warn("[gcal] sync failed:", (e as Error).message); } }
  return n;
}

/** "Meeting in 30 minutes" notifications. Anything between 5 and 30 minutes away that hasn't been announced yet. */
export async function runMeetingAlerts(now = new Date()) {
  const soon = await prisma.meeting.findMany({
    where: { allDay: false, notifiedAt: null, startsAt: { gt: new Date(now.getTime() + 5 * 60_000), lte: new Date(now.getTime() + 30 * 60_000) }, user: { meetingAlerts: true } },
    include: { user: { select: { tzOffsetMin: true } } },
  });
  let sent = 0;
  for (const m of soon) {
    const c = await prisma.meeting.updateMany({ where: { id: m.id, notifiedAt: null }, data: { notifiedAt: now } });
    if (!c.count) continue;
    const mins = Math.round((m.startsAt.getTime() - now.getTime()) / 60_000);
    await notify([m.userId], { kind: "meeting", title: `${m.title} in ${mins} minutes`, body: `Starts at ${fmtTime(m.startsAt, m.user.tzOffsetMin)}${m.location ? `, ${m.location}` : ""}`, data: { screen: "/meetings" }, urgent: true });
    sent++;
  }
  return sent;
}

/** One-way reminder calls about 5 minutes before, for people who switched them on and verified their number. */
export async function runReminderCalls(now = new Date()) {
  if (!callsAvailable()) return 0;
  const due = await prisma.meeting.findMany({
    where: { allDay: false, callState: null, startsAt: { gt: now, lte: new Date(now.getTime() + 5 * 60_000) }, user: { reminderCallsOn: true, callPhoneVerifiedAt: { not: null } } },
    include: { user: { select: { name: true, callPhone: true, tzOffsetMin: true } } },
  });
  let placed = 0;
  for (const m of due) {
    const c = await prisma.meeting.updateMany({ where: { id: m.id, callState: null }, data: { callState: "calling" } });
    if (!c.count) continue;
    if (!m.user.callPhone || (await callsToday(m.userId, ["reminder", "test"])) >= CALLS_PER_DAY) {
      await prisma.meeting.update({ where: { id: m.id }, data: { callState: "skipped" } });
      continue;
    }
    await logCall(m.userId, "reminder", m.user.callPhone, reminderTwiml(m.user.name.split(" ")[0], m.title.slice(0, 80), fmtTime(m.startsAt, m.user.tzOffsetMin)), undefined, m.id);
    await prisma.meeting.update({ where: { id: m.id }, data: { callState: "done" } });
    placed++;
  }
  return placed;
}

export { voiceConfigured };
