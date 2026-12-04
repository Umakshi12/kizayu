import { useMemo, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post } from "../api";
import { showError } from "../alert";
import { useAuth } from "../auth";
import { haptic } from "../haptics";
import { usePresence } from "../presence";
import { t } from "../ui";
import { Text, TextInput } from "../components/Text";
import { Avatar, Button, Empty, Header, Screen } from "../components/ui";
import { colors, radius } from "../theme";
import type { Circle, PublicUser } from "../types";

/** Start a private chat with one person, or a group with several, from the people in your circles. */
export default function NewChat() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const online = usePresence();
  const circles = useQuery({ queryKey: ["circles"], queryFn: () => get<Circle[]>("/circles") });
  const [q, setQ] = useState("");
  const [group, setGroup] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState("");

  const people = useMemo(() => {
    const m = new Map<string, PublicUser>();
    for (const c of circles.data ?? []) for (const p of c.members) if (p.id !== user?.id) m.set(p.id, p);
    const needle = q.trim().toLowerCase();
    return [...m.values()].filter(p => !needle || p.name.toLowerCase().includes(needle)).sort((a, b) => Number(online.has(b.id)) - Number(online.has(a.id)) || a.name.localeCompare(b.name));
  }, [circles.data, user?.id, q, online]);

  const open = (id: string) => { void qc.invalidateQueries({ queryKey: ["chats"] }); void qc.invalidateQueries({ queryKey: ["circles"] }); router.replace(`/chat/${id}`); };
  const direct = useMutation({ mutationFn: (userId: string) => post<{ id: string }>("/chats/direct", { userId }), onSuccess: r => open(r.id), onError: e => showError("Couldn't open the chat", e) });
  const make = useMutation({ mutationFn: () => post<{ id: string }>("/chats/group", { name: name.trim(), memberIds: picked }), onSuccess: r => { haptic.success(); open(r.id); }, onError: e => showError("Couldn't create the group", e) });
  const toggle = (id: string) => { haptic.select(); setPicked(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id]); };

  return (
    <Screen>
      <Header title={group ? t("New group") : t("New chat")} subtitle={group ? t("Pick people from your circles") : t("Pick someone from your circles")} back />
      <FlatList
        data={people}
        keyExtractor={p => p.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 8 }}>
            {!group && (
              <Pressable onPress={() => { haptic.tap(); setGroup(true); }} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 12, borderRadius: radius.lg, backgroundColor: colors.primarySoft, opacity: pressed ? 0.7 : 1 })}>
                <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" }}><Ionicons name="people" size={24} color="#fff" /></View>
                <Text style={{ flex: 1, fontWeight: "800", fontSize: 17 }}>{t("New group")}</Text>
                <Ionicons name="chevron-forward" size={20} color={colors.muted} />
              </Pressable>
            )}
            {group && (
              <TextInput value={name} onChangeText={setName} placeholder={t("Group name")} placeholderTextColor={colors.muted} maxLength={60}
                style={{ backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 }} />
            )}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.card, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14 }}>
              <Ionicons name="search" size={18} color={colors.muted} />
              <TextInput value={q} onChangeText={setQ} placeholder={t("Search people")} placeholderTextColor={colors.muted} style={{ flex: 1, fontSize: 16, paddingVertical: 10 }} />
            </View>
          </View>
        }
        ListEmptyComponent={circles.isLoading ? <View /> : <Empty icon="people-outline" title={t("No one to message yet")} text={t("Invite family or friends to a circle first. Then you can chat with them here.")} actionLabel={t("Open circles")} onAction={() => router.push("/circles")} />}
        renderItem={({ item: p }) => {
          const on = picked.includes(p.id);
          return (
            <Pressable onPress={() => (group ? toggle(p.id) : direct.mutate(p.id))} disabled={direct.isPending} accessibilityRole={group ? "checkbox" : "button"} accessibilityState={group ? { checked: on } : undefined} accessibilityLabel={p.name}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 10, opacity: pressed ? 0.6 : 1 })}>
              <View><Avatar uri={p.avatarUrl} name={p.name} size={52} />
                {online.has(p.id) && <View style={{ position: "absolute", right: 0, bottom: 0, width: 14, height: 14, borderRadius: 7, backgroundColor: colors.success, borderWidth: 2, borderColor: colors.bg }} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "700", fontSize: 17 }}>{p.name}</Text>
                <Text style={{ color: online.has(p.id) ? colors.success : colors.muted, fontSize: 13 }}>{online.has(p.id) ? t("Online") : t("Tap to chat")}</Text>
              </View>
              {group && <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: on ? colors.primary : colors.faint, backgroundColor: on ? colors.primary : "transparent", alignItems: "center", justifyContent: "center" }}>{on && <Ionicons name="checkmark" size={16} color="#fff" />}</View>}
            </Pressable>
          );
        }}
      />
      {group && (
        <View style={{ padding: 16, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border }}>
          <Button title={picked.length ? `${t("Create group")} (${picked.length})` : t("Create group")} icon="checkmark" disabled={!name.trim() || !picked.length} loading={make.isPending} onPress={() => make.mutate()} />
        </View>
      )}
    </Screen>
  );
}
