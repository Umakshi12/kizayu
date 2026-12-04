import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { del, get, patch, post } from "../api";
import { showAlert, showError } from "../alert";
import { haptic } from "../haptics";
import { parseClock, toHHMM } from "../reminders";
import { t } from "../ui";
import { colors, radius } from "../theme";
import type { Habit } from "../types";
import { Backdrop } from "./Sheets";
import { Ring } from "./Ring";
import { Text } from "./Text";
import { Button, Card, Empty, Field, IconName, IconTile, Loading, SectionHeader } from "./ui";

type Freq = "daily" | "weekly" | "custom";
const ALL = [0, 1, 2, 3, 4, 5, 6];
const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** "Daily", "Mon", or "Mon, Wed, Fri" */
export const daysLabel = (days: string) => days.length === 7 ? "Daily" : [...days].map(Number).sort((a, b) => (a || 7) - (b || 7)).map(d => DAY_NAMES[d]).join(", ");

export const HABIT_ICONS: IconName[] = ["star", "water", "walk", "book", "bed", "fitness", "heart", "leaf", "nutrition", "medkit", "sunny", "musical-notes"];
const SUGGESTIONS: { title: string; icon: IconName; target?: number; color: string }[] = [
  { title: "Drink water", icon: "water", target: 6, color: "#2D9CDB" }, { title: "Walk", icon: "walk", color: "#18B26B" }, { title: "Read", icon: "book", color: "#2D6BFF" },
  { title: "Sleep early", icon: "bed", color: "#6C63FF" }, { title: "Exercise", icon: "fitness", color: "#0088B8" }, { title: "Take medicine", icon: "medkit", color: "#E0559A" },
];

