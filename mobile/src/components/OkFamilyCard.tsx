import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { get } from "../api";
import { colors } from "../theme";
import type { OkFamilyRow } from "../types";
import { Text } from "./Text";
import { Avatar, Card, SectionHeader } from "./ui";

/** Care tab: who in the family uses the daily "I'm OK", and whether they've done it today. Hidden if nobody does. */
export function OkFamilyCard({ circleId }: { circleId: string }) {
  const q = useQuery({ queryKey: ["ok-family", circleId], queryFn: () => get<OkFamilyRow[]>(`/ok/family?circleId=${circleId}`), refetchInterval: 5 * 60_000 });
  if (!q.data?.length) return null;
  return (
    <>
      <SectionHeader title="Daily check-ins" action="Mine" onAction={() => router.push("/ok")} />
      <Card style={{ paddingHorizontal: 16, paddingVertical: 4, marginBottom: 6 }}>
        {q.data.map((r, i) => (
          <Pressable key={r.user.id} onPress={() => router.push(`/health/${r.user.id}`)} accessibilityRole="button"
            accessibilityLabel={`${r.user.name}: ${r.doneToday ? "checked in today" : r.late ? "missed today's check-in" : `due by ${r.time}`}`}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
            <Avatar uri={r.user.avatarUrl} name={r.user.name} size={36} />
            <Text style={{ flex: 1, fontWeight: "700" }}>{r.user.name}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <Ionicons name={r.doneToday ? "checkmark-circle" : r.late ? "alert-circle" : "time-outline"} size={18} color={r.doneToday ? colors.success : r.late ? colors.danger : colors.muted} />
              <Text style={{ fontWeight: "700", fontSize: 12, color: r.doneToday ? colors.success : r.late ? colors.danger : colors.muted }}>{r.doneToday ? "OK today" : r.late ? "Not yet" : `By ${r.time}`}</Text>
            </View>
          </Pressable>
        ))}
      </Card>
    </>
  );
}
