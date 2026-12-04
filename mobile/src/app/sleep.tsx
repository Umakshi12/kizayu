import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post } from "../api";
import { showError } from "../alert";
import { haptic } from "../haptics";
import { t } from "../ui";
import { Text } from "../components/Text";
import { Button, Card, Header, Loading, Pill, Screen } from "../components/ui";
import { colors, radius } from "../theme";
import type { SleepWeek } from "../types";

const PURPLE = "#6C4DE6";
const DAY = ["S", "M", "T", "W", "T", "F", "S"];
const hm = (m: number) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
const FACES = ["😫", "😕", "😐", "🙂", "😄"];

/** Sleep: type in how long you slept last night. Nothing is guessed; there is no sensor behind it. */
export default function Sleep() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["sleep"], queryFn: () => get<SleepWeek>("/sleep") });
  const [mins, setMins] = useState(450);
  const [quality, setQuality] = useState<number | null>(null);
  useEffect(() => { if (q.data?.last) { setMins(q.data.last.minutes); setQuality(q.data.last.quality); } }, [q.data?.last?.minutes, q.data?.last?.quality]);
  const save = useMutation({
    mutationFn: () => post("/sleep", { minutes: mins, quality: quality ?? undefined }),
    onSuccess: () => { haptic.success(); qc.invalidateQueries({ queryKey: ["sleep"] }); }, onError: e => showError("Couldn't save your sleep", e),
  });
  const days = q.data?.days ?? [];
  const max = Math.max(600, ...days.map(d => d.minutes ?? 0));
  return (
    <Screen>
      <Header title={t("Sleep")} subtitle={t("How you slept")} back />
      {q.isLoading ? <Loading /> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
          <Card style={{ padding: 16, marginBottom: 14, backgroundColor: "#F1EDFF" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}><Ionicons name="moon" size={28} color={PURPLE} /></View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.muted, fontSize: 13 }}>{t("Last night")}</Text>
                <Text style={{ fontSize: 28, fontWeight: "800", letterSpacing: -0.5 }}>{q.data?.last ? hm(q.data.last.minutes) : t("Not logged yet")}</Text>
              </View>
              {q.data?.avgMinutes != null && <View style={{ alignItems: "flex-end" }}><Text style={{ color: colors.muted, fontSize: 12 }}>{t("7-day average")}</Text><Text style={{ fontWeight: "800", fontSize: 16 }}>{hm(q.data.avgMinutes)}</Text></View>}
            </View>
          </Card>

          <Card style={{ padding: 16, marginBottom: 14 }}>
            <Text style={{ fontSize: 18, fontWeight: "800", marginBottom: 12 }}>{t("This week")}</Text>
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, height: 100 }}>
              {days.map((d, i) => (
                <View key={d.date} style={{ flex: 1, alignItems: "center", gap: 6 }}>
                  <View style={{ flex: 1, justifyContent: "flex-end", width: "100%" }}>
                    <View style={{ width: "100%", height: d.minutes ? Math.max(8, (d.minutes / max) * 76) : 6, borderRadius: 6, backgroundColor: d.minutes ? (i === 6 ? PURPLE : "#CFC4F7") : colors.border }} />
                  </View>
                  <Text style={{ color: i === 6 ? colors.text : colors.muted, fontSize: 11, fontWeight: "700" }}>{DAY[new Date(`${d.date}T12:00:00`).getDay()]}</Text>
                </View>
              ))}
            </View>
          </Card>

          <Card style={{ padding: 16 }}>
            <Text style={{ fontSize: 18, fontWeight: "800", marginBottom: 12 }}>{t("Log last night")}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 18, marginBottom: 14 }}>
              <Pressable onPress={() => setMins(Math.max(60, mins - 15))} accessibilityLabel={t("Less")} style={btn}><Ionicons name="remove" size={24} color={colors.text} /></Pressable>
              <Text style={{ fontSize: 32, fontWeight: "800", minWidth: 130, textAlign: "center" }}>{hm(mins)}</Text>
              <Pressable onPress={() => setMins(Math.min(960, mins + 15))} accessibilityLabel={t("More")} style={btn}><Ionicons name="add" size={24} color={colors.text} /></Pressable>
            </View>
            <Text style={{ fontWeight: "700", marginBottom: 8 }}>{t("How did you feel?")}</Text>
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
              {FACES.map((f, i) => <Pill key={f} label={f} active={quality === i + 1} onPress={() => setQuality(quality === i + 1 ? null : i + 1)} />)}
            </View>
            <Button title={q.data?.last ? t("Update") : t("Save")} icon="checkmark" loading={save.isPending} onPress={() => save.mutate()} />
            <Text style={{ color: colors.faint, fontSize: 12, marginTop: 10, textAlign: "center" }}>{t("Only you can see this. Not medical advice.")}</Text>
          </Card>
        </ScrollView>
      )}
    </Screen>
  );
}
const btn = { width: 48, height: 48, borderRadius: radius.pill, alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border };
