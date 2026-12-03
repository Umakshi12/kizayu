import { ScrollView, View } from "react-native";
import { t } from "../ui";
import { Text } from "../components/Text";
import { Card, Header, IconName, IconTile, Screen } from "../components/ui";
import { colors } from "../theme";

type Tip = { icon: IconName; color: string; bg: string; title: string; text: string };
const TIPS: Tip[] = [
  { icon: "water", color: "#1E9BF0", bg: "#E1F2FD", title: "Drink water through the day", text: "Sip regularly instead of waiting to feel thirsty. If a doctor has told you to limit fluids, follow their advice." },
  { icon: "walk", color: "#2F9E6B", bg: "#E1F5EA", title: "Move a little every day", text: "A short walk after meals is a gentle way to stay active. Start small and build up slowly." },
  { icon: "bed", color: "#6C63FF", bg: "#EEEDFF", title: "Keep a steady sleep time", text: "Going to bed and waking up at about the same time helps you feel rested. Put screens away a little before bed." },
  { icon: "medkit", color: "#E0559A", bg: "#FDE7F1", title: "Take medicines on time", text: "Set a reminder in Kizayu and keep medicines where you will see them. Never change a dose without asking your doctor." },
  { icon: "nutrition", color: "#E5484D", bg: "#FDE8E8", title: "Eat colourful, simple meals", text: "Include vegetables, fruit, pulses and whole grains. Go easy on very salty, sugary or fried food." },
  { icon: "heart", color: "#E0559A", bg: "#FDE7F1", title: "Know your numbers", text: "Note your blood pressure, sugar or weight in the Health Vault so you can show your doctor how they change." },
  { icon: "call", color: "#18B26B", bg: "#E3F8EE", title: "Stay in touch with family", text: "A short call or a voice note can make someone's day. Use Daily I'm OK so your family knows you are fine." },
  { icon: "sunny", color: "#F2A100", bg: "#FFF4D9", title: "Take a quiet moment", text: "Breathe slowly for a minute, step outside, or listen to music you enjoy. Small breaks help the mind." },
];

/** A few plain, general tips. Not medical advice: it says so at the top. */
export default function CareTips() {
  return (
    <Screen>
      <Header title={t("Care Tips")} subtitle={t("For a healthy life")} back />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
        <View style={{ backgroundColor: colors.warnSoft, borderRadius: 16, padding: 12, marginBottom: 14 }}>
          <Text style={{ color: colors.warnText, fontSize: 13, lineHeight: 19 }}>{t("These are general tips, not medical advice. If you feel unwell or have a health condition, talk to your doctor. In an emergency, call your local emergency number.")}</Text>
        </View>
        {TIPS.map(x => (
          <Card key={x.title} style={{ flexDirection: "row", gap: 12, marginBottom: 10, alignItems: "flex-start" }}>
            <IconTile icon={x.icon} color={x.color} bg={x.bg} size={46} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "800", fontSize: 15 }}>{t(x.title)}</Text>
              <Text style={{ color: colors.muted, marginTop: 3, lineHeight: 20 }}>{t(x.text)}</Text>
            </View>
          </Card>
        ))}
      </ScrollView>
    </Screen>
  );
}
