import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { haptic } from "../haptics";
import { t } from "../ui";
import { colors, radius } from "../theme";
import { Backdrop } from "./Sheets";
import { Text } from "./Text";
import type { IconName } from "./ui";

type Item = { label: string; icon: IconName; tint: string; bg: string; href: string };
const ITEMS: Item[] = [
  { label: "Photo", icon: "camera", tint: "#2D7FF9", bg: "#E3EEFF", href: "/camera" },
  { label: "Log food", icon: "restaurant", tint: "#E0881A", bg: "#FFF1DC", href: "/food-add" },
  { label: "Fridge", icon: "nutrition", tint: "#D9534F", bg: "#FDE9E7", href: "/fridge" },
  { label: "Water", icon: "water", tint: "#2D7FF9", bg: "#E3EEFF", href: "/water" },
  { label: "Expense", icon: "wallet", tint: "#18B26B", bg: "#E4F6EC", href: "/expense-add" },
  { label: "Task", icon: "checkbox", tint: "#6C4DE6", bg: "#EEE9FF", href: "/task-add" },
  { label: "Share location", icon: "location", tint: "#18B26B", bg: "#E4F6EC", href: "/safety" },
  { label: "SOS", icon: "alert-circle", tint: "#E5484D", bg: "#FDE8E8", href: "/sos" },
];

/** The sheet the round centre button opens: the quick things people do all day, one tap each. */
export function QuickAdd({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Backdrop visible={visible} onClose={onClose}>
      <Text style={{ fontWeight: "800", fontSize: 20, marginBottom: 14, textAlign: "center" }}>{t("Quick add")}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "space-between" }}>
        {ITEMS.map(i => (
          <Pressable key={i.label} onPress={() => { haptic[i.label === "SOS" ? "warning" : "tap"](); onClose(); router.push(i.href as never); }} accessibilityRole="button" accessibilityLabel={t(i.label)}
            style={({ pressed }) => ({ width: "30.5%", alignItems: "center", paddingVertical: 16, borderRadius: radius.xl, backgroundColor: i.bg, opacity: pressed ? 0.7 : 1 })}>
            <Ionicons name={i.icon} size={30} color={i.tint} />
            <Text style={{ fontWeight: "700", fontSize: 13, marginTop: 8, textAlign: "center" }}>{t(i.label)}</Text>
          </Pressable>
        ))}
      </View>
    </Backdrop>
  );
}
