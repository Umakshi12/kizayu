import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post, put } from "../api";
import { showError } from "../alert";
import { useAuth } from "../auth";
import { haptic } from "../haptics";
import { t } from "../ui";
import { Text } from "../components/Text";
import { Button, Card, Field, Header, IconName, Loading, Pill, Screen, fmtWhen } from "../components/ui";
import { colors } from "../theme";
import type { Body, Vital } from "../types";

const bmiBand = (b: number) => b < 18.5 ? ["Below the usual range", "#2D7FF9"] : b < 25 ? ["In the usual range", "#18B26B"] : b < 30 ? ["Above the usual range", "#E0A526"] : ["Well above the usual range", "#E5484D"];
const KINDS: { type: Vital["type"]; label: string; unit: string; icon: IconName; color: string; hint: string }[] = [
  { type: "heart_rate", label: "Heart rate", unit: "bpm", icon: "heart", color: "#E5484D", hint: "72" },
  { type: "bp", label: "Blood pressure", unit: "mmHg", icon: "pulse", color: "#6C4DE6", hint: "120/80" },
  { type: "spo2", label: "Oxygen (SpO2)", unit: "%", icon: "water", color: "#2D7FF9", hint: "98" },
];

/** Body and vitals: height, weight and BMI, plus the readings you type in. They also appear in the Health Vault. */
export default function BodyScreen() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const body = useQuery({ queryKey: ["body"], queryFn: () => get<Body>("/prefs/body") });
  const vitals = useQuery({ queryKey: ["vitals", user?.id], enabled: !!user, queryFn: () => get<Vital[]>(`/health/${user!.id}/vitals`) });
  const [h, setH] = useState(""), [w, setW] = useState("");
  const [kind, setKind] = useState<Vital["type"]>("heart_rate");
  const [val, setVal] = useState("");
  const saveBody = useMutation({
    mutationFn: () => put<Body>("/prefs/body", { heightCm: h ? Number(h) : undefined, weightKg: w ? Number(w) : undefined }),
    onSuccess: () => { haptic.success(); setH(""); setW(""); qc.invalidateQueries({ queryKey: ["body"] }); }, onError: e => showError("Couldn't save", e),
  });
  const k = KINDS.find(x => x.type === kind)!;
  const okVal = kind === "bp" ? /^\d{2,3}\/\d{2,3}$/.test(val.trim()) : /^\d{2,3}$/.test(val.trim());
  const saveVital = useMutation({
    mutationFn: () => post("/health/vitals", { type: kind, value: val.trim(), unit: k.unit }),
    onSuccess: () => { haptic.success(); setVal(""); qc.invalidateQueries({ queryKey: ["vitals", user?.id] }); qc.invalidateQueries({ queryKey: ["health"] }); }, onError: e => showError("Couldn't save the reading", e),
  });
  const b = body.data;
  const hv = h ? Number(h) : b?.heightCm, wv = w ? Number(w) : b?.weightKg;
  const bmi = hv && wv ? wv / ((hv / 100) ** 2) : null;
  const [bandText, bandColor] = bmi ? bmiBand(bmi) : ["", colors.muted];
  const okBody = (!h || (Number(h) >= 50 && Number(h) <= 250)) && (!w || (Number(w) >= 10 && Number(w) <= 300)) && (!!h || !!w);
  return (
    <Screen>
      <Header title={t("Body and vitals")} subtitle={t("Your numbers, private to you")} back />
      {body.isLoading ? <Loading /> : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
          <Card style={{ padding: 16, marginBottom: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 }}>
              <Ionicons name="body" size={22} color={colors.primary} />
              <Text style={{ flex: 1, fontSize: 18, fontWeight: "800" }}>{t("Body")}</Text>
            </View>
            <View style={{ flexDirection: "row", marginBottom: 12 }}>
              {[[b?.heightCm ? `${b.heightCm}` : "-", "cm", t("Height")], [b?.weightKg ? `${b.weightKg}` : "-", "kg", t("Weight")], [bmi ? bmi.toFixed(1) : "-", "", "BMI"]].map(([v, u, l]) => (
                <View key={l} style={{ flex: 1, alignItems: "center" }}>
                  <Text style={{ fontSize: 26, fontWeight: "800" }}>{v}<Text style={{ fontSize: 13, color: colors.muted, fontWeight: "600" }}> {u}</Text></Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>{l}</Text>
                </View>
              ))}
            </View>
            {!!bmi && <View style={{ alignSelf: "center", paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20, backgroundColor: bandColor + "22", marginBottom: 12 }}><Text style={{ color: bandColor, fontWeight: "700", fontSize: 12 }}>{t(bandText)}</Text></View>}
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}><Field label={`${t("Height")} (cm)`} value={h} onChangeText={setH} keyboardType="number-pad" placeholder={b?.heightCm ? String(b.heightCm) : "165"} maxLength={3} /></View>
              <View style={{ flex: 1 }}><Field label={`${t("Weight")} (kg)`} value={w} onChangeText={setW} keyboardType="number-pad" placeholder={b?.weightKg ? String(b.weightKg) : "60"} maxLength={3} /></View>
            </View>
            <Button title={t("Update")} disabled={!okBody} loading={saveBody.isPending} onPress={() => saveBody.mutate()} />
            <Text style={{ color: colors.faint, fontSize: 12, marginTop: 8 }}>{t("BMI is a rough guide only. It is not a diagnosis.")}</Text>
          </Card>

          <Card style={{ padding: 16, marginBottom: 14 }}>
            <Text style={{ fontSize: 18, fontWeight: "800", marginBottom: 12 }}>{t("Add a reading")}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
              {KINDS.map(x => <Pill key={x.type} label={t(x.label)} icon={x.icon} active={kind === x.type} onPress={() => { setKind(x.type); setVal(""); }} />)}
            </View>
            <Field label={`${t(k.label)} (${k.unit})`} value={val} onChangeText={setVal} keyboardType="numbers-and-punctuation" placeholder={k.hint} maxLength={7} />
            <Button title={t("Save reading")} disabled={!okVal} loading={saveVital.isPending} onPress={() => saveVital.mutate()} />
          </Card>

          <Card style={{ padding: 16 }}>
            <Text style={{ fontSize: 18, fontWeight: "800", marginBottom: 10 }}>{t("Latest readings")}</Text>
            {vitals.isLoading ? <Loading rows={1} /> : KINDS.map(x => {
              const list = (vitals.data ?? []).filter(v => v.type === x.type);
              const last = list[0];
              return (
                <View key={x.type} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.hairline }}>
                  <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: x.color + "22", alignItems: "center", justifyContent: "center" }}><Ionicons name={x.icon} size={20} color={x.color} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "700" }}>{t(x.label)}</Text>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>{last ? fmtWhen(last.recordedAt) : t("No readings yet")}</Text>
                  </View>
                  {last && <Text style={{ fontWeight: "800", fontSize: 18 }}>{last.value}<Text style={{ fontSize: 12, color: colors.muted, fontWeight: "600" }}> {last.unit}</Text></Text>}
                </View>
              );
            })}
          </Card>
        </ScrollView>
      )}
    </Screen>
  );
}