function HabitSheet({ habit, visible, onClose }: { habit: Habit | null; visible: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [icon, setIcon] = useState<IconName>("star");
  const [target, setTarget] = useState(1);
  const [remind, setRemind] = useState("");
  const [freq, setFreq] = useState<Freq>("daily");
  const [days, setDays] = useState<number[]>(ALL);
  useEffect(() => {
    if (!visible) return;
    setTitle(habit?.title ?? ""); setIcon((habit?.icon as IconName) ?? "star"); setTarget(habit?.target ?? 1); setRemind(habit?.remindAt ?? "");
    const d = habit ? [...(habit.days ?? "0123456")].map(Number) : ALL;
    setDays(d); setFreq(d.length === 7 ? "daily" : d.length === 1 ? "weekly" : "custom");
  }, [visible, habit]);
  const pickFreq = (f: Freq) => {
    haptic.select(); setFreq(f);
    if (f === "daily") setDays(ALL);
    else if (f === "weekly") setDays([days.length === 7 ? new Date().getDay() : days[0]]);
    else if (days.length === 7) setDays([1, 2, 3, 4, 5]);
  };
  const toggleDay = (d: number) => {
    haptic.select();
    if (freq === "weekly") setDays([d]);
    else setDays(days.includes(d) ? (days.length > 1 ? days.filter(x => x !== d) : days) : [...days, d]);
  };

  const clock = remind.trim() ? parseClock(remind) : null;
  const badTime = !!remind.trim() && !clock;
  const done = () => { qc.invalidateQueries({ queryKey: ["habits"] }); onClose(); };
  const save = useMutation({
    mutationFn: () => {
      const body = { title: title.trim(), icon, target, remindAt: clock ? toHHMM(clock) : null, days: [...days].sort().join("") };
      return habit ? patch(`/habits/${habit.id}`, body) : post("/habits", { ...body, remindAt: body.remindAt ?? undefined });
    },
    onSuccess: () => { haptic.success(); done(); }, onError: e => showError("Couldn't save habit", e),
  });
  const drop = useMutation({ mutationFn: () => del(`/habits/${habit!.id}`), onSuccess: done, onError: e => showError("Couldn't delete", e) });
  const confirmDelete = () => showAlert(`Delete "${habit!.title}"?`, "Its streak and history will be removed.", [
    { text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => drop.mutate() },
  ]);

  return (
    <Backdrop visible={visible} onClose={onClose}>
      <Text style={{ fontSize: 22, fontWeight: "800", marginBottom: 12 }}>{habit ? "Edit habit" : t("Add a Habit")}</Text>
      {!habit && (
        <>
        <Text style={{ color: colors.muted, marginBottom: 12 }}>{t("Choose from popular habits or create your own")}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
          {SUGGESTIONS.map(s => {
            const on = title === s.title;
            return (
              <Pressable key={s.title} onPress={() => { haptic.select(); setTitle(s.title); setIcon(s.icon); setTarget(s.target ?? 1); }} accessibilityRole="button" accessibilityState={{ selected: on }}
                style={{ width: "31%", alignItems: "center", gap: 8, paddingVertical: 14, borderRadius: radius.lg, backgroundColor: on ? colors.primarySoft : colors.card, borderWidth: 2, borderColor: on ? colors.primary : colors.border }}>
                <Ionicons name={s.icon} size={28} color={s.color} />
                <Text style={{ fontWeight: "700", fontSize: 12, textAlign: "center" }} numberOfLines={1}>{s.title}</Text>
              </Pressable>
            );
          })}
        </View>
        </>
      )}
      <Field label={t("Or add custom habit")} icon="pencil" value={title} onChangeText={setTitle} placeholder="Evening walk" maxLength={60} autoCapitalize="sentences" />
      <Text style={{ fontWeight: "700", marginBottom: 8 }}>{t("How often")}</Text>
      <View style={{ flexDirection: "row", gap: 10, marginBottom: 12 }}>
        {(["daily", "weekly", "custom"] as Freq[]).map(f => (
          <Pressable key={f} onPress={() => pickFreq(f)} accessibilityRole="tab" accessibilityState={{ selected: freq === f }}
            style={{ flex: 1, paddingVertical: 12, alignItems: "center", borderRadius: radius.pill, backgroundColor: freq === f ? colors.primary : colors.card, borderWidth: freq === f ? 0 : 1, borderColor: colors.border }}>
            <Text style={{ fontWeight: "700", color: freq === f ? "#fff" : colors.text }}>{t(f === "daily" ? "Daily" : f === "weekly" ? "Weekly" : "Custom")}</Text>
          </Pressable>
        ))}
      </View>
      {freq !== "daily" && (
        <View style={{ marginBottom: 14 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {WEEK.map(d => {
              const on = days.includes(d);
              return (
                <Pressable key={d} onPress={() => toggleDay(d)} accessibilityRole="button" accessibilityLabel={DAY_NAMES[d]} accessibilityState={{ selected: on }}
                  style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: on ? colors.primary : colors.card, borderWidth: 2, borderColor: on ? colors.primary : colors.border }}>
                  <Text style={{ fontWeight: "800", color: on ? "#fff" : colors.muted }}>{DAY_NAMES[d][0]}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 8 }}>{freq === "weekly" ? "Once a week, on the day you pick" : "Tap the days this habit is due"}</Text>
        </View>
      )}
      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 14 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "700" }}>Times per day</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{target === 1 ? "Once a day" : `${target} times, e.g. glasses of water`}</Text>
        </View>
        <Pressable onPress={() => setTarget(Math.max(1, target - 1))} accessibilityLabel="Fewer" style={step}><Ionicons name="remove" size={20} color={colors.text} /></Pressable>
        <Text style={{ width: 40, textAlign: "center", fontWeight: "800", fontSize: 18 }}>{target}</Text>
        <Pressable onPress={() => setTarget(Math.min(20, target + 1))} accessibilityLabel="More" style={step}><Ionicons name="add" size={20} color={colors.text} /></Pressable>
      </View>
      <Text style={{ fontWeight: "700", marginBottom: 8 }}>{t("Icon")}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
        {HABIT_ICONS.map(n => (
          <Pressable key={n} onPress={() => { haptic.select(); setIcon(n); }} accessibilityLabel={`Icon ${n}`}
            style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: icon === n ? colors.primarySoft : colors.card, borderWidth: 2, borderColor: icon === n ? colors.primary : colors.border }}>
            <Ionicons name={n} size={20} color={icon === n ? colors.primary : colors.muted} />
          </Pressable>
        ))}
      </View>
      <Field label="Remind me at (optional)" value={remind} onChangeText={setRemind} placeholder="7:30 PM" maxLength={8} autoCapitalize="none"
        hint={badTime ? "Use a time like 7:30 PM or 19:30" : "A daily reminder on this phone"} />
      <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
        {habit && <Button title="Delete" variant="ghost" onPress={confirmDelete} style={{ flex: 1 }} />}
        <Button title={habit ? t("Save") : t("Save Habit")} icon={habit ? undefined : "arrow-forward"} onPress={() => save.mutate()} loading={save.isPending} disabled={!title.trim() || badTime} style={{ flex: 1 }} />
      </View>
    </Backdrop>
  );
}
const step = { width: 40, height: 40, borderRadius: 20, alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border };

