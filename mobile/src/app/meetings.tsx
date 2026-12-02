import { useState } from "react";
import { Linking, Pressable, ScrollView, Switch, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { del, get, post, put } from "../api";
import { showAlert, showError } from "../alert";
import { haptic } from "../haptics";
import { Text } from "../components/Text";
import { Button, Card, Chip, Empty, ErrorView, Field, Header, IconName, IconTile, Loading, Screen, SectionHeader, timeAgo } from "../components/ui";
import { colors, gradients } from "../theme";
import type { MeetingItem, MeetingsState, ReminderCallItem } from "../types";

const OUTCOME: Record<string, { label: string; icon: IconName; color: string }> = {
  answered: { label: "Answered", icon: "checkmark-circle", color: colors.success },
  hung_up_early: { label: "You cut the call", icon: "call", color: colors.warn },
  declined: { label: "Declined", icon: "close-circle", color: colors.danger },
  missed: { label: "Missed", icon: "alert-circle", color: colors.danger },
  failed: { label: "Didn't go through", icon: "warning", color: colors.danger },
};
const callLabel = (c: ReminderCallItem) => c.outcome ? OUTCOME[c.outcome] : c.status === "simulated" ? { label: "Simulated (test server)", icon: "flask" as IconName, color: colors.muted } : { label: "Calling...", icon: "call" as IconName, color: colors.primary };
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const day = (iso: string) => {
  const d = new Date(iso), t = new Date(); t.setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - t.getTime()) / 86400e3);
  return diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "short" });
};

function Row({ title, sub, value, onChange, disabled }: { title: string; sub: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, opacity: disabled ? 0.5 : 1 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: "700" }}>{title}</Text>
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{sub}</Text>
      </View>
      <Switch value={value} disabled={disabled} onValueChange={v => { haptic.select(); onChange(v); }} trackColor={{ true: colors.primary, false: colors.border }} accessibilityLabel={title} />
    </View>
  );
}

function MeetingRow({ m }: { m: MeetingItem }) {
  return (
    <Card style={{ padding: 14, marginBottom: 8, flexDirection: "row", gap: 12, alignItems: "center" }}>
      <View style={{ width: 56 }}>
        <Text style={{ fontWeight: "800", fontSize: 13 }}>{m.allDay ? "All day" : time(m.startsAt)}</Text>
        {!m.allDay && m.endsAt && <Text style={{ color: colors.muted, fontSize: 11 }}>{time(m.endsAt)}</Text>}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={{ fontWeight: "700" }} numberOfLines={2}>{m.title}</Text>
        {!!m.location && <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>{m.location}</Text>}
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
          {m.notified && <Chip small label="Reminded" tone="success" />}
          {m.callState === "done" && <Chip small label="Call placed" icon="call" />}
        </View>
      </View>
      {!!m.link && (
        <Pressable onPress={() => Linking.openURL(m.link!)} accessibilityRole="button" accessibilityLabel={`Join ${m.title}`}
          style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="videocam" size={19} color={colors.primary} />
        </Pressable>
      )}
    </Card>
  );
}

