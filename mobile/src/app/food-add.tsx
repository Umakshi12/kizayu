import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { post, UPLOAD_TIMEOUT_MS } from "../api";
import { showAlert, showError } from "../alert";
import { haptic } from "../haptics";
import { pickPhotoBase64 } from "../media";
import { t } from "../ui";
import { Text } from "../components/Text";
import { Button, Card, Field, Header, Pill, Screen } from "../components/ui";
import { colors, radius } from "../theme";
import type { FoodScan, Meal } from "../types";

const MEALS: Meal[] = ["breakfast", "lunch", "dinner", "snack"];
const mealNow = (): Meal => { const h = new Date().getHours(); return h < 11 ? "breakfast" : h < 16 ? "lunch" : h < 19 ? "snack" : "dinner"; };
const whole = (s: string) => (/^\d{1,4}$/.test(s.trim()) ? Number(s) : undefined);

/** Log a meal: take or pick a photo for a rough estimate, or type it in. Opened from Health, or from a link. */
export default function FoodAdd() {
  const qc = useQueryClient();
  const [name, setName] = useState(""), [kcal, setKcal] = useState("");
  const [protein, setProtein] = useState(""), [carbs, setCarbs] = useState(""), [fat, setFat] = useState("");
  const [meal, setMeal] = useState<Meal>(mealNow());
  const [fromPhoto, setFromPhoto] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null); // kept on this phone only, for the preview
  const [editing, setEditing] = useState(true);
  const [extra, setExtra] = useState("");

  const scan = useMutation({
    mutationFn: async (src: "camera" | "library") => {
      const data = await pickPhotoBase64(src);
      if (data) setPhoto(`data:image/jpeg;base64,${data}`);
      return data ? post<FoodScan>("/food/scan", { data }, UPLOAD_TIMEOUT_MS) : null;
    },
    onSuccess: r => {
      if (!r) return;
      if (!r.configured) { setNote(t("Photo estimates aren't switched on yet. Type your meal in below.")); return; }
      if (!r.found) { setNote(t("We couldn't see a meal in that photo. Try again, or type it in.")); return; }
      haptic.success();
      setName(r.name ?? ""); setKcal(String(r.kcal ?? "")); setProtein(r.proteinG != null ? String(r.proteinG) : ""); setCarbs(r.carbsG != null ? String(r.carbsG) : ""); setFat(r.fatG != null ? String(r.fatG) : "");
      setFromPhoto(true); setEditing(false); setNote(t("This is a rough estimate from the photo. Please check the numbers."));
    },
    onError: e => showError("Couldn't read that photo", e),
  });

  const kcalN = whole(kcal);
  const valid = name.trim().length > 0 && !!kcalN && kcalN > 0 && kcalN <= 5000;
  const save = useMutation({
    mutationFn: () => post("/food", { name: name.trim(), kcal: kcalN, proteinG: whole(protein), carbsG: whole(carbs), fatG: whole(fat), meal, estimated: fromPhoto, note: extra.trim() || undefined }),
    onSuccess: () => {
      haptic.success();
      qc.invalidateQueries({ queryKey: ["food"] });
      router.back();
    },
    onError: e => showError("Couldn't save the meal", e),
  });

  const pick = () => showAlert(t("Scan your meal"), t("Take a photo of your plate, or pick one you already have."), [
    { text: t("Cancel"), style: "cancel" }, { text: t("Choose photo"), onPress: () => scan.mutate("library") }, { text: t("Take photo"), onPress: () => scan.mutate("camera") },
  ]);

  const stat = (icon: keyof typeof Ionicons.glyphMap, color: string, v: string, unit: string, label: string) => (
    <View style={{ flex: 1, alignItems: "center", gap: 2 }}>
      <Ionicons name={icon} size={24} color={color} />
      <Text style={{ fontWeight: "800", fontSize: 18 }}>{v ? `${v}${unit}` : "-"}</Text>
      <Text style={{ color: colors.muted, fontSize: 12 }}>{label}</Text>
    </View>
  );

  return (
    <Screen>
      <Header title={t("Log food")} subtitle={t("Saved to your Health Vault")} back />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
          <Pressable onPress={pick} disabled={scan.isPending} accessibilityRole="button" accessibilityLabel={t("Scan your meal")}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: radius.xl, backgroundColor: "#ECE8FF", marginBottom: 14, opacity: pressed || scan.isPending ? 0.7 : 1 })}>
            <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}>
              <Ionicons name={scan.isPending ? "hourglass-outline" : "scan"} size={28} color="#5B6CF0" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "800", fontSize: 18 }}>{scan.isPending ? t("Reading your meal...") : photo ? t("Scan again") : "AI Food Scanner"}</Text>
              <Text style={{ color: colors.muted, marginTop: 2, fontSize: 13 }}>{t("Snap your meal and get nutrition details instantly")} ✨</Text>
            </View>
            <Ionicons name="camera" size={24} color="#5B6CF0" />
          </Pressable>

          {!!photo && <Image source={{ uri: photo }} accessibilityLabel={t("Your meal")} style={{ width: "100%", aspectRatio: 1.45, borderRadius: radius.xl, marginBottom: 14, backgroundColor: colors.border }} resizeMode="cover" />}

          {!!note && <Card style={{ padding: 12, marginBottom: 14, backgroundColor: colors.warnSoft }}><Text style={{ color: colors.warnText, lineHeight: 19 }}>{note}</Text></Card>}

          <Card style={{ padding: 16, marginBottom: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <Ionicons name="sparkles" size={22} color="#5B6CF0" />
              <Text style={{ flex: 1, fontSize: 17, fontWeight: "800" }}>{fromPhoto ? t("Here's what we found!") : t("Your meal")}</Text>
              {fromPhoto && <Pressable onPress={() => setEditing(!editing)} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.primarySoft }}>
                <Ionicons name={editing ? "checkmark" : "pencil"} size={14} color={colors.primary} /><Text style={{ color: colors.primary, fontWeight: "700" }}>{editing ? t("Done") : t("Edit")}</Text>
              </Pressable>}
            </View>
            {!editing && (
              <>
                <Text style={{ fontSize: 22, fontWeight: "800" }}>{name}</Text>
                <Text style={{ fontSize: 30, fontWeight: "800", marginTop: 2 }}>{kcal} kcal</Text>
                <View style={{ flexDirection: "row", marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.hairline }}>
                  {stat("flame", "#F5742A", kcal, "", "kcal")}
                  {stat("barbell", "#E5484D", protein, "g", t("Protein"))}
                  {stat("leaf", "#E0A526", carbs, "g", t("Carbs"))}
                  {stat("water", "#F5A524", fat, "g", t("Fat"))}
                </View>
              </>
            )}
            {editing && (
              <>
                <Field label={t("What did you eat?")} value={name} onChangeText={setName} placeholder="Paneer bowl" autoCapitalize="sentences" maxLength={60} />
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
                  {MEALS.map(m => <Pill key={m} label={t(m[0].toUpperCase() + m.slice(1))} active={meal === m} onPress={() => setMeal(m)} />)}
                </View>
                <Field label={t("Calories (kcal)")} value={kcal} onChangeText={x => { setKcal(x); }} keyboardType="number-pad" placeholder="420" maxLength={4} />
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1 }}><Field label={`${t("Protein")} (g)`} value={protein} onChangeText={setProtein} keyboardType="number-pad" maxLength={3} /></View>
                  <View style={{ flex: 1 }}><Field label={`${t("Carbs")} (g)`} value={carbs} onChangeText={setCarbs} keyboardType="number-pad" maxLength={3} /></View>
                  <View style={{ flex: 1 }}><Field label={`${t("Fat")} (g)`} value={fat} onChangeText={setFat} keyboardType="number-pad" maxLength={3} /></View>
                </View>
              </>
            )}
          </Card>

          {!editing && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
            {MEALS.map(m => <Pill key={m} label={t(m[0].toUpperCase() + m.slice(1))} active={meal === m} onPress={() => setMeal(m)} />)}
          </View>}

          <Card style={{ padding: 16, marginBottom: 14 }}>
            <Field label={t("Add note (optional)")} value={extra} onChangeText={setExtra} placeholder={t("e.g. had it with less oil")} autoCapitalize="sentences" maxLength={140} />
          </Card>

          <Button title={t("Save to Health Vault")} icon="checkmark" disabled={!valid} loading={save.isPending} onPress={() => save.mutate()} />
          <Text style={{ color: colors.faint, fontSize: 12, marginTop: 10, textAlign: "center" }}>{t("Estimates are not medical advice. Your photo is not stored.")}</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
