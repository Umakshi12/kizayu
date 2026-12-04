import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { del, get } from "../api";
import { showAlert, showError } from "../alert";
import { haptic } from "../haptics";
import { t } from "../ui";
import { Text } from "../components/Text";
import { Button, Card, Empty, ErrorView, Header, Loading, Screen, SectionHeader } from "../components/ui";
import { colors } from "../theme";
import type { FoodDay, FoodItem, Meal } from "../types";

const MEALS: Meal[] = ["breakfast", "lunch", "dinner", "snack"];
const ICON: Record<Meal, keyof typeof Ionicons.glyphMap> = { breakfast: "cafe", lunch: "restaurant", dinner: "moon", snack: "nutrition" };

export function MealRow({ f, onDelete }: { f: FoodItem; onDelete?: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 }}>
      <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: "#FFF1E5", alignItems: "center", justifyContent: "center" }}><Ionicons name={ICON[f.meal]} size={20} color="#F2711C" /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: "700" }} numberOfLines={1}>{f.name}</Text>
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 1 }}>{f.kcal} kcal{f.proteinG != null ? ` • ${f.proteinG}g ${t("protein")}` : ""}{f.estimated ? ` • ${t("estimate")}` : ""}</Text>
      </View>
      {onDelete && <Pressable onPress={onDelete} hitSlop={10} accessibilityRole="button" accessibilityLabel={`${t("Delete")} ${f.name}`}><Ionicons name="trash-outline" size={20} color={colors.faint} /></Pressable>}
    </View>
  );
}

/** Today's meals with totals. */
export default function Food() {
  const qc = useQueryClient();
  const day = useQuery({ queryKey: ["food", "today"], queryFn: () => get<FoodDay>("/food") });
  const [busy, setBusy] = useState<string | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => { setBusy(id); return del(`/food/${id}`); },
    onSuccess: () => { haptic.tap(); qc.invalidateQueries({ queryKey: ["food"] }); },
    onError: e => showError("Couldn't delete", e),
    onSettled: () => setBusy(null),
  });
  const ask = (f: FoodItem) => showAlert(t("Delete this meal?"), f.name, [{ text: t("Cancel"), style: "cancel" }, { text: t("Delete"), style: "destructive", onPress: () => remove.mutate(f.id) }]);
  const d = day.data;
  return (
    <Screen>
      <Header title={t("Food today")} subtitle={t("From your Health Vault")} back />
      {day.isLoading ? <Loading /> : day.error ? <ErrorView error={day.error} onRetry={() => day.refetch()} /> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
          <Card style={{ padding: 16, backgroundColor: "#FFF4EA" }}>
            <Text style={{ color: colors.muted }}>{t("Eaten today")}</Text>
            <Text style={{ fontSize: 34, fontWeight: "800", marginTop: 2 }}>{d?.totals.kcal ?? 0} <Text style={{ fontSize: 16, fontWeight: "600" }}>kcal</Text></Text>
            <View style={{ flexDirection: "row", gap: 18, marginTop: 8 }}>
              {([["Protein", d?.totals.proteinG], ["Carbs", d?.totals.carbsG], ["Fat", d?.totals.fatG]] as [string, number | undefined][]).map(([k, v]) => (
                <View key={k}><Text style={{ fontWeight: "800", fontSize: 17 }}>{v ?? 0}g</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{t(k)}</Text></View>
              ))}
            </View>
          </Card>
          <Button title={t("Log food")} icon="camera" onPress={() => router.push("/food-add")} style={{ marginTop: 14 }} />
          {!d?.items.length ? (
            <Card style={{ marginTop: 14 }}><Empty compact icon="restaurant-outline" title={t("No meals yet")} text={t("Scan or type what you eat and it shows up here.")} /></Card>
          ) : MEALS.filter(m => d.items.some(i => i.meal === m)).map(m => (
            <View key={m}>
              <SectionHeader title={t(m[0].toUpperCase() + m.slice(1))} />
              <Card style={{ paddingHorizontal: 14, paddingVertical: 2 }}>
                {d.items.filter(i => i.meal === m).map(f => <View key={f.id} style={{ opacity: busy === f.id ? 0.4 : 1 }}><MealRow f={f} onDelete={() => ask(f)} /></View>)}
              </Card>
            </View>
          ))}
        </ScrollView>
      )}
    </Screen>
  );
}
