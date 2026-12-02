import { useEffect, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { del, get, post } from "../api";
import { showAlert, showError } from "../alert";
import { haptic } from "../haptics";
import { useAuth } from "../auth";
import { inr } from "../expenseMeta";
import { CirclePills, useCircle } from "../components/CirclePicker";
import { Backdrop } from "../components/Sheets";
import { Text } from "../components/Text";
import { Avatar, Button, Card, Empty, ErrorView, Field, GradientCard, Header, IconButton, Loading, Screen, SectionHeader } from "../components/ui";
import { colors, radius } from "../theme";
import type { PublicUser, SplitBoard } from "../types";

const first = (u: PublicUser, meId?: string) => (u.id === meId ? "You" : u.name.split(" ")[0]);

function AddBill({ circleId, members, visible, onClose }: { circleId: string; members: PublicUser[]; visible: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [payer, setPayer] = useState(user?.id ?? "");
  const [among, setAmong] = useState<string[]>([]);
  useEffect(() => { if (visible) { setTitle(""); setAmount(""); setPayer(user?.id ?? ""); setAmong(members.map(m => m.id)); } }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = Number(amount);
  const save = useMutation({
    mutationFn: () => post("/split", { circleId, title: title.trim(), amount: n, paidById: payer, among }),
    onSuccess: () => { haptic.success(); qc.invalidateQueries({ queryKey: ["split", circleId] }); onClose(); }, onError: e => showError("Couldn't add the bill", e),
  });
  const toggle = (id: string) => { haptic.select(); setAmong(a => (a.includes(id) ? a.filter(x => x !== id) : [...a, id])); };
  return (
    <Backdrop visible={visible} onClose={onClose}>
      <Text style={{ fontSize: 22, fontWeight: "800", marginBottom: 12 }}>Add a shared bill</Text>
      <Field label="What was it?" value={title} onChangeText={setTitle} placeholder="Dinner, electricity, trip cab" maxLength={60} autoCapitalize="sentences" />
      <View style={{ flexDirection: "row", alignItems: "center", height: 54, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: 14, marginBottom: 14 }}>
        <Text style={{ fontSize: 20, fontWeight: "800", marginRight: 6 }}>₹</Text>
        <TextInput value={amount} onChangeText={t => setAmount(t.replace(/[^\d.]/g, "").slice(0, 10))} keyboardType="decimal-pad" placeholder="1200" placeholderTextColor={colors.faint} accessibilityLabel="Amount" style={{ flex: 1, fontSize: 20, fontWeight: "700", color: colors.text }} />
      </View>
      <Text style={{ fontWeight: "700", marginBottom: 8 }}>Who paid?</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 14 }}>
        {members.map(m => (
          <Pressable key={m.id} onPress={() => { haptic.select(); setPayer(m.id); }} accessibilityRole="button" accessibilityState={{ selected: payer === m.id }} accessibilityLabel={`${m.name} paid`} style={{ alignItems: "center", width: 58, opacity: payer === m.id ? 1 : 0.5 }}>
            <Avatar uri={m.avatarUrl} name={m.name} size={44} ring={payer === m.id} />
            <Text style={{ fontSize: 12, fontWeight: "700", marginTop: 4 }} numberOfLines={1}>{first(m, user?.id)}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Text style={{ fontWeight: "700", marginBottom: 8 }}>Split equally between</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 6 }}>
        {members.map(m => {
          const on = among.includes(m.id);
          return (
            <Pressable key={m.id} onPress={() => toggle(m.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={m.name}
              style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1.5, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primarySoft : colors.card }}>
              <Ionicons name={on ? "checkmark-circle" : "ellipse-outline"} size={16} color={on ? colors.primary : colors.faint} />
              <Text style={{ fontWeight: "700", fontSize: 13 }}>{first(m, user?.id)}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 16 }}>{among.length && n ? `${inr(n / among.length)} each` : "Pick who shares this bill"}</Text>
      <Button title="Add bill" onPress={() => save.mutate()} loading={save.isPending} disabled={!title.trim() || !n || !among.length} />
    </Backdrop>
  );
}

export default function Split() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { circles, circleId, setCircleId, circle } = useCircle();
  const [adding, setAdding] = useState(false);
  const q = useQuery({ queryKey: ["split", circleId], enabled: !!circleId, queryFn: () => get<SplitBoard>(`/split?circleId=${circleId}`) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["split", circleId] });
  const settle = useMutation({
    mutationFn: (s: { toId: string; amount: number }) => post("/split/settle", { circleId, ...s }),
    onSuccess: () => { haptic.success(); refresh(); }, onError: e => showError("Couldn't record it", e),
  });
  const remove = useMutation({ mutationFn: (id: string) => del(`/split/${id}`), onSuccess: refresh, onError: e => showError("Couldn't delete", e) });
  const b = q.data;
  const mine = b?.suggestions.filter(s => s.from.id === user?.id || s.to.id === user?.id) ?? [];

  return (
    <Screen>
      <Header title="Split bills" subtitle={circle?.name} back right={circleId ? <IconButton icon="add" label="Add a shared bill" tint={colors.primary} onPress={() => setAdding(true)} /> : undefined} />
      {q.error ? <ErrorView error={q.error} onRetry={() => q.refetch()} />
        : !circles.isLoading && !circleId ? <Card style={{ margin: 16 }}><Empty icon="people-outline" title="No circle yet" text="Create or join a family circle to split bills with them." /></Card>
        : !b ? <Loading /> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
          <CirclePills circles={circles.data} circleId={circleId} onChange={setCircleId} />
          <GradientCard>
            <Text style={{ color: "rgba(255,255,255,0.8)", fontWeight: "700", textAlign: "center" }}>{!b?.myNet ? "You're all settled" : b.myNet > 0 ? "You are owed" : "You owe"}</Text>
            <Text style={{ color: "#fff", fontSize: 36, fontWeight: "800", textAlign: "center", marginTop: 4 }}>{inr(Math.abs(b?.myNet ?? 0))}</Text>
          </GradientCard>

          {mine.length > 0 && (
            <>
              <SectionHeader title="Settle up" />
              <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
                {mine.map((s, i) => {
                  const iPay = s.from.id === user?.id;
                  return (
                    <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                      <Avatar uri={(iPay ? s.to : s.from).avatarUrl} name={(iPay ? s.to : s.from).name} size={38} />
                      <Text style={{ flex: 1, fontWeight: "700" }}>{iPay ? `You owe ${first(s.to)}` : `${first(s.from)} owes you`} {inr(s.amount)}</Text>
                      {iPay && <Button title="Paid" size="sm" onPress={() => showAlert(`Mark ${inr(s.amount)} as paid to ${first(s.to)}?`, "Do this after you've actually paid them.", [{ text: "Cancel", style: "cancel" }, { text: "Mark paid", onPress: () => settle.mutate({ toId: s.to.id, amount: s.amount }) }])} />}
                    </View>
                  );
                })}
              </Card>
            </>
          )}

          <SectionHeader title="Everyone" />
          <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
            {b!.balances.map((x, i) => (
              <View key={x.user.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                <Avatar uri={x.user.avatarUrl} name={x.user.name} size={34} />
                <Text style={{ flex: 1, fontWeight: "700" }}>{first(x.user, user?.id)}</Text>
                <Text style={{ fontWeight: "800", color: x.net > 0 ? colors.success : x.net < 0 ? colors.danger : colors.muted }}>{x.net > 0 ? `gets ${inr(x.net)}` : x.net < 0 ? `owes ${inr(-x.net)}` : "settled"}</Text>
              </View>
            ))}
          </Card>

          <SectionHeader title="Shared bills" />
          {!b!.bills.length ? (
            <Card><Empty compact icon="receipt-outline" title="No shared bills yet" text="Add a dinner, a trip or the electricity bill and Kizayu works out who owes whom." actionLabel="Add a bill" onAction={() => setAdding(true)} /></Card>
          ) : (
            <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
              {b!.bills.map((x, i) => (
                <Pressable key={x.id} onLongPress={() => (x.createdById === user?.id || x.paidBy.id === user?.id) && showAlert(`Delete "${x.title}"?`, undefined, [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => remove.mutate(x.id) }])}
                  accessibilityLabel={`${x.title}, ${inr(x.amount)}, paid by ${first(x.paidBy, user?.id)}`} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                  <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}><Ionicons name="receipt" size={18} color={colors.primary} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "700" }} numberOfLines={1}>{x.title}</Text>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>{first(x.paidBy, user?.id)} paid · split {x.people} ways{x.myShare ? ` · your share ${inr(x.myShare)}` : ""}</Text>
                  </View>
                  <Text style={{ fontWeight: "800" }}>{inr(x.amount)}</Text>
                </Pressable>
              ))}
            </Card>
          )}
          <Text style={{ color: colors.faint, fontSize: 11, textAlign: "center", marginTop: 10 }}>Press and hold a bill to delete it.</Text>
        </ScrollView>
      )}
      {circleId && b && <AddBill circleId={circleId} members={b.members} visible={adding} onClose={() => setAdding(false)} />}
    </Screen>
  );
}
