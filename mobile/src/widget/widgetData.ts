import * as SecureStore from "expo-secure-store";
import { API_URL } from "../config";
import type { WidgetData } from "./TodayWidget";

// Fetches what the widget shows. Runs outside the app's screens (Android can wake it on its own), so it reads the
// sign-in token straight from the phone's secure storage and calls the API directly, with a short time limit.
const TOKEN_KEY = "kizayu.token";

async function getJson<T>(path: string, token: string): Promise<T> {
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), 12_000);
  try {
    const r = await fetch(API_URL + path, { headers: { authorization: `Bearer ${token}` }, signal: ctl.signal });
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as T;
  } finally { clearTimeout(tm); }
}

const clock = (iso: string) => {
  const d = new Date(iso), h = d.getHours(), m = d.getMinutes();
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

export async function loadWidgetData(): Promise<WidgetData> {
  let token: string | null = null;
  try { token = await SecureStore.getItemAsync(TOKEN_KEY); } catch { /* not signed in */ }
  if (!token) return { signedIn: false, items: [], more: 0, streak: 0, weekSpend: null };
  try {
    const [today, week] = await Promise.all([
      getJson<{ items: { title: string; at: string | null; urgent?: boolean; done: boolean; href: string }[]; more: number; counts: { brainStreak: number } }>("/home/today", token),
      getJson<{ total: number }>("/expenses/summary?period=week", token).catch(() => null),
    ]);
    const open = today.items.filter(i => !i.done);
    return {
      signedIn: true, streak: today.counts.brainStreak, more: Math.max(0, open.length - 3) + today.more,
      items: open.slice(0, 3).map(i => ({ time: i.at ? clock(i.at) : i.urgent ? "Now" : "Today", title: i.title, urgent: !!i.urgent, href: i.href })),
      weekSpend: week && week.total > 0 ? `₹${Math.round(week.total).toLocaleString("en-IN")}` : null,
    };
  } catch {
    return { signedIn: true, items: [], more: 0, streak: 0, weekSpend: null, error: true };
  }
}
