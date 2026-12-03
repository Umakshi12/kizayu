import { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { get, mediaUrl, patch } from "../../api";
import { useAuth } from "../../auth";
import { haptic } from "../../haptics";
import { SosBanner } from "../../components/SosBanner";
import { OkFamilyCard } from "../../components/OkFamilyCard";
import { t } from "../../ui";
import { Text } from "../../components/Text";
import { Avatar, Card, Empty, ErrorView, GradientCard, Header, IconName, IconTile, Loading, Pill, Screen, SectionHeader, timeAgo } from "../../components/ui";
import { colors, gradients, radius, shadow, statusColor } from "../../theme";
import type { Circle, Pulse, Status } from "../../types";

const EVENT_ICON: Record<string, { name: IconName; color: string; bg: string }> = {
  completed: { name: "checkmark-circle", color: colors.success, bg: colors.successSoft },
  appointment: { name: "calendar", color: colors.primary, bg: colors.primarySoft },
  photo: { name: "image", color: "#E0559A", bg: colors.pinkSoft },
  alert: { name: "warning", color: colors.warn, bg: colors.warnSoft },
};

const QUICK: { label: string; caption: string; icon: IconName; href: string; tint: string; bg: string; warn?: boolean }[] = [
  { label: "Medicines", caption: "", icon: "medkit", href: "/health/me", tint: "#E0559A", bg: colors.pinkSoft },
  { label: "Health", caption: "Track & monitor", icon: "pulse", href: "/health/me", tint: colors.primary, bg: colors.primarySoft },
  { label: "Emergency", caption: "Get help", icon: "alert", href: "/sos", tint: "#fff", bg: colors.danger, warn: true },
  { label: "Care Tips", caption: "For a healthy life", icon: "heart", href: "/care-tips", tint: "#E5484D", bg: colors.dangerSoft },
];

type Tool = { label: string; caption: string; icon: IconName; href: string; grad: readonly [string, string, ...string[]] };
const SECTIONS: { title: string; tools: Tool[] }[] = [
  { title: "Health and safety", tools: [
    { label: "Health Vault", caption: "Vitals & medicines", icon: "pulse", href: "/health/me", grad: gradients.danger },
    { label: "Family Doctor", caption: "Records & chat", icon: "medical", href: "/doctor", grad: gradients.success },
    { label: "Safety", caption: "Location & SOS", icon: "shield-checkmark", href: "/safety", grad: gradients.ocean },
    { label: "Safe walk", caption: "Timer that alerts family", icon: "timer", href: "/checkin", grad: gradients.sunrise },
    { label: "Emergency card", caption: "Blood group & contacts", icon: "id-card", href: "/emergency", grad: gradients.danger },
    { label: "Daily I'm OK", caption: "Family is told if missed", icon: "hand-left", href: "/ok", grad: gradients.success },
  ] },
  { title: "Together", tools: [
    { label: "Calendar", caption: "Birthdays & plans", icon: "calendar", href: "/calendar", grad: gradients.ocean },
    { label: "Meetings", caption: "Google Calendar & calls", icon: "videocam", href: "/meetings", grad: gradients.success },
    { label: "Family lists", caption: "Groceries & to-dos", icon: "cart", href: "/lists", grad: gradients.success },
    { label: "Chores & rewards", caption: "Points for helping", icon: "star", href: "/chores", grad: gradients.sunrise },
    { label: "Photo albums", caption: "Trips & memories", icon: "images", href: "/albums", grad: gradients.danger },
  ] },
  { title: "Money", tools: [
    { label: "Expenses", caption: "Spending & limits", icon: "wallet", href: "/expenses", grad: gradients.sunrise },
    { label: "Add expense", caption: "Quick add", icon: "add-circle", href: "/expense-add", grad: gradients.success },
    { label: "Split bills", caption: "Who owes whom", icon: "people-circle", href: "/split", grad: gradients.ocean },
  ] },
  { title: "Move and play", tools: [
    { label: "Fitness", caption: "Walks, runs & challenges", icon: "walk", href: "/fitness", grad: gradients.sunrise },
    { label: "Badges", caption: "Streaks & wins", icon: "ribbon", href: "/badges", grad: gradients.success },
    { label: "Games", caption: "Play together", icon: "game-controller", href: "/games", grad: gradients.ocean },
  ] },
];

export default function Care() {
  const { user, refresh } = useAuth();
  const circles = useQuery({ queryKey: ["circles"], queryFn: () => get<Circle[]>("/circles") });
  const [circleId, setCircleId] = useState<string | null>(null);
  useEffect(() => {
    if (!circleId && circles.data?.length) setCircleId((circles.data.find(c => c.type === "Family") ?? circles.data[0]).id);
  }, [circles.data, circleId]);
  const circle = circles.data?.find(c => c.id === circleId);

  const pulse = useQuery({ queryKey: ["pulse", circleId], enabled: !!circleId, queryFn: () => get<Pulse>(`/pulse/${circleId}`), refetchInterval: 30_000 });

  const cycleStatus = async () => {
    const order: Status[] = ["Active", "All good", "Busy"];
    const next = order[(order.indexOf(user?.status ?? "Active") + 1) % order.length];
    haptic.select();
    await patch("/me", { status: next });
    await refresh();
    pulse.refetch();
  };

  const today = useQuery({ queryKey: ["home-today"], queryFn: () => get<{ items: { kind: string; done: boolean }[] }>("/home/today") });
  const medsDue = (today.data?.items ?? []).filter(i => i.kind === "medicine" && !i.done).length;
  const allGood = pulse.data?.summary !== "needs_attention";
  const alone = (circle?.members.length ?? 1) <= 1; // nobody to report on yet
  const others = (pulse.data?.members ?? []).filter(m => m.id !== user?.id);

  return (
    <Screen tab>
      <Header title={t("Family Care")} subtitle={circle ? circle.name : undefined}
        right={circleId ? <Pressable onPress={() => router.push(`/chat/${circleId}`)} accessibilityLabel="Open family chat"
          style={{ width: 42, height: 42, borderRadius: 21, overflow: "hidden" }}><IconTile icon="chatbubbles" gradient={gradients.primary} size={42} /></Pressable> : undefined} />
      {circles.isLoading ? <Loading /> : circles.error ? <ErrorView error={circles.error} onRetry={() => circles.refetch()} /> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}>
          {(circles.data?.length ?? 0) > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 14 }}>
              {circles.data!.map(c => <Pill key={c.id} label={c.name} active={c.id === circleId} onPress={() => setCircleId(c.id)} />)}
            </ScrollView>
          )}

          <SosBanner />

          <View style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: radius.xl, backgroundColor: allGood ? colors.successSoft : colors.dangerSoft }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: allGood ? colors.success : colors.danger, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name={!allGood ? "warning" : alone ? "people" : "heart"} size={26} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "800", fontSize: 18, color: allGood ? colors.successText : colors.danger }}>{!allGood ? "Someone needs attention" : alone ? "Bring your family in" : "Family safe & healthy"}</Text>
              <Text style={{ color: colors.muted, marginTop: 2 }}>{!allGood ? "An SOS alert was sent in the last 24 hours" : alone ? "Invite them to see how everyone is doing" : "All is well today"}</Text>
            </View>
            {allGood && !alone && <Ionicons name="checkmark-circle" size={28} color={colors.success} />}
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 14 }}>
            {QUICK.map(q => (
              <Pressable key={q.label} onPress={() => { q.warn ? haptic.warning() : haptic.tap(); router.push(q.href as never); }} accessibilityRole="button" accessibilityLabel={q.label}
                style={({ pressed }) => ({ width: "47.8%", alignItems: "center", paddingVertical: 18, paddingHorizontal: 10, borderRadius: radius.xl, backgroundColor: q.warn ? colors.dangerSoft : colors.card, opacity: pressed ? 0.85 : 1, ...(q.warn ? {} : shadow) })}>
                <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: q.warn ? colors.danger : q.bg }}>
                  <Ionicons name={q.icon} size={28} color={q.warn ? "#fff" : q.tint} />
                </View>
                <Text style={{ fontWeight: "800", fontSize: 15, marginTop: 10, color: q.warn ? colors.danger : colors.text }}>{t(q.label)}</Text>
                <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2, textAlign: "center" }} numberOfLines={1}>{q.label === "Medicines" ? (medsDue ? t("{n} due today", { n: medsDue }) : t("All taken")) : t(q.caption)}</Text>
              </Pressable>
            ))}
          </View>

          {circleId && <OkFamilyCard circleId={circleId} />}

          <SectionHeader title={t("Family Members")} action={`${t("See all")} ›`} onAction={() => router.push("/circles")} />
          <Card style={{ paddingVertical: 14 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 18, paddingHorizontal: 2 }}>
              {(pulse.data?.members ?? []).map(m => (
                <Pressable key={m.id} style={{ alignItems: "center", width: 68 }}
                  onPress={() => m.id === user?.id ? cycleStatus() : router.push(`/health/${m.id}`)} accessibilityLabel={`${m.name}, ${m.status}`}>
                  <Avatar uri={m.avatarUrl} name={m.name} size={58} ring />
                  <Text style={{ fontWeight: "700", marginTop: 6, fontSize: 13 }} numberOfLines={1}>{m.id === user?.id ? "You" : m.name.split(" ")[0]}</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: statusColor(m.status) }} />
                    <Text style={{ fontSize: 11, color: colors.muted }}>{m.status}</Text>
                  </View>
                </Pressable>
              ))}
              {(
                <Pressable onPress={() => router.push("/circles")} style={{ alignItems: "center", width: 68 }} accessibilityLabel="Invite family">
                  <View style={{ width: 58, height: 58, borderRadius: 29, borderWidth: 2, borderStyle: "dashed", borderColor: "#7FD9F0", alignItems: "center", justifyContent: "center" }}>
                    <Ionicons name="person-add" size={22} color={colors.primary} />
                  </View>
                  <Text style={{ fontWeight: "700", marginTop: 6, fontSize: 13, color: colors.primary }}>{t("Add")}</Text>
                </Pressable>
              )}
            </ScrollView>
          </Card>

          {SECTIONS.map(sec => (
            <View key={sec.title}>
              <SectionHeader title={t(sec.title)} />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                {sec.tools.map(sc => (
                  <Card key={sc.label} onPress={() => router.push(sc.href as never)} style={{ width: "47.8%", padding: 14, gap: 10 }}>
                    <IconTile icon={sc.icon} gradient={sc.grad} size={42} />
                    <View>
                      <Text style={{ fontWeight: "700" }}>{t(sc.label)}</Text>
                      <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{sc.caption}</Text>
                    </View>
                  </Card>
                ))}
              </View>
            </View>
          ))}

          <SectionHeader title="Recent activity" />
          {pulse.isLoading ? <Loading rows={2} /> : (pulse.data?.events.length ?? 0) === 0 ? (
            <Card><Empty compact icon="pulse-outline" title="No activity yet" text="When your family completes tasks, shares photos or checks in, you'll see it here." /></Card>
          ) : (
            <View style={{ gap: 10 }}>
              {pulse.data!.events.map(e => {
                const ic = EVENT_ICON[e.kind] ?? EVENT_ICON.completed;
                return (
                  <Card key={e.id} style={{ padding: 14, backgroundColor: e.kind === "alert" ? colors.warnSoft : colors.card }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                      <Avatar uri={e.user.avatarUrl} name={e.user.name} size={42} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontWeight: "600", lineHeight: 20 }}><Text style={{ fontWeight: "800" }}>{e.user.id === user?.id ? "You" : e.user.name}</Text> {e.text}</Text>
                        <Text style={{ color: colors.faint, marginTop: 2, fontSize: 12 }}>{timeAgo(e.createdAt)}</Text>
                      </View>
                      <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: ic.bg, alignItems: "center", justifyContent: "center" }}>
                        <Ionicons name={ic.name} size={18} color={ic.color} />
                      </View>
                    </View>
                    {e.imageUrl && <Image source={{ uri: mediaUrl(e.imageUrl) }} style={{ width: "100%", height: 150, borderRadius: radius.md, marginTop: 12 }} />}
                  </Card>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
    </Screen>
  );
}
