import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { put } from "../api";
import { showError } from "../alert";
import { haptic } from "../haptics";
import { useAuth } from "../auth";
import { useUi } from "../uiPrefs";
import { applyUi, t, type UiPrefs } from "../ui";
import { Text } from "../components/Text";
import { LinearGradient } from "expo-linear-gradient";
import { Logo } from "../components/Logo";
import { Button, IconName, IconTile, Screen } from "../components/ui";
import { colors, gradients, radius } from "../theme";

const ROLES: { id: NonNullable<UiPrefs["role"]>; label: string; sub: string; icon: IconName; color: string }[] = [
  { id: "elder", label: "A grandparent", sub: "Big buttons, medicines, daily I'm OK", icon: "glasses", color: "#6C63FF" },
  { id: "parent", label: "A parent", sub: "Family, safety, kids' chores and money", icon: "people", color: "#18B26B" },
  { id: "student", label: "A student", sub: "Timetable, assignments, Brain Gym", icon: "school", color: "#F2711C" },
  { id: "worker", label: "Working professional", sub: "Tasks, meetings, expenses, quick shortcuts", icon: "briefcase", color: "#8A5CF6" },
  { id: "other", label: "A family member", sub: "Show me everything", icon: "home", color: "#0088B8" },
];
const SLIDES: { title: string; text: string; icon: IconName; grad: readonly [string, string, ...string[]] }[] = [
  { title: "Stay close", text: "Private circles for your family: photos, chat and a shared calendar.", icon: "people", grad: gradients.ocean },
  { title: "Stay safe", text: "SOS, location sharing and a daily I'm OK for grandparents.", icon: "shield-checkmark", grad: gradients.danger },
  { title: "Stay on track", text: "Medicines, habits, studies and expenses in one place.", icon: "checkbox", grad: gradients.success },
];

/** Two-across role card with a large icon, like the "Who is using Kizayu?" mockup. */
function RoleCard({ on, title, sub, icon, color, onPress, wide }: { on: boolean; title: string; sub: string; icon: IconName; color: string; onPress: () => void; wide?: boolean }) {
  return (
    <Pressable onPress={() => { haptic.select(); onPress(); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={title}
      style={{ width: wide ? "100%" : "48%", borderRadius: radius.xl, borderWidth: 2.5, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primaryTint : colors.card, overflow: "hidden", marginBottom: 14 }}>
      <LinearGradient colors={[`${color}33`, `${color}0D`]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: wide ? 92 : 112, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        <View style={{ position: "absolute", top: -26, left: -20, width: 90, height: 90, borderRadius: 45, backgroundColor: `${color}22` }} />
        <View style={{ position: "absolute", bottom: -34, right: -10, width: 110, height: 110, borderRadius: 55, backgroundColor: `${color}1A` }} />
        <View style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: colors.card, alignItems: "center", justifyContent: "center", shadowColor: color, shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 }}>
          <Ionicons name={icon} size={36} color={color} />
        </View>
        {on && <View style={{ position: "absolute", top: 8, right: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" }}><Ionicons name="checkmark" size={16} color="#fff" /></View>}
      </LinearGradient>
      <View style={{ padding: 12 }}>
        <Text style={{ fontWeight: "800", fontSize: 15 }}>{title}</Text>
        <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }} numberOfLines={2}>{sub}</Text>
      </View>
    </Pressable>
  );
}

/** Welcome picture: the Kizayu mark with the things it keeps close floating around it. */
function Illustration() {
  const bubble = (icon: IconName, color: string, style: object) => (
    <View style={[{ position: "absolute", width: 52, height: 52, borderRadius: 26, backgroundColor: "rgba(255,255,255,0.95)", alignItems: "center", justifyContent: "center", shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 5 }, style]}>
      <Ionicons name={icon} size={26} color={color} />
    </View>
  );
  return (
    <LinearGradient colors={gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: 200, borderRadius: radius.xl, alignItems: "center", justifyContent: "center", overflow: "hidden" }} accessibilityElementsHidden importantForAccessibility="no">
      <View style={{ position: "absolute", width: 260, height: 260, borderRadius: 130, backgroundColor: "rgba(255,255,255,0.08)" }} />
      <View style={{ position: "absolute", width: 170, height: 170, borderRadius: 85, backgroundColor: "rgba(255,255,255,0.10)" }} />
      <Logo tile size={88} />
      {bubble("people", "#18B26B", { top: 22, left: 28 })}
      {bubble("shield-checkmark", "#E5484D", { top: 30, right: 30 })}
      {bubble("heart", "#E0559A", { bottom: 24, left: 46 })}
      {bubble("school", "#F2711C", { bottom: 30, right: 44 })}
    </LinearGradient>
  );
}

function Choice({ on, title, sub, icon, onPress }: { on: boolean; title: string; sub?: string; icon?: IconName; onPress: () => void }) {
  return (
    <Pressable onPress={() => { haptic.select(); onPress(); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={title}
      style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: radius.lg, borderWidth: 2, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primaryTint : colors.card, marginBottom: 10 }}>
      {icon && <IconTile icon={icon} size={44} />}
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: "800", fontSize: 17 }}>{title}</Text>
        {!!sub && <Text style={{ color: colors.muted, marginTop: 2 }}>{sub}</Text>}
      </View>
      <Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={22} color={on ? colors.primary : colors.faint} />
    </Pressable>
  );
}

