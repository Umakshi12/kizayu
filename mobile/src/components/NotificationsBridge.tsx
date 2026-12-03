import { useEffect } from "react";
import { Platform } from "react-native";
import { router } from "expo-router";
import * as Notifications from "expo-notifications";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { setBeforeSignOut, useAuth } from "../auth";
import { closeSocket, getSocket } from "../realtime";
import { registerForPush, routeFor, unregisterPush } from "../push";
import { get, put } from "../api";
import { parseClock, syncReminders, type Reminder } from "../reminders";
import { handleQuickReply, hideQuickAdd, restoreQuickAdd } from "../expenseQuick";
import { refreshWidget } from "../widget/register";
import type { Habit, HealthOverview, OkState, Task, TimetableSlot } from "../types";

/** Wires push + realtime for the signed-in user: registers the device, handles taps, refreshes data live. */
export function NotificationsBridge() {
  const { user } = useAuth();
  const qc = useQueryClient();

  useEffect(() => {
    if (!user) { closeSocket(); return; }
    setBeforeSignOut(async () => { await unregisterPush(); await syncReminders([]); await hideQuickAdd(); closeSocket(); });

    // Tell the server this phone's timezone, so "today", reminders and evening nudges use the right day.
    void put("/prefs/timezone", { offsetMin: new Date().getTimezoneOffset() }).catch(() => undefined);
    void registerForPush().then(r => { if (!r.ok) console.log("[push]", r.reason); });

    const socket = getSocket();
    const refresh = () => { qc.invalidateQueries({ queryKey: ["notifications"] }); qc.invalidateQueries({ queryKey: ["sos-active"] }); };
    const onClip = () => qc.invalidateQueries({ queryKey: ["sos-active"] });
    socket?.on("notification", refresh);
    socket?.on("sosClip", onClip);
    socket?.on("doctorMessage", () => {
      qc.invalidateQueries({ queryKey: ["doctor-messages"] });
      qc.invalidateQueries({ queryKey: ["doctor-threads"] });
    });

    let sub: Notifications.EventSubscription | undefined;
    if (Platform.OS !== "web") {
      sub = Notifications.addNotificationResponseReceivedListener(resp => {
        void handleQuickReply(resp).then(handled => {
          if (handled) return; // an expense typed into the notification bar: saved without opening a screen
          const to = routeFor(resp.notification.request.content.data as Record<string, unknown>);
          if (to) router.push(to as never);
        });
      });
      // A reply typed while the app was closed is handed over when it next opens.
      void Notifications.getLastNotificationResponseAsync().then(r => { if (r) void handleQuickReply(r); }).catch(() => undefined);
      void restoreQuickAdd();
      void refreshWidget();
    }
    return () => {
      socket?.off("notification", refresh);
      socket?.off("sosClip", onClip);
      socket?.off("doctorMessage");
      sub?.remove();
    };
  }, [user?.id, qc]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}

/** Schedules a daily phone reminder for every medicine with a reminder time and every task with a time. */
export function RemindersBridge() {
  const { user } = useAuth();
  const health = useQuery({ queryKey: ["health", user?.id], enabled: !!user, queryFn: () => get<HealthOverview>(`/health/${user!.id}`) });
  const tasks = useQuery({ queryKey: ["tasks"], enabled: !!user, queryFn: () => get<{ items: Task[]; remaining: number }>("/tasks") });
  const habits = useQuery({ queryKey: ["habits"], enabled: !!user, queryFn: () => get<Habit[]>("/habits") });
  const slots = useQuery({ queryKey: ["timetable"], enabled: !!user, queryFn: () => get<TimetableSlot[]>("/study/timetable") });
  const ok = useQuery({ queryKey: ["ok"], enabled: !!user, queryFn: () => get<OkState>("/ok") });

  const list: Reminder[] = [];
  for (const m of health.data?.medications ?? []) {
    const t = parseClock(m.remindAt);
    if (t) list.push({ id: `med-${m.id}`, title: `Time for ${m.name}`, body: m.schedule, ...t });
  }
  for (const k of tasks.data?.items ?? []) {
    const t = parseClock(k.dueTime);
    if (t) list.push({ id: `task-${k.id}`, title: k.title, body: "From your Kizayu day plan", ...t });
  }
  for (const h of habits.data ?? []) {
    const t = parseClock(h.remindAt);
    if (!t) continue;
    if (!h.days || h.days === "0123456") list.push({ id: `habit-${h.id}`, title: h.title, body: "Your daily habit", ...t });
    else for (const wd of h.days) list.push({ id: `habit-${h.id}-${wd}`, title: h.title, body: "Your habit for today", weekday: Number(wd), ...t });
  }
  // Timetable: a heads-up 10 minutes before each study slot (weekly slots repeat, one-off slots fire once).
  for (const s of slots.data ?? []) {
    const start = Math.max(0, s.startMin - 10);
    list.push({ id: `slot-${s.id}`, title: s.title, body: "Study time starts in 10 minutes", hour: Math.floor(start / 60), minute: start % 60, ...(s.date ? { date: s.date } : { weekday: s.weekday ?? 0 }) });
  }
  const okAt = parseClock(ok.data?.time);
  if (okAt) list.push({ id: "ok-daily", title: "Time for your check-in", body: "Tap I'm OK so your family knows you're fine", ...okAt });
  const signature = JSON.stringify(list.map(r => [r.id, r.title, r.hour, r.minute, r.weekday, r.date]));

  useEffect(() => {
    if (!user) { void syncReminders([]); return; }
    if (health.isSuccess && tasks.isSuccess && habits.isSuccess && !slots.isLoading) void syncReminders(list);
  }, [user?.id, signature, health.isSuccess, tasks.isSuccess, habits.isSuccess, slots.isLoading]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
