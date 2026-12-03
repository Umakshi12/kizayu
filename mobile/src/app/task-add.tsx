import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { post } from "../api";
import { showError } from "../alert";
import { haptic } from "../haptics";
import { parseClock } from "../reminders";
import { t } from "../ui";
import { Text } from "../components/Text";
import { Button, Field, Header, Pill, Screen } from "../components/ui";
import { colors } from "../theme";

const QUICK = ["Call client", "Send report", "Follow up email", "Team meeting prep"];

/**
 * Quick add a task. Opened from My Day or straight from a link: kizayu://task-add,
 * which a phone's back tap or shortcut settings can open (see Profile -> Shortcuts).
 */
export default function TaskAdd() {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const timeOk = !time.trim() || !!parseClock(time);
  const valid = title.trim().length > 0 && timeOk;

  const save = useMutation({
    mutationFn: (another: boolean) => post("/tasks", {
      title: title.trim(), icon: "check", dueTime: time.trim() || undefined,
      subtitle: time.trim() || "Daily • 1 time", targetCount: 1,
    }).then(() => another),
    onSuccess: another => {
      haptic.success();
      qc.invalidateQueries({ queryKey: ["tasks"] }); qc.invalidateQueries({ queryKey: ["home-today"] }); qc.invalidateQueries({ queryKey: ["pulse"] });
      if (another) { setSaved(`"${title.trim()}" added`); setTitle(""); setTime(""); }
      else router.back();
    },
    onError: e => showError("Couldn't add task", e),
  });

  return (
    <Screen>
      <Header title={t("Add a task")} back />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
          <Field label={t("What needs doing?")} value={title} onChangeText={setTitle} autoFocus autoCapitalize="sentences" placeholder="Send the invoice" returnKeyType="done" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
            {QUICK.map(q => <Pill key={q} label={t(q)} onPress={() => setTitle(q)} />)}
          </View>
          <Field label={t("Time (optional)")} value={time} onChangeText={setTime} placeholder="5:00 PM"
            hint={time ? (timeOk ? t("We'll remind you daily at this time") : t("Use a time like 5:00 PM")) : t("Add a time to get a daily reminder")} />
          {!!saved && <Text style={{ color: colors.success, fontWeight: "700", marginBottom: 10 }}>{saved}</Text>}
          <Button title={t("Save task")} icon="checkmark" disabled={!valid} loading={save.isPending} onPress={() => save.mutate(false)} />
          <View style={{ height: 10 }} />
          <Button title={t("Save and add another")} variant="soft" disabled={!valid} loading={save.isPending} onPress={() => save.mutate(true)} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
