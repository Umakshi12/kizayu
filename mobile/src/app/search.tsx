import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { get } from "../api";
import { haptic } from "../haptics";
import { Text } from "../components/Text";
import { Avatar, IconName, Screen } from "../components/ui";
import { colors, radius } from "../theme";

type Result = { type: string; id: string; title: string; sub: string; href: string; avatarUrl?: string | null };

// Every place in the app, with the words people might type to find it.
const PLACES: { label: string; href: string; icon: IconName; words: string }[] = [
  { label: "SOS", href: "/sos", icon: "warning", words: "emergency help alarm danger" },
  { label: "Safe walk", href: "/checkin", icon: "timer", words: "check in travel walk home timer" },
  { label: "Safety and location", href: "/safety", icon: "shield-checkmark", words: "location map share where" },
  { label: "Emergency contacts", href: "/sos-contacts", icon: "call", words: "sos contacts phone numbers" },
  { label: "Emergency card", href: "/emergency", icon: "id-card", words: "blood group allergies medical id" },
  { label: "Health vault", href: "/health/me", icon: "pulse", words: "health vitals medicine medicines records bp sugar" },
  { label: "Family doctor", href: "/doctor", icon: "medical", words: "doctor consult chat" },
  { label: "Expenses", href: "/expenses", icon: "wallet", words: "expense expenses money spend spending budget limit kharcha" },
  { label: "Add an expense", href: "/expense-add", icon: "add-circle", words: "add expense spend paid bought money" },
  { label: "Add a task", href: "/task-add", icon: "checkbox", words: "add task todo work reminder" },
  { label: "Add a test", href: "/test-add", icon: "school", words: "add test exam timetable study" },
  { label: "Shortcuts and back tap", href: "/shortcuts", icon: "flash", words: "shortcut back tap double tap sos link" },
  { label: "Split bills", href: "/split", icon: "people-circle", words: "split share bill owe owes paid back settle hisab" },
  { label: "Daily I'm OK check-in", href: "/ok", icon: "hand-left", words: "ok check in elder grandparent safe daily" },
  { label: "My day", href: "/my-day", icon: "checkbox", words: "tasks habits today plan water" },
  { label: "Meetings and reminder calls", href: "/meetings", icon: "videocam", words: "google calendar meeting call reminder gmail" },
  { label: "Family calendar", href: "/calendar", icon: "calendar", words: "birthday anniversary event plan" },
  { label: "Family lists", href: "/lists", icon: "cart", words: "grocery shopping list todo" },
  { label: "Chores and rewards", href: "/chores", icon: "star", words: "chores points rewards kids" },
  { label: "Photo albums", href: "/albums", icon: "images", words: "photos albums memories pictures" },
  { label: "Fitness", href: "/fitness", icon: "walk", words: "walk run cycle steps workout exercise" },
  { label: "Badges", href: "/badges", icon: "ribbon", words: "badges achievements streak" },
  { label: "Games", href: "/games", icon: "game-controller", words: "ludo word game play" },
  { label: "Study", href: "/study", icon: "school", words: "study student plan" },
  { label: "Brain Gym", href: "/brain", icon: "bulb", words: "brain games math memory focus puzzle quant streak xp" },
  { label: "Timetable", href: "/study-timetable", icon: "calendar-number", words: "timetable schedule class" },
  { label: "Assignments", href: "/study-assignments", icon: "document-text", words: "homework assignment deadline" },
  { label: "Syllabus", href: "/study-syllabus", icon: "list", words: "syllabus chapters exam subject" },
  { label: "Study materials", href: "/study-materials", icon: "library", words: "notes formulas links materials" },
  { label: "Kizayu Buddy", href: "/buddy", icon: "chatbubble-ellipses", words: "buddy ai chat helper motivate quiz" },
  { label: "My circles", href: "/circles", icon: "people", words: "family friends circle invite join" },
  { label: "Notifications", href: "/notifications", icon: "notifications", words: "alerts notifications" },
  { label: "Notification settings", href: "/notification-settings", icon: "options", words: "settings alerts switch off" },
  { label: "Account and security", href: "/account", icon: "lock-closed", words: "password delete account security" },
  { label: "Help", href: "/help", icon: "help-circle", words: "help support faq contact" },
];

