import { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, Share, Switch, TextInput, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, put } from "../api";
import { showAlert, showError } from "../alert";
import { haptic } from "../haptics";
import { EXPENSE_CATS, catMeta, inr } from "../expenseMeta";
import { isQuickAddOn, quickAddSupported, setQuickAdd } from "../expenseQuick";
import { Backdrop } from "../components/Sheets";
import { ExportRow, RecurringSection } from "../components/ExpenseExtras";
import { Text } from "../components/Text";
import { Button, Card, Empty, ErrorView, GradientCard, Header, IconButton, Loading, Pill, Screen, SectionHeader } from "../components/ui";
import { colors, radius } from "../theme";
import type { Expense, ExpenseSummary } from "../types";

type Period = "week" | "month" | "year";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const d = (s: string) => new Date(`${s}T00:00:00`);

function periodTitle(p: Period, offset: number, from: string, to: string) {
  if (p === "week") return offset === 0 ? "This week" : offset === 1 ? "Last week" : `${d(from).getDate()} ${MONTHS[d(from).getMonth()]} to ${d(to).getDate()} ${MONTHS[d(to).getMonth()]}`;
  if (p === "month") return offset === 0 ? "This month" : `${MONTHS[d(from).getMonth()]} ${d(from).getFullYear()}`;
  return offset === 0 ? "This year" : String(d(from).getFullYear());
}

function barLabel(p: Period, i: number) {
  return p === "year" ? MONTHS[i][0] : ["M", "T", "W", "T", "F", "S", "S"][i];
}

function Bars({ s, period }: { s: ExpenseSummary; period: Period }) {
  const max = Math.max(1, ...s.series.map(x => x.total));
  return (
    <View>
      <View style={{ height: 110, flexDirection: "row", alignItems: "flex-end", gap: period === "month" ? 2 : 6 }}>
        {s.series.map(x => (
          <View key={x.key} style={{ flex: 1, height: "100%", justifyContent: "flex-end" }} accessibilityLabel={`${x.key}: ${inr(x.total)}`}>
            <View style={{ height: `${Math.max(x.total ? 4 : 0, (x.total / max) * 100)}%`, borderRadius: 4, backgroundColor: x.total === max && x.total > 0 ? colors.primary : "#9ADCEF" }} />
            {!x.total && <View style={{ height: 3, borderRadius: 2, backgroundColor: colors.border }} />}
          </View>
        ))}
      </View>
      {period === "month" ? (
        // 30 bars are too thin for a label each: show the first, middle and last day instead.
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
          {[0, Math.floor(s.series.length / 2), s.series.length - 1].map(i => <Text key={i} style={{ fontSize: 10, color: colors.muted }}>{Number(s.series[i].key.slice(8))} {MONTHS[d(s.series[i].key).getMonth()]}</Text>)}
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 6, marginTop: 6 }}>
          {s.series.map((x, i) => <Text key={x.key} style={{ flex: 1, textAlign: "center", fontSize: 10, color: colors.muted }} numberOfLines={1}>{barLabel(period, i)}</Text>)}
        </View>
      )}
    </View>
  );
}

function LimitBar({ l }: { l: ExpenseSummary["limits"][number] }) {
  const tone = l.over ? colors.danger : l.percent >= 80 ? colors.warn : colors.success;
  return (
    <View style={{ paddingVertical: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
        <Text style={{ fontWeight: "700" }}>{l.label}</Text>
        <Text style={{ fontWeight: "700", color: tone, fontSize: 13 }}>{l.over ? `${inr(l.spent - l.limit, false)} over` : `${inr(l.limit - l.spent, false)} left`}</Text>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: "hidden" }}>
        <View style={{ width: `${Math.min(100, l.percent)}%`, height: "100%", backgroundColor: tone, borderRadius: 4 }} />
      </View>
      <Text style={{ color: colors.muted, fontSize: 11, marginTop: 4 }}>{inr(l.spent, false)} of {inr(l.limit, false)} this month</Text>
    </View>
  );
}

