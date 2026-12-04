import { Pressable, ScrollView, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, patch, post } from "../api";
import { showError } from "../alert";
import { haptic } from "../haptics";
import { t } from "../ui";
import { Text } from "../components/Text";
import { Ring } from "../components/Ring";
import { Card, Header, Loading, Screen } from "../components/ui";
import { colors, radius } from "../theme";
import type { Habit } from "../types";

const BLUE = "#2D9CDB";
const DAY = ["S", "M", "T", "W", "T", "F", "S"];

/** Water for today: glasses against a goal. It is an ordinary habit called "Drink water", so reminders and streaks come with it. */
export default function Water() {
  const qc = useQueryClient();
  const habits = useQuery({ queryKey: ["habits"], queryFn: () => get<Habit[]>("/habits") });
  const water = (habits.data ?? []).find(h => /water/i.test(h.title));
  const target = water?.target ?? 8, count = water?.todayCount ?? 0;
  const refresh = () => { qc.invalidateQueries({ queryKey: ["habits"] }); qc.invalidateQueries({ queryKey: ["home-today"] }); };
  const make = () => post<Habit>("/habits", { title: "Drink water", icon: "water", target: 8, days: "0123456" });
  const tick = useMutation({
    mutationFn: async (undo: boolean) => { const h = water ?? await make(); return post<Habit>(`/habits/${h.id}/check`, { undo }); },
    onSuccess: (_h, undo) => { if (undo) haptic.tap(); else haptic.success(); refresh(); }, onError: e => showError("Couldn't update water", e),
  });
  const goal = useMutation({
    mutationFn: async (n: number) => { const h = water ?? await make(); return patch(`/habits/${h.id}`, { target: n }); },
    onSuccess: refresh, onError: e => showError("Couldn't change your goal", e),
  });
  const week = water?.last7 ?? [];
  return (
    <Screen>
      <Header title={t("Water")} subtitle={t("Stay hydrated")} back />
      {habits.isLoading ? <Loading /> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
          <Card style={{ padding: 20, alignItems: "center", marginBottom: 14 }}>
            <Ring size={190} width={14} pct={count / target} color={BLUE} track="#DCEFFA">
              <Ionicons name="water" size={34} color={BLUE} />
              <Text style={{ fontSize: 40, fontWeight: "800", letterSpacing: -1 }}>{count}</Text>
              <Text style={{ color: colors.muted }}>{t("of {n} glasses", { n: target })}</Text>
            </Ring>
            <Text style={{ marginTop: 14, fontWeight: "700", fontSize: 16 }}>{count >= target ? t("Goal reached. Well done!") : t("{n} more to go", { n: target - count })}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 16, marginTop: 16 }}>
              <Pressable onPress={() => tick.mutate(true)} disabled={tick.isPending || count === 0} accessibilityRole="button" accessibilityLabel={t("Remove a glass")}
                style={{ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: "#EEF4F8", opacity: count === 0 ? 0.4 : 1 }}>
                <Ionicons name="remove" size={26} color={colors.text} />
              </Pressable>
              <Pressable onPress={() => tick.mutate(false)} disabled={tick.isPending} accessibilityRole="button" accessibilityLabel={t("Add a glass")}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 28, height: 52, borderRadius: 26, backgroundColor: BLUE, opacity: pressed || tick.isPending ? 0.8 : 1 })}>
                <Ionicons name="add" size={24} color="#fff" /><Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>{t("Add a glass")}</Text>
              </Pressable>
            </View>
          </Card>

          <Card style={{ padding: 16, marginBottom: 14 }}>
            <Text style={{ fontSize: 18, fontWeight: "800", marginBottom: 12 }}>{t("This week")}</Text>
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, height: 90 }}>
              {(week.length ? week : Array.from({ length: 7 }, (_, i) => ({ date: new Date(Date.now() - (6 - i) * 864e5).toISOString().slice(0, 10), count: 0, done: false }))).map((d, i) => (
                <View key={d.date} style={{ flex: 1, alignItems: "center", gap: 6 }}>
                  <View style={{ flex: 1, justifyContent: "flex-end", width: "100%" }}>
                    <View style={{ width: "100%", height: Math.max(6, Math.min(1, d.count / target) * 66), borderRadius: 6, backgroundColor: d.done ? BLUE : "#BEE0F3" }} />
                  </View>
                  <Text style={{ color: i === 6 ? colors.text : colors.muted, fontSize: 11, fontWeight: "700" }}>{DAY[new Date(`${d.date}T12:00:00`).getDay()]}</Text>
                </View>
              ))}
            </View>
            {!!water && water.streak > 0 && <Text style={{ color: colors.muted, marginTop: 12 }}>{t("{n} days in a row", { n: water.streak })} 🔥</Text>}
          </Card>

          <Card style={{ padding: 16, flexDirection: "row", alignItems: "center" }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "800", fontSize: 16 }}>{t("Daily goal")}</Text>
              <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{t("Glasses a day")}</Text>
            </View>
            <Pressable onPress={() => goal.mutate(Math.max(1, target - 1))} disabled={goal.isPending} accessibilityLabel={t("Fewer")} style={step}><Ionicons name="remove" size={20} color={colors.text} /></Pressable>
            <Text style={{ width: 40, textAlign: "center", fontWeight: "800", fontSize: 18 }}>{target}</Text>
            <Pressable onPress={() => goal.mutate(Math.min(20, target + 1))} disabled={goal.isPending} accessibilityLabel={t("More")} style={step}><Ionicons name="add" size={20} color={colors.text} /></Pressable>
          </Card>
        </ScrollView>
      )}
    </Screen>
  );
}
const step = { width: 40, height: 40, borderRadius: radius.pill, alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border };
