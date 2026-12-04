import { useState } from "react";
import { Image, Modal, Pressable, ScrollView, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, mediaUrl, post } from "../api";
import { showError } from "../alert";
import { useAuth } from "../auth";
import { haptic } from "../haptics";
import { pickAndUpload } from "../media";
import { t } from "../ui";
import { Text } from "./Text";
import { Avatar, timeAgo } from "./ui";
import { colors, gradients } from "../theme";
import type { StoryGroup } from "../types";

export function Stories() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const stories = useQuery({ queryKey: ["stories"], queryFn: () => get<StoryGroup[]>("/stories") });
  const [viewing, setViewing] = useState<StoryGroup | null>(null);
  const [idx, setIdx] = useState(0);

  const add = useMutation({
    mutationFn: async () => { const url = await pickAndUpload("library"); if (url) await post("/stories", { imageUrl: url }); },
    onSuccess: () => { haptic.success(); qc.invalidateQueries({ queryKey: ["stories"] }); },
    onError: e => showError("Couldn't add story", e),
  });
  const next = () => { if (!viewing) return; if (idx + 1 < viewing.stories.length) setIdx(idx + 1); else setViewing(null); };

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18, gap: 16, paddingVertical: 6 }}>
        <Pressable onPress={() => add.mutate()} style={{ alignItems: "center", width: 76 }} accessibilityLabel={t("Your status")}>
          <View style={{ width: 70, height: 70 }}>
            <Avatar uri={user?.avatarUrl} name={user?.name} size={70} />
            <View style={{ position: "absolute", right: -2, bottom: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primary, borderWidth: 2, borderColor: colors.card, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name={add.isPending ? "hourglass-outline" : "add"} size={17} color="#fff" />
            </View>
          </View>
          <Text style={{ fontSize: 13, marginTop: 6, fontWeight: "600" }} numberOfLines={1}>{t("Your status")}</Text>
        </Pressable>
        {(stories.data ?? []).map(g => (
          <Pressable key={g.author.id} onPress={() => { haptic.tap(); setIdx(0); setViewing(g); }} style={{ alignItems: "center", width: 76 }}>
            <Avatar uri={g.author.avatarUrl} name={g.author.name} size={70} ring />
            <Text style={{ fontSize: 13, marginTop: 6, fontWeight: "600" }} numberOfLines={1}>{g.author.id === user?.id ? "You" : g.author.name.split(" ")[0]}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Modal visible={!!viewing} animationType="fade" onRequestClose={() => setViewing(null)}>
        <Pressable onPress={next} style={{ flex: 1, backgroundColor: "#0B0718", justifyContent: "center" }}>
          {viewing && <Image source={{ uri: mediaUrl(viewing.stories[idx].imageUrl) }} style={{ width: "100%", height: "78%" }} resizeMode="contain" />}
          {viewing && (
            <View style={{ position: "absolute", top: 52, left: 16, right: 16 }}>
              <View style={{ flexDirection: "row", gap: 4, marginBottom: 12 }}>
                {viewing.stories.map((st, i) => <View key={st.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= idx ? "#fff" : "rgba(255,255,255,0.3)" }} />)}
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Avatar uri={viewing.author.avatarUrl} name={viewing.author.name} size={38} />
                <Text style={{ color: "#fff", fontWeight: "700" }}>{viewing.author.name}</Text>
                <Text style={{ color: "rgba(255,255,255,0.7)" }}>{timeAgo(viewing.stories[idx].createdAt)}</Text>
                <View style={{ flex: 1 }} />
                <Pressable onPress={() => setViewing(null)} hitSlop={12} accessibilityLabel="Close story"><Ionicons name="close" size={28} color="#fff" /></Pressable>
              </View>
            </View>
          )}
        </Pressable>
      </Modal>
    </>
  );
}
