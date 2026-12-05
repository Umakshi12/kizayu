import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { del, get, patch, post } from "../api";
import { showError } from "../alert";
import { haptic } from "../haptics";
import { t } from "../ui";
import { Text } from "../components/Text";
import { ActionSheet, Backdrop } from "../components/Sheets";
import { Button, Card, Empty, ErrorView, Field, IconButton, Header, Loading, Screen } from "../components/ui";
import { colors, radius } from "../theme";
import type { Fridge, FridgeItem } from "../types";

const addDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** The words and colour for how long an item has left. Red is "today or already late". */
function status(days: number) {
  if (days < 0) return { label: days === -1 ? t("1 day late") : t("{n} days late", { n: -days }), fg: "#C23A33", bg: "#FDE9E7" };
  if (days === 0) return { label: t("Today"), fg: "#C23A33", bg: "#FDE9E7" };
  if (days === 1) return { label: t("Tomorrow"), fg: "#B26A00", bg: "#FFF1DC" };
  if (days <= 3) return { label: t("In {n} days", { n: days }), fg: "#B26A00", bg: "#FFF1DC" };
  return { label: t("In {n} days", { n: days }), fg: "#16885A", bg: "#E4F6EC" };
}

function Row({ item, onAte, onMore }: { item: FridgeItem; onAte: () => void; onMore: () => void }) {
  const s = status(item.daysLeft);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9 }}>
      <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: s.bg, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontSize: 22 }}>{item.emoji}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: "700", fontSize: 15 }} numberOfLines={1}>{item.name}{item.qty ? `  ·  ${item.qty}` : ""}</Text>
        <View style={{ alignSelf: "flex-start", marginTop: 3, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: s.bg }}>
          <Text style={{ color: s.fg, fontWeight: "700", fontSize: 12 }}>{s.label}</Text>
        </View>
      </View>
      <Pressable onPress={() => { haptic.success(); onAte(); }} accessibilityRole="button" accessibilityLabel={`${t("Ate it")}: ${item.name}`}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.primarySoft, opacity: pressed ? 0.6 : 1 })}>
        <Ionicons name="checkmark" size={16} color={colors.primary} /><Text style={{ color: colors.primary, fontWeight: "700", fontSize: 13 }}>{t("Ate it")}</Text>
      </Pressable>
      <Pressable onPress={onMore} hitSlop={8} accessibilityRole="button" accessibilityLabel={t("More")} style={{ padding: 4 }}>
        <Ionicons name="ellipsis-horizontal" size={20} color={colors.muted} />
      </Pressable>
    </View>
  );
}