function HabitRow({ h, onEdit }: { h: Habit; onEdit: () => void }) {
  const qc = useQueryClient();
  const tick = useMutation({
    mutationFn: (undo: boolean) => post<Habit>(`/habits/${h.id}/check`, { undo }),
    onSuccess: (fresh, undo) => {
      if (!undo && fresh.doneToday) haptic.success(); else haptic.tap();
      qc.setQueryData<Habit[]>(["habits"], old => old?.map(x => x.id === fresh.id ? fresh : x));
    },
    onError: e => showError("Couldn't update habit", e),
  });
  const press = () => tick.mutate(h.doneToday);
  return (
    <Card style={{ marginBottom: 10, padding: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Pressable onPress={onEdit} accessibilityLabel={`Edit ${h.title}`} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <IconTile icon={h.icon as IconName} size={44} color={h.doneToday ? "#fff" : colors.primary} bg={h.doneToday ? colors.success : colors.primarySoft} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "700", fontSize: 16 }} numberOfLines={1}>{h.title}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5, marginTop: 3 }}>
              <Ionicons name="flame" size={14} color={h.streak ? colors.warn : colors.faint} />
              <Text style={{ color: h.streak ? colors.warnText : colors.muted, fontSize: 12, fontWeight: "600" }}>
                {h.streak ? `${h.streak} ${(h.days ?? "0123456").length === 7 ? "day" : "time"}${h.streak > 1 ? "s" : ""} in a row` : "Start your streak today"}
              </Text>
              {(h.days ?? "0123456").length < 7 && <Text style={{ color: colors.muted, fontSize: 12 }}>· {daysLabel(h.days)}</Text>}
            </View>
          </View>
        </Pressable>
        <Pressable onPress={press} disabled={tick.isPending} accessibilityRole="button"
          accessibilityLabel={h.doneToday ? `Undo ${h.title}` : h.target > 1 ? `Add one to ${h.title}` : `Mark ${h.title} done`}
          style={{ minWidth: 52, height: 52, paddingHorizontal: 6, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: h.doneToday ? colors.success : colors.card, borderWidth: 2, borderColor: h.doneToday ? colors.success : colors.primary }}>
          {h.doneToday ? <Ionicons name="checkmark" size={26} color="#fff" /> : h.target > 1
            ? <Text style={{ fontWeight: "800", color: colors.primary }}>{h.todayCount}/{h.target}</Text>
            : <Ionicons name="add" size={26} color={colors.primary} />}
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", gap: 6, marginTop: 12, marginLeft: 56 }}>
        {h.last7.map((d, i) => (
          <View key={d.date} accessibilityLabel={`${d.date} ${d.done ? "done" : "not done"}`}
            style={{ width: 22, height: 8, borderRadius: 4, backgroundColor: d.done ? colors.success : d.count > 0 ? "#9BE3C0" : colors.border, opacity: i === 6 ? 1 : 0.85 }} />
        ))}
      </View>
    </Card>
  );
}

