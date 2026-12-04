import { FlatList, Pressable, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQueries, useQuery } from "@tanstack/react-query";
import { get } from "../../api";
import { useAuth } from "../../auth";
import { haptic } from "../../haptics";
import { t } from "../../ui";
import { SosBanner } from "../../components/SosBanner";
import { Stories } from "../../components/Stories";
import { Text } from "../../components/Text";
import { Avatar, Button, Empty, Screen, timeAgo } from "../../components/ui";
import { colors } from "../../theme";
import type { Circle, Message } from "../../types";

const preview = (m: Message | undefined) => !m ? t("No messages yet") : m.text ?? (m.audioUrl ? "🎤 Voice note" : "📷 Photo");

function RoundButton({ icon, label, onPress, soft }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; soft?: boolean }) {
  return (
    <Pressable onPress={() => { haptic.tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: soft ? 14 : 22, alignItems: "center", justifyContent: "center", backgroundColor: soft ? colors.primarySoft : "transparent", opacity: pressed ? 0.6 : 1 })}>
      <Ionicons name={icon} size={25} color={soft ? colors.primary : colors.text} />
    </Pressable>
  );
}

/** The first tab: your family chats, with who has a status on top. */
export default function Chats() {
  const { user } = useAuth();
  const circles = useQuery({ queryKey: ["circles"], queryFn: () => get<Circle[]>("/circles") });
  const list = circles.data ?? [];
  const last = useQueries({ queries: list.map(c => ({ queryKey: ["chat-last", c.id], queryFn: () => get<Message[]>(`/circles/${c.id}/messages`), staleTime: 30_000 })) });
  const rows = list.map((c, i) => ({ c, m: last[i]?.data?.at(-1) }))
    .sort((a, b) => (b.m ? Date.parse(b.m.createdAt) : 0) - (a.m ? Date.parse(a.m.createdAt) : 0));

  return (
    <Screen tab>
      <FlatList
        data={rows}
        keyExtractor={r => r.c.id}
        refreshing={circles.isRefetching}
        onRefresh={() => { void circles.refetch(); }}
        ListHeaderComponent={
          <View>
            <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 10 }}>
              <Text style={{ flex: 1, fontSize: 34, fontWeight: "800", letterSpacing: -0.8 }}>{t("Chats")}</Text>
              <RoundButton icon="person-add-outline" label={t("Invite family")} onPress={() => router.push("/circles")} />
              <RoundButton icon="search" label={t("Search")} onPress={() => router.push("/search")} />
              <RoundButton icon="create-outline" label={t("New chat")} onPress={() => router.push("/circles")} soft />
            </View>
            <SosBanner />
            <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, marginTop: 14, marginBottom: 2 }}>
              <Text style={{ flex: 1, fontSize: 20, fontWeight: "800" }}>{t("Status")}</Text>
              <Pressable onPress={() => router.push("/moments")} accessibilityRole="button"><Text style={{ color: colors.primary, fontWeight: "700", fontSize: 15 }}>{t("See all")} →</Text></Pressable>
            </View>
            <Stories />
            <View style={{ height: 8 }} />
          </View>
        }
        renderItem={({ item: { c, m } }) => {
          const two = c.members.length === 2;
          const other = two ? c.members.find(x => x.id !== user?.id) : null;
          const name = other?.name ?? c.name;
          return (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20 }}>
              <Pressable onPress={() => { haptic.tap(); router.push(`/chat/${c.id}`); }} accessibilityRole="button" accessibilityLabel={`${name}. ${preview(m)}`}
                style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
              {other ? <Avatar uri={other.avatarUrl} name={other.name} size={64} /> : (
                <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name="people" size={28} color={colors.primary} />
                </View>
              )}
              <View style={{ flex: 1, borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 14, paddingTop: 2 }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Text style={{ flex: 1, fontWeight: "800", fontSize: 18 }} numberOfLines={1}>{name}</Text>
                  {m && <Text style={{ color: colors.faint, fontSize: 13 }}>{timeAgo(m.createdAt)}</Text>}
                </View>
                <Text style={{ color: colors.muted, fontSize: 15, marginTop: 3 }} numberOfLines={1}>{m && !two ? `${m.user.name.split(" ")[0]}: ${preview(m)}` : preview(m)}</Text>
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
    </Screen>
  );
}
