import { Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post } from "../api";
import { showError } from "../alert";
import { haptic } from "../haptics";
import { useAuth } from "../auth";
import { t } from "../ui";
import { colors, gradients, radius } from "../theme";
import type { Circle, OkState } from "../types";
import { Text } from "./Text";
import { TodayCard } from "./TodayCard";
import type { IconName } from "./ui";

const greeting = () => { const h = new Date().getHours(); return t(h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"); };

function Tile({ icon, label, grad, onPress, onLongPress, big }: { icon: IconName; label: string; grad: readonly [string, string, ...string[]]; onPress?: () => void; onLongPress?: () => void; big?: boolean }) {
  return (
    <Pressable onPress={onPress && (() => { haptic.tap(); onPress(); })} onLongPress={onLongPress} delayLongPress={600} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => ({ width: big ? "100%" : "48%", borderRadius: radius.xl, overflow: "hidden", transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <LinearGradient colors={grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: big ? 130 : 132, alignItems: "center", justifyContent: "center", gap: 8, padding: 12 }}>
        <Ionicons name={icon} size={big ? 46 : 40} color="#fff" />
        <Text style={{ color: "#fff", fontWeight: "800", fontSize: big ? 24 : 19, textAlign: "center" }}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

/** Simple mode: a few huge buttons for the things grandparents use most. */
export function SimpleHome() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const ok = useQuery({ queryKey: ["ok"], queryFn: () => get<OkState>("/ok") });
  const circles = useQuery({ queryKey: ["circles"], queryFn: () => get<Circle[]>("/circles") });
  const family = circles.data?.find(c => c.type === "Family") ?? circles.data?.[0];
  const tap = useMutation({ mutationFn: () => post("/ok"), onSuccess: () => { haptic.success(); qc.invalidateQueries({ queryKey: ["ok"] }); qc.invalidateQueries({ queryKey: ["home-today"] }); }, onError: e => showError("Couldn't send", e) });
  const done = !!ok.data?.doneToday;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 70, gap: 14 }}>
      <View>
        <Text style={{ color: colors.muted, fontSize: 16, fontWeight: "600" }}>{greeting()},</Text>
        <Text style={{ fontSize: 30, fontWeight: "800", letterSpacing: -0.5 }}>{user?.name.split(" ")[0]}</Text>
      </View>
      <Tile big icon={done ? "checkmark-circle" : "hand-left"} label={done ? t("Done today") : t("I'm OK")} grad={done ? gradients.success : gradients.primary} onPress={() => tap.mutate()} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 14 }}>
        <Tile icon="warning" label={t("Call for help")} grad={gradients.danger} onPress={() => router.push("/sos")} />
        <Tile icon="chatbubbles" label={t("Family chat")} grad={gradients.ocean} onPress={() => (family ? router.push(`/chat/${family.id}`) : router.push("/circles"))} />
        <Tile icon="medkit" label={t("Medicines")} grad={gradients.sunrise} onPress={() => router.push("/health/me")} />
        <Tile icon="images" label={t("Photos")} grad={gradients.success} onPress={() => router.push("/albums")} />
      </View>
      <View style={{ marginHorizontal: -16 }}><TodayCard /></View>
    </ScrollView>
  );
}
