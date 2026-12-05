import { useMemo, useState } from "react";
import { parseClock } from "../../reminders";
import { Modal, Pressable, ScrollView, View, StyleSheet } from "react-native";
import { Text } from "../../components/Text";
import { showAlert } from "../../alert";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post } from "../../api";
import { router } from "expo-router";
import { useAuth } from "../../auth";
import { useUi } from "../../uiPrefs";
import { useNotifications } from "../../hooks";
import { Logo } from "../../components/Logo";
import { APP_NAME } from "../../config";
import { HabitsCard } from "../../components/Habits";
import { Avatar, Button, Card, Empty, ErrorView, Field, IconButton, IconName, IconTile, Loading, Pill, Screen, fmtWhen } from "../../components/ui";
import { colors, gradients, radius, shadow } from "../../theme";
import { haptic } from "../../haptics";
import { LinearGradient } from "expo-linear-gradient";
import type { Appointment, Fridge, Task } from "../../types";
import { Backdrop } from "../../components/Sheets";
import { t } from "../../ui";

const TASK_ICONS: Record<string, { name: IconName; color: string; bg: string }> = {
  pill: { name: "medkit", color: "#4F7DF3", bg: "#E5ECFF" },
  apple: { name: "nutrition", color: "#E5484D", bg: "#FDE8E8" },
  water: { name: "water", color: "#1E9BF0", bg: "#E1F2FD" },
  walk: { name: "walk", color: "#2F9E6B", bg: "#E1F5EA" },
  check: { name: "checkmark-circle", color: colors.primary, bg: colors.primarySoft },
};

function TaskRow({ task, onDone, busy, last }: { task: Task; onDone: () => void; busy: boolean; last: boolean }) {
  const pill = task.targetCount > 1 ? `${task.doneCount}/${task.targetCount}` : task.dueTime;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.hairline }}>
      <Pressable onPress={task.done ? undefined : onDone} disabled={busy || task.done} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: task.done, busy }} accessibilityLabel={task.done ? `${task.title}, done` : `Mark ${task.title} done`}
        style={{ width: 28, height: 28, borderRadius: 14, borderWidth: task.done ? 0 : 2, borderColor: colors.faint, backgroundColor: task.done ? colors.primary : "transparent", alignItems: "center", justifyContent: "center", opacity: busy ? 0.4 : 1 }}>
        {task.done ? <Ionicons name="checkmark" size={18} color="#fff" /> : busy ? <Ionicons name="ellipsis-horizontal" size={14} color={colors.primary} /> : null}
      </Pressable>
      <Text style={{ flex: 1, fontSize: 16, fontWeight: "600", color: task.done ? colors.muted : colors.text, textDecorationLine: task.done ? "line-through" : "none" }} numberOfLines={2}>{task.title}</Text>
      {!!pill && <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.primarySoft }}><Text style={{ color: colors.primary, fontSize: 12, fontWeight: "700" }}>{pill}</Text></View>}
    </View>
  );
}


function AddTaskModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [icon, setIcon] = useState("check");
  const [time, setTime] = useState("");
  const [count, setCount] = useState("1");
  const add = useMutation({
    mutationFn: () => post("/tasks", {
      title: title.trim(), icon, dueTime: time.trim() || undefined,
      subtitle: time.trim() || (Number(count) > 1 ? `Today • ${count} times` : "Daily • 1 time"),
      targetCount: Math.max(1, parseInt(count, 10) || 1),
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tasks"] }); setTitle(""); setTime(""); setCount("1"); onClose(); },
    onError: e => showAlert("Couldn't add task", e instanceof Error ? e.message : "Try again"),
  });
  return (
    <Backdrop visible={visible} onClose={onClose}>
          <Text style={{ fontSize: 20, fontWeight: "800", marginBottom: 14 }}>New task</Text>
          <Field label="What do you need to do?" value={title} onChangeText={setTitle} autoCapitalize="sentences" placeholder="Take vitamins" />
          <View style={{ flexDirection: "row", gap: 12 }}>
            <View style={{ flex: 1 }}><Field label="Time (optional)" value={time} onChangeText={setTime} placeholder="8:00 PM" hint={time ? (parseClock(time) ? "We'll remind you daily at this time" : "Use a time like 8:00 PM to get a reminder") : undefined} /></View>
            <View style={{ width: 110 }}><Field label="Times a day" value={count} onChangeText={setCount} keyboardType="number-pad" /></View>
          </View>
          <View style={{ flexDirection: "row", gap: 10, marginBottom: 16 }}>
            {Object.entries(TASK_ICONS).map(([k, v]) => (
              <Pressable key={k} onPress={() => setIcon(k)} accessibilityLabel={`Icon ${k}`}
                style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: v.bg, alignItems: "center", justifyContent: "center", borderWidth: icon === k ? 2 : 0, borderColor: colors.primary }}>
                <Ionicons name={v.name} size={22} color={v.color} />
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button title="Cancel" variant="soft" onPress={onClose} style={{ flex: 1 }} />
            <Button title="Add task" onPress={() => add.mutate()} loading={add.isPending} disabled={!title.trim()} style={{ flex: 1 }} />
          </View>
    </Backdrop>
  );
}

function AddAppointmentModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); d.setHours(0, 0, 0, 0); return d; }), []);
  const [kind, setKind] = useState<"doctor" | "call" | "other">("doctor");
  const [title, setTitle] = useState("");
  const [day, setDay] = useState(0);
  const [time, setTime] = useState("10:00");
  const [pm, setPm] = useState(false);
  const m = time.match(/^(\d{1,2}):(\d{2})$/);
  const valid = !!m && +m[1] >= 1 && +m[1] <= 12 && +m[2] < 60;
  const add = useMutation({
    mutationFn: () => {
      const d = new Date(days[day]);
      d.setHours((+m![1] % 12) + (pm ? 12 : 0), +m![2], 0, 0);
      const fallback = kind === "doctor" ? "Doctor appointment" : kind === "call" ? "Family call" : "Reminder";
      return post("/appointments", { title: title.trim() || fallback, kind, startsAt: d.toISOString() });
    },
    onSuccess: () => { haptic.success(); qc.invalidateQueries({ queryKey: ["appointments"] }); setTitle(""); onClose(); },
    onError: e => showAlert("Couldn't save", e instanceof Error ? e.message : "Try again"),
  });
  return (
    <Backdrop visible={visible} onClose={onClose}>
          <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: colors.border, alignSelf: "center", marginBottom: 14 }} />
          <Text style={{ fontSize: 22, fontWeight: "800", marginBottom: 14 }}>New appointment</Text>
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
            <Pill label="Doctor" icon="medical" active={kind === "doctor"} onPress={() => setKind("doctor")} />
            <Pill label="Call" icon="call" active={kind === "call"} onPress={() => setKind("call")} />
            <Pill label="Other" icon="calendar" active={kind === "other"} onPress={() => setKind("other")} />
          </View>
          <Field label="Title (optional)" value={title} onChangeText={setTitle} autoCapitalize="sentences"
            placeholder={kind === "doctor" ? "Check-up with your doctor" : kind === "call" ? "Sunday family call" : "Pick up medicines"} />
          <Text style={{ fontWeight: "600", fontSize: 13, marginBottom: 8 }}>Day</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 16 }}>
            {days.map((d, i) => (
              <Pill key={i} label={i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })} active={day === i} onPress={() => setDay(i)} />
            ))}
          </ScrollView>
          <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-end" }}>
            <View style={{ flex: 1 }}><Field label="Time" value={time} onChangeText={setTime} keyboardType="numbers-and-punctuation" placeholder="10:30" /></View>
            <View style={{ flexDirection: "row", gap: 6, marginBottom: 16 }}>
              <Pill label="AM" active={!pm} onPress={() => setPm(false)} />
              <Pill label="PM" active={pm} onPress={() => setPm(true)} />
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
            <Button title="Cancel" variant="soft" onPress={onClose} style={{ flex: 1 }} />
            <Button title="Save" onPress={() => add.mutate()} loading={add.isPending} disabled={!valid} style={{ flex: 1 }} />
          </View>
    </Backdrop>
  );
}