function LimitsSheet({ visible, onClose, current }: { visible: boolean; onClose: () => void; current: ExpenseSummary["limits"] }) {
  const qc = useQueryClient();
  const [cat, setCat] = useState("all");
  const [value, setValue] = useState("");
  useEffect(() => { if (visible) { setCat("all"); setValue(String(current.find(l => l.category === "all")?.limit ?? "")); } }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (c: string) => { setCat(c); setValue(String(current.find(l => l.category === c)?.limit ?? "")); };
  const save = useMutation({
    mutationFn: (amount: number | null) => put("/expenses/limits", { category: cat, amount }),
    onSuccess: () => { haptic.success(); qc.invalidateQueries({ queryKey: ["expenses"] }); onClose(); }, onError: e => showError("Couldn't save the limit", e),
  });
  const has = current.some(l => l.category === cat);
  const n = Number(value);
  return (
    <Backdrop visible={visible} onClose={onClose}>
      <Text style={{ fontSize: 22, fontWeight: "800", marginBottom: 4 }}>Monthly limits</Text>
      <Text style={{ color: colors.muted, marginBottom: 14 }}>We'll warn you at 80% and when you go over.</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 14 }}>
        <Pill label="All spending" active={cat === "all"} onPress={() => pick("all")} />
        {EXPENSE_CATS.map(c => <Pill key={c.id} label={c.label} icon={c.icon} active={cat === c.id} onPress={() => pick(c.id)} />)}
      </ScrollView>
      <View style={{ flexDirection: "row", alignItems: "center", height: 54, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: 14, marginBottom: 16 }}>
        <Text style={{ fontSize: 20, fontWeight: "800", marginRight: 6 }}>₹</Text>
        <TextInput value={value} onChangeText={t => setValue(t.replace(/[^\d]/g, "").slice(0, 9))} keyboardType="number-pad" placeholder="10000" placeholderTextColor={colors.faint}
          accessibilityLabel="Monthly limit" style={{ flex: 1, fontSize: 20, fontWeight: "700", color: colors.text }} />
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        {has && <Button title="Remove" variant="ghost" onPress={() => save.mutate(null)} style={{ flex: 1 }} />}
        <Button title="Save limit" onPress={() => save.mutate(n)} loading={save.isPending} disabled={!n} style={{ flex: 1 }} />
      </View>
    </Backdrop>
  );
}

function ExpenseRow({ e }: { e: Expense }) {
  const c = catMeta(e.category);
  const when = d(e.date).toLocaleDateString([], { day: "numeric", month: "short" });
  return (
    <Pressable onPress={() => router.push({ pathname: "/expense-add", params: { id: e.id, amount: String(e.amount), category: e.category, note: e.note, date: e.date } })}
      accessibilityRole="button" accessibilityLabel={`${inr(e.amount)} ${e.label} ${e.note}, ${when}. Tap to edit`}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: `${c.color}18`, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={c.icon} size={19} color={c.color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: "700" }} numberOfLines={1}>{e.note || e.label}</Text>
        <Text style={{ color: colors.muted, fontSize: 12 }}>{e.label} · {when}{e.source === "notification" ? " · from notification" : ""}</Text>
      </View>
      <Text style={{ fontWeight: "800" }}>{inr(e.amount)}</Text>
    </Pressable>
  );
}