/** First run: what Kizayu is, then language, who's using it, and how big the text should be. */
export default function Welcome() {
  const { user } = useAuth();
  const { prefs, save } = useUi();
  const [step, setStep] = useState(0);
  const [lang, setLang] = useState<UiPrefs["language"]>(prefs.language);
  const [role, setRole] = useState<UiPrefs["role"]>(prefs.role);
  const [large, setLarge] = useState(prefs.textSize === "large");
  const [simple, setSimple] = useState(prefs.simpleMode);
  const [busy, setBusy] = useState(false);
  // Show the chosen language and text size straight away, while still choosing.
  applyUi({ language: lang, textSize: large ? "large" : "normal" }); // before drawing, so this screen already uses them
  const elder = role === "elder";
  const steps = elder ? 5 : 4;

  const pickRole = (r: NonNullable<UiPrefs["role"]>) => { setRole(r); if (r === "elder") { setLarge(true); setSimple(true); } };
  const finish = async (okTime?: string) => {
    setBusy(true);
    try {
      if (okTime) await put("/ok/settings", { time: okTime });
      await save({ language: lang, role: role ?? "other", textSize: large ? "large" : "normal", simpleMode: simple, onboarded: true });
      haptic.success();
      router.replace("/");
    } catch (e) { showError("Couldn't save", e); } finally { setBusy(false); }
  };
  const next = () => { haptic.tap(); if (step === steps - 1) void finish(); else setStep(step + 1); };

  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 12, gap: 6 }}>
        {Array.from({ length: steps }, (_, i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? colors.primary : colors.border }} />)}
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 30, maxWidth: 560, width: "100%", alignSelf: "center", flexGrow: 1 }}>
        {step === 0 && (
          <View style={{ gap: 18 }}>
            <Illustration />
            <Text style={{ fontSize: 28, fontWeight: "800", letterSpacing: -0.5 }}>{t("Welcome to Kizayu")}{user ? `, ${user.name.split(" ")[0]}` : ""}</Text>
            {SLIDES.map(s => (
              <View key={s.title} style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
                <IconTile icon={s.icon} gradient={s.grad} size={52} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "800", fontSize: 18 }}>{t(s.title)}</Text>
                  <Text style={{ color: colors.muted, marginTop: 2, lineHeight: 21 }}>{t(s.text)}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
        {step === 1 && (
          <View>
            <Text style={{ fontSize: 26, fontWeight: "800", marginBottom: 16 }}>{lang === "hi" ? "अपनी भाषा चुनें" : "Choose your language"}</Text>
            <Choice on={lang === "en"} title="English" onPress={() => setLang("en")} />
            <Choice on={lang === "hi"} title="हिंदी" sub="Hindi" onPress={() => setLang("hi")} />
          </View>
        )}
        {step === 2 && (
          <View>
            <Text style={{ fontSize: 26, fontWeight: "800" }}>{t("Who is using Kizayu?")}</Text>
            <Text style={{ color: colors.muted, marginTop: 6, marginBottom: 16 }}>{t("We'll show what matters to you first. You can change this later.")}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
              {ROLES.map((r, i) => <RoleCard key={r.id} wide={ROLES.length % 2 === 1 && i === ROLES.length - 1} on={role === r.id} title={t(r.label)} sub={t(r.sub)} icon={r.icon} color={r.color} onPress={() => pickRole(r.id)} />)}
            </View>
          </View>
        )}
        {step === 3 && (
          <View>
            <Text style={{ fontSize: 26, fontWeight: "800", marginBottom: 16 }}>{t("Make it easy to read")}</Text>
            <Text style={{ fontWeight: "700", marginBottom: 8 }}>{t("Text size")}</Text>
            <View style={{ flexDirection: "row", gap: 10, marginBottom: 20 }}>
              {[false, true].map(v => (
                <Pressable key={String(v)} onPress={() => { haptic.select(); setLarge(v); }} accessibilityRole="radio" accessibilityState={{ selected: large === v }}
                  style={{ flex: 1, alignItems: "center", paddingVertical: 18, borderRadius: radius.lg, borderWidth: 2, borderColor: large === v ? colors.primary : colors.border, backgroundColor: large === v ? colors.primaryTint : colors.card }}>
                  <Text style={{ fontSize: v ? 30 : 22, fontWeight: "800" }}>Aa</Text>
                  <Text style={{ fontWeight: "700", marginTop: 4 }}>{t(v ? "Large" : "Normal")}</Text>
                </Pressable>
              ))}
            </View>
            <Choice on={simple} title={t("Simple mode")} sub={t("Big buttons for the things you use most")} icon="grid" onPress={() => setSimple(!simple)} />
          </View>
        )}
        {step === 4 && elder && (
          <View style={{ alignItems: "center", gap: 14 }}>
            <IconTile icon="hand-left" gradient={gradients.success} size={80} />
            <Text style={{ fontSize: 24, fontWeight: "800", textAlign: "center" }}>{t("Daily I'm OK check-in")}</Text>
            <Text style={{ color: colors.muted, textAlign: "center", lineHeight: 22 }}>{t("Tap one button each day. If you forget, your family gets a message.")}</Text>
            {["09:00", "10:00", "12:00"].map(time => (
              <Button key={time} title={`${Number(time.slice(0, 2)) % 12 || 12}:00 ${Number(time.slice(0, 2)) < 12 ? "AM" : "PM"}`} variant="soft" onPress={() => void finish(time)} disabled={busy} style={{ alignSelf: "stretch" }} />
            ))}
            <Pressable onPress={() => void finish()} accessibilityRole="button" hitSlop={10}><Text style={{ color: colors.primary, fontWeight: "700", marginTop: 4 }}>{t("Set it up later")}</Text></Pressable>
          </View>
        )}
      </ScrollView>
      {!(step === 4 && elder) && (
        <View style={{ flexDirection: "row", gap: 10, padding: 20, paddingTop: 0, maxWidth: 560, width: "100%", alignSelf: "center" }}>
          {step > 0 && <Button title={t("Back")} variant="ghost" onPress={() => setStep(step - 1)} style={{ flex: 1 }} />}
          <Button title={step === steps - 1 ? t("Get started") : t("Continue")} onPress={next} loading={busy} disabled={step === 2 && !role} style={{ flex: 2 }} />
        </View>
      )}
    </Screen>
  );
}
