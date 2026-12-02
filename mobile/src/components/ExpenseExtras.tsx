import { useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { del, get, patch, post } from "../api";
import { showAlert, showError } from "../alert";
import { haptic } from "../haptics";
import { EXPENSE_CATS, catMeta, inr } from "../expenseMeta";
import { colors, radius } from "../theme";
import type { ExpenseCategory, RecurringExpense } from "../types";
import { Backdrop } from "./Sheets";
import { Text } from "./Text";
import { Button, Card, Field, Pill, SectionHeader } from "./ui";

const FREQ: { id: RecurringExpense["frequency"]; label: string }[] = [{ id: "monthly", label: "Every month" }, { id: "weekly", label: "Every week" }, { id: "yearly", label: "Every year" }];
const nice = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString([], { day: "numeric", month: "short" });

function AddRecurring({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("rent");
  const [note, setNote] = useState("");
  const [frequency, setFrequency] = useState<RecurringExpense["frequency"]>("monthly");
  useEffect(() => { if (visible) { setAmount(""); setNote(""); setCategory("rent"); setFrequency("monthly"); } }, [visible]);
  const n = Number(amount);
  const save = useMutation({
    mutationFn: () => post("/expenses/recurring", { amount: n, category, note: note.trim(), frequency }),
    onSuccess: () => { haptic.success(); qc.invalidateQueries({ queryKey: ["expenses"] }); qc.invalidateQueries({ queryKey: ["recurring"] }); onClose(); },
    onError: e => showError("Couldn't save", e),
  });
  return (
    <Backdrop visible={visible} onClose={onClose}>
      <Text style={{ fontSize: 22, fontWeight: "800", marginBottom: 4 }}>Repeating cost</Text>
      <Text style={{ color: colors.muted, marginBottom: 12 }}>Rent, subscriptions, fees. Added for you automatically, starting today.</Text>
      <View style={{ flexDirection: "row", alignItems: "center", height: 54, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: 14, marginBottom: 12 }}>
        <Text style={{ fontSize: 20, fontWeight: "800", marginRight: 6 }}>₹</Text>
        <TextInput value={amount} onChangeText={t => setAmount(t.replace(/[^\d.]/g, "").slice(0, 10))} keyboardType="decimal-pad" placeholder="5000" placeholderTextColor={colors.faint} accessibilityLabel="Amount" style={{ flex: 1, fontSize: 20, fontWeight: "700", color: colors.text }} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>
        {EXPENSE_CATS.map(c => <Pill key={c.id} label={c.label} icon={c.icon} active={category === c.id} onPress={() => setCategory(c.id)} />)}
      </ScrollView>
      <Field label="Name" value={note} onChangeText={setNote} placeholder="PG rent, Netflix, gym" maxLength={80} autoCapitalize="sentences" />
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>{FREQ.map(f => <Pill key={f.id} label={f.label} active={frequency === f.id} onPress={() => setFrequency(f.id)} />)}</View>
      <Button title="Save" onPress={() => save.mutate()} loading={save.isPending} disabled={!n} />
    </Backdrop>
  );
}

/** Rent, subscriptions and other costs that repeat by themselves. */
export function RecurringSection() {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const q = useQuery({ queryKey: ["recurring"], queryFn: () => get<RecurringExpense[]>("/expenses/recurring") });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["recurring"] }); qc.invalidateQueries({ queryKey: ["expenses"] }); };
  const toggle = useMutation({ mutationFn: (r: RecurringExpense) => patch(`/expenses/recurring/${r.id}`, { active: !r.active }), onSuccess: refresh, onError: e => showError("Couldn't update", e) });
  const remove = useMutation({ mutationFn: (id: string) => del(`/expenses/recurring/${id}`), onSuccess: refresh, onError: e => showError("Couldn't delete", e) });
  const list = q.data ?? [];
  const monthly = list.filter(r => r.active).reduce((s, r) => s + (r.frequency === "monthly" ? r.amount : r.frequency === "weekly" ? r.amount * 4.33 : r.amount / 12), 0);
  return (
    <>
      <SectionHeader title="Repeating costs" action="Add" onAction={() => setAdding(true)} />
      <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
        {!list.length ? (
          <Pressable onPress={() => setAdding(true)} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 14 }}>
            <Ionicons name="repeat" size={20} color={colors.primary} />
            <Text style={{ flex: 1, color: colors.muted }}>Add rent or a subscription once, and it's recorded every month for you.</Text>
          </Pressable>
        ) : (
          <>
            {list.map((r, i) => {
              const c = catMeta(r.category);
              return (
                <Pressable key={r.id} onLongPress={() => showAlert(`Delete "${r.note || r.label}"?`, "Expenses already added stay.", [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => remove.mutate(r.id) }])}
                  onPress={() => toggle.mutate(r)} accessibilityRole="button" accessibilityLabel={`${r.note || r.label}, ${inr(r.amount)} ${r.frequency}. ${r.active ? "Tap to pause" : "Paused, tap to resume"}`}
                  style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, opacity: r.active ? 1 : 0.45 }}>
                  <Ionicons name={c.icon} size={20} color={c.color} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "700" }} numberOfLines={1}>{r.note || r.label}</Text>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>{r.active ? `${FREQ.find(f => f.id === r.frequency)?.label}, next on ${nice(r.nextDate)}` : "Paused"}</Text>
                  </View>
                  <Text style={{ fontWeight: "800" }}>{inr(r.amount, false)}</Text>
                </Pressable>
              );
            })}
            <Text style={{ color: colors.muted, fontSize: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border }}>About {inr(Math.round(monthly), false)} a month. Tap to pause, press and hold to delete.</Text>
          </>
        )}
      </Card>
      <AddRecurring visible={adding} onClose={() => setAdding(false)} />
    </>
  );
}

/** Download what's on screen as a spreadsheet (CSV) or a PDF. The phone's browser opens the file. */
export function ExportRow({ from, to }: { from: string; to: string }) {
  const go = useMutation({
    mutationFn: (format: "csv" | "pdf") => post<{ url: string }>("/expenses/export-link", { format, from, to }),
    onSuccess: r => Linking.openURL(r.url), onError: e => showError("Couldn't export", e),
  });
  return (
    <>
      <SectionHeader title="Export" />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button title="Spreadsheet" icon="grid-outline" variant="soft" size="sm" onPress={() => go.mutate("csv")} loading={go.isPending && go.variables === "csv"} style={{ flex: 1 }} />
        <Button title="PDF" icon="document-outline" variant="soft" size="sm" onPress={() => go.mutate("pdf")} loading={go.isPending && go.variables === "pdf"} style={{ flex: 1 }} />
      </View>
      <Text style={{ color: colors.faint, fontSize: 11, marginTop: 6 }}>Exports {nice(from)} to {nice(to)}. Opens in your browser.</Text>
    </>
  );
}
