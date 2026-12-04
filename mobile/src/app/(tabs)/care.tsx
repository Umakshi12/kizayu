import { useState } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as SecureStore from "expo-secure-store";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post, put } from "../../api";
import { showError } from "../../alert";
import { useAuth } from "../../auth";
import { haptic } from "../../haptics";
import { t } from "../../ui";
import { Text } from "../../components/Text";
import { Button, Card, Field, IconName, Pill, Screen, SectionHeader } from "../../components/ui";
import { colors, radius, shadow } from "../../theme";
import type { FitnessSummary, Habit } from "../../types";

const STEP_GOAL = 8000;
const TEAL = "#17B8A6";
const DISMISS_KEY = "kz_body_card_dismissed";
const dismissed = () => { try { return (Platform.OS === "web" ? globalThis.localStorage?.getItem(DISMISS_KEY) : SecureStore.getItem(DISMISS_KEY)) === "1"; } catch { return false; } };
const setDismissed = () => { try { if (Platform.OS === "web") globalThis.localStorage?.setItem(DISMISS_KEY, "1"); else void SecureStore.setItemAsync(DISMISS_KEY, "1"); } catch { /* best effort */ } };

/** A progress ring drawn with plain views (no extra native library), so it works in the app that is already installed. */
function Ring({ size, width, pct, color, track, children }: { size: number; width: number; pct: number; color: string; track: string; children?: React.ReactNode }) {
  const deg = Math.min(1, Math.max(0, pct)) * 360;
  const first = Math.min(deg, 180), second = Math.max(0, deg - 180);
  const half = { position: "absolute" as const, top: 0, width: size / 2, height: size, overflow: "hidden" as const };
  const circle = { position: "absolute" as const, top: 0, width: size, height: size, borderRadius: size / 2, borderWidth: width, borderColor: "transparent" };
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View style={{ ...circle, left: 0, borderColor: track }} />
      {first > 0 && <View style={{ ...half, left: size / 2 }}>
        <View style={{ ...circle, left: -size / 2, borderTopColor: color, borderRightColor: color, transform: [{ rotate: `${-135 + first}deg` }] }} />
      </View>}
      {second > 0 && <View style={{ ...half, left: 0 }}>
        <View style={{ ...circle, left: 0, borderBottomColor: color, borderLeftColor: color, transform: [{ rotate: `${-135 + second}deg` }] }} />
      </View>}
      {children}
    </View>
  );
}

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dayName = (ymd: string) => DAY[new Date(`${ymd}T12:00:00`).getDay()];

