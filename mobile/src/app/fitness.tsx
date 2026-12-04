import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { get } from "../api";
import { useAuth } from "../auth";
import { haptic } from "../haptics";
import { fmtDuration, fmtKm, fmtPace, kindInfo } from "../fitness";
import { Text } from "../components/Text";
import { ChallengesSection } from "../components/Challenges";
import { Avatar, Button, Card, Empty, ErrorView, Header, IconTile, Loading, Pill, Screen, SectionHeader, timeAgo } from "../components/ui";
import { Ring } from "../components/Ring";
import { useWatch, type WatchDay, type WatchState } from "../healthConnect";
import { colors, gradients } from "../theme";
import type { Circle, FeedWorkout, FitnessSummary, LeaderRow } from "../types";

const DAY = ["S", "M", "T", "W", "T", "F", "S"];
const MEDAL = ["#FFC845", "#B8C4CE", "#D9965B"];

const GOAL = 8000;
function Hero({ s, w }: { s: FitnessSummary; w: WatchDay | null }) {
  const max = Math.max(1000, ...s.days.map(d => d.distanceM));
  // When a watch or the phone counts steps for us, show whichever number is higher so workouts and all-day steps aren't double counted.
  const td = w ? { steps: Math.max(s.today.steps, w.steps), calories: Math.max(s.today.calories, w.kcal), distanceM: Math.max(s.today.distanceM, w.distanceM) } : s.today;
  return (
    <View>
      <Card style={{ padding: 16, marginBottom: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Ring size={128} width={11} pct={td.steps / GOAL} color="#18B26B" track="#DDF3E8">
            <Ionicons name="walk" size={22} color="#18B26B" />
            <Text style={{ fontSize: 24, fontWeight: "800", letterSpacing: -0.5 }}>{td.steps.toLocaleString()}</Text>
            <Text style={{ color: colors.muted, fontSize: 11 }}>/ {GOAL.toLocaleString()} steps</Text>
          </Ring>
          <View style={{ flex: 1, paddingLeft: 18, gap: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Ionicons name="flame" size={26} color="#F5742A" />
              <View><Text style={{ fontSize: 20, fontWeight: "800" }}>{td.calories}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>kcal burned</Text></View>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Ionicons name="location" size={26} color="#2D7FF9" />
              <View><Text style={{ fontSize: 20, fontWeight: "800" }}>{(td.distanceM / 1000).toFixed(1)}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>km today</Text></View>
            </View>
          </View>
        </View>
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 12 }}>{w ? "Steps come from your phone or watch through Health Connect." : "Steps are estimated from your tracked walks, runs and rides."}</Text>
      </Card>

      <Card style={{ padding: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <Ionicons name="stats-chart" size={22} color={colors.primary} />
          <Text style={{ flex: 1, fontSize: 18, fontWeight: "800" }}>Weekly activity</Text>
          <Text style={{ color: colors.muted, fontWeight: "600" }}>{(s.week.distanceM / 1000).toFixed(1)} km</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, height: 90 }}>
          {s.days.map((d, i) => {
            const isToday = i === 6;
            return (
              <View key={d.date} style={{ flex: 1, alignItems: "center", gap: 6 }}>
                <View style={{ flex: 1, justifyContent: "flex-end", width: "100%" }}>
                  <View style={{ width: "100%", height: Math.max(6, (d.distanceM / max) * 66), borderRadius: 6, backgroundColor: isToday ? "#18B26B" : "#BFE9D3" }} />
                </View>
                <Text style={{ color: isToday ? colors.text : colors.muted, fontSize: 11, fontWeight: "700" }}>{DAY[new Date(`${d.date}T12:00:00`).getDay()]}</Text>
              </View>
            );
          })}
        </View>
        <View style={{ flexDirection: "row", marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.hairline }}>
          {[["Workouts", String(s.week.count)], ["Active", fmtDuration(s.week.durationSec)], ["Calories", String(s.week.calories)], ["Est. steps", s.week.steps.toLocaleString()]].map(([k, v]) => (
            <View key={k} style={{ flex: 1 }}>
              <Text style={{ fontWeight: "800", fontSize: 16 }}>{v}</Text>
              <Text style={{ color: colors.muted, fontSize: 11, fontWeight: "600", marginTop: 1 }}>{k}</Text>
            </View>
          ))}
        </View>
      </Card>
    </View>
  );
}

function FeedCard({ w, mine }: { w: FeedWorkout; mine: boolean }) {
  const k = kindInfo(w.kind);
  return (
    <Card onPress={() => router.push(`/activity/${w.id}`)} style={{ marginBottom: 10, padding: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 }}>
        <Avatar uri={w.user.avatarUrl} name={w.user.name} size={34} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "700" }}>{mine ? "You" : w.user.name}</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{timeAgo(w.startedAt)}{!w.shared ? " · private" : ""}</Text>
        </View>
        <IconTile icon={k.icon} gradient={gradients.ocean} size={36} />
      </View>
      <Text style={{ fontWeight: "800", fontSize: 16, marginBottom: 10 }}>{w.title || `${k.label}`}</Text>
      <View style={{ flexDirection: "row" }}>
        {[[fmtKm(w.distanceM), "Distance"], [fmtDuration(w.durationSec), "Time"], [fmtPace(w.kind, w.distanceM, w.durationSec), w.kind === "cycle" ? "Speed" : "Pace"]].map(([v, l]) => (
          <View key={l} style={{ flex: 1 }}>
            <Text style={{ fontWeight: "800", fontSize: 16 }}>{v}</Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 1 }}>{l}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

function DeviceCard({ state, onConnect, onSettings }: { state: WatchState; onConnect: () => void; onSettings: () => void }) {
  if (state === "unavailable") return null; // iPhone, or a phone without Health Connect
  const on = state === "on";
  return (
    <Card style={{ padding: 14, marginTop: 12, flexDirection: "row", alignItems: "center", gap: 12 }}>
      <IconTile icon="watch" color={on ? "#18B26B" : "#5B6CF0"} bg={on ? "#E4F6EC" : "#ECE8FF"} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: "800", fontSize: 16 }}>{on ? "Phone and watch connected" : "Connect your watch"}</Text>
        <Text style={{ color: colors.muted, fontSize: 12.5, marginTop: 2, lineHeight: 17 }}>{on ? "Steps from Fitbit, Pixel Watch, Galaxy Watch and your phone's own counter, through Health Connect." : state === "needs-update" ? "Update Health Connect from Play Store to count steps all day." : "Count steps all day from your phone or a watch. Reads steps, distance and calories only."}</Text>
      </View>
      <Pressable onPress={on ? onSettings : onConnect} accessibilityRole="button" style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.primarySoft }}>
        <Text style={{ color: colors.primary, fontWeight: "800" }}>{on ? "Manage" : state === "needs-update" ? "Update" : "Connect"}</Text>
      </Pressable>
    </Card>
  );
}

