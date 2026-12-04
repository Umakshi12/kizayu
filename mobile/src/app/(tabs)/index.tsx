import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, put } from "../../api";
import { useAuth } from "../../auth";
import { haptic } from "../../haptics";
import { getSocket } from "../../realtime";
import { usePresence } from "../../presence";
import { ActionSheet } from "../../components/Sheets";
import { t } from "../../ui";
import { SosBanner } from "../../components/SosBanner";
import { Stories } from "../../components/Stories";
import { Text } from "../../components/Text";
import { Avatar, Button, Empty, Screen, timeAgo } from "../../components/ui";
import { colors, radius } from "../../theme";
import type { ChatSummary, Circle } from "../../types";

const preview = (l: ChatSummary["last"]) => !l ? t("No messages yet") : l.kind === "voice" ? "🎤 " + t("Voice note") : l.kind === "photo" ? "📷 " + t("Photo") : l.kind === "location" ? "📍 " + t("Location") : l.text ?? "";

function RoundButton({ icon, label, onPress, soft }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; soft?: boolean }) {
  return (
    <Pressable onPress={() => { haptic.tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: soft ? 14 : 22, alignItems: "center", justifyContent: "center", backgroundColor: soft ? colors.primarySoft : "transparent", opacity: pressed ? 0.6 : 1 })}>
      <Ionicons name={icon} size={25} color={soft ? colors.primary : colors.text} />
    </Pressable>
  );
}

