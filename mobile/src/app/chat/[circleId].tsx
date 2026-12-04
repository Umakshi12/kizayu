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
import { usePresence } from "../../presence";
import { Backdrop } from "../../components/Sheets";
import type { Circle, Message, MessageReply, Reaction } from "../../types";

const EMOJI = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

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

function Bubble({ m, mine, showName, seen, me, onMenu, onReact }: { m: Message; mine: boolean; showName: boolean; seen: boolean; me: string; onMenu: () => void; onReact: (emoji: string | null) => void }) {
  const groups = new Map<string, Reaction[]>();
  for (const r of m.reactions ?? []) groups.set(r.emoji, [...(groups.get(r.emoji) ?? []), r]);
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
          <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-end", gap: 4, marginTop: 2 }}>
            <Text style={{ fontSize: 11, color: mine ? "rgba(255,255,255,0.75)" : colors.faint }}>{time(m.createdAt)}</Text>
            {mine && <Ionicons name={seen ? "checkmark-done" : "checkmark"} size={15} color={seen ? "#7CE0FF" : "rgba(255,255,255,0.75)"} accessibilityLabel={seen ? t("Seen") : t("Sent")} />}
          </View>
        </View>
        {groups.size > 0 && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: -6, marginLeft: 8, alignSelf: mine ? "flex-end" : "flex-start" }}>
            {[...groups].map(([emoji, list]) => {
              const mineOn = list.some(r => r.userId === me);
              return (
                <Pressable key={emoji} onPress={() => onReact(mineOn ? null : emoji)} accessibilityRole="button" accessibilityLabel={`${emoji} ${list.length}`}
                  style={{ flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 12, backgroundColor: mineOn ? colors.primarySoft : colors.card, borderWidth: 1, borderColor: mineOn ? colors.primary : colors.border }}>
                  <Text style={{ fontSize: 13 }}>{emoji}</Text>{list.length > 1 && <Text style={{ fontSize: 12, color: colors.muted, fontWeight: "700" }}>{list.length}</Text>}
                </Pressable>
              );
            })}
          </View>
        )}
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
  const [reads, setReads] = useState<Record<string, number>>({});
  const [typing, setTyping] = useState<string | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSent = useRef(0);
  const [reactFor, setReactFor] = useState<Message | null>(null);
  const online = usePresence();
  const blocks = useQuery({ queryKey: ["blocks"], queryFn: () => get<{ user: { id: string } }[]>("/blocks") });
  const blockedRef = useRef(new Set<string>());
  blockedRef.current = new Set((blocks.data ?? []).map(b => b.user.id));

  const circles = useQuery({ queryKey: ["circles", "chat"], queryFn: () => get<Circle[]>("/circles?direct=1") });
  const circle = circles.data?.find(c => c.id === circleId);
  const history = useQuery({ queryKey: ["messages", circleId], queryFn: () => get<Message[]>(`/circles/${circleId}/messages`), gcTime: 0 });

  useEffect(() => { if (history.data) setMessages(history.data); }, [history.data]);
  useEffect(() => {
    get<{ userId: string; lastReadAt: string }[]>(`/circles/${circleId}/reads`).then(r => setReads(Object.fromEntries(r.map(x => [x.userId, Date.parse(x.lastReadAt)])))).catch(() => undefined);
  }, [circleId]);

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
    const onRead = (e: { circleId: string; userId: string; at: string }) => { if (e.circleId === circleId) setReads(prev => ({ ...prev, [e.userId]: Date.parse(e.at) })); };
    const onReaction = (e: { messageId: string; circleId: string; reactions: Reaction[] }) => { if (e.circleId === circleId) setMessages(prev => prev.map(x => x.id === e.messageId ? { ...x, reactions: e.reactions } : x)); };
    const onTyping = (e: { circleId: string; userId: string; name: string }) => {
      if (e.circleId !== circleId || e.userId === user?.id) return;
      setTyping(e.name.split(" ")[0]);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setTyping(null), 3500);
    };
    socket.on("message", onMessage); socket.on("messageDeleted", onDeleted); socket.on("read", onRead); socket.on("reaction", onReaction); socket.on("typing", onTyping);
    return () => { socket.off("message", onMessage); socket.off("messageDeleted", onDeleted); socket.off("read", onRead); socket.off("reaction", onReaction); socket.off("typing", onTyping); if (typingTimer.current) clearTimeout(typingTimer.current); };
  }, [circleId, qc, markRead, user?.id]);

  const send = useCallback(async (body: { text?: string; imageUrl?: string; audioUrl?: string; audioSec?: number; lat?: number; lng?: number }) => {
    setSending(true);
    try {
      const m = await post<Message>(`/circles/${circleId}/messages`, { ...body, replyToId: replyTo?.id });
      setMessages(prev => prev.some(x => x.id === m.id) ? prev : [...prev, m]);
      setReplyTo(null);
    } catch (e) { showAlert("Couldn't send", e instanceof Error ? e.message : "Try again"); }
    finally { setSending(false); }
  }, [circleId, replyTo]);

  const react = (m: Message, emoji: string | null) => {
    post<{ reactions: Reaction[] }>(`/messages/${m.id}/react`, { emoji })
      .then(r => setMessages(prev => prev.map(x => x.id === m.id ? { ...x, reactions: r.reactions } : x)))
      .catch(e => showError("Couldn't react", e));
  };
  const onType = (v: string) => {
    setText(v);
    const now = Date.now();
    if (v && now - lastTypingSent.current > 2000) { lastTypingSent.current = now; getSocket()?.emit("typing", { circleId }); }
  };
  const callThem = async () => {
    try {
      const r = await get<{ name: string | null; phone: string | null }>(`/circles/${circleId}/call`);
      if (!r.phone) { showAlert(t("No number yet"), `${r.name ?? t("They")} ${t("hasn't added a phone number to their account.")}`); return; }
      await Linking.openURL(`tel:${r.phone}`);
    } catch (e) { showError("Couldn't start the call", e); }
  };

  const actionsFor = (m: Message): SheetAction[] => {
    const base: SheetAction[] = [{ label: t("React"), icon: "happy-outline", onPress: () => setReactFor(m) }, { label: t("Reply"), icon: "return-up-back-outline", onPress: () => setReplyTo(m) }];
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
  const otherOnline = !!other && online.has(other.id);
  const sub = typing ? `${typing} ${t("is typing…")}` : other ? (otherOnline ? t("Online") : t("Private chat")) : circle ? (circle.members.length === 2 ? t("Private chat") : circle.members.map(x => x.id === user?.id ? t("You") : x.name.split(" ")[0]).slice(0, 4).join(", ") + (circle.members.length > 4 ? ` +${circle.members.length - 4}` : "")) : "";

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
        {other ? <View><Avatar uri={other.avatarUrl} name={other.name} size={40} />{otherOnline && <View style={{ position: "absolute", right: 0, bottom: 0, width: 12, height: 12, borderRadius: 6, backgroundColor: colors.success, borderWidth: 2, borderColor: colors.card }} />}</View> : (
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}><Ionicons name="people" size={20} color={colors.primary} /></View>
        )}
        <View style={{ flex: 1, marginLeft: 4 }}>
          <Text style={{ fontWeight: "800", fontSize: 17 }} numberOfLines={1}>{title}</Text>
          {!!sub && <Text style={{ color: typing || otherOnline ? colors.success : colors.muted, fontSize: 12, fontWeight: typing ? "700" : "400" }} numberOfLines={1}>{sub}</Text>}
        </View>
        {!!other && <TopButton icon="call-outline" label={t("Call")} onPress={() => void callThem()} />}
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
              <Bubble m={item.m} mine={item.m.user.id === user?.id} showName={item.showName} me={user?.id ?? ""} onReact={e => react(item.m, e)}
                seen={circle ? circle.members.filter(x => x.id !== user?.id).length > 0 && circle.members.filter(x => x.id !== user?.id).every(x => (reads[x.id] ?? 0) >= Date.parse(item.m.createdAt)) : false}
                onMenu={() => setMenuFor(item.m)} />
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
          <TextInput value={text} onChangeText={onType} placeholder={t("Message")} placeholderTextColor={colors.muted} onSubmitEditing={submit} returnKeyType="send" maxLength={2000}
            style={{ flex: 1, backgroundColor: colors.bg, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 10, fontSize: 16 }} />
          {text.trim()
            ? <Pressable onPress={submit} disabled={sending} accessibilityLabel="Send message" hitSlop={8}><Ionicons name="send" size={26} color={colors.primary} /></Pressable>
            : <VoiceRecorder disabled={sending} onSend={(audioUrl, audioSec) => send({ audioUrl, audioSec })} />}
        </View>
      </KeyboardAvoidingView>
      <ActionSheet visible={!!menuFor} actions={menuFor ? actionsFor(menuFor) : []} onClose={() => setMenuFor(null)} />
      <ActionSheet visible={attachOpen} title={t("Send")} actions={attachActions} onClose={() => setAttachOpen(false)} />
      <ActionSheet visible={moreOpen} actions={moreActions} onClose={() => setMoreOpen(false)} />
      <Backdrop visible={!!reactFor} onClose={() => setReactFor(null)}>
        <Text style={{ fontWeight: "800", fontSize: 17, marginBottom: 12, marginLeft: 4 }}>{t("React")}</Text>
        <View style={{ flexDirection: "row", justifyContent: "space-between", backgroundColor: colors.card, borderRadius: radius.xl, padding: 10 }}>
          {EMOJI.map(e => (
            <Pressable key={e} onPress={() => { const m = reactFor; setReactFor(null); if (m) react(m, e); }} accessibilityRole="button" accessibilityLabel={e}
              style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? colors.primarySoft : "transparent" })}>
              <Text style={{ fontSize: 28 }}>{e}</Text>
            </Pressable>
          ))}
        </View>
      </Backdrop>
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}
