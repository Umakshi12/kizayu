import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { get } from "../api";
import { haptic } from "../haptics";
import { colors, radius, shadow } from "../theme";
import { Text } from "./Text";
import type { IconName } from "./ui";
import { currentLang, t } from "../ui";

type TodayItem = { kind: string; id: string; title: string; sub: string | null; at: string | null; done: boolean; href: string; urgent?: boolean };
type Today = { date: string; items: TodayItem[]; more: number; counts: { tasksOpen: number; tasksTotal: number; habitsOpen: number; habitsTotal: number; brainStreak: number; brainPlayed: boolean } };

const KIND: Record<string, { icon: IconName; color: string; bg: string }> = {
  checkin: { icon: "shield-checkmark", color: colors.danger, bg: colors.dangerSoft },
  ok: { icon: "hand-left", color: colors.success, bg: colors.successSoft },
  task: { icon: "checkbox", color: colors.primary, bg: colors.primarySoft },
  meeting: { icon: "videocam", color: colors.success, bg: colors.successSoft },
  appointment: { icon: "medical", color: colors.primary, bg: colors.primarySoft },
  medicine: { icon: "medkit", color: "#E0559A", bg: colors.pinkSoft },
  class: { icon: "school", color: "#6C63FF", bg: colors.violetSoft },
  assignment: { icon: "document-text", color: colors.warnText, bg: colors.warnSoft },
  event: { icon: "calendar", color: colors.primary, bg: colors.primarySoft },
};
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function Stat({ icon, label, color, onPress }: { icon: IconName; label: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={() => { haptic.tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 9, borderRadius: radius.sm, backgroundColor: colors.bg, opacity: pressed ? 0.7 : 1 })}>
      <Ionicons name={icon} size={15} color={color} />
      <Text style={{ fontSize: 12, fontWeight: "700" }} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/** Home's "Today": the next things that need you, from every part of the app, in time order. */
export function TodayCard() {
  const q = useQuery({ queryKey: ["home-today"], queryFn: () => get<Today>("/home/today"), refetchInterval: 5 * 60_000 });
  if (!q.data) return null;
  const { items, more, counts } = q.data;
  const date = new Date().toLocaleDateString(currentLang() === "hi" ? "hi-IN" : [], { weekday: "long", day: "numeric", month: "long" });

  return (
    <View style={{ marginHorizontal: 16, marginTop: 6, marginBottom: 14, backgroundColor: colors.card, borderRadius: radius.xl, padding: 16, borderWidth: 1, borderColor: colors.hairline, ...shadow }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: 12 }}>
        <Text style={{ fontSize: 20, fontWeight: "800", letterSpacing: -0.3 }}>{t("Today")}</Text>
        <Text style={{ color: colors.muted, fontSize: 12, fontWeight: "600" }}>{date}</Text>
      </View>

      {items.length === 0 ? (
        <Pressable onPress={() => router.navigate("/my-day")} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 }}>
          <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.successSoft, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="sunny" size={20} color={colors.success} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "700" }}>{t("Nothing scheduled")}</Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>{t("Add medicines, classes or connect your calendar to see them here.")}</Text>
          </View>
        </Pressable>
      ) : (
        <View style={{ gap: 2 }}>
          {items.map(it => {
            const k = KIND[it.kind] ?? KIND.event;
            return (
              <Pressable key={it.kind + it.id} onPress={() => { haptic.tap(); router.push(it.href as never); }} accessibilityRole="button" accessibilityLabel={`${it.title}${it.at ? ` at ${clock(it.at)}` : ""}${it.done ? ", done" : ""}`}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, borderRadius: radius.sm, opacity: pressed ? 0.6 : it.done ? 0.5 : 1 })}>
                <Text style={{ width: 62, fontSize: 12, fontWeight: "700", color: it.urgent ? colors.danger : colors.muted }}>{it.at ? clock(it.at) : it.urgent ? t("Now") : t("Today")}</Text>
                <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: k.bg, alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name={it.done ? "checkmark" : k.icon} size={16} color={k.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "700", textDecorationLine: it.done ? "line-through" : "none" }} numberOfLines={1}>{t(it.title)}</Text>
                  {!!it.sub && <Text style={{ color: it.urgent ? colors.danger : colors.muted, fontSize: 12 }} numberOfLines={1}>{t(it.sub)}</Text>}
                </View>
              </Pressable>
            );
          })}
          {more > 0 && <Text style={{ color: colors.primary, fontWeight: "700", fontSize: 13, marginTop: 4 }}>{t("+{n} more today", { n: more })}</Text>}
        </View>
      )}

      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        <Stat icon="checkbox" color={colors.primary} label={!counts.tasksTotal ? t("Add a task") : counts.tasksOpen ? t("{n} to do", { n: counts.tasksOpen }) : t("All done")} onPress={() => router.navigate("/my-day")} />
        <Stat icon="leaf" color={colors.success} label={counts.habitsTotal ? `${counts.habitsTotal - counts.habitsOpen}/${counts.habitsTotal} habits` : t("Add a habit")} onPress={() => router.navigate("/my-day")} />
        <Stat icon="flame" color={counts.brainPlayed ? colors.warn : colors.faint} label={counts.brainStreak ? `${counts.brainStreak} day${counts.brainStreak === 1 ? "" : "s"}` : t("Brain Gym")} onPress={() => router.push("/brain")} />
      </View>
    </View>
  );
}