export default function Meetings() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["meetings"], queryFn: () => get<MeetingsState>("/meetings") });
  const refresh = () => qc.invalidateQueries({ queryKey: ["meetings"] });
  const [phone, setPhone] = useState("+91");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);

  const connect = useMutation({
    mutationFn: async () => {
      const { url } = await post<{ url: string }>("/meetings/google/start");
      return WebBrowser.openAuthSessionAsync(url, "kizayu://meetings");
    },
    onSettled: refresh, onError: e => showError("Couldn't connect Google Calendar", e),
  });
  const sync = useMutation({ mutationFn: () => post("/meetings/sync"), onSuccess: () => { haptic.success(); refresh(); }, onError: e => showError("Couldn't sync", e) });
  const disconnect = useMutation({ mutationFn: () => del("/meetings/google"), onSuccess: refresh, onError: e => showError("Couldn't disconnect", e) });
  const settings = useMutation({ mutationFn: (b: { meetingAlerts?: boolean; reminderCalls?: boolean }) => put("/meetings/settings", b), onSettled: refresh, onError: e => showError("Couldn't save", e) });
  const sendCode = useMutation({
    mutationFn: () => post<{ ok: boolean; devCode?: string }>("/meetings/phone", { phone: phone.replace(/[\s-]/g, "") }),
    onSuccess: r => { setCodeSent(true); if (r.devCode) setCode(r.devCode); showAlert("We're calling you", "Answer the call and type the 6 digit code you hear."); },
    onError: e => showError("Couldn't call that number", e),
  });
  const verify = useMutation({ mutationFn: () => post("/meetings/phone/verify", { code }), onSuccess: () => { haptic.success(); setCodeSent(false); setCode(""); refresh(); }, onError: e => showError("That code didn't work", e) });
  const testCall = useMutation({ mutationFn: () => post("/meetings/test-call"), onSuccess: () => { showAlert("Calling you now", "This is what your reminder calls will sound like."); refresh(); }, onError: e => showError("Couldn't place the call", e) });

  const changeNumber = () => { setCodeSent(false); setPhone("+91"); qc.setQueryData<MeetingsState>(["meetings"], o => o && { ...o, settings: { ...o.settings, phoneVerified: false } }); };
  const d = q.data;
  const groups = (d?.meetings ?? []).reduce<{ day: string; items: MeetingItem[] }[]>((acc, m) => {
    const k = day(m.startsAt);
    (acc.at(-1)?.day === k ? acc.at(-1)!.items : (acc.push({ day: k, items: [] }), acc.at(-1)!.items)).push(m);
    return acc;
  }, []);

  return (
    <Screen>
      <Header title="Meetings" subtitle="Google Calendar and reminder calls" back />
      {q.isLoading ? <Loading /> : q.error ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
          <Card style={{ padding: 16, marginBottom: 14, gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <IconTile icon="calendar" gradient={gradients.ocean} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "800", fontSize: 16 }}>Google Calendar</Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>
                  {d!.connected ? `${d!.email ?? "Connected"}${d!.lastSyncAt ? `, synced ${timeAgo(d!.lastSyncAt)}` : ""}` : "Meetings and invites you accept show up here"}
                </Text>
              </View>
            </View>
            {d!.needsReconnect && <Text style={{ color: colors.danger, fontWeight: "600" }}>Google access has ended. Connect again to keep getting reminders.</Text>}
            {!d!.googleAvailable ? (
              <Text style={{ color: colors.muted, fontSize: 13 }}>The Google connection is being set up on our side. Check back soon.</Text>
            ) : !d!.connected || d!.needsReconnect ? (
              <Button title="Connect Google Calendar" icon="logo-google" onPress={() => connect.mutate()} loading={connect.isPending} />
            ) : (
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Button title="Sync now" variant="soft" size="sm" icon="refresh" onPress={() => sync.mutate()} loading={sync.isPending} style={{ flex: 1 }} />
                <Button title="Disconnect" variant="ghost" size="sm" onPress={() => showAlert("Disconnect Google Calendar?", "Kizayu will forget your calendar access and imported meetings.", [{ text: "Cancel", style: "cancel" }, { text: "Disconnect", style: "destructive", onPress: () => disconnect.mutate() }])} style={{ flex: 1 }} />
              </View>
            )}
            <Text style={{ color: colors.faint, fontSize: 11 }}>Read only. Kizayu never changes your calendar or reads your email.</Text>
          </Card>

          <SectionHeader title="Reminders" />
          <Card style={{ paddingHorizontal: 16, paddingVertical: 6, marginBottom: 14 }}>
            <Row title="Notify me 30 minutes before" sub="A notification with the meeting and time" value={d!.settings.meetingAlerts} onChange={v => settings.mutate({ meetingAlerts: v })} />
            <View style={{ height: 1, backgroundColor: colors.border }} />
            <Row title="Call me 5 minutes before" sub={d!.settings.phoneVerified ? `A short recorded call to ${d!.settings.phone}` : "Verify your number below first"}
              value={d!.settings.reminderCalls} onChange={v => settings.mutate({ reminderCalls: v })} disabled={!d!.callsAvailable || !d!.settings.phoneVerified} />
            {!d!.callsAvailable && <Text style={{ color: colors.muted, fontSize: 12, paddingBottom: 10 }}>Reminder calls are being set up on our side.</Text>}
          </Card>

          {d!.callsAvailable && (
            <Card style={{ padding: 16, marginBottom: 14, gap: 10 }}>
              <Text style={{ fontWeight: "800" }}>{d!.settings.phoneVerified ? "Your reminder number" : "Verify your phone number"}</Text>
              {d!.settings.phoneVerified && !codeSent ? (
                <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
                  <Text style={{ flex: 1, fontWeight: "600" }} numberOfLines={1}>{d!.settings.phone}</Text>
                  <Button title="Test call" size="sm" variant="soft" icon="call" onPress={() => testCall.mutate()} loading={testCall.isPending} />
                  <Button title="Change" size="sm" variant="ghost" onPress={changeNumber} />
                </View>
              ) : (
                <>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>We'll call this number and say a 6 digit code. Calls only ever go to a number you've verified.</Text>
                  <Field label="Phone number with country code" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+919876543210" maxLength={16} />
                  {!codeSent ? (
                    <Button title="Call me with a code" icon="call" onPress={() => sendCode.mutate()} loading={sendCode.isPending} disabled={phone.replace(/\D/g, "").length < 8} />
                  ) : (
                    <>
                      <Field label="6 digit code" value={code} onChangeText={t => setCode(t.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" placeholder="123456" />
                      <View style={{ flexDirection: "row", gap: 10 }}>
                        <Button title="Call again" variant="ghost" size="sm" onPress={() => sendCode.mutate()} loading={sendCode.isPending} style={{ flex: 1 }} />
                        <Button title="Verify" size="sm" onPress={() => verify.mutate()} loading={verify.isPending} disabled={code.length !== 6} style={{ flex: 1 }} />
                      </View>
                    </>
                  )}
                </>
              )}
            </Card>
          )}

          <SectionHeader title="Coming up" />
          {!groups.length ? (
            <Card style={{ marginBottom: 14 }}><Empty compact icon="calendar-outline" title={d!.connected ? "Nothing in the next 7 days" : "No meetings yet"} text={d!.connected ? "Accepted invites and your own events will appear here." : "Connect Google Calendar to see your meetings and get reminders."} /></Card>
          ) : groups.map(g => (
            <View key={g.day} style={{ marginBottom: 6 }}>
              <Text style={{ fontWeight: "800", color: colors.muted, fontSize: 12, marginBottom: 6, textTransform: "uppercase" }}>{g.day}</Text>
              {g.items.map(m => <MeetingRow key={m.id} m={m} />)}
            </View>
          ))}

          {!!d!.calls.length && (
            <>
              <SectionHeader title="Call log" />
              <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
                {d!.calls.map((c, i) => {
                  const o = callLabel(c);
                  return (
                    <View key={c.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                      <Ionicons name={o.icon} size={20} color={o.color} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontWeight: "700" }} numberOfLines={1}>{c.kind === "verify" ? "Verification call" : c.kind === "test" ? "Test call" : c.meeting ?? "Reminder call"}</Text>
                        <Text style={{ color: colors.muted, fontSize: 12 }}>{o.label}{c.durationSec ? `, ${c.durationSec}s` : ""} · {timeAgo(c.createdAt)}</Text>
                      </View>
                    </View>
                  );
                })}
              </Card>
            </>
          )}
        </ScrollView>
      )}
    </Screen>
  );
}
