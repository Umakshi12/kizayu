import { useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post } from "../api";
import { showError } from "../alert";
import { haptic } from "../haptics";
import { colors, gradients, radius, shadow } from "../theme";
import { t } from "../ui";
import type { Circle, Message, OkState } from "../types";
import { Text } from "./Text";
import { TodayCard } from "./TodayCard";
import { Avatar, SectionHeader, timeAgo, type IconName } from "./ui";

const card = { backgroundColor: colors.card, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.hairline, ...shadow } as const;

/** The green "I'm OK" strip at the top of Home. One tap tells the family you're fine. */
export function ImOkStrip() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["ok"], queryFn: () => get<OkState>("/ok") });
  const tap = useMutation({
    mutationFn: () => post("/ok"),
    onSuccess: () => { haptic.success(); qc.invalidateQueries({ queryKey: ["ok"] }); qc.invalidateQueries({ queryKey: ["home-today"] }); },
    onError: e => showError("Couldn't send", e),
  });
  const d = q.data;
  if (!d) return null;
  const set = !!d.time, done = d.doneToday;
  return (
    <Pressable onPress={() => (set || done ? (done ? router.push("/ok") : tap.mutate()) : router.push("/ok"))} accessibilityRole="button"
      accessibilityLabel={done ? t("You are all good!") : set ? t("Tap I'm OK") : t("Turn on daily I'm OK")}
      style={({ pressed }) => ({ marginHorizontal: 16, marginBottom: 14, flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: done ? colors.successSoft : set ? colors.primarySoft : colors.card, borderWidth: 1, borderColor: done ? colors.success : colors.hairline, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: done ? colors.success : colors.primary }}>
        <Ionicons name={done ? "checkmark" : "hand-left"} size={24} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: "800", fontSize: 17 }}>{done ? t("You are all good!") : set ? t("Tap I'm OK") : t("Daily I'm OK")}</Text>
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 1 }}>{done ? t("Family knows you are safe") : set ? t("Let your family know you're fine") : t("Turn it on so family knows you're safe")}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.muted} />
    </Pressable>
  );
}

const preview = (m: Message | undefined) => !m ? t("No messages yet") : m.text ?? (m.audioUrl ? "🎤 Voice note" : "📷 Photo");

/** The family chats with their last message, like a messaging app's inbox. */
export function ChatsPreview() {
  const circles = useQuery({ queryKey: ["circles"], queryFn: () => get<Circle[]>("/circles") });
  const list = (circles.data ?? []).slice(0, 3);
  const last = useQueries({ queries: list.map(c => ({ queryKey: ["chat-last", c.id], queryFn: () => get<Message[]>(`/circles/${c.id}/messages`), staleTime: 30_000 })) });
  if (!list.length) return null;
  return (
    <View style={{ marginBottom: 6 }}>
      <View style={{ paddingHorizontal: 16 }}><SectionHeader title={t("Recent Chats")} action={`${t("See all")} ›`} onAction={() => router.push("/circles")} /></View>
      <View style={{ ...card, marginHorizontal: 16, paddingHorizontal: 14, paddingVertical: 4 }}>
        {list.map((c, i) => {
          const m = last[i]?.data?.at(-1);
          const other = m && c.members.length === 2 ? m.user : null;
          return (
            <Pressable key={c.id} onPress={() => { haptic.tap(); router.push(`/chat/${c.id}`); }} accessibilityRole="button" accessibilityLabel={`${c.name}. ${preview(m)}`}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, opacity: pressed ? 0.6 : 1 })}>
              {other ? <Avatar uri={other.avatarUrl} name={other.name} size={54} /> : (
                <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name="people" size={22} color={colors.primary} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "800", fontSize: 15 }} numberOfLines={1}>{c.name}</Text>
                <Text style={{ color: colors.muted, fontSize: 13, marginTop: 1 }} numberOfLines={1}>{m ? `${m.user.name.split(" ")[0]}: ${preview(m)}` : preview(m)}</Text>
              </View>
              {m && <Text style={{ color: colors.faint, fontSize: 11 }}>{timeAgo(m.createdAt)}</Text>}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Four round shortcuts: the things used most. */
export function QuickTiles() {
  const items: { icon: IconName; label: string; href: string; tint: string; bg: string }[] = [
    { icon: "medkit", label: t("Medicines"), href: "/health/me", tint: colors.primary, bg: colors.primarySoft },
    { icon: "checkbox", label: t("My Day"), href: "/my-day", tint: colors.success, bg: colors.successSoft },
    { icon: "images", label: t("Photos"), href: "/albums", tint: "#6C63FF", bg: colors.violetSoft },
    { icon: "alert-circle", label: t("Emergency"), href: "/sos", tint: colors.danger, bg: colors.dangerSoft },
  ];
  return (
    <View style={{ ...card, flexDirection: "row", marginHorizontal: 16, marginTop: 14, paddingVertical: 14 }}>
      {items.map((it, i) => (
        <Pressable key={it.label} onPress={() => { haptic.tap(); router.push(it.href as never); }} accessibilityRole="button" accessibilityLabel={it.label}
          style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: 6, borderLeftWidth: i ? 1 : 0, borderLeftColor: colors.border, opacity: pressed ? 0.6 : 1 })}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: it.bg, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name={it.icon} size={24} color={it.tint} />
          </View>
          <Text style={{ fontWeight: "700", fontSize: 12 }} numberOfLines={1}>{it.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

type TodayItem = { kind: string; id: string; title: string; at: string | null; done: boolean; href: string };
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** "Next: Take medicine, Today 8 PM". Tap to open it; the arrow below shows the whole day. */
export function NextCard() {
  const q = useQuery({ queryKey: ["home-today"], queryFn: () => get<{ items: TodayItem[] }>("/home/today"), refetchInterval: 5 * 60_000 });
  const [all, setAll] = useState(false);
  const next = q.data?.items.find(i => !i.done);
  if (!q.data) return null;
  return (
    <View style={{ marginTop: 14 }}>
      <View style={{ ...card, marginHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors.primarySoft }}>
        <Pressable onPress={() => next && router.push(next.href as never)} accessibilityRole="button" style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Ionicons name="calendar" size={26} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "800", fontSize: 15 }} numberOfLines={1}>{next ? `${t("Next")}: ${t(next.title)}` : t("Nothing scheduled")}</Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 1 }}>{next ? (next.at ? `${t("Today")}, ${clock(next.at)}` : t("Today")) : t("You're all caught up")}</Text>
          </View>
        </Pressable>
        <Pressable onPress={() => { haptic.select(); setAll(!all); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={all ? t("Hide today's plan") : t("Show today's plan")}
          style={{ flexDirection: "row", alignItems: "center", gap: 2, backgroundColor: colors.card, borderRadius: radius.pill, paddingVertical: 8, paddingLeft: 16, paddingRight: 10 }}>
          <Text style={{ color: colors.primary, fontWeight: "800" }}>{all ? t("Hide") : t("View")}</Text>
          <Ionicons name={all ? "chevron-up" : "chevron-forward"} size={16} color={colors.primary} />
        </Pressable>
      </View>
      {all && <View style={{ marginTop: 10 }}><TodayCard /></View>}
    </View>
  );
}
