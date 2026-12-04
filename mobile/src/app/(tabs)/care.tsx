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
import { Avatar, Button, Card, Field, IconButton, IconName, Pill, Screen, SectionHeader } from "../../components/ui";
import { Logo } from "../../components/Logo";
import { APP_NAME } from "../../config";
import { useNotifications } from "../../hooks";
import { colors, radius, shadow } from "../../theme";
import type { FitnessSummary, FoodDay, Habit } from "../../types";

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

function useSummary() {
  const tz = new Date().getTimezoneOffset();
  return useQuery({ queryKey: ["fitness", "summary"], queryFn: () => get<FitnessSummary>(`/activities/summary?tz=${tz}`) });
}

/** Steps ring, calories, distance and the week's bars in one card. */
function SummaryCard() {
  const q = useSummary();
  const today = q.data?.today;
  const days = q.data?.days ?? [];
  const steps = today?.steps ?? 0;
  const max = Math.max(1, ...days.map(d => d.distanceM));
  return (
    <Card style={{ padding: 14, backgroundColor: "#EAF8F6" }}>
      <Pressable onPress={() => router.push("/fitness")} accessibilityRole="button" accessibilityLabel={t("View details")} style={{ alignSelf: "flex-end", marginBottom: 2 }}>
        <Text style={{ color: colors.primary, fontWeight: "700" }}>{t("View details")} →</Text>
      </Pressable>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Ring size={124} width={11} pct={steps / STEP_GOAL} color={TEAL} track="#CDEBE7">
          <Ionicons name="footsteps" size={18} color={TEAL} />
          <Text style={{ fontSize: 24, fontWeight: "800" }}>{steps.toLocaleString()}</Text>
          <Text style={{ color: colors.muted, fontSize: 11 }}>/ {STEP_GOAL.toLocaleString()} {t("steps")}</Text>
        </Ring>
        <View style={{ width: 1, alignSelf: "stretch", backgroundColor: "#C4E4E0" }} />
        <View style={{ gap: 12, minWidth: 54 }}>
          <View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Ionicons name="flame" size={18} color="#F2711C" /><Text style={{ fontSize: 18, fontWeight: "800" }}>{today?.calories ?? 0}</Text></View>
            <Text style={{ color: colors.muted, fontSize: 12 }}>kcal</Text>
          </View>
          <View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Ionicons name="location" size={18} color="#1E9BF0" /><Text style={{ fontSize: 18, fontWeight: "800" }}>{((today?.distanceM ?? 0) / 1000).toFixed(1)}</Text></View>
            <Text style={{ color: colors.muted, fontSize: 12 }}>km</Text>
          </View>
        </View>
        <View style={{ width: 1, alignSelf: "stretch", backgroundColor: "#C4E4E0" }} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", height: 82 }}>
            {days.map((d, i) => (
              <View key={d.date} style={{ width: 10, height: Math.max(5, Math.round((d.distanceM / max) * 80)), borderRadius: 5, backgroundColor: i === days.length - 1 ? "#12A58F" : "#9ADBD0" }} />
            ))}
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
            {days.map(d => <Text key={d.date} style={{ width: 10, textAlign: "center", color: colors.muted, fontSize: 9 }} numberOfLines={1}>{dayName(d.date).slice(0, 1)}</Text>)}
          </View>
        </View>
      </View>
    </Card>
  );
}

function useWater() {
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
  return { count, target, done, add };
}