/** Pick fruit and veg from the usual list (several at once, like after a weekly shop) or type anything else. */
function AddSheet({ visible, onClose, shelf }: { visible: boolean; onClose: () => void; shelf: Fridge["shelf"] }) {
  const qc = useQueryClient();
  const [picked, setPicked] = useState<string[]>([]);
  const [other, setOther] = useState(""), [days, setDays] = useState("5");
  const toggle = (n: string) => { haptic.select(); setPicked(p => p.includes(n) ? p.filter(x => x !== n) : [...p, n]); };
  const dayN = /^\d{1,2}$/.test(days) ? Number(days) : 5;
  const add = useMutation({
    mutationFn: async () => {
      for (const n of picked) await post("/fridge", { name: n });
      if (other.trim()) await post("/fridge", { name: other.trim(), days: dayN });
    },
    onSuccess: () => { haptic.success(); qc.invalidateQueries({ queryKey: ["fridge"] }); setPicked([]); setOther(""); onClose(); },
    onError: e => showError("Couldn't add to the fridge", e),
  });
  const count = picked.length + (other.trim() ? 1 : 0);
  return (
    <Backdrop visible={visible} onClose={onClose}>
      <Text style={{ fontWeight: "800", fontSize: 20 }}>{t("Add to fridge")}</Text>
      <Text style={{ color: colors.muted, marginTop: 2, marginBottom: 12 }}>{t("Tap everything you bought. We'll remind you before each one goes off.")}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {shelf.map(s => {
          const on = picked.includes(s.name);
          return (
            <Pressable key={s.name} onPress={() => toggle(s.name)} accessibilityRole="button" accessibilityState={{ selected: on }}
              style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 11, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: on ? colors.primarySoft : colors.card, borderWidth: 1.5, borderColor: on ? colors.primary : colors.border }}>
              <Text style={{ fontSize: 16 }}>{s.emoji}</Text>
              <Text style={{ fontWeight: "600", fontSize: 13, color: on ? colors.primary : colors.text }}>{t(s.name)}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
        <View style={{ flex: 1 }}><Field label={t("Something else")} value={other} onChangeText={setOther} placeholder={t("e.g. Dragon fruit")} autoCapitalize="sentences" maxLength={40} /></View>
        <View style={{ width: 96 }}><Field label={t("Eat within (days)")} value={days} onChangeText={setDays} keyboardType="number-pad" maxLength={2} /></View>
      </View>
      <Button title={count ? t("Add {n} to fridge", { n: count }) : t("Add to fridge")} icon="add" disabled={!count} loading={add.isPending} onPress={() => add.mutate()} />
    </Backdrop>
  );
}

export default function FridgeScreen() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["fridge"], queryFn: () => get<Fridge>("/fridge") });
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState<FridgeItem | null>(null);
  const done = useMutation({
    mutationFn: (v: { id: string; status?: "eaten" | "tossed"; eatBy?: string }) => patch(`/fridge/${v.id}`, { status: v.status, eatBy: v.eatBy }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["fridge"] }),
    onError: e => showError("Couldn't update that", e),
  });
  const remove = useMutation({ mutationFn: (id: string) => del(`/fridge/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["fridge"] }) });

  const groups = useMemo(() => {
    const items = q.data?.items ?? [];
    return [
      { key: "now", title: t("Eat first"), list: items.filter(i => i.daysLeft <= 0) },
      { key: "soon", title: t("Next few days"), list: items.filter(i => i.daysLeft > 0 && i.daysLeft <= 3) },
      { key: "ok", title: t("Fresh"), list: items.filter(i => i.daysLeft > 3) },
    ].filter(g => g.list.length);
  }, [q.data]);
  const urgent = (q.data?.items ?? []).filter(i => i.daysLeft <= 1).length;

  return (
    <Screen>
      <Header title={t("Fridge")} subtitle={t("Eat it before it goes off")} back right={<IconButton icon="add" label={t("Add to fridge")} tint={colors.primary} onPress={() => setAdding(true)} />} />
      {q.isLoading ? <Loading /> : q.error ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
          {q.data!.items.length === 0 ? (
            <Card style={{ marginTop: 8 }}>
              <Empty icon="nutrition-outline" title={t("Your fridge list is empty")} text={t("After you shop, add the fruit and veg here. We'll remind you in the morning and evening before they spoil.")} actionLabel={t("Add to fridge")} onAction={() => setAdding(true)} />
            </Card>
          ) : (
            <>
              <View style={{ flexDirection: "row", gap: 10, marginBottom: 4 }}>
                <View style={{ flex: 1, padding: 12, borderRadius: radius.lg, backgroundColor: urgent ? "#FDE9E7" : "#E4F6EC" }}>
                  <Text style={{ fontSize: 22, fontWeight: "800", color: urgent ? "#C23A33" : "#16885A" }}>{urgent}</Text>
                  <Text style={{ fontSize: 12.5, color: colors.muted }}>{urgent ? t("to eat today or tomorrow") : t("nothing urgent")}</Text>
                </View>
                <View style={{ flex: 1, padding: 12, borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.hairline }}>
                  <Text style={{ fontSize: 22, fontWeight: "800" }}>{q.data!.eaten}<Text style={{ fontSize: 14, color: colors.muted, fontWeight: "600" }}>  {t("eaten")}</Text></Text>
                  <Text style={{ fontSize: 12.5, color: colors.muted }}>{t("{n} thrown away, last 30 days", { n: q.data!.tossed })}</Text>
                </View>
              </View>
              {groups.map(g => (
                <View key={g.key}>
                  <Text style={{ fontWeight: "800", fontSize: 16, marginTop: 16, marginBottom: 2 }}>{g.title}</Text>
                  <Card style={{ paddingVertical: 4, paddingHorizontal: 12 }}>
                    {g.list.map((i, n) => (
                      <View key={i.id} style={{ borderTopWidth: n ? 1 : 0, borderTopColor: colors.hairline }}>
                        <Row item={i} onAte={() => done.mutate({ id: i.id, status: "eaten" })} onMore={() => setMenu(i)} />
                      </View>
                    ))}
                  </Card>
                </View>
              ))}
              <Text style={{ color: colors.faint, fontSize: 12, marginTop: 14, textAlign: "center" }}>{t("Dates are a rough guide. Smell and look before you eat.")}</Text>
            </>
          )}
        </ScrollView>
      )}
      <AddSheet visible={adding} onClose={() => setAdding(false)} shelf={q.data?.shelf ?? []} />
      <ActionSheet visible={!!menu} title={menu ? `${menu.emoji} ${menu.name}` : undefined} onClose={() => setMenu(null)} actions={menu ? [
        { label: t("Still good, add 2 days"), icon: "add-circle-outline", onPress: () => { done.mutate({ id: menu.id, eatBy: addDays(Math.max(0, menu.daysLeft) + 2) }); } },
        { label: t("Threw it away"), icon: "trash-outline", destructive: true, onPress: () => done.mutate({ id: menu.id, status: "tossed" }) },
        { label: t("Remove from list"), icon: "close-circle-outline", onPress: () => remove.mutate(menu.id) },
      ] : []} />
    </Screen>
  );
}