function StepsCard() {
  const tz = new Date().getTimezoneOffset();
  const q = useQuery({ queryKey: ["fitness", "summary"], queryFn: () => get<FitnessSummary>(`/activities/summary?tz=${tz}`) });
  const today = q.data?.today;
  const steps = today?.steps ?? 0;
  return (
    <Card style={{ padding: 18, backgroundColor: "#E6F7F5" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <Ring size={140} width={13} pct={steps / STEP_GOAL} color={TEAL} track="#CDEBE7">
          <Ionicons name="footsteps" size={22} color={TEAL} />
          <Text style={{ fontSize: 28, fontWeight: "800", marginTop: 2 }}>{steps.toLocaleString()}</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>/ {STEP_GOAL.toLocaleString()} {t("steps")}</Text>
        </Ring>
        <View style={{ width: 1, alignSelf: "stretch", backgroundColor: "#C4E4E0" }} />
        <View style={{ flex: 1, gap: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Ionicons name="location" size={24} color="#1E9BF0" />
            <Text style={{ fontSize: 24, fontWeight: "800" }}>{((today?.distanceM ?? 0) / 1000).toFixed(1)}<Text style={{ fontSize: 15, fontWeight: "600" }}> km</Text></Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Ionicons name="flame" size={24} color="#F2711C" />
            <Text style={{ fontSize: 24, fontWeight: "800" }}>{today?.calories ?? 0}<Text style={{ fontSize: 15, fontWeight: "600" }}> kcal</Text></Text>
          </View>
        </View>
      </View>
    </Card>
  );
}

function WeekCard() {
  const tz = new Date().getTimezoneOffset();
  const q = useQuery({ queryKey: ["fitness", "summary"], queryFn: () => get<FitnessSummary>(`/activities/summary?tz=${tz}`) });
  const days = q.data?.days ?? [];
  const max = Math.max(1, ...days.map(d => d.distanceM));
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 20, marginBottom: 10 }}>
        <Ionicons name="stats-chart" size={20} color={colors.primary} />
        <Text style={{ flex: 1, fontWeight: "800", fontSize: 17, marginLeft: 8 }}>{t("Weekly Activity")}</Text>
        <Pressable onPress={() => router.push("/fitness")} accessibilityRole="button"><Text style={{ color: colors.primary, fontWeight: "700" }}>{t("See details")} →</Text></Pressable>
      </View>
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", height: 92, paddingHorizontal: 4 }}>
        {days.map((d, i) => (
          <View key={d.date} style={{ flex: 1, alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
            <View style={{ width: 26, height: Math.max(6, Math.round((d.distanceM / max) * 76)), borderRadius: 7, backgroundColor: i === days.length - 1 ? colors.primary : "#8EC3F7" }} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 4, marginTop: 6, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 6 }}>
        {days.map(d => <Text key={d.date} style={{ flex: 1, textAlign: "center", color: colors.muted, fontSize: 12 }}>{dayName(d.date)}</Text>)}
      </View>
    </View>
  );
}

function WaterCard() {
  const qc = useQueryClient();
  const habits = useQuery({ queryKey: ["habits"], queryFn: () => get<Habit[]>("/habits") });
  const water = (habits.data ?? []).find(h => /water/i.test(h.title));
  const target = water?.target ?? 8, count = water?.todayCount ?? 0, done = !!water && count >= target;
  const add = useMutation({
    mutationFn: async () => {
      const h = water ?? await post<Habit>("/habits", { title: "Drink water", icon: "water", target: 8, days: "0123456" });
      return post<Habit>(`/habits/${h.id}/check`, { undo: false });
    },
    onSuccess: () => { haptic.success(); qc.invalidateQueries({ queryKey: ["habits"] }); qc.invalidateQueries({ queryKey: ["home-today"] }); },
    onError: e => showError("Couldn't update water", e),
  });
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 16, marginTop: 14, borderRadius: radius.xl, backgroundColor: "#ECEBFF" }}>
      <Ionicons name="water" size={34} color="#2D7FF9" />
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.muted, fontSize: 14 }}>{t("Hydration")}</Text>
        <Text style={{ fontSize: 22, fontWeight: "800", marginTop: 2 }}>{count} <Text style={{ fontSize: 16, fontWeight: "600" }}>/ {target} {t("glasses")}</Text></Text>
      </View>
      <Pressable onPress={() => { if (!done) add.mutate(); }} disabled={add.isPending || done} accessibilityRole="button" accessibilityLabel={t("Add a glass of water")}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: done ? colors.success : colors.primary, paddingHorizontal: 18, height: 48, borderRadius: 24, opacity: pressed || add.isPending ? 0.7 : 1 })}>
        <Ionicons name={done ? "checkmark" : "add"} size={20} color="#fff" />
        <Text style={{ color: "#fff", fontWeight: "800" }}>{done ? t("Goal reached") : t("Glass")}</Text>
      </Pressable>
    </View>
  );
}

type Body = { gender: string | null; heightCm: number | null; weightKg: number | null };
function BodyCard() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["body"], queryFn: () => get<Body>("/prefs/body") });
  const [hide, setHide] = useState(dismissed());
  const [sex, setSex] = useState<string | null>(null);
  const [h, setH] = useState(""), [w, setW] = useState("");
  const save = useMutation({
    mutationFn: () => put<Body>("/prefs/body", { gender: (sex ?? q.data?.gender ?? undefined) as never, heightCm: h ? Number(h) : undefined, weightKg: w ? Number(w) : undefined }),
    onSuccess: () => { haptic.success(); qc.invalidateQueries({ queryKey: ["body"] }); },
    onError: e => showError("Couldn't save", e),
  });
  const b = q.data;
  if (hide || !b || (b.heightCm && b.weightKg && b.gender)) return null;
  const sexNow = sex ?? b.gender;
  const hv = h ? Number(h) : b.heightCm, wv = w ? Number(w) : b.weightKg;
  const ok = !!sexNow && !!hv && hv >= 50 && hv <= 250 && !!wv && wv >= 10 && wv <= 300;
  return (
    <Card style={{ marginTop: 14, padding: 16, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "800", fontSize: 18 }}>{t("Complete your profile")}</Text>
          <Text style={{ color: colors.muted, marginTop: 2 }}>{t("Helps us personalise your health numbers. Only you can see this.")}</Text>
        </View>
        <Pressable onPress={() => { setDismissed(); setHide(true); }} hitSlop={10} accessibilityLabel={t("Dismiss")}><Ionicons name="close" size={22} color={colors.muted} /></Pressable>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Text style={{ fontWeight: "700", width: 56 }}>{t("Sex")}</Text>
        {(["Female", "Male", "Other"] as const).map(x => <Pill key={x} label={t(x)} active={sexNow === x} onPress={() => setSex(x)} />)}
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}><Field label={`${t("Height")} (cm)`} value={h || (b.heightCm ? String(b.heightCm) : "")} onChangeText={setH} keyboardType="number-pad" placeholder="165" maxLength={3} /></View>
        <View style={{ flex: 1 }}><Field label={`${t("Weight")} (kg)`} value={w || (b.weightKg ? String(b.weightKg) : "")} onChangeText={setW} keyboardType="number-pad" placeholder="60" maxLength={3} /></View>
      </View>
      <Button title={t("Save profile")} disabled={!ok} loading={save.isPending} onPress={() => save.mutate()} />
    </Card>
  );
}

