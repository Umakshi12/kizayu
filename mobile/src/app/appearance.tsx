import { useState } from "react";
import { Pressable, ScrollView, Switch, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { showError } from "../alert";
import { haptic } from "../haptics";
import { useUi } from "../uiPrefs";
import { t, type UiPrefs } from "../ui";
import { Text } from "../components/Text";
import { Card, Header, Screen, SectionHeader } from "../components/ui";
import { colors, radius, setThemePref, themePref, type ThemePref } from "../theme";

const ROLES: { id: NonNullable<UiPrefs["role"]>; label: string }[] = [
  { id: "parent", label: "A parent" }, { id: "student", label: "A student" }, { id: "worker", label: "A working professional" }, { id: "elder", label: "A grandparent" }, { id: "other", label: "Someone else" },
];

function Option({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={() => { haptic.select(); onPress(); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={label}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
      <Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={22} color={on ? colors.primary : colors.faint} />
      <Text style={{ fontWeight: "700", flex: 1 }}>{label}</Text>
    </Pressable>
  );
}

/** Change language, text size, simple mode and role at any time. */
export default function Appearance() {
  const { prefs, save } = useUi();
  const [theme, setTheme] = useState<ThemePref>(themePref());
  const set = (p: Partial<UiPrefs>) => save(p).catch(e => showError("Couldn't save", e));
  return (
    <Screen>
      <Header title={t("Appearance and language")} back />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
        <SectionHeader title={t("Language")} />
        <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
          <Option on={prefs.language === "en"} label="English" onPress={() => set({ language: "en" })} />
          <Option on={prefs.language === "hi"} label="हिंदी (Hindi)" onPress={() => set({ language: "hi" })} />
        </Card>
        <Text style={{ color: colors.faint, fontSize: 11, marginTop: 6 }}>Hindi covers the main screens. Other screens still show English for now.</Text>

        <SectionHeader title={t("Theme")} />
        <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
          {([["system", "Same as my phone"], ["light", "Light"], ["dark", "Dark"]] as [ThemePref, string][]).map(([v, label]) => (
            <Option key={v} on={theme === v} label={t(label)} onPress={() => { setTheme(v); void setThemePref(v); }} />
          ))}
        </Card>
        <Text style={{ color: colors.faint, fontSize: 11, marginTop: 6 }}>{t("The app restarts for a moment to switch colours.")}</Text>

        <SectionHeader title={t("Text size")} />
        <View style={{ flexDirection: "row", gap: 10 }}>
          {(["normal", "large"] as const).map(v => (
            <Pressable key={v} onPress={() => { haptic.select(); void set({ textSize: v }); }} accessibilityRole="radio" accessibilityState={{ selected: prefs.textSize === v }}
              style={{ flex: 1, alignItems: "center", paddingVertical: 16, borderRadius: radius.lg, borderWidth: 2, borderColor: prefs.textSize === v ? colors.primary : colors.border, backgroundColor: prefs.textSize === v ? colors.primaryTint : colors.card }}>
              <Text style={{ fontSize: v === "large" ? 26 : 20, fontWeight: "800" }}>Aa</Text>
              <Text style={{ fontWeight: "700", marginTop: 4 }}>{t(v === "large" ? "Large" : "Normal")}</Text>
            </Pressable>
          ))}
        </View>

        <SectionHeader title={t("Simple mode")} />
        <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
          <Text style={{ flex: 1, color: colors.muted }}>{t("Big buttons for the things you use most")}</Text>
          <Switch value={prefs.simpleMode} onValueChange={v => { haptic.select(); void set({ simpleMode: v }); }} trackColor={{ true: colors.primary, false: colors.border }} accessibilityLabel={t("Simple mode")} />
        </Card>

        <SectionHeader title={t("I use Kizayu as")} />
        <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
          {ROLES.map(r => <Option key={r.id} on={prefs.role === r.id} label={t(r.label)} onPress={() => set({ role: r.id })} />)}
        </Card>
      </ScrollView>
    </Screen>
  );
}
