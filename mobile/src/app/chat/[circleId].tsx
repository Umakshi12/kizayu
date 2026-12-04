import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Image, KeyboardAvoidingView, Linking, Platform, Pressable, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import * as Location from "expo-location";
import { Text, TextInput } from "../../components/Text";
import { showAlert, showError } from "../../alert";
import { haptic } from "../../haptics";
import { ActionSheet, ReportSheet, ReportTarget, SheetAction, confirmBlock } from "../../components/Sheets";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { del, get, post, mediaUrl } from "../../api";
import { getSocket } from "../../realtime";
import { useAuth } from "../../auth";
import { pickAndUpload } from "../../media";
import { t } from "../../ui";
import { VoicePlayer, VoiceRecorder } from "../../components/VoiceNote";
import { Avatar, ErrorView, Loading, Screen } from "../../components/ui";
import { colors, radius } from "../../theme";
import type { Circle, Message, MessageReply } from "../../types";

const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const URL_RE = /(https?:\/\/\S+)/;
const mapUrl = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat},${lng}`;
const dayLabel = (iso: string) => {
  const d = new Date(iso), today = new Date(), y = new Date(); y.setDate(today.getDate() - 1);
  return d.toDateString() === today.toDateString() ? t("Today") : d.toDateString() === y.toDateString() ? t("Yesterday") : d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
};
const replyText = (r: MessageReply) => r.text ?? (r.audioUrl ? "🎤 " + t("Voice note") : r.lat != null ? "📍 " + t("Location") : "📷 " + t("Photo"));

type Item = { key: string; day: string } | { key: string; m: Message; showName: boolean };

function Quote({ r, mine }: { r: MessageReply; mine: boolean }) {
  return (
    <View style={{ borderLeftWidth: 3, borderLeftColor: mine ? "rgba(255,255,255,0.7)" : colors.primary, backgroundColor: mine ? "rgba(255,255,255,0.18)" : colors.primarySoft, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, marginBottom: 6 }}>
      <Text style={{ fontSize: 12, fontWeight: "700", color: mine ? "#fff" : colors.primary }} numberOfLines={1}>{r.user.name.split(" ")[0]}</Text>
      <Text style={{ fontSize: 13, color: mine ? "rgba(255,255,255,0.9)" : colors.muted }} numberOfLines={1}>{replyText(r)}</Text>
    </View>
  );
}

function Bubble({ m, mine, showName, onMenu }: { m: Message; mine: boolean; showName: boolean; onMenu: () => void }) {
  const parts = (m.text ?? "").split(URL_RE);
  const fg = mine ? "#fff" : colors.text;
  const hasLoc = m.lat != null && m.lng != null;
  return (
    <Pressable onLongPress={() => { haptic.tap(); onMenu(); }} delayLongPress={350} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "82%", marginBottom: 8, flexDirection: "row", gap: 8 }}>
      {!mine && <Avatar uri={m.user.avatarUrl} name={m.user.name} size={30} />}
      <View style={{ flexShrink: 1 }}>
        {!mine && showName && <Text style={{ fontSize: 12, color: colors.muted, marginBottom: 2 }}>{m.user.name}</Text>}
        <View style={{ backgroundColor: mine ? colors.primary : colors.card, borderRadius: 20, borderBottomRightRadius: mine ? 6 : 20, borderBottomLeftRadius: mine ? 20 : 6, padding: 11, borderWidth: mine ? 0 : 1, borderColor: colors.hairline }}>
          {m.replyTo && <Quote r={m.replyTo} mine={mine} />}
          {m.imageUrl && <Image source={{ uri: mediaUrl(m.imageUrl) }} style={{ width: 220, height: 160, borderRadius: radius.sm, marginBottom: m.text ? 6 : 0 }} />}
          {hasLoc && (
            <Pressable onPress={() => void Linking.openURL(mapUrl(m.lat!, m.lng!))} accessibilityRole="link" accessibilityLabel={t("Open location in maps")}
              style={{ width: 210, borderRadius: radius.sm, overflow: "hidden", backgroundColor: mine ? "rgba(255,255,255,0.18)" : "#E4F6EC" }}>
              <View style={{ height: 84, alignItems: "center", justifyContent: "center" }}><Ionicons name="location" size={38} color={mine ? "#fff" : "#18B26B"} /></View>
              <View style={{ paddingHorizontal: 10, paddingBottom: 8 }}>
                <Text style={{ color: fg, fontWeight: "700" }}>{mine ? t("My location") : `${m.user.name.split(" ")[0]}'s ${t("location")}`}</Text>
                <Text style={{ color: mine ? "rgba(255,255,255,0.8)" : colors.muted, fontSize: 12 }}>{t("Tap to open in maps")}</Text>
              </View>
            </Pressable>
          )}
          {m.audioUrl && <VoicePlayer url={m.audioUrl} seconds={m.audioSec ?? null} light={mine} />}
          {m.text ? (
            <Text style={{ color: fg, fontSize: 16 }}>
              {parts.map((p, i) => URL_RE.test(p)
                ? <Text key={i} style={{ color: mine ? "#fff" : colors.primary, textDecorationLine: "underline" }} onPress={() => Linking.openURL(p)}>{p}</Text>
                : p)}
            </Text>
          ) : null}
          <Text style={{ fontSize: 11, color: mine ? "rgba(255,255,255,0.75)" : colors.faint, alignSelf: "flex-end", marginTop: 2 }}>{time(m.createdAt)}</Text>
        </View>
      </View>
    </Pressable>
  );
}