/** "My habits" on the My Day tab: tick off daily habits and watch streaks grow. */
export function HabitsSection() {
  const habits = useQuery({ queryKey: ["habits"], queryFn: () => get<Habit[]>("/habits") });
  const [editing, setEditing] = useState<Habit | null>(null);
  const [open, setOpen] = useState(false);
  const left = (habits.data ?? []).filter(h => h.dueToday !== false && !h.doneToday).length;
  const edit = (h: Habit | null) => { setEditing(h); setOpen(true); };
  return (
    <>
      <SectionHeader title="My habits" action={habits.data?.length ? (left ? `${left} left` : "All done") : "Add"} onAction={habits.data?.length ? undefined : () => edit(null)} />
      {habits.isLoading ? <Loading rows={1} /> : (habits.data?.length ?? 0) === 0 ? (
        <Card><Empty compact icon="flame-outline" title="Build a daily habit" text="Drink water, walk, read, call family. Tick it off each day and grow your streak." actionLabel="Add a habit" onAction={() => edit(null)} /></Card>
      ) : (
        <>
          {habits.data!.map(h => <HabitRow key={h.id} h={h} onEdit={() => edit(h)} />)}
          <Button title="Add a habit" icon="add" variant="soft" size="sm" onPress={() => edit(null)} style={{ alignSelf: "flex-start" }} />
        </>
      )}
      <HabitSheet habit={editing} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const RING_COLORS = ["#2D9CDB", "#18B26B", "#7C5CFF", "#E0559A"];

function HabitRing({ h, color, onEdit }: { h: Habit; color: string; onEdit: () => void }) {
  const qc = useQueryClient();
  const tick = useMutation({
    mutationFn: (undo: boolean) => post<Habit>(`/habits/${h.id}/check`, { undo }),
    onSuccess: (fresh, undo) => {
      if (!undo && fresh.doneToday) haptic.success(); else haptic.tap();
      qc.setQueryData<Habit[]>(["habits"], old => old?.map(x => x.id === fresh.id ? fresh : x));
      qc.invalidateQueries({ queryKey: ["fitness", "summary"] });
    },
    onError: e => showError("Couldn't update habit", e),
  });
  const pct = h.doneToday ? 1 : Math.min(1, h.todayCount / Math.max(1, h.target));
  const sub = h.doneToday ? "Done" : h.target > 1 ? `${h.todayCount} / ${h.target}` : "Not yet";
  return (
    <Pressable onPress={() => tick.mutate(h.doneToday)} onLongPress={onEdit} disabled={tick.isPending} accessibilityRole="button"
      accessibilityLabel={`${h.title}, ${sub}. ${h.doneToday ? "Tap to undo" : "Tap to add one"}. Hold to edit`} style={{ flex: 1, alignItems: "center", opacity: tick.isPending ? 0.6 : 1 }}>
      <Ring size={72} width={6} pct={pct} color={h.doneToday ? colors.success : color} track={colors.border}>
        <Ionicons name={h.doneToday ? "checkmark" : (h.icon as IconName)} size={28} color={h.doneToday ? colors.success : color} />
      </Ring>
      <Text style={{ fontWeight: "700", fontSize: 12, marginTop: 8, textAlign: "center" }} numberOfLines={1}>{h.title}</Text>
      <Text style={{ color: h.doneToday ? colors.success : colors.muted, fontSize: 12, marginTop: 1 }} numberOfLines={1}>{sub}</Text>
    </Pressable>
  );
}

/** Habits as a row of progress rings (My Day). Tap a ring to tick it, hold to edit, "See all" for streaks and the full list. */
export function HabitsCard() {
  const habits = useQuery({ queryKey: ["habits"], queryFn: () => get<Habit[]>("/habits") });
  const [editing, setEditing] = useState<Habit | null>(null);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const list = habits.data ?? [];
  const due = list.filter(h => h.dueToday !== false);
  const edit = (h: Habit | null) => { setEditing(h); setOpen(true); };
  return (
    <>
      <Card style={{ padding: 16, marginBottom: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 }}>
          <Ionicons name="stats-chart" size={22} color={colors.primary} />
          <Text style={{ flex: 1, fontSize: 18, fontWeight: "800" }}>{t("Habits")}</Text>
          {list.length > 0 && <Pressable onPress={() => setAll(!all)} hitSlop={8} accessibilityRole="button"><Text style={{ color: colors.primary, fontWeight: "700" }}>{all ? "Show less" : "See all →"}</Text></Pressable>}
        </View>
        {habits.isLoading ? <Loading rows={1} /> : list.length === 0 ? (
          <Empty compact icon="flame-outline" title="Build a daily habit" text="Drink water, walk, read, call family. Tick it off each day and grow your streak." actionLabel="Add a habit" onAction={() => edit(null)} />
        ) : (
          <>
            {due.length === 0 ? <Text style={{ color: colors.muted }}>Nothing due today. Enjoy the rest.</Text> : (
              <View style={{ flexDirection: "row", gap: 6 }}>
                {due.slice(0, 4).map((h, i) => <HabitRing key={h.id} h={h} color={RING_COLORS[i % RING_COLORS.length]} onEdit={() => edit(h)} />)}
                {due.length < 4 && Array.from({ length: 4 - Math.min(4, due.length) }, (_, i) => <View key={`s${i}`} style={{ flex: 1 }} />)}
              </View>
            )}
            {all && <View style={{ marginTop: 16 }}>{list.map(h => <HabitRow key={h.id} h={h} onEdit={() => edit(h)} />)}</View>}
            <Button title="Add a habit" icon="add" variant="soft" size="sm" onPress={() => edit(null)} style={{ alignSelf: "flex-start", marginTop: 14 }} />
          </>
        )}
      </Card>
      <HabitSheet habit={editing} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}