function ActionTile({ icon, tint, bg, label, caption, onPress }: { icon: IconName; tint: string; bg: string; label: string; caption?: string; onPress: () => void }) {
  return (
    <Pressable onPress={() => { haptic.tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={caption ? `${label}. ${caption}` : label}
      style={({ pressed }) => ({ flex: 1, alignItems: "center", paddingVertical: 14, paddingHorizontal: 4, borderRadius: radius.xl, backgroundColor: bg, opacity: pressed ? 0.75 : 1 })}>
      <Ionicons name={icon} size={30} color={tint} />
      <Text style={{ fontWeight: "700", fontSize: 13, marginTop: 8, textAlign: "center" }}>{label}</Text>
      {!!caption && <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>{caption}</Text>}
    </Pressable>
  );
}

function FoodToday() {
  const q = useQuery({ queryKey: ["food", "today"], queryFn: () => get<FoodDay>("/food") });
  const items = q.data?.items ?? [];
  const last = items.at(-1);
  return (
    <View style={{ marginTop: 14, padding: 14, borderRadius: radius.xl, backgroundColor: "#FFF2E8" }}>
      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
        <Ionicons name="restaurant" size={22} color="#8A4B2A" />
        <Text style={{ flex: 1, fontWeight: "800", fontSize: 18, marginLeft: 8 }}>{t("Food Today")}</Text>
        <Pressable onPress={() => router.push("/food")} accessibilityRole="button"><Text style={{ color: colors.primary, fontWeight: "700" }}>{t("View all")} →</Text></Pressable>
      </View>
      <Pressable onPress={() => router.push(last ? "/food" : "/food-add")} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 54, height: 54, borderRadius: 16, backgroundColor: "#FFE0C7", alignItems: "center", justifyContent: "center" }}><Ionicons name={last ? "fast-food" : "camera"} size={26} color="#F2711C" /></View>
        <View style={{ flex: 1 }}>
          {last ? (
            <>
              <Text style={{ fontWeight: "800", fontSize: 16 }} numberOfLines={1}>{last.name}</Text>
              <Text style={{ color: colors.muted, marginTop: 2 }}>{last.kcal} kcal{last.proteinG != null ? ` • ${last.proteinG}g ${t("protein")}` : ""}</Text>
              <Text style={{ color: colors.muted, fontSize: 12, marginTop: 1 }}>{t("Today")}: {q.data?.totals.kcal} kcal</Text>
            </>
          ) : (
            <>
              <Text style={{ fontWeight: "800", fontSize: 16 }}>{t("Log your first meal")}</Text>
              <Text style={{ color: colors.muted, marginTop: 2 }}>{t("Snap your plate for a rough calorie estimate")}</Text>
            </>
          )}
        </View>
        {last && <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#DDF5E7", paddingHorizontal: 10, paddingVertical: 8, borderRadius: 16 }}><Ionicons name="checkmark-circle" size={16} color={colors.success} /><Text style={{ color: colors.successText, fontWeight: "700", fontSize: 12 }}>{t("In Health Vault")}</Text></View>}
      </Pressable>
    </View>
  );
}

function QuickActions({ medsDue }: { medsDue: number }) {
  const w = useWater();
  return (
    <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
      <ActionTile icon="camera" tint="#2D7FF9" bg="#E3EEFF" label={t("Log Food")} caption={t("Scan")} onPress={() => router.push("/food-add")} />
      <ActionTile icon="water" tint="#1E9BF0" bg="#E1F2FD" label={t("Drink Water")} caption={`${w.count}/${w.target}`} onPress={() => { if (!w.done && !w.add.isPending) w.add.mutate(); }} />
      <ActionTile icon="walk" tint="#17B8A6" bg="#E2F6F3" label={t("Log Activity")} onPress={() => router.push("/fitness")} />
      <ActionTile icon="medkit" tint="#6C63FF" bg="#ECEBFF" label={t("Track Medicines")} caption={medsDue ? t("{n} due today", { n: medsDue }) : t("All taken")} onPress={() => router.push("/health/me")} />
    </View>
  );
}

/** One plain sentence about how today compares with your recent days. */
function Insights() {
  const q = useSummary();
  const today = q.data?.today, days = q.data?.days ?? [];
  if (!q.data) return null;
  const before = days.slice(0, -1).filter(d => d.distanceM > 0);
  const avg = before.length ? before.reduce((s, d) => s + d.distanceM, 0) / before.length : 0;
  const steps = today?.steps ?? 0;
  const pct = avg > 0 && today ? Math.round(((today.distanceM - avg) / avg) * 100) : null;
  const title = steps >= STEP_GOAL ? t("Goal reached!") : steps === 0 ? t("Let's get moving") : pct !== null && pct < -10 ? t("A slower day") : t("You're on track!");
  const text = steps === 0 ? t("Track a walk to see how your day compares.") : t("You walked {n} steps today.", { n: steps.toLocaleString() });
  const up = pct !== null && pct >= 0;
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 20, marginBottom: 8 }}>
        <Ionicons name="stats-chart" size={20} color="#6C63FF" />
        <Text style={{ flex: 1, fontWeight: "800", fontSize: 18, marginLeft: 8 }}>{t("Health Insights")}</Text>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: radius.xl, backgroundColor: "#EEEBFF" }}>
        <Ionicons name="bulb-outline" size={34} color={colors.text} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "800", fontSize: 17 }}>{title}</Text>
          <Text style={{ color: colors.muted, marginTop: 2 }}>{text}</Text>
        </View>
        {pct !== null && steps > 0 && (
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Ionicons name={up ? "arrow-up" : "arrow-down"} size={14} color={up ? TEAL : colors.warn} />
            <Text style={{ color: up ? TEAL : colors.warn, fontWeight: "800" }}>{Math.abs(pct)}%</Text>
          </View>
        )}
      </View>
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
  const n = useNotifications();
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
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 10 }}>
          <Logo size={38} />
          <Text style={{ flex: 1, fontSize: 24, fontWeight: "800", letterSpacing: -0.4 }}>{APP_NAME}</Text>
          <IconButton icon="search" label={t("Search")} onPress={() => router.push("/search")} />
          <IconButton icon="notifications-outline" label={n.data?.unread ? `${t("Notifications")}, ${n.data.unread}` : t("Notifications")} badge={n.data?.unread} onPress={() => router.push("/notifications")} />
          <Pressable onPress={() => router.navigate("/profile")} accessibilityLabel={t("Your profile")}><Avatar uri={user?.avatarUrl} name={user?.name} size={42} /></Pressable>
        </View>
        <Text style={{ fontSize: 30, fontWeight: "800", letterSpacing: -0.6, marginTop: 14, lineHeight: 36 }}>{greeting()},{"\n"}{user?.name.split(" ")[0]}! 🌸</Text>
        <Text style={{ color: colors.muted, marginTop: 6, marginBottom: 16 }}>{t("Take care, you're doing great today")} 💜</Text>

        <SummaryCard />
        <FoodToday />
        <QuickActions medsDue={medsDue} />
        <Insights />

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
