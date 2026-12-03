import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post } from "../api";
import { showError } from "../alert";
import { haptic } from "../haptics";
import { parseClock } from "../reminders";
import { t } from "../ui";
import { Text } from "../components/Text";
import { Button, Field, Header, Pill, Screen, SectionHeader } from "../components/ui";
import { colors } from "../theme";
import type { Subject } from "../types";

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
const DURATIONS = [{ label: "1 hour", min: 60 }, { label: "2 hours", min: 120 }, { label: "3 hours", min: 180 }];
const validDate = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const x = new Date(y, m - 1, d);
  return x.getMonth() === m - 1 && x.getDate() === d;
};

/**
 * Quick add a test or exam to the timetable. Opened from the timetable or straight from a link:
 * kizayu://test-add, which a phone's back tap or shortcut settings can open (see Profile -> Shortcuts).
 */
export default function TestAdd() {
  const qc = useQueryClient();
  const subjects = useQuery({ queryKey: ["subjects"], queryFn: () => get<Subject[]>("/study/subjects") });
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [date, setDate] = useState(ymd(inDays(1)));
  const [time, setTime] = useState("10:00 AM");
  const [minutes, setMinutes] = useState(60);
  const [saved, setSaved] = useState<string | null>(null);

  const clock = parseClock(time);
  const dateOk = validDate(date) && date >= ymd(new Date());
  const valid = title.trim().length > 0 && dateOk && !!clock;

  const save = useMutation({
    mutationFn: (another: boolean) => {
      const startMin = clock!.hour * 60 + clock!.minute;
      return post("/study/timetable", {
        title: `Test: ${title.trim()}`.slice(0, 60), subjectId, date, startMin, endMin: Math.min(24 * 60, startMin + minutes),
      }).then(() => another);
    },
    onSuccess: another => {
      haptic.success();
      qc.invalidateQueries({ queryKey: ["timetable"] }); qc.invalidateQueries({ queryKey: ["study-today"] }); qc.invalidateQueries({ queryKey: ["home-today"] });
      if (another) { setSaved(`"${title.trim()}" added to your timetable`); setTitle(""); }
      else router.back();
    },
    onError: e => showError("Couldn't add test", e),
  });

  return (
    <Screen>
      <Header title={t("Add a test")} back />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
          <Field label={t("Which test?")} value={title} onChangeText={setTitle} autoFocus autoCapitalize="sentences" placeholder="Maths unit test" returnKeyType="done" />
          {!!subjects.data?.length && (
            <>
              <SectionHeader title={t("Subject (optional)")} />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
                {subjects.data.map(s => <Pill key={s.id} label={s.name} active={subjectId === s.id} onPress={() => setSubjectId(subjectId === s.id ? null : s.id)} />)}
              </View>
            </>
          )}
          <SectionHeader title={t("Date")} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
            {[1, 2, 3, 4, 5, 6, 7].map(n => {
              const d = inDays(n);
              return <Pill key={n} label={n === 1 ? t("Tomorrow") : `${DAY_SHORT[d.getDay()]} ${d.getDate()}`} active={date === ymd(d)} onPress={() => setDate(ymd(d))} />;
            })}
          </View>
          <Field label={t("Or type a date")} value={date} onChangeText={setDate} placeholder="2026-12-20" autoCapitalize="none"
            hint={!dateOk ? "Use a future date like 2026-12-20" : undefined} />
          <Field label={t("Start time")} value={time} onChangeText={setTime} placeholder="10:00 AM" hint={!clock ? "Use a time like 10:00 AM" : undefined} />
          <SectionHeader title={t("How long?")} />
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
            {DURATIONS.map(d => <Pill key={d.min} label={d.label} active={minutes === d.min} onPress={() => setMinutes(d.min)} />)}
          </View>
          {!!saved && <Text style={{ color: colors.success, fontWeight: "700", marginBottom: 10 }}>{saved}</Text>}
          <Button title={t("Save test")} icon="checkmark" disabled={!valid} loading={save.isPending} onPress={() => save.mutate(false)} />
          <View style={{ height: 10 }} />
          <Button title={t("Save and add another")} variant="soft" disabled={!valid} loading={save.isPending} onPress={() => save.mutate(true)} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
