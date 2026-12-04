import { useState } from "react";
import { FlatList, Image, Modal, Pressable, ScrollView, Share, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { del, get, mediaUrl, post } from "../api";
import { showAlert, showError } from "../alert";
import { ActionSheet, ReportSheet, ReportTarget, SheetAction, confirmBlock } from "../components/Sheets";
import { useAuth } from "../auth";
import { APP_NAME } from "../config";
import { useNotifications } from "../hooks";
import { HomeMemories } from "../components/Memories";
import { Logo } from "../components/Logo";
import { useUi } from "../uiPrefs";
import { t } from "../ui";
import { haptic } from "../haptics";
import { pickAndUpload } from "../media";
import { Text } from "../components/Text";
import { Avatar, Button, ErrorView, GradientCard, Empty, Header, IconTile, Loading, Screen, timeAgo } from "../components/ui";
import { colors, gradients, radius, shadow } from "../theme";
import type { Circle, Post, StoryGroup } from "../types";

type Feed = { items: Post[]; nextCursor: string | null };

const greeting = () => {
  const h = new Date().getHours();
  return t(h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening");
};

function PostCard({ post: p }: { post: Post }) {
  const qc = useQueryClient();
  const like = useMutation({
    mutationFn: () => post<{ liked: boolean; likeCount: number }>(`/posts/${p.id}/like`),
    onMutate: async () => {
      haptic.tap();
      await qc.cancelQueries({ queryKey: ["feed"] });
      const prev = qc.getQueryData<Feed>(["feed"]);
      qc.setQueryData<Feed>(["feed"], old => old && ({ ...old, items: old.items.map(i => i.id === p.id ? { ...i, liked: !i.liked, likeCount: i.likeCount + (i.liked ? -1 : 1) } : i) }));
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(["feed"], ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: ["feed"] }),
  });
  const { user } = useAuth();
  const mine = p.author.id === user?.id;
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["feed"] }); qc.invalidateQueries({ queryKey: ["stories"] }); };
  const remove = () => showAlert("Delete this post?", "It will be removed for everyone. This can't be undone.", [
    { text: "Cancel", style: "cancel" },
    { text: "Delete", style: "destructive", onPress: () => { del(`/posts/${p.id}`).then(() => { haptic.success(); refresh(); }).catch(e => showError("Couldn't delete", e)); } },
  ]);
  const actions: SheetAction[] = mine
    ? [{ label: "Delete post", icon: "trash-outline", destructive: true, onPress: remove }]
    : [
      { label: "Report post", icon: "flag-outline", destructive: true, onPress: () => setReport({ type: "post", id: p.id, label: "post" }) },
      { label: `Block ${p.author.name.split(" ")[0]}`, icon: "ban-outline", destructive: true, onPress: () => confirmBlock(p.author.name, p.author.id, refresh) },
    ];

  return (
    <View style={{ backgroundColor: colors.card, marginHorizontal: 16, marginBottom: 16, borderRadius: radius.xl, padding: 10, borderWidth: 1, borderColor: colors.hairline, ...shadow }}>
      <ActionSheet visible={menu} actions={actions} onClose={() => setMenu(false)} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
      <View style={{ flexDirection: "row", alignItems: "center", padding: 6, gap: 10 }}>
        <Avatar uri={p.author.avatarUrl} name={p.author.name} size={42} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "700" }}>{p.author.name}</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{timeAgo(p.createdAt)}{p.circle ? ` • ${p.circle.name}` : ""}</Text>
        </View>
        {p.kind !== "snap" && (
          <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: p.kind === "checkin" ? colors.successSoft : colors.primarySoft }}>
            <Text style={{ fontSize: 11, fontWeight: "700", color: p.kind === "checkin" ? colors.success : colors.primary }}>{p.kind === "checkin" ? "Check-in" : "Activity"}</Text>
          </View>
        )}
        <Pressable onPress={() => { haptic.tap(); setMenu(true); }} hitSlop={10} accessibilityLabel="Post options" style={{ padding: 4 }}>
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.muted} />
        </Pressable>
      </View>
      {p.imageUrl ? (
        <View style={{ marginTop: 6 }}>
          <Image source={{ uri: mediaUrl(p.imageUrl) }} style={{ width: "100%", aspectRatio: 1, borderRadius: radius.lg, backgroundColor: colors.primaryTint }} />
          {p.caption && (
            <View style={{ position: "absolute", left: 12, bottom: 12, maxWidth: "85%", borderRadius: radius.pill, overflow: "hidden" }}>
              <LinearGradient colors={["rgba(10,13,18,0.72)", "rgba(10,13,18,0.5)"]} style={{ paddingHorizontal: 14, paddingVertical: 7 }}>
                <Text style={{ color: "#fff", fontWeight: "600" }}>{p.caption}</Text>
              </LinearGradient>
            </View>
          )}
        </View>
      ) : p.caption ? <Text style={{ paddingHorizontal: 8, paddingVertical: 6, fontSize: 17, lineHeight: 24 }}>{p.caption}</Text> : null}
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 6, paddingTop: 12, paddingBottom: 4, gap: 20 }}>
        <Pressable onPress={() => like.mutate()} style={{ flexDirection: "row", alignItems: "center", gap: 6 }} accessibilityLabel={p.liked ? "Unlike" : "Like"}>
          <Ionicons name={p.liked ? "heart" : "heart-outline"} size={25} color={p.liked ? colors.danger : colors.text} />
          <Text style={{ fontWeight: "700" }}>{p.likeCount}</Text>
        </Pressable>
        <Pressable onPress={() => router.push(`/post/${p.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 6 }} accessibilityLabel="Comments">
          <Ionicons name="chatbubble-outline" size={23} color={colors.text} />
          <Text style={{ fontWeight: "700" }}>{p.commentCount}</Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => Share.share({ message: `${p.author.name} on ${APP_NAME}: ${p.caption ?? "a photo"}` })} accessibilityLabel="Share">
          <Ionicons name="paper-plane-outline" size={23} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

/** First-run guide shown until the feed has posts. */
function Welcome({ name }: { name: string }) {
  const circles = useQuery({ queryKey: ["circles"], queryFn: () => get<Circle[]>("/circles") });
  const family = circles.data?.find(c => c.type === "Family") ?? circles.data?.[0];
  const alone = (family?.members.length ?? 1) <= 1;
  const steps = [
    ...(alone && family ? [{ icon: "people" as const, title: "Invite your family", text: "Share your invite code so they can join your circle.", grad: gradients.primary,
      onPress: () => Share.share({ message: `Join my family on ${APP_NAME}! Open the app, go to Profile → My Circles → Join a circle, and enter code: ${family.inviteCode}` }) }] : []),
    { icon: "camera" as const, title: "Share your first moment", text: "Post a photo or a quick check-in.", grad: gradients.sunrise, onPress: () => router.navigate("/camera") },
    { icon: "checkbox" as const, title: "Plan your day", text: "Add medicines, water or a walk to My Day.", grad: gradients.success, onPress: () => router.navigate("/my-day") },
    { icon: "shield-checkmark" as const, title: "Set up safety", text: "Save your home and turn on SOS alerts.", grad: gradients.ocean, onPress: () => router.push("/safety") },
    { icon: "id-card" as const, title: "Fill your emergency card", text: "Blood group, allergies and who to call.", grad: gradients.danger, onPress: () => router.push("/emergency") },
  ];
  return (
    <View style={{ paddingHorizontal: 16 }}>
      <GradientCard>
        <Text style={{ color: "rgba(255,255,255,0.8)", fontWeight: "600" }}>Welcome to {APP_NAME}</Text>
        <Text style={{ color: "#fff", fontSize: 24, fontWeight: "800", marginTop: 4, letterSpacing: -0.4 }}>Let's bring your family together, {name}</Text>
        <Text style={{ color: "rgba(255,255,255,0.85)", marginTop: 8, lineHeight: 21 }}>Your circle is private. Only the people you invite can see what you share.</Text>
      </GradientCard>
      <View style={{ gap: 12, marginTop: 16 }}>
        {steps.map(st => (
          <Pressable key={st.title} onPress={() => { haptic.tap(); void st.onPress(); }}
            style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: colors.hairline, ...shadow }, pressed && { transform: [{ scale: 0.985 }] }]}>
            <IconTile icon={st.icon} gradient={st.grad} size={46} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "700", fontSize: 16 }}>{st.title}</Text>
              <Text style={{ color: colors.muted, marginTop: 2, fontSize: 13 }}>{st.text}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.faint} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function Moments() {
  const feed = useQuery({ queryKey: ["feed"], queryFn: () => get<Feed>("/feed") });
  const { user } = useAuth();
  const first = user?.name.split(" ")[0] ?? "";
  return (
    <Screen>
      <Header title={t("Moments")} subtitle={t("Photos and check-ins from your family")} back />
      {feed.isLoading ? <Loading /> : feed.error ? <ErrorView error={feed.error} onRetry={() => feed.refetch()} /> : (
        <FlatList
          data={feed.data?.items ?? []}
          keyExtractor={p => p.id}
          ListHeaderComponent={<View style={{ marginBottom: 10 }}><HomeMemories /></View>}
          renderItem={({ item }) => <PostCard post={item} />}
          ListEmptyComponent={<View style={{ paddingHorizontal: 16 }}><Empty icon="images-outline" title={t("No moments yet")} text={t("Share a photo or a quick check-in with your family.")} /></View>}
          ListFooterComponent={<Button title={t("Share a moment")} icon="camera" variant="soft" onPress={() => router.navigate("/camera")} style={{ marginHorizontal: 16, marginTop: 4 }} />}
          refreshing={feed.isRefetching}
          onRefresh={() => feed.refetch()}
          contentContainerStyle={{ paddingBottom: 32 }}
        />
      )}
    </Screen>
  );
}