type Tile = { label: string; caption: string; icon: IconName; href: string; tint: string; bg: string; warn?: boolean };
const greeting = () => { const hr = new Date().getHours(); return t(hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening"); };

/** The Health tab: your own numbers first, then medicines, safety and your family. */
export default function Health() {
  const { user } = useAuth();
  const today = useQuery({ queryKey: ["home-today"], queryFn: () => get<{ items: { kind: string; done: boolean }[] }>("/home/today") });
  const medsDue = (today.data?.items ?? []).filter(i => i.kind === "medicine" && !i.done).length;
  const tiles: Tile[] = [
    { label: "Medicines", caption: medsDue ? t("{n} due today", { n: medsDue }) : t("All taken"), icon: "medkit", href: "/health/me", tint: "#E0559A", bg: colors.pinkSoft },
    { label: "Health Vault", caption: t("Vitals & records"), icon: "pulse", href: "/health/me", tint: colors.primary, bg: colors.primarySoft },
    { label: "Emergency", caption: t("Get help"), icon: "alert", href: "/sos", tint: "#fff", bg: colors.danger, warn: true },
    { label: "Care Tips", caption: t("For a healthy life"), icon: "heart", href: "/care-tips", tint: "#E5484D", bg: colors.dangerSoft },
  ];
  return (
    <Screen tab>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 40 }}>
        <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 10 }}>
          <Text style={{ flex: 1, fontSize: 34, fontWeight: "800", letterSpacing: -0.8 }}>{t("Your health")}</Text>
          <Pressable onPress={() => router.navigate("/profile")} accessibilityRole="button" accessibilityLabel={t("Settings")} hitSlop={8}
            style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}><Ionicons name="settings-outline" size={26} color={colors.text} /></Pressable>
        </View>
        <Text style={{ fontWeight: "800", fontSize: 18, marginTop: 6 }}>{greeting()}, {user?.name.split(" ")[0]}!</Text>
        <Text style={{ color: colors.muted, marginTop: 2, marginBottom: 16 }}>{t("Keep going, you're doing great")} 💙</Text>

        <StepsCard />
        <WeekCard />
        <WaterCard />

        <Card onPress={() => router.push("/fitness")} style={{ marginTop: 14, flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: "#E1F5EA", alignItems: "center", justifyContent: "center" }}><Ionicons name="walk" size={24} color={colors.success} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "800" }}>{t("Start a walk or run")}</Text>
            <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>{t("Steps, distance and calories come from the walks and runs you track here")}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.faint} />
        </Card>

        <BodyCard />

        <SectionHeader title={t("Care and safety")} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {tiles.map(q => (
            <Pressable key={q.label} onPress={() => { q.warn ? haptic.warning() : haptic.tap(); router.push(q.href as never); }} accessibilityRole="button" accessibilityLabel={q.label}
              style={({ pressed }) => ({ width: "47.8%", alignItems: "center", paddingVertical: 18, paddingHorizontal: 10, borderRadius: radius.xl, backgroundColor: q.warn ? colors.dangerSoft : colors.card, opacity: pressed ? 0.8 : 1, ...shadow })}>
              <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: q.warn ? colors.danger : q.bg }}>
                <Ionicons name={q.icon} size={26} color={q.warn ? "#fff" : q.tint} />
              </View>
              <Text style={{ fontWeight: "800", fontSize: 15, marginTop: 10, color: q.warn ? colors.danger : colors.text }}>{t(q.label)}</Text>
              <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2, textAlign: "center" }} numberOfLines={1}>{q.caption}</Text>
            </Pressable>
          ))}
        </View>

        <Card onPress={() => router.push("/family")} style={{ marginTop: 14, flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}><Ionicons name="people" size={24} color={colors.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "800" }}>{t("Family Care")}</Text>
            <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>{t("See how everyone is doing")}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.faint} />
        </Card>
        <Card onPress={() => router.push("/more")} style={{ marginTop: 10, flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: colors.greySoft, alignItems: "center", justifyContent: "center" }}><Ionicons name="apps" size={24} color={colors.muted} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "800" }}>{t("More")}</Text>
            <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>{t("Calendar, expenses, study, games and more")}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.faint} />
        </Card>
      </ScrollView>
    </Screen>
  );
}