export default function Fitness() {
  const watch = useWatch();
  const { user } = useAuth();
  const tz = new Date().getTimezoneOffset();
  const summary = useQuery({ queryKey: ["fitness", "summary"], queryFn: () => get<FitnessSummary>(`/activities/summary?tz=${tz}`) });
  const feed = useQuery({ queryKey: ["fitness", "feed"], queryFn: () => get<FeedWorkout[]>("/activities/feed") });
  const circles = useQuery({ queryKey: ["circles"], queryFn: () => get<Circle[]>("/circles") });
  const [circleId, setCircleId] = useState<string | null>(null);
  useEffect(() => { if (!circleId && circles.data?.length) setCircleId((circles.data.find(c => c.type === "Family") ?? circles.data[0]).id); }, [circles.data, circleId]);
  const board = useQuery({ queryKey: ["fitness", "board", circleId], enabled: !!circleId, queryFn: () => get<LeaderRow[]>(`/activities/leaderboard?circleId=${circleId}`) });
  const active = (board.data ?? []).some(r => r.distanceM > 0);

  return (
    <Screen>
      <Header title="Activity" subtitle="Walks, runs and rides" back />
      {summary.isLoading ? <Loading /> : summary.error ? <ErrorView error={summary.error} onRetry={() => summary.refetch()} /> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
          <Hero s={summary.data!} w={watch.day} />
          <DeviceCard state={watch.state} onConnect={watch.connect} onSettings={watch.openSettings} />
          <Button title="Start a workout" icon="play" onPress={() => { haptic.tap(); router.push("/workout"); }} style={{ marginTop: 14 }} />

          <SectionHeader title="Family leaderboard" />
          {(circles.data?.length ?? 0) > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 12 }}>
              {circles.data!.map(c => <Pill key={c.id} label={c.name} active={c.id === circleId} onPress={() => setCircleId(c.id)} />)}
            </ScrollView>
          )}
          <Card style={{ paddingVertical: 6 }}>
            {board.isLoading ? <Loading rows={1} /> : !active ? (
              <Empty compact icon="trophy-outline" title="No workouts yet this week" text="Start one and be first on the board. Only shared workouts count." />
            ) : board.data!.map((r, i) => (
              <View key={r.user.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, opacity: r.distanceM > 0 ? 1 : 0.5 }}>
                <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: i < 3 && r.distanceM > 0 ? MEDAL[i] : colors.primaryTint }}>
                  <Text style={{ fontWeight: "800", fontSize: 13, color: i < 3 && r.distanceM > 0 ? "#fff" : colors.muted }}>{i + 1}</Text>
                </View>
                <Avatar uri={r.user.avatarUrl} name={r.user.name} size={38} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "700" }}>{r.user.id === user?.id ? "You" : r.user.name}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>{r.count} workout{r.count === 1 ? "" : "s"}</Text>
                </View>
                <Text style={{ fontWeight: "800", fontSize: 16 }}>{(r.distanceM / 1000).toFixed(1)} km</Text>
              </View>
            ))}
          </Card>

          {circleId && <ChallengesSection circleId={circleId} />}

          <SectionHeader title="Recent activity" />
          {feed.isLoading ? <Loading rows={2} /> : (feed.data?.length ?? 0) === 0 ? (
            <Card><Empty compact icon="walk-outline" title="Nothing recorded yet" text="Your workouts and your family's show up here, with the route on a map." actionLabel="Start your first workout" onAction={() => router.push("/workout")} /></Card>
          ) : feed.data!.map(w => <FeedCard key={w.id} w={w} mine={w.userId === user?.id} />)}
        </ScrollView>
      )}
    </Screen>
  );
}
