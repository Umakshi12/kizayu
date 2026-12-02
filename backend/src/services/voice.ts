import crypto from "crypto";
import { DEV_CODES, voiceConfig } from "../config";

// One-way reminder calls through Twilio Voice. The script is spoken by a text-to-speech voice; nobody listens or replies.

export const voiceConfigured = () => { const c = voiceConfig(); return !!(c.sid && c.token && c.from); };
/** In development without Twilio, calls are only logged, so the whole flow can still be tried. */
export const callsAvailable = () => voiceConfigured() || DEV_CODES;

const xml = (t: string) => t.replace(/[<>&'"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);
const say = (t: string) => `<Say voice="Polly.Aditi" language="en-IN">${xml(t)}</Say>`;

/** The reminder script, said twice so it isn't missed in the first second of the call. */
export function reminderTwiml(name: string, title: string, time: string) {
  const line = `Hello ${name}. This is your Kizayu reminder. ${title} starts at ${time}, in about five minutes.`;
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${say(line)}<Pause length="1"/>${say(`Once again, ${title} at ${time}. Good luck!`)}</Response>`;
}

export function codeTwiml(code: string) {
  const spaced = code.split("").join(", ");
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${say(`Your Kizayu verification code is ${spaced}.`)}<Pause length="1"/>${say(`Again, your code is ${spaced}.`)}</Response>`;
}

/** Starts a call and returns Twilio's call ID (or a fake one in development). */
export async function placeCall(to: string, twiml: string, statusUrl: string): Promise<{ sid: string; simulated: boolean }> {
  if (!voiceConfigured()) {
    if (!DEV_CODES) throw new Error("Reminder calls aren't set up");
    console.log(`[call:dev] to=${to}\n${twiml}`);
    return { sid: `SIM${crypto.randomUUID().replace(/-/g, "")}`, simulated: true };
  }
  const c = voiceConfig();
  const body = new URLSearchParams({ To: to, From: c.from!, Twiml: twiml, StatusCallback: statusUrl, StatusCallbackMethod: "POST", Timeout: "30" });
  for (const ev of ["initiated", "ringing", "answered", "completed"]) body.append("StatusCallbackEvent", ev);
  const res = await fetch(`${c.apiBase}/2010-04-01/Accounts/${c.sid}/Calls.json`, {
    method: "POST", body, signal: AbortSignal.timeout(15_000),
    headers: { authorization: "Basic " + Buffer.from(`${c.sid}:${c.token}`).toString("base64"), "content-type": "application/x-www-form-urlencoded" },
  });
  const data = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
  if (!res.ok || !data.sid) throw new Error(`call failed (${res.status}) ${data.message ?? ""}`.trim());
  return { sid: data.sid, simulated: false };
}

/** Checks that a status update really came from Twilio (X-Twilio-Signature). */
export function validTwilioSignature(url: string, params: Record<string, string>, signature: string | undefined) {
  const { token } = voiceConfig();
  if (!token || !signature) return false;
  const data = url + Object.keys(params).sort().map(k => k + params[k]).join("");
  const expected = crypto.createHmac("sha1", token).update(data).digest("base64");
  const a = Buffer.from(expected), b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** What the call log shows the user. A short completed call means they picked up and cut it. */
export function outcomeOf(status: string, durationSec: number | null): string | null {
  switch (status) {
    case "completed": return (durationSec ?? 0) < 8 ? "hung_up_early" : "answered";
    case "busy": return "declined";
    case "no-answer": return "missed";
    case "failed": case "canceled": return "failed";
    default: return null;
  }
}

export const E164 = /^\+[1-9]\d{7,14}$/;