const TYPE_ICON: Record<string, IconName> = { meeting: "videocam", event: "calendar", assignment: "document-text", subject: "list", note: "library", list: "cart" };

function Row({ icon, avatar, title, sub, onPress }: { icon?: IconName; avatar?: { uri?: string | null; name: string }; title: string; sub?: string; onPress: () => void }) {
  return (
    <Pressable onPress={() => { haptic.tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, paddingHorizontal: 4, opacity: pressed ? 0.6 : 1 })}>
      {avatar ? <Avatar uri={avatar.uri} name={avatar.name} size={36} /> : (
        <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name={icon ?? "arrow-forward"} size={18} color={colors.primary} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: "700" }} numberOfLines={1}>{title}</Text>
        {!!sub && <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>{sub}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.faint} />
    </Pressable>
  );
}

export default function Search() {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 300); return () => clearTimeout(t); }, [text]);
  const found = useQuery({ queryKey: ["search", q], enabled: q.length >= 2, queryFn: () => get<Result[]>(`/search?q=${encodeURIComponent(q)}`) });
  const places = useMemo(() => {
    const t = text.trim().toLowerCase();
    if (!t) return PLACES.slice(0, 8);
    return PLACES.filter(p => `${p.label} ${p.words}`.toLowerCase().includes(t)).slice(0, 6);
  }, [text]);
  const go = (href: string) => router.push(href as never);

  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 }}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8}
          style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.card, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border }}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, height: 46, borderRadius: radius.pill, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14 }}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput value={text} onChangeText={setText} autoFocus placeholder="Search Kizayu" placeholderTextColor={colors.faint} returnKeyType="search" accessibilityLabel="Search Kizayu"
            style={{ flex: 1, fontSize: 16, color: colors.text, height: 46 }} />
          {!!text && <Pressable onPress={() => setText("")} accessibilityLabel="Clear search" hitSlop={8}><Ionicons name="close-circle" size={18} color={colors.faint} /></Pressable>}
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
        {!!places.length && (
          <>
            <Text style={{ color: colors.muted, fontWeight: "800", fontSize: 12, marginTop: 10, marginBottom: 2 }}>{text.trim() ? "GO TO" : "POPULAR"}</Text>
            {places.map(p => <Row key={p.href} icon={p.icon} title={p.label} onPress={() => go(p.href)} />)}
          </>
        )}
        {q.length >= 2 && (
          <>
            <Text style={{ color: colors.muted, fontWeight: "800", fontSize: 12, marginTop: 16, marginBottom: 2 }}>YOUR THINGS</Text>
            {found.isLoading ? <Text style={{ color: colors.muted, paddingVertical: 10 }}>Searching...</Text>
              : found.error ? <Text style={{ color: colors.danger, paddingVertical: 10 }}>Search didn't work. Check your connection.</Text>
              : !found.data?.length ? <Text style={{ color: colors.muted, paddingVertical: 10 }}>Nothing found for "{q}"</Text>
              : found.data.map(r => (
                <Row key={r.type + r.id} title={r.title} sub={r.sub} icon={TYPE_ICON[r.type]} avatar={r.type === "person" ? { uri: r.avatarUrl, name: r.title } : undefined} onPress={() => go(r.href)} />
              ))}
          </>
        )}
        {!places.length && q.length < 2 && <Text style={{ color: colors.muted, paddingVertical: 20, textAlign: "center" }}>Keep typing to search your notes, assignments, meetings and family.</Text>}
      </ScrollView>
    </Screen>
  );
}