const greeting = () => { const hr = new Date().getHours(); return t(hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening"); };

export default function MyDay() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { prefs } = useUi();
  const n = useNotifications();
  const [adding, setAdding] = useState(false);
  const [addingAppt, setAddingAppt] = useState(false);

  const tasks = useQuery({ queryKey: ["tasks"], queryFn: () => get<{ items: Task[]; remaining: number }>("/tasks") });
  const appts = useQuery({ queryKey: ["appointments"], queryFn: () => get<Appointment[]>("/appointments") });
  const fridge = useQuery({ queryKey: ["fridge"], queryFn: () => get<Fridge>("/fridge") });
  const fridgeSoon = (fridge.data?.items ?? []).filter(i => i.daysLeft <= 1).slice(0, 3);
  const today = useQuery({ queryKey: ["home-today"], queryFn: () => get<{ items: { kind: string; id: string; title: string; at: string | null; done: boolean }[] }>("/home/today"), enabled: prefs.role === "student" });
  const done = useMutation({
    mutationFn: (id: string) => post(`/tasks/${id}/done`),
    onSuccess: () => { haptic.success(); qc.invalidateQueries({ queryKey: ["tasks"] }); qc.invalidateQueries({ queryKey: ["pulse"] }); },
    onError: e => showAlert("Couldn't update task", e instanceof Error ? e.message : "Try again"),
  });

  const upcoming = (appts.data ?? []).slice(0, 2);
  const total = tasks.data?.items.length ?? 0;
  const finished = total - (tasks.data?.remaining ?? 0);
  const pct = total ? finished / total : 0;
  const nextClass = (today.data?.items ?? []).find(i => i.kind === "class" && !i.done);
  const card = { padding: 14, marginBottom: 12 };

  return (
    <Screen tab>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 10 }}>
          <Logo size={38} />
          <Text style={{ flex: 1, fontSize: 24, fontWeight: "800", letterSpacing: -0.4 }}>{APP_NAME}</Text>
          <IconButton icon="search" label={t("Search")} onPress={() => router.push("/search")} />
          <IconButton icon="notifications-outline" label={n.data?.unread ? `${t("Notifications")}, ${n.data.unread}` : t("Notifications")} badge={n.data?.unread} onPress={() => router.push("/notifications")} />
          <Pressable onPress={() => router.navigate("/profile")} accessibilityLabel={t("Your profile")}><Avatar uri={user?.avatarUrl} name={user?.name} size={42} /></Pressable>
        </View>
        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginTop: 14, marginBottom: 16, gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 28, fontWeight: "800", letterSpacing: -0.6, lineHeight: 34 }}>{greeting()},{"\n"}{user?.name.split(" ")[0]}!</Text>
            <Text style={{ color: colors.muted, marginTop: 6 }}>{t("Let's make today count")} ✨</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.primarySoft }}>
            <Ionicons name="calendar-outline" size={18} color={colors.primary} />
            <Text style={{ fontWeight: "700", fontSize: 13 }}>{new Date().toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}</Text>
          </View>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, marginBottom: 12, borderRadius: radius.lg, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.hairline }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name={total && finished === total ? "trophy" : "flag"} size={28} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 18, fontWeight: "800" }}>{total === 0 ? "Plan your day" : finished === total ? "All done. Well done!" : finished > 0 ? "You're on track!" : "Let's get started"}</Text>
            <Text style={{ color: colors.muted, marginTop: 2 }}>{total === 0 ? "Add your first task" : `${finished} of ${total} tasks completed`}</Text>
            {total > 0 && <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.card, marginTop: 10, overflow: "hidden" }}>
              <View style={{ width: `${pct * 100}%`, height: 6, borderRadius: 3, backgroundColor: colors.primary }} />
            </View>}
          </View>
        </View>

        <Card style={card}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 6 }}>
            <Ionicons name="checkmark-circle" size={24} color={colors.primary} />
            <Text style={{ flex: 1, fontSize: 18, fontWeight: "800" }}>{t("Today's Tasks")}</Text>
            {!!total && <Text style={{ color: colors.muted, fontWeight: "600" }}>{tasks.data!.remaining} left</Text>}
          </View>
          {tasks.isLoading ? <Loading rows={2} /> : tasks.error ? <ErrorView error={tasks.error} onRetry={() => tasks.refetch()} /> :
            total === 0 ? <Empty compact icon="checkbox-outline" title="No tasks yet" text="Add medicines, water, a walk or anything you want to remember." /> :
            tasks.data!.items.map((tk, i, arr) => <TaskRow key={tk.id} task={tk} last={i === arr.length - 1} onDone={() => done.mutate(tk.id)} busy={done.isPending && done.variables === tk.id} />)}
          <Pressable onPress={() => { haptic.tap(); setAdding(true); }} accessibilityRole="button" accessibilityLabel="Add task"
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 10, paddingVertical: 14, borderRadius: radius.lg, backgroundColor: colors.primarySoft, opacity: pressed ? 0.7 : 1 })}>
            <Ionicons name="add" size={22} color={colors.primary} />
            <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 16 }}>Add Task</Text>
          </Pressable>
        </Card>

        <HabitsCard />

        {fridgeSoon.length > 0 && (
          <Card style={{ ...card, backgroundColor: "#FDE9E7", flexDirection: "row", alignItems: "center", gap: 12, padding: 12 }} onPress={() => router.push("/fridge")}>
            <Text style={{ fontSize: 26 }}>{fridgeSoon[0].emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "800", fontSize: 15 }}>{fridgeSoon.some(i => i.daysLeft <= 0) ? t("Eat these today") : t("Use these tomorrow")}</Text>
              <Text style={{ color: colors.muted, fontSize: 13, marginTop: 1 }} numberOfLines={1}>{fridgeSoon.map(i => i.name).join(", ")}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Card>
        )}

        <View style={{ marginBottom: 12 }}>
          <Text style={{ fontSize: 18, fontWeight: "800", marginBottom: 10 }}>{t("Tools for you")}</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {([
              ...(prefs.role === "student" ? [{ label: "Study Buddy", icon: "school" as IconName, tint: "#6C4DE6", bg: "#EEE9FF", href: "/buddy" }] : [{ label: "Ask Buddy", icon: "sparkles" as IconName, tint: "#6C4DE6", bg: "#EEE9FF", href: "/buddy" }]),
              { label: "Mind games", icon: "extension-puzzle" as IconName, tint: "#E0881A", bg: "#FFF1DC", href: "/brain" },
              { label: "Fridge", icon: "nutrition" as IconName, tint: "#D9534F", bg: "#FDE9E7", href: "/fridge" },
              { label: "Money", icon: "wallet" as IconName, tint: "#18B26B", bg: "#E4F6EC", href: "/expenses" },
            ]).map(x => (
              <Pressable key={x.label} onPress={() => { haptic.tap(); router.push(x.href as never); }} accessibilityRole="button" accessibilityLabel={t(x.label)}
                style={({ pressed }) => ({ flex: 1, alignItems: "center", paddingVertical: 16, borderRadius: radius.xl, backgroundColor: x.bg, opacity: pressed ? 0.7 : 1 })}>
                <Ionicons name={x.icon} size={28} color={x.tint} />
                <Text style={{ fontWeight: "700", fontSize: 13, marginTop: 6 }}>{t(x.label)}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {prefs.role === "student" && (
          <Card style={{ ...card, backgroundColor: "#F1EDFF" }} onPress={() => router.push("/study")}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 }}>
              <Ionicons name="school" size={24} color="#6C4DE6" />
              <Text style={{ fontSize: 18, fontWeight: "800" }}>Study Plan</Text>
              <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: "#E0D8FF" }}><Text style={{ color: "#6C4DE6", fontSize: 11, fontWeight: "700" }}>For Students</Text></View>
              <View style={{ flex: 1 }} />
              <Text style={{ color: colors.primary, fontWeight: "700" }}>See details →</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: "700" }} numberOfLines={2}>{nextClass ? `Today: ${nextClass.title}` : "No class planned for today"}</Text>
                <Text style={{ color: colors.muted, marginTop: 3 }}>{nextClass?.at ? new Date(nextClass.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "Add your timetable to see it here"}</Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: "#E0D8FF" }}>
                <Ionicons name="play" size={16} color="#6C4DE6" /><Text style={{ color: "#6C4DE6", fontWeight: "800" }}>Start</Text>
              </View>
            </View>
          </Card>
        )}

        <Card style={card}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 }}>
            <Ionicons name="calendar" size={22} color={colors.primary} />
            <Text style={{ flex: 1, fontSize: 18, fontWeight: "800" }}>Upcoming</Text>
            <Pressable onPress={() => setAddingAppt(true)} hitSlop={8} accessibilityRole="button"><Text style={{ color: colors.primary, fontWeight: "700" }}>Add +</Text></Pressable>
          </View>
          {appts.isLoading ? <Loading rows={1} /> : upcoming.length === 0 ? (
            <Empty compact icon="calendar-outline" title="Nothing scheduled" text="Add a doctor visit or a family call so everyone stays in the loop." />
          ) : (
            <View style={{ flexDirection: "row", gap: 12 }}>
              {upcoming.map(a => (
                <View key={a.id} style={{ flex: 1, gap: 8 }}>
                  <IconTile icon={a.kind === "call" ? "call" : a.kind === "doctor" ? "medical" : "calendar"} gradient={a.kind === "call" ? gradients.success : a.kind === "doctor" ? gradients.primary : gradients.sunrise} size={40} />
                  <Text style={{ fontWeight: "700" }} numberOfLines={2}>{a.title}</Text>
                  <Text style={{ color: colors.muted, fontSize: 13 }}>{fmtWhen(a.startsAt)}</Text>
                </View>
              ))}
              {upcoming.length === 1 && <View style={{ flex: 1 }} />}
            </View>
          )}
        </Card>
      </ScrollView>
      <AddTaskModal visible={adding} onClose={() => setAdding(false)} />
      <AddAppointmentModal visible={addingAppt} onClose={() => setAddingAppt(false)} />
    </Screen>
  );
}
