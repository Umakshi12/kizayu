import { prisma } from "../db";
import { googleOAuthConfig } from "../config";
import { open, seal } from "./secretbox";

// Google Calendar, read only. We read upcoming events to remind the user; we never change the calendar or read email.
export const GCAL_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/calendar.events.readonly"];
const SYNC_DAYS = 7;

export const googleCalendarConfigured = () => { const c = googleOAuthConfig(); return !!(c.clientId && c.clientSecret); };

export function consentUrl(state: string, redirectUri: string) {
  const c = googleOAuthConfig();
  const q = new URLSearchParams({
    client_id: c.clientId!, redirect_uri: redirectUri, response_type: "code", scope: GCAL_SCOPES.join(" "),
    access_type: "offline", prompt: "consent", include_granted_scopes: "true", state,
  });
  return `${c.authUrl}?${q}`;
}

async function tokenRequest(body: Record<string, string>) {
  const c = googleOAuthConfig();
  const res = await fetch(c.tokenUrl, {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: c.clientId!, client_secret: c.clientSecret!, ...body }), signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; id_token?: string; error?: string };
  if (!res.ok || !data.access_token) throw Object.assign(new Error(data.error ?? `token request failed (${res.status})`), { code: data.error });
  return data;
}

/** The email inside Google's ID token. It came straight from Google over TLS, so we only decode it. */
const emailFromIdToken = (idToken?: string) => {
  try { return idToken ? (JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString()).email as string) : null; } catch { return null; }
};

/** Finishes the consent flow: swaps the one-time code for a refresh token and stores it encrypted. */
export async function connectCalendar(userId: string, code: string, redirectUri: string) {
  const t = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri });
  if (!t.refresh_token) throw new Error("Google didn't return offline access");
  const email = emailFromIdToken(t.id_token);
  await prisma.calendarLink.upsert({
    where: { userId }, update: { refreshToken: seal(t.refresh_token), email, connectedAt: new Date(), syncError: null, lastSyncAt: null },
    create: { userId, refreshToken: seal(t.refresh_token), email },
  });
}

type GEvent = {
  id: string; status?: string; summary?: string; location?: string; hangoutLink?: string;
  start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string };
  attendees?: { self?: boolean; responseStatus?: string; organizer?: boolean }[]; organizer?: { self?: boolean };
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
};

/** Only meetings the person is actually going to: their own events, and invitations they accepted. */
export function attending(e: GEvent) {
  if (e.status === "cancelled") return false;
  const me = e.attendees?.find(a => a.self);
  if (!me) return true; // their own event with no guest list
  return me.responseStatus === "accepted" || !!me.organizer || !!e.organizer?.self;
}

/** Pulls the next 7 days of events into Kizayu. Returns how many meetings are now stored. */
export async function syncCalendar(userId: string, now = new Date()) {
  const link = await prisma.calendarLink.findUnique({ where: { userId } });
  if (!link) return 0;
  let access: string;
  try { access = (await tokenRequest({ refresh_token: open(link.refreshToken), grant_type: "refresh_token" })).access_token!; }
  catch (e) {
    const code = (e as { code?: string }).code;
    await prisma.calendarLink.update({ where: { userId }, data: { lastSyncAt: now, syncError: code === "invalid_grant" ? "reconnect" : "unavailable" } });
    throw e;
  }
  const c = googleOAuthConfig();
  const from = new Date(now.getTime() - 3600e3), to = new Date(now.getTime() + SYNC_DAYS * 86400e3);
  const q = new URLSearchParams({ timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: "true", orderBy: "startTime", maxResults: "100" });
  const res = await fetch(`${c.apiBase}/calendar/v3/calendars/primary/events?${q}`, { headers: { authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) {
    await prisma.calendarLink.update({ where: { userId }, data: { lastSyncAt: now, syncError: "unavailable" } });
    throw new Error(`calendar list failed (${res.status})`);
  }
  const items = ((await res.json()) as { items?: GEvent[] }).items ?? [];
  const keep = items.filter(e => attending(e) && (e.start?.dateTime || e.start?.date));
  const existing = new Map((await prisma.meeting.findMany({ where: { userId } })).map(m => [m.googleId, m]));

  for (const e of keep) {
    const allDay = !e.start!.dateTime;
    const startsAt = new Date(e.start!.dateTime ?? `${e.start!.date}T00:00:00Z`);
    const endsAt = e.end?.dateTime ? new Date(e.end.dateTime) : null;
    const link = e.hangoutLink ?? e.conferenceData?.entryPoints?.find(p => p.entryPointType === "video")?.uri ?? null;
    const data = { title: (e.summary ?? "Untitled event").slice(0, 200), startsAt, endsAt, allDay, location: e.location?.slice(0, 300) ?? null, link };
    const old = existing.get(e.id);
    if (!old) await prisma.meeting.create({ data: { userId, googleId: e.id, ...data } });
    else {
      // A moved meeting gets fresh reminders.
      const moved = old.startsAt.getTime() !== startsAt.getTime();
      await prisma.meeting.update({ where: { id: old.id }, data: { ...data, ...(moved ? { notifiedAt: null, callState: null } : {}) } });
    }
  }
  // Declined, cancelled or deleted meetings in the window disappear (their call history stays).
  const keptIds = new Set(keep.map(e => e.id));
  const gone = [...existing.values()].filter(m => !keptIds.has(m.googleId) && m.startsAt >= from && m.startsAt <= to).map(m => m.id);
  if (gone.length) await prisma.meeting.deleteMany({ where: { id: { in: gone } } });
  await prisma.meeting.deleteMany({ where: { userId, startsAt: { lt: new Date(now.getTime() - 2 * 86400e3) } } });
  await prisma.calendarLink.update({ where: { userId }, data: { lastSyncAt: now, syncError: null } });
  return keep.length;
}

/** Best effort: tell Google to forget the token when the user disconnects. */
export async function revokeCalendar(userId: string) {
  const link = await prisma.calendarLink.findUnique({ where: { userId } });
  if (!link) return;
  try {
    const c = googleOAuthConfig();
    await fetch(`${c.tokenUrl.replace(/\/token$/, "")}/revoke`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: open(link.refreshToken) }), signal: AbortSignal.timeout(10_000) });
  } catch { /* the token is deleted on our side either way */ }
  await prisma.calendarLink.delete({ where: { userId } });
  await prisma.meeting.deleteMany({ where: { userId } });
}
