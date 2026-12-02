import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post, put } from "../api";
import { showError } from "../alert";
import { haptic } from "../haptics";
import { parseClock, toHHMM } from "../reminders";
import { Text } from "../components/Text";
import { t } from "../ui";
import { Switch } from "react-native";
import { fallListeners, fallSupported, isFallWatchOn, setFallWatch } from "../components/FallWatch";
import { Button, Card, Field, Header, Loading, Pill, Screen } from "../components/ui";
import { colors, gradients } from "../theme";
import type { OkState } from "../types";

const TIMES = ["08:00", "09:00", "10:00", "12:00", "20:00"];
const pretty = (t: string) => { const c = parseClock(t)!; return `${c.hour % 12 || 12}:${String(c.minute).padStart(2, "0")} ${c.hour < 12 ? "AM" : "PM"}`; };

/** One big button for elders: "I'm OK". Missing it for an hour lets the family know. */
export default function OkCheckin() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["ok"], queryFn: () => get<OkState>("/ok") });
  const [custom, setCustom] = useState("");
  const refresh = () => { qc.invalidateQueries({ queryKey: ["ok"] }); qc.invalidateQueries({ queryKey: ["home-today"] }); };
  const tap = useMutation({ mutationFn: () => post("/ok"), onSuccess: () => { haptic.success(); refresh(); }, onError: e => showError("Couldn't send", e) });
  const setTime = useMutation({ mutationFn: (time: string | null) => put("/ok/settings", { time }), onSuccess: () => { haptic.success(); setCustom(""); refresh(); }, onError: e => showError("Couldn't save", e) });
  const [fall, setFall] = useState(isFallWatchOn());
  const toggleFall = (v: boolean) => { haptic.select(); setFall(v); setFallWatch(v); fallListeners.forEach(f => f(v)); };
  const c = parseClock(custom);
  const d = q.data;

  return (
    <Screen>
      <Header title={t("Daily check-in")} subtitle={t("Let your family know you're fine")} back />
      {q.isLoading ? <Loading /> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
          <Pressable onPress={() => tap.mutate()} disabled={tap.isPending} accessibilityRole="button" accessibilityLabel={d?.doneToday ? "Checked in today. Tap again to send again" : "I'm OK"}
            style={({ pressed }) => ({ alignSelf: "center", marginVertical: 24, borderRadius: 120, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
            <LinearGradient colors={d?.doneToday ? gradients.success : gradients.primary} style={{ width: 220, height: 220, borderRadius: 110, alignItems: "center", justifyContent: "center", borderWidth: 6, borderColor: colors.card }}>
              <Ionicons name={d?.doneToday ? "checkmark" : "hand-left"} size={70} color="#fff" />
              <Text style={{ color: "#fff", fontSize: 28, fontWeight: "800", marginTop: 6 }}>{d?.doneToday ? t("Done today") : t("I'm OK")}</Text>
            </LinearGradient>
          </Pressable>
          <Text style={{ textAlign: "center", color: colors.muted, marginBottom: 20, fontSize: 15 }}>
            {d?.doneToday ? t("Your family knows you're fine today.") : d?.time ? `Tap before ${pretty(d.time)}. If you don't within an hour, your family gets a message.` : t("Tap once a day so your family knows you're fine.")}
          </Text>

          <Card style={{ padding: 16, gap: 12 }}>
            <Text style={{ fontWeight: "800", fontSize: 16 }}>{t("Check-in time")}</Text>
            <Text style={{ color: colors.muted, fontSize: 13 }}>{d?.time ? `Every day by ${pretty(d.time)}. Your phone reminds you at that time.` : "Off. Pick a time to turn it on."}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {TIMES.map(t => <Pill key={t} label={pretty(t)} active={d?.time === t} onPress={() => setTime.mutate(t)} />)}
            </View>
            <Field label={t("Or another time")} value={custom} onChangeText={setCustom} placeholder="7:30 AM" maxLength={8} autoCapitalize="none" hint={custom && !c ? "Use a time like 7:30 AM" : undefined} />
            <View style={{ flexDirection: "row", gap: 10 }}>
              {!!d?.time && <Button title={t("Turn off")} variant="ghost" onPress={() => setTime.mutate(null)} style={{ flex: 1 }} />}
              <Button title={t("Save time")} onPress={() => c && setTime.mutate(toHHMM(c))} disabled={!c} loading={setTime.isPending} style={{ flex: 1 }} />
            </View>
          </Card>

          {fallSupported && (
            <Card style={{ padding: 16, gap: 8, marginTop: 14 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "800", fontSize: 16 }}>{t("Fall alert (beta)")}</Text>
                  <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>{t("If the phone senses a fall, it asks if you're OK. No answer in 30 seconds alerts your family.")}</Text>
                </View>
                <Switch value={fall} onValueChange={toggleFall} trackColor={{ true: colors.primary, false: colors.border }} accessibilityLabel={t("Fall alert (beta)")} />
              </View>
              <Text style={{ color: colors.faint, fontSize: 11 }}>{t("Works while Kizayu is open on the screen. Dropping the phone can set it off, so just tap I'm OK.")}</Text>
            </Card>
          )}
        </ScrollView>
      )}
    </Screen>
  );
}