function TopButton({ icon, label, onPress, active }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable onPress={() => { haptic.tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: active ? colors.primarySoft : "transparent", opacity: pressed ? 0.6 : 1 })}>
      <Ionicons name={icon} size={22} color={active ? colors.primary : colors.text} />
    </Pressable>
  );
}

export default function Chat() {
  const { circleId, photo } = useLocalSearchParams<{ circleId: string; photo?: string }>();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList<Item>>(null);
  const [menuFor, setMenuFor] = useState<Message | null>(null);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState("");
  const blocks = useQuery({ queryKey: ["blocks"], queryFn: () => get<{ user: { id: string } }[]>("/blocks") });
  const blockedRef = useRef(new Set<string>());
  blockedRef.current = new Set((blocks.data ?? []).map(b => b.user.id));

  const circles = useQuery({ queryKey: ["circles"], queryFn: () => get<Circle[]>("/circles") });
  const circle = circles.data?.find(c => c.id === circleId);
  const history = useQuery({ queryKey: ["messages", circleId], queryFn: () => get<Message[]>(`/circles/${circleId}/messages`), gcTime: 0 });

  useEffect(() => { if (history.data) setMessages(history.data); }, [history.data]);

  // Clears this chat's unread badge on the Chats list. Runs when it opens, as messages arrive, and when you leave.
  const markRead = useCallback(() => { post(`/circles/${circleId}/read`).then(() => qc.invalidateQueries({ queryKey: ["chats"] })).catch(() => undefined); }, [circleId, qc]);
  useEffect(() => { markRead(); return markRead; }, [markRead]);

  // Realtime: new messages arrive over the socket; dedupe by id (we also receive our own).
  useEffect(() => {
    const socket = getSocket(); // shared app-wide connection
    if (!socket) return;
    const onMessage = (m: Message) => {
      if (m.circleId !== circleId || blockedRef.current.has(m.user.id)) return;
      setMessages(prev => prev.some(x => x.id === m.id) ? prev : [...prev, m]);
      qc.invalidateQueries({ queryKey: ["pulse"] });
      markRead();
    };
    const onDeleted = (e: { id: string }) => setMessages(prev => prev.filter(x => x.id !== e.id));
    socket.on("message", onMessage);
    socket.on("messageDeleted", onDeleted);
    return () => { socket.off("message", onMessage); socket.off("messageDeleted", onDeleted); };
  }, [circleId, qc, markRead]);

  const send = useCallback(async (body: { text?: string; imageUrl?: string; audioUrl?: string; audioSec?: number; lat?: number; lng?: number }) => {
    setSending(true);
    try {
      const m = await post<Message>(`/circles/${circleId}/messages`, { ...body, replyToId: replyTo?.id });
      setMessages(prev => prev.some(x => x.id === m.id) ? prev : [...prev, m]);
      setReplyTo(null);
    } catch (e) { showAlert("Couldn't send", e instanceof Error ? e.message : "Try again"); }
    finally { setSending(false); }
  }, [circleId, replyTo]);

  const actionsFor = (m: Message): SheetAction[] => {
    const base: SheetAction[] = [{ label: t("Reply"), icon: "return-up-back-outline", onPress: () => setReplyTo(m) }];
    if (m.text) base.push({ label: t("Copy"), icon: "copy-outline", onPress: () => { void Clipboard.setStringAsync(m.text ?? ""); haptic.success(); } });
    return base.concat(m.user.id === user?.id
      ? [{ label: "Delete message", icon: "trash-outline", destructive: true, onPress: () => {
          del(`/messages/${m.id}`).then(() => setMessages(prev => prev.filter(x => x.id !== m.id))).catch(e => showError("Couldn't delete", e));
        } }]
      : [
        { label: "Report message", icon: "flag-outline", destructive: true, onPress: () => setReport({ type: "message", id: m.id, label: "message" }) },
        { label: `Block ${m.user.name.split(" ")[0]}`, icon: "ban-outline", destructive: true, onPress: () => confirmBlock(m.user.name, m.user.id, () => {
          qc.invalidateQueries({ queryKey: ["blocks"] }); history.refetch();
        }) },
      ]);
  };

  const submit = () => { const v = text.trim(); if (!v) return; setText(""); void send({ text: v }); };
  const photoFrom = async (source: "camera" | "library") => {
    try { const url = await pickAndUpload(source); if (url) await send({ imageUrl: url }); }
    catch (e) { showAlert("Upload failed", e instanceof Error ? e.message : "Try again"); }
  };
  const shareLocation = async () => {
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) { showAlert(t("Location access needed"), t("Please allow location in Settings to share where you are.")); return; }
      const p = await Location.getCurrentPositionAsync({});
      await send({ lat: p.coords.latitude, lng: p.coords.longitude });
    } catch (e) { showError("Couldn't get your location", e); }
  };
  // The camera button on the Chats list opens this chat straight into the camera.
  const autoPhoto = useRef(photo === "1");
  useEffect(() => { if (autoPhoto.current) { autoPhoto.current = false; void photoFrom("camera"); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const items = useMemo<Item[]>(() => {
    const needle = q.trim().toLowerCase();
    const list = searching && needle ? messages.filter(m => (m.text ?? "").toLowerCase().includes(needle)) : messages;
    const out: Item[] = [];
    let lastDay = "", lastUser = "";
    for (const m of list) {
      const d = new Date(m.createdAt).toDateString();
      if (d !== lastDay) { out.push({ key: `d-${d}`, day: dayLabel(m.createdAt) }); lastDay = d; lastUser = ""; }
      out.push({ key: m.id, m, showName: m.user.id !== lastUser });
      lastUser = m.user.id;
    }
    return out;
  }, [messages, searching, q]);

  const other = circle && circle.members.length === 2 ? circle.members.find(x => x.id !== user?.id) : null;
  const title = other?.name ?? circle?.name ?? "Chat";
  const sub = circle ? (circle.members.length === 2 ? t("Private chat") : circle.members.map(x => x.id === user?.id ? t("You") : x.name.split(" ")[0]).slice(0, 4).join(", ") + (circle.members.length > 4 ? ` +${circle.members.length - 4}` : "")) : "";

  const attachActions: SheetAction[] = [
    { label: t("Take a photo"), icon: "camera-outline", onPress: () => void photoFrom("camera") },
    { label: t("Choose a photo"), icon: "image-outline", onPress: () => void photoFrom("library") },
    { label: t("Share my location"), icon: "location-outline", onPress: () => void shareLocation() },
  ];
  const moreActions: SheetAction[] = [
    { label: t("Search in chat"), icon: "search-outline", onPress: () => setSearching(true) },
    { label: t("Members and invite"), icon: "people-outline", onPress: () => router.push("/circles") },
    { label: t("Family map"), icon: "map-outline", onPress: () => router.push("/safety") },
  ];

  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.card }}>
        <TopButton icon="arrow-back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
        {other ? <Avatar uri={other.avatarUrl} name={other.name} size={40} /> : (
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}><Ionicons name="people" size={20} color={colors.primary} /></View>
        )}
        <View style={{ flex: 1, marginLeft: 4 }}>
          <Text style={{ fontWeight: "800", fontSize: 17 }} numberOfLines={1}>{title}</Text>
          {!!sub && <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>{sub}</Text>}
        </View>
        <TopButton icon="search" label={t("Search in chat")} active={searching} onPress={() => { setSearching(!searching); setQ(""); }} />
        <TopButton icon="location-outline" label={t("Share my location")} onPress={() => void shareLocation()} />
        <TopButton icon="ellipsis-vertical" label={t("More")} onPress={() => setMoreOpen(true)} />
      </View>
      {searching && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput value={q} onChangeText={setQ} autoFocus placeholder={t("Search in chat")} placeholderTextColor={colors.muted} style={{ flex: 1, fontSize: 16, paddingVertical: 6 }} />
          <Pressable onPress={() => { setSearching(false); setQ(""); }} accessibilityLabel={t("Close search")} hitSlop={8}><Ionicons name="close" size={20} color={colors.muted} /></Pressable>
        </View>
      )}
      <KeyboardAvoidingView behavior={Platform.OS === "web" ? undefined : "padding"} style={{ flex: 1 }}>
        {history.isLoading ? <Loading /> : history.error ? <ErrorView error={history.error} onRetry={() => history.refetch()} /> : (
          <FlatList
            ref={listRef} data={items} keyExtractor={i => i.key} contentContainerStyle={{ padding: 16 }}
            onContentSizeChange={() => { if (!searching) listRef.current?.scrollToEnd({ animated: false }); }}
            ListEmptyComponent={<Text style={{ color: colors.muted, textAlign: "center", marginTop: 40 }}>{searching && q.trim() ? t("No messages match") : t("Say hello 👋")}</Text>}
            renderItem={({ item }) => "day" in item ? (
              <View style={{ alignSelf: "center", paddingHorizontal: 12, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.primarySoft, marginVertical: 8 }}>
                <Text style={{ color: colors.muted, fontSize: 12, fontWeight: "700" }}>{item.day}</Text>
              </View>
            ) : (
              <Bubble m={item.m} mine={item.m.user.id === user?.id} showName={item.showName} onMenu={() => setMenuFor(item.m)} />
            )}
          />
        )}
        {replyTo && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border }}>
            <View style={{ flex: 1, borderLeftWidth: 3, borderLeftColor: colors.primary, paddingLeft: 8 }}>
              <Text style={{ color: colors.primary, fontWeight: "700", fontSize: 12 }}>{t("Replying to")} {replyTo.user.id === user?.id ? t("yourself") : replyTo.user.name.split(" ")[0]}</Text>
              <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={1}>{replyText({ id: replyTo.id, text: replyTo.text, imageUrl: replyTo.imageUrl, audioUrl: replyTo.audioUrl ?? null, lat: replyTo.lat ?? null, user: replyTo.user })}</Text>
            </View>
            <Pressable onPress={() => setReplyTo(null)} accessibilityLabel={t("Cancel reply")} hitSlop={8}><Ionicons name="close" size={22} color={colors.muted} /></Pressable>
          </View>
        )}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border }}>
          <Pressable onPress={() => setAttachOpen(true)} accessibilityLabel={t("Attach")} hitSlop={8}
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="add" size={24} color={colors.primary} />
          </Pressable>
          <TextInput value={text} onChangeText={setText} placeholder={t("Message")} placeholderTextColor={colors.muted} onSubmitEditing={submit} returnKeyType="send" maxLength={2000}
            style={{ flex: 1, backgroundColor: colors.bg, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 10, fontSize: 16 }} />
          {text.trim()
            ? <Pressable onPress={submit} disabled={sending} accessibilityLabel="Send message" hitSlop={8}><Ionicons name="send" size={26} color={colors.primary} /></Pressable>
            : <VoiceRecorder disabled={sending} onSend={(audioUrl, audioSec) => send({ audioUrl, audioSec })} />}
        </View>
      </KeyboardAvoidingView>
      <ActionSheet visible={!!menuFor} actions={menuFor ? actionsFor(menuFor) : []} onClose={() => setMenuFor(null)} />
      <ActionSheet visible={attachOpen} title={t("Send")} actions={attachActions} onClose={() => setAttachOpen(false)} />
      <ActionSheet visible={moreOpen} actions={moreActions} onClose={() => setMoreOpen(false)} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}
