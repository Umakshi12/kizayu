import { useState } from "react";
import { Platform, Pressable, ScrollView, Share, View } from "react-native";
import { router } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { haptic } from "../haptics";
import { useUi } from "../uiPrefs";
import { t } from "../ui";
import { Text } from "../components/Text";
import { Button, Card, Chip, Header, IconName, IconTile, Screen, SectionHeader } from "../components/ui";
import { colors, gradients } from "../theme";

type Role = "parent" | "student" | "worker" | "elder" | "other";
type Shortcut = { id: string; title: string; sub: string; icon: IconName; link: string; route: string; roles: Role[]; grad: readonly [string, string, ...string[]] };

const SHORTCUTS: Shortcut[] = [
  { id: "sos", title: "SOS", sub: "Starts a 5 second countdown you can cancel, then alerts your family", icon: "alert-circle", link: "kizayu://sos", route: "/sos", roles: ["elder", "parent", "student", "worker", "other"], grad: gradients.danger },
  { id: "task", title: "Add a task", sub: "Jot down something to do, with an optional reminder time", icon: "checkbox", link: "kizayu://task-add", route: "/task-add", roles: ["worker", "parent", "other"], grad: gradients.primary },
  { id: "test", title: "Add a test", sub: "Put an exam or test on your timetable in seconds", icon: "school", link: "kizayu://test-add", route: "/test-add", roles: ["student", "other"], grad: gradients.success },
  { id: "expense", title: "Add an expense", sub: "Amount, category and name in two taps", icon: "add-circle", link: "kizayu://expense-add", route: "/expense-add", roles: ["worker", "parent", "student", "other", "elder"], grad: gradients.success },
  { id: "food", title: "Log food", sub: "Snap your meal or type it in, and see the calories", icon: "restaurant", link: "kizayu://food-add", route: "/food-add", roles: ["worker", "parent", "student", "other", "elder"], grad: gradients.sunrise },
  { id: "fridge", title: "My fridge", sub: "See what to eat before it goes off, or add today's shopping", icon: "nutrition", link: "kizayu://fridge", route: "/fridge", roles: ["worker", "parent", "student", "other", "elder"], grad: gradients.danger },
  { id: "steps", title: "Today's steps", sub: "Opens your steps, calories and distance for today", icon: "walk", link: "kizayu://fitness", route: "/fitness", roles: ["worker", "parent", "student", "other", "elder"], grad: gradients.ocean },
  { id: "location", title: "Share my location", sub: "Opens the family map so you can share where you are", icon: "location", link: "kizayu://safety", route: "/safety", roles: ["worker", "parent", "student", "other", "elder"], grad: gradients.success },
];

/** Which shortcut is shown first for each kind of user. */
const ORDER: Record<Role, string[]> = {
  worker: ["task", "expense", "sos", "food", "fridge", "steps", "location", "test"], student: ["test", "expense", "sos", "food", "fridge", "task", "steps", "location"], parent: ["expense", "task", "sos", "food", "fridge", "location", "steps", "test"],
  elder: ["sos", "location", "food", "fridge", "steps", "expense", "task", "test"], other: ["sos", "task", "test", "expense", "food", "fridge", "steps", "location"],
};

const STEPS = Platform.OS === "ios"
  ? ["Open Shortcuts and tap + to make a new shortcut.", "Add the action \"Open URLs\" and paste the link above.", "Go to Settings → Accessibility → Touch → Back Tap.", "Choose Double Tap (or Triple Tap) and pick your shortcut."]
  : ["Samsung: open Settings → Advanced features → Routines (or the Modes and Routines app).", "Make a routine that starts from a button, double tap or gesture, and add the action Open app or Open link with the link above.", "Other phones: use a shortcut app such as Tasker, or Quick Tap in Settings → System → Gestures on Pixel phones, and point it at the link.", "You can also long-press the Kizayu icon on your home screen for quick actions."];

function ShortcutCard({ s, mine }: { s: Shortcut; mine: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => { await Clipboard.setStringAsync(s.link); haptic.success(); setCopied(true); setTimeout(() => setCopied(false), 1800); };
  return (
    <Card style={{ marginBottom: 12, gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <IconTile icon={s.icon} gradient={s.grad} color="#fff" size={48} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={{ fontWeight: "800", fontSize: 16 }}>{t(s.title)}</Text>
            {mine && <Chip label={t("For you")} small />}
          </View>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{t(s.sub)}</Text>
        </View>
      </View>
      <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={`Copy the ${s.title} link`}
        style={{ backgroundColor: colors.primaryTint, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 }}>
        <Text selectable style={{ color: colors.primaryDark, fontWeight: "700" }}>{s.link}</Text>
      </Pressable>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button title={copied ? t("Copied") : t("Copy")} icon={copied ? "checkmark" : "copy"} variant="soft" size="sm" onPress={copy} style={{ flex: 1 }} />
        <Button title={t("Share")} icon="share-outline" variant="soft" size="sm" onPress={() => Share.share({ message: s.link })} style={{ flex: 1 }} />
        <Button title={t("Try it")} icon="play" size="sm" onPress={() => router.push(s.route as never)} style={{ flex: 1 }} />
      </View>
    </Card>
  );
}

/** One place to set up double-tap on the back of the phone (or any shortcut button) for SOS, tasks, tests and expenses. */
export default function Shortcuts() {
  const { prefs } = useUi();
  const role = (prefs.role ?? "other") as Role;
  const order = ORDER[role];
  const list = [...SHORTCUTS].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  return (
    <Screen>
      <Header title={t("Shortcuts")} subtitle={t("Double tap the back of your phone")} back />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
        <Text style={{ color: colors.muted, marginBottom: 14, lineHeight: 20 }}>
          Kizayu can't listen for a back tap by itself. Your phone does that, and opens one of these links. Set it up once and one double tap opens the screen you want.
        </Text>
        {list.map(s => <ShortcutCard key={s.id} s={s} mine={s.roles.includes(role) && s.id !== "sos" ? true : s.id === "sos"} />)}
        <SectionHeader title={t("Set it up on your phone")} />
        <Card style={{ gap: 10 }}>
          {STEPS.map((x, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 10 }}>
              <Text style={{ fontWeight: "800", color: colors.primary }}>{i + 1}.</Text>
              <Text style={{ flex: 1, color: colors.text, lineHeight: 20 }}>{x}</Text>
            </View>
          ))}
          <Text style={{ color: colors.faint, fontSize: 12 }}>Make a separate shortcut for each link. Back tap needs iPhone 8 or newer on iOS 14+, and depends on your Android phone brand.</Text>
        </Card>
      </ScrollView>
    </Screen>
  );
}
