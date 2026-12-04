import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { post } from "../api";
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

  const scan = useMutation({
    mutationFn: async (src: "camera" | "library") => {
      const data = await pickPhotoBase64(src);
      return data ? post<FoodScan>("/food/scan", { data }) : null;
    },
    onSuccess: r => {
      if (!r) return;
      if (!r.configured) { setNote(t("Photo estimates aren't switched on yet. Type your meal in below.")); return; }
      if (!r.found) { setNote(t("We couldn't see a meal in that photo. Try again, or type it in.")); return; }
      haptic.success();
      setName(r.name ?? ""); setKcal(String(r.kcal ?? "")); setProtein(r.proteinG != null ? String(r.proteinG) : ""); setCarbs(r.carbsG != null ? String(r.carbsG) : ""); setFat(r.fatG != null ? String(r.fatG) : "");
      setFromPhoto(true); setNote(t("This is a rough estimate from the photo. Please check the numbers."));
    },
    onError: e => showError("Couldn't read that photo", e),
  });

  const kcalN = whole(kcal);
  const valid = name.trim().length > 0 && !!kcalN && kcalN > 0 && kcalN <= 5000;
  const save = useMutation({
    mutationFn: () => post("/food", { name: name.trim(), kcal: kcalN, proteinG: whole(protein), carbsG: whole(carbs), fatG: whole(fat), meal, estimated: fromPhoto }),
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

  return (
    <Screen>
      <Header title={t("Log food")} subtitle={t("Saved to your Health Vault")} back />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
          <Pressable onPress={pick} disabled={scan.isPending} accessibilityRole="button" accessibilityLabel={t("Scan your meal")}
            style={({ pressed }) => ({ alignItems: "center", paddingVertical: 22, borderRadius: radius.xl, backgroundColor: "#E3EEFF", marginBottom: 14, opacity: pressed || scan.isPending ? 0.7 : 1 })}>
            <Ionicons name={scan.isPending ? "hourglass-outline" : "camera"} size={38} color="#2D7FF9" />
            <Text style={{ fontWeight: "800", fontSize: 17, marginTop: 8 }}>{scan.isPending ? t("Reading your meal...") : t("Scan your meal")}</Text>
            <Text style={{ color: colors.muted, marginTop: 2, fontSize: 13 }}>{t("A photo gives a rough calorie estimate")}</Text>
          </Pressable>

          {!!note && <Card style={{ padding: 12, marginBottom: 14, backgroundColor: colors.warnSoft }}><Text style={{ color: colors.warnText, lineHeight: 19 }}>{note}</Text></Card>}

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
          <Button title={t("Save to Health Vault")} icon="checkmark" disabled={!valid} loading={save.isPending} onPress={() => save.mutate()} />
          <Text style={{ color: colors.faint, fontSize: 12, marginTop: 10, textAlign: "center" }}>{t("Estimates are not medical advice. Your photo is not stored.")}</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
