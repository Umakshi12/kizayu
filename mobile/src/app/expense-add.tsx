import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { del, patch, post, UPLOAD_TIMEOUT_MS } from "../api";
import { showAlert, showError } from "../alert";
import { haptic } from "../haptics";
import { EXPENSE_CATS, catMeta, inr, localDay } from "../expenseMeta";
import { pickPhotoBase64 } from "../media";
import { Text } from "../components/Text";
import { Button, Screen } from "../components/ui";
import { colors, radius } from "../theme";
import type { Expense, ExpenseCategory } from "../types";

/**
 * Quick add (and edit). Opened from the Expenses screen, from search, or straight from a link:
 * kizayu://expense-add, which phone back-tap and shortcut settings can open.
 */
export default function ExpenseAdd() {
  const qc = useQueryClient();
  const p = useLocalSearchParams<{ id?: string; amount?: string; category?: string; note?: string; date?: string }>();
  const editing = !!p.id;
  const [amount, setAmount] = useState(p.amount ?? "");
  const [category, setCategory] = useState<ExpenseCategory>((p.category as ExpenseCategory) ?? "food");
  const [note, setNote] = useState(p.note ?? "");
  const [day, setDay] = useState(p.date ?? localDay());
  const [saved, setSaved] = useState<string | null>(null);
  useEffect(() => { if (saved) { const t = setTimeout(() => setSaved(null), 1800); return () => clearTimeout(t); } }, [saved]);

  const value = Number(amount.replace(/,/g, ""));
  const valid = value > 0 && value <= 10_000_000;
  const done = () => { qc.invalidateQueries({ queryKey: ["expenses"] }); qc.invalidateQueries({ queryKey: ["home-today"] }); };

  const save = useMutation({
    mutationFn: (addAnother: boolean) => {
      const body = { amount: Math.round(value * 100) / 100, category, note: note.trim(), date: day };
      return (editing ? patch<Expense>(`/expenses/${p.id}`, body) : post<Expense>("/expenses", body)).then(r => ({ r, addAnother }));
    },
    onSuccess: ({ r, addAnother }) => {
      haptic.success(); done();
      if (addAnother) { setSaved(`${inr(r.amount)} on ${r.label} saved`); setAmount(""); setNote(""); }
      else router.back();
    },
    onError: e => showError("Couldn't save", e),
  });
  const scan = useMutation({
    mutationFn: async (source: "camera" | "library") => {
      const data = await pickPhotoBase64(source);
      return data ? post<{ amount: number | null; merchant: string | null; category: ExpenseCategory; found: boolean }>("/expenses/scan", { data }, UPLOAD_TIMEOUT_MS) : null;
    },
    onSuccess: r => {
      if (!r) return;
      if (r.amount) { setAmount(String(r.amount)); haptic.success(); }
      if (r.category && r.category !== "other") setCategory(r.category);
      if (r.merchant && !note) setNote(r.merchant);
      if (!r.found) showAlert("Couldn't find the total", "Check the photo is clear, or type the amount.");
    },
    onError: e => showError("Couldn't read the bill", e),
  });
  const remove = useMutation({ mutationFn: () => del(`/expenses/${p.id}`), onSuccess: () => { done(); router.back(); }, onError: e => showError("Couldn't delete", e) });

  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 8, gap: 12 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/expenses"))} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8}
          style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="close" size={22} color={colors.text} />
        </Pressable>
        <Text style={{ flex: 1, fontSize: 20, fontWeight: "800" }}>{editing ? "Edit expense" : "Add expense"}</Text>
        {editing && <Pressable onPress={() => showAlert("Delete this expense?", undefined, [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => remove.mutate() }])} accessibilityLabel="Delete expense" hitSlop={8}><Ionicons name="trash-outline" size={22} color={colors.danger} /></Pressable>}
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 30, maxWidth: 560, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: "center", paddingVertical: 18 }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Text style={{ fontSize: 40, fontWeight: "800", color: amount ? colors.text : colors.faint }}>₹</Text>
              <TextInput value={amount} onChangeText={t => setAmount(t.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 11))} autoFocus keyboardType="decimal-pad" placeholder="0" placeholderTextColor={colors.faint}
                accessibilityLabel="Amount" style={{ fontSize: 48, fontWeight: "800", color: colors.text, minWidth: 80, textAlign: "center", padding: 0 }} />
            </View>
            {saved && <Text style={{ color: colors.success, fontWeight: "700", marginTop: 6 }}>{saved}</Text>}
            {!editing && (
              <Pressable onPress={() => showAlert("Scan a bill", "Take a photo of the bill, or pick one you already have.", [{ text: "Cancel", style: "cancel" }, { text: "Choose photo", onPress: () => scan.mutate("library") }, { text: "Take photo", onPress: () => scan.mutate("camera") }])}
                disabled={scan.isPending} accessibilityRole="button" accessibilityLabel="Scan a bill"
                style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.primarySoft }}>
                <Ionicons name={scan.isPending ? "hourglass" : "scan"} size={17} color={colors.primary} />
                <Text style={{ color: colors.primaryDark, fontWeight: "700" }}>{scan.isPending ? "Reading the bill..." : "Scan a bill"}</Text>
              </Pressable>
            )}
          </View>

          <Text style={{ fontWeight: "800", marginBottom: 10 }}>Category</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>
            {EXPENSE_CATS.map(c => {
              const on = category === c.id;
              return (
                <Pressable key={c.id} onPress={() => { haptic.select(); setCategory(c.id); }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={c.label}
                  style={{ width: "23%", alignItems: "center", paddingVertical: 10, borderRadius: radius.md, borderWidth: 2, borderColor: on ? c.color : colors.border, backgroundColor: on ? `${c.color}14` : colors.card, gap: 4 }}>
                  <Ionicons name={c.icon} size={22} color={c.color} />
                  <Text style={{ fontSize: 11, fontWeight: "700" }} numberOfLines={1}>{c.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={{ fontWeight: "800", marginBottom: 8 }}>What was it for? (optional)</Text>
          <TextInput value={note} onChangeText={setNote} placeholder={`e.g. ${catMeta(category).id === "food" ? "Lunch with friends" : catMeta(category).id === "transport" ? "Uber to college" : "Name of the spend"}`} placeholderTextColor={colors.faint} maxLength={80}
            accessibilityLabel="What was it for" returnKeyType="done" onSubmitEditing={() => valid && save.mutate(false)}
            style={{ height: 50, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, fontSize: 16, color: colors.text, marginBottom: 16 }} />

          <View style={{ flexDirection: "row", gap: 8, marginBottom: 22 }}>
            {[{ k: localDay(), l: "Today" }, { k: localDay(-1), l: "Yesterday" }, { k: localDay(-2), l: "2 days ago" }].map(o => (
              <Pressable key={o.k} onPress={() => { haptic.select(); setDay(o.k); }} accessibilityRole="button" accessibilityState={{ selected: day === o.k }}
                style={{ flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: radius.pill, backgroundColor: day === o.k ? colors.ink : colors.card, borderWidth: 1, borderColor: day === o.k ? colors.ink : colors.border }}>
                <Text style={{ fontWeight: "700", fontSize: 13, color: day === o.k ? "#fff" : colors.text }}>{o.l}</Text>
              </Pressable>
            ))}
          </View>

          <Button title={editing ? "Save changes" : "Save"} onPress={() => save.mutate(false)} loading={save.isPending} disabled={!valid} />
          {!editing && <Button title="Save and add another" variant="soft" onPress={() => save.mutate(true)} disabled={!valid || save.isPending} style={{ marginTop: 10 }} />}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