/** The first tab: the family map, who has a status, and your chats with unread counts. */
export default function Chats() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const circles = useQuery({ queryKey: ["circles", "chat"], queryFn: () => get<Circle[]>("/circles?direct=1") });
  const online = usePresence();
  const [menuFor, setMenuFor] = useState<{ c: Circle; s?: ChatSummary } | null>(null);
  const prefs = useMutation({
    mutationFn: (v: { id: string; pinned?: boolean; muted?: boolean }) => put(`/circles/${v.id}/chat-prefs`, { pinned: v.pinned, muted: v.muted }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["chats"] }); },
  });
  const summary = useQuery({ queryKey: ["chats"], queryFn: () => get<ChatSummary[]>("/chats/summary") });
  // Fresh counts when you come back to this tab, and the moment a message arrives.
  useFocusEffect(useCallback(() => { void qc.invalidateQueries({ queryKey: ["chats"] }); }, [qc]));
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const on = () => { void qc.invalidateQueries({ queryKey: ["chats"] }); };
    socket.on("message", on); socket.on("messageDeleted", on);
    return () => { socket.off("message", on); socket.off("messageDeleted", on); };
  }, [qc]);

  const by = new Map((summary.data ?? []).map(s => [s.circleId, s]));
  const rows = (circles.data ?? []).map(c => ({ c, s: by.get(c.id) }))
    .sort((a, b) => Number(!!b.s?.pinned) - Number(!!a.s?.pinned) || (b.s?.last ? Date.parse(b.s.last.createdAt) : 0) - (a.s?.last ? Date.parse(a.s.last.createdAt) : 0));

  return (
    <Screen tab>
      <FlatList
        data={rows}
        keyExtractor={r => r.c.id}
        refreshing={circles.isRefetching}
        onRefresh={() => { void circles.refetch(); void summary.refetch(); }}
        ListHeaderComponent={
          <View>
            <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 10 }}>
              <Text style={{ flex: 1, fontSize: 34, fontWeight: "800", letterSpacing: -0.8 }}>{t("Chats")}</Text>
              <RoundButton icon="person-add-outline" label={t("Invite family")} onPress={() => router.push("/circles")} />
              <RoundButton icon="search" label={t("Search")} onPress={() => router.push("/search")} />
              <RoundButton icon="create-outline" label={t("New chat")} onPress={() => router.push("/new-chat")} soft />
            </View>
            <SosBanner />
            <Pressable onPress={() => { haptic.tap(); router.push("/safety"); }} accessibilityRole="button" accessibilityLabel={t("Family map")}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 20, marginTop: 12, padding: 14, borderRadius: radius.xl, backgroundColor: "#E4F6EC", opacity: pressed ? 0.8 : 1 })}>
              <Ionicons name="location" size={26} color="#18B26B" />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "800", fontSize: 16 }}>{t("Family map")}</Text>
                <Text style={{ color: colors.muted, fontSize: 13, marginTop: 1 }}>{t("See where everyone is and share your location")}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </Pressable>
            <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, marginTop: 14, marginBottom: 2 }}>
              <Text style={{ flex: 1, fontSize: 20, fontWeight: "800" }}>{t("Status")}</Text>
              <Pressable onPress={() => router.push("/moments")} accessibilityRole="button"><Text style={{ color: colors.primary, fontWeight: "700", fontSize: 15 }}>{t("See all")} →</Text></Pressable>
            </View>
            <Stories />
            <View style={{ height: 8 }} />
          </View>
        }
        renderItem={({ item: { c, s } }) => {
          const two = c.members.length === 2;
          const other = two ? c.members.find(x => x.id !== user?.id) : null;
          const name = other?.name ?? c.name;
          const unread = s?.unread ?? 0;
          const last = s?.last ?? null;
          return (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20 }}>
              <Pressable onPress={() => { haptic.tap(); router.push(`/chat/${c.id}`); }} onLongPress={() => { haptic.tap(); setMenuFor({ c, s }); }} delayLongPress={350} accessibilityRole="button" accessibilityLabel={`${name}. ${unread ? `${unread} unread. ` : ""}${preview(last)}`}
                style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
              {other ? <View><Avatar uri={other.avatarUrl} name={other.name} size={64} />{online.has(other.id) && <View accessibilityLabel={t("Online")} style={{ position: "absolute", right: 1, bottom: 1, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.success, borderWidth: 2.5, borderColor: colors.bg }} />}</View> : (
                <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name="people" size={28} color={colors.primary} />
                </View>
              )}
              <View style={{ flex: 1, borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 14, paddingTop: 2 }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Text style={{ flex: 1, fontWeight: "800", fontSize: 18 }} numberOfLines={1}>{name}</Text>
                  {s?.pinned && <Ionicons name="pin" size={14} color={colors.faint} style={{ marginRight: 6 }} />}
                  {s?.muted && <Ionicons name="notifications-off" size={14} color={colors.faint} style={{ marginRight: 6 }} />}
                  {last && <Text style={{ color: unread ? colors.primary : colors.faint, fontSize: 13, fontWeight: unread ? "700" : "400" }}>{timeAgo(last.createdAt)}</Text>}
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 3 }}>
                  <Text style={{ flex: 1, color: unread ? colors.text : colors.muted, fontWeight: unread ? "600" : "400", fontSize: 15 }} numberOfLines={1}>{last && !two && last.user.id !== user?.id ? `${last.user.name.split(" ")[0]}: ${preview(last)}` : last?.user.id === user?.id ? `${t("You")}: ${preview(last)}` : preview(last)}</Text>
                  {unread > 0 && <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" }}><Text style={{ color: "#fff", fontWeight: "800", fontSize: 12 }}>{unread > 99 ? "99+" : unread}</Text></View>}
                </View>
              </View>
              </Pressable>
              <Pressable onPress={() => { haptic.tap(); router.push(`/chat/${c.id}?photo=1`); }} accessibilityRole="button" accessibilityLabel={`${t("Send a photo to")} ${name}`} hitSlop={8}
                style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 14 }}>
                <Ionicons name="camera-outline" size={22} color={colors.muted} />
              </Pressable>
            </View>
          );
        }}
        ListEmptyComponent={circles.isLoading ? <View /> : (
          <View style={{ paddingHorizontal: 20 }}>
            <Empty icon="chatbubbles-outline" title={t("No chats yet")} text={t("Create a family circle or join one with an invite code.")} />
            <Button title={t("Create or join a circle")} icon="people" onPress={() => router.push("/circles")} style={{ marginTop: 12 }} />
          </View>
        )}
        contentContainerStyle={{ paddingBottom: 32 }}
      />
      <ActionSheet visible={!!menuFor} actions={menuFor ? [
        { label: menuFor.s?.pinned ? t("Unpin chat") : t("Pin chat"), icon: "pin-outline", onPress: () => prefs.mutate({ id: menuFor.c.id, pinned: !menuFor.s?.pinned }) },
        { label: menuFor.s?.muted ? t("Unmute notifications") : t("Mute notifications"), icon: menuFor.s?.muted ? "notifications-outline" : "notifications-off-outline", onPress: () => prefs.mutate({ id: menuFor.c.id, muted: !menuFor.s?.muted }) },
      ] : []} onClose={() => setMenuFor(null)} />
    </Screen>
  );
}