export default function Expenses() {
  const [period, setPeriod] = useState<Period>("month");
  const [offset, setOffset] = useState(0);
  const [filter, setFilter] = useState<string | null>(null);
  const [limitsOpen, setLimitsOpen] = useState(false);
  const [quickOn, setQuickOn] = useState(false);
  useEffect(() => { void isQuickAddOn().then(setQuickOn); }, []);
  const q = useQuery({ queryKey: ["expenses", period, offset], queryFn: () => get<ExpenseSummary>(`/expenses/summary?period=${period}&offset=${offset}`) });
  const s = q.data;
  const change = s && s.previousTotal ? Math.round(((s.total - s.previousTotal) / s.previousTotal) * 100) : null;
  const recent = (s?.recent ?? []).filter(e => !filter || e.category === filter);
  const toggleQuick = async (v: boolean) => {
    haptic.select();
    const ok = await setQuickAdd(v);
    setQuickOn(ok);
    if (v && !ok) showAlert("Notifications are off", "Allow notifications for Kizayu in your phone settings to use quick add.");
  };

  return (
    <Screen>
      <Header title="Expenses" subtitle="Only you can see these" back
        right={<View style={{ flexDirection: "row", gap: 8 }}>
          <IconButton icon="speedometer-outline" label="Monthly limits" onPress={() => setLimitsOpen(true)} />
          <IconButton icon="add" label="Add expense" tint={colors.primary} onPress={() => router.push("/expense-add")} />
        </View>} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
          {(["week", "month", "year"] as Period[]).map(p => <Pill key={p} label={p === "week" ? "Week" : p === "month" ? "Month" : "Year"} active={period === p} onPress={() => { setPeriod(p); setOffset(0); setFilter(null); }} />)}
        </View>

        {q.isLoading ? <Loading /> : q.error ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : (
          <>
            <GradientCard>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Pressable onPress={() => { haptic.tap(); setOffset(offset + 1); }} accessibilityRole="button" accessibilityLabel="Previous period" hitSlop={10}><Ionicons name="chevron-back" size={22} color="#fff" /></Pressable>
                <Text style={{ color: "rgba(255,255,255,0.85)", fontWeight: "700" }}>{periodTitle(period, offset, s!.from, s!.to)}</Text>
                <Pressable onPress={() => { haptic.tap(); setOffset(Math.max(0, offset - 1)); }} disabled={offset === 0} accessibilityRole="button" accessibilityLabel="Next period" hitSlop={10} style={{ opacity: offset === 0 ? 0.3 : 1 }}><Ionicons name="chevron-forward" size={22} color="#fff" /></Pressable>
              </View>
              <Text style={{ color: "#fff", fontSize: 38, fontWeight: "800", textAlign: "center", marginTop: 8, letterSpacing: -0.5 }}>{inr(s!.total, false)}</Text>
              <Text style={{ color: "rgba(255,255,255,0.8)", textAlign: "center", marginTop: 2 }}>
                {s!.count} spend{s!.count === 1 ? "" : "s"} · {inr(s!.perDay, false)} a day{change !== null ? ` · ${change > 0 ? "▲" : "▼"} ${Math.abs(change)}% vs before` : ""}
              </Text>
            </GradientCard>

            {s!.limits.length > 0 ? (
              <Card style={{ paddingHorizontal: 16, paddingVertical: 6, marginTop: 14 }}>
                {s!.limits.map(l => <LimitBar key={l.category} l={l} />)}
              </Card>
            ) : (
              <Pressable onPress={() => setLimitsOpen(true)} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14, padding: 14, borderRadius: radius.md, borderWidth: 1, borderStyle: "dashed", borderColor: colors.primary, backgroundColor: colors.primaryTint }}>
                <Ionicons name="speedometer" size={20} color={colors.primary} />
                <Text style={{ flex: 1, fontWeight: "700", color: colors.primaryDark }}>Set a monthly limit and we'll warn you before you overspend</Text>
              </Pressable>
            )}

            {s!.total > 0 ? (
              <>
                <SectionHeader title="Spending over time" />
                <Card style={{ padding: 16 }}><Bars s={s!} period={period} /></Card>

                <SectionHeader title="Where it went" />
                <Card style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
                  {s!.categories.map((c, i) => {
                    const m = catMeta(c.category), on = filter === c.category;
                    return (
                      <Pressable key={c.category} onPress={() => { haptic.select(); setFilter(on ? null : c.category); }} accessibilityRole="button" accessibilityState={{ selected: on }}
                        accessibilityLabel={`${c.label}, ${inr(c.total)}, ${c.percent} percent`} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, opacity: filter && !on ? 0.45 : 1 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 6 }}>
                          <Ionicons name={m.icon} size={18} color={m.color} />
                          <Text style={{ flex: 1, fontWeight: "700" }}>{c.label}{i === 0 ? "  · biggest" : ""}</Text>
                          <Text style={{ fontWeight: "800" }}>{inr(c.total, false)}</Text>
                          <Text style={{ width: 40, textAlign: "right", color: colors.muted, fontSize: 12 }}>{c.percent}%</Text>
                        </View>
                        <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: "hidden" }}>
                          <View style={{ width: `${Math.max(2, c.percent)}%`, height: "100%", backgroundColor: m.color, borderRadius: 3 }} />
                        </View>
                      </Pressable>
                    );
                  })}
                </Card>

                <SectionHeader title={filter ? `${catMeta(filter).label} spends` : "Recent"} action={filter ? "Show all" : undefined} onAction={() => setFilter(null)} />
                <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
                  {recent.length ? recent.map(e => <ExpenseRow key={e.id} e={e} />) : <Text style={{ color: colors.muted, paddingVertical: 12 }}>No spends here.</Text>}
                </Card>
              </>
            ) : (
              <Card style={{ marginTop: 14 }}>
                <Empty icon="wallet-outline" title={offset ? "Nothing spent in this period" : "No expenses yet"} text="Add what you spend and see where your money goes each week, month and year."
                  actionLabel="Add an expense" onAction={() => router.push("/expense-add")} />
              </Card>
            )}

            <RecurringSection />
            {s!.count > 0 && <ExportRow from={s!.from} to={s!.to} />}

            <SectionHeader title="Add faster" />
            <Card style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
              {quickAddSupported && (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "700" }}>Quick add from the notification bar</Text>
                    <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>Pull down, tap Add expense and type "250 food lunch". Type just "250" and it asks what it was for, right there. The app never opens.</Text>
                  </View>
                  <Switch value={quickOn} onValueChange={toggleQuick} trackColor={{ true: colors.primary, false: colors.border }} accessibilityLabel="Quick add from the notification bar" />
                </View>
              )}
              <View style={{ paddingVertical: 10, gap: 6 }}>
                <Text style={{ fontWeight: "700" }}>Back tap or shortcut</Text>
                <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>
                  {Platform.OS === "ios"
                    ? "Settings → Accessibility → Touch → Back Tap → Double Tap → pick a Shortcut that opens this link:"
                    : "Use your phone's back tap or a shortcut app (like Samsung Routines or Tasker) to open this link:"}
                </Text>
                <Pressable onPress={() => Share.share({ message: "kizayu://expense-add" })} accessibilityRole="button" accessibilityLabel="Share the quick add link"
                  style={{ flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7 }}>
                  <Ionicons name="link" size={15} color={colors.primary} />
                  <Text style={{ color: colors.primaryDark, fontWeight: "700", fontSize: 13 }}>kizayu://expense-add</Text>
                </Pressable>
              </View>
            </Card>
          </>
        )}
      </ScrollView>
      {s && <LimitsSheet visible={limitsOpen} onClose={() => setLimitsOpen(false)} current={s.limits} />}
    </Screen>
  );
}
