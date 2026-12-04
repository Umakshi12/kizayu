import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { t } from "../ui";
import { Text } from "../components/Text";
import { Card, Header, IconName, IconTile, Screen, SectionHeader } from "../components/ui";
import { colors, gradients } from "../theme";

type Tool = { label: string; caption: string; icon: IconName; href: string; grad: readonly [string, string, ...string[]] };
const SECTIONS: { title: string; tools: Tool[] }[] = [
  { title: "Health and safety", tools: [
    { label: "Health Vault", caption: "Vitals & medicines", icon: "pulse", href: "/health/me", grad: gradients.danger },
    { label: "Family Doctor", caption: "Records & chat", icon: "medical", href: "/doctor", grad: gradients.success },
    { label: "Safety", caption: "Location & SOS", icon: "shield-checkmark", href: "/safety", grad: gradients.ocean },
    { label: "Safe walk", caption: "Timer that alerts family", icon: "timer", href: "/checkin", grad: gradients.sunrise },
    { label: "Emergency card", caption: "Blood group & contacts", icon: "id-card", href: "/emergency", grad: gradients.danger },
    { label: "Daily I'm OK", caption: "Family is told if missed", icon: "hand-left", href: "/ok", grad: gradients.success },
  ] },
  { title: "Study", tools: [
    { label: "Study home", caption: "Plan, Brain Gym, Buddy", icon: "school", href: "/study", grad: gradients.sunrise },
    { label: "Timetable", caption: "Classes and tests", icon: "calendar-number", href: "/study-timetable", grad: gradients.ocean },
    { label: "Assignments", caption: "Homework list", icon: "document-text", href: "/study-assignments", grad: gradients.success },
    { label: "Syllabus", caption: "Subjects and chapters", icon: "list", href: "/study-syllabus", grad: gradients.ocean },
    { label: "Study materials", caption: "Saved notes", icon: "folder-open", href: "/study-materials", grad: gradients.sunrise },
    { label: "Kizayu Buddy", caption: "Study help and quizzes", icon: "chatbubble-ellipses", href: "/buddy", grad: gradients.success },
    { label: "Brain Gym", caption: "A few minutes a day", icon: "bulb", href: "/brain", grad: gradients.danger },
  ] },
  { title: "Together", tools: [
    { label: "Calendar", caption: "Birthdays & plans", icon: "calendar", href: "/calendar", grad: gradients.ocean },
    { label: "Meetings", caption: "Google Calendar & calls", icon: "videocam", href: "/meetings", grad: gradients.success },
    { label: "Family lists", caption: "Groceries & to-dos", icon: "cart", href: "/lists", grad: gradients.success },
    { label: "Chores & rewards", caption: "Points for helping", icon: "star", href: "/chores", grad: gradients.sunrise },
    { label: "Photo albums", caption: "Trips & memories", icon: "images", href: "/albums", grad: gradients.danger },
    { label: "Moments", caption: "Family photos & check-ins", icon: "camera", href: "/moments", grad: gradients.sunrise },
  ] },
  { title: "Money", tools: [
    { label: "Expenses", caption: "Spending & limits", icon: "wallet", href: "/expenses", grad: gradients.sunrise },
    { label: "Add expense", caption: "Quick add", icon: "add-circle", href: "/expense-add", grad: gradients.success },
    { label: "Split bills", caption: "Who owes whom", icon: "people-circle", href: "/split", grad: gradients.ocean },
  ] },
  { title: "Move and play", tools: [
    { label: "Fitness", caption: "Walks, runs & challenges", icon: "walk", href: "/fitness", grad: gradients.sunrise },
    { label: "Badges", caption: "Streaks & wins", icon: "ribbon", href: "/badges", grad: gradients.success },
    { label: "Games", caption: "Play together", icon: "game-controller", href: "/games", grad: gradients.ocean },
  ] },
];

/** Everything that is not an everyday screen, kept in one tidy place. */
export default function More() {
  return (
    <Screen>
      <Header title={t("More")} subtitle={t("Tools for your family and your day")} back />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 640, width: "100%", alignSelf: "center" }}>
        {SECTIONS.map(sec => (
          <View key={sec.title}>
            <SectionHeader title={t(sec.title)} />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              {sec.tools.map(sc => (
                <Card key={sc.label} onPress={() => router.push(sc.href as never)} style={{ width: "47.8%", padding: 14, gap: 10 }}>
                  <IconTile icon={sc.icon} gradient={sc.grad} size={42} />
                  <View>
                    <Text style={{ fontWeight: "700" }}>{t(sc.label)}</Text>
                    <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{t(sc.caption)}</Text>
                  </View>
                </Card>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}
