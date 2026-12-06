import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder } from "expo-audio";
import { readAsStringAsync } from "expo-file-system/legacy";
import { mediaUrl, post, UPLOAD_TIMEOUT_MS } from "../api";
import { showAlert, showError } from "../alert";
import { haptic } from "../haptics";
import { colors, radius } from "../theme";
import { Text } from "./Text";

const MAX_SECONDS = 120;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Reads a recorded file as base64 for upload (a file path on phones, a blob link in the browser). */
async function toBase64(uri: string): Promise<string> {
  if (Platform.OS !== "web") return readAsStringAsync(uri, { encoding: "base64" });
  const blob = await (await fetch(uri)).blob();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("Couldn't read the recording"));
    r.readAsDataURL(blob);
  });
}

/**
 * Mic button for chat. Tap to record (up to 2 minutes), then send or throw away. Made for elders: one tap,
 * big buttons, a visible timer.
 */
export function VoiceRecorder({ onSend, disabled }: { onSend: (url: string, seconds: number) => Promise<void>; disabled?: boolean }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const started = useRef(0);

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => {
      const s = (Date.now() - started.current) / 1000;
      setSeconds(s);
      if (s >= MAX_SECONDS) void finish(true);
    }, 250);
    return () => clearInterval(t);
  }, [recording]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async () => {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) { showAlert("Microphone access needed", "Allow the microphone for Kizayu in your phone settings to send voice notes."); return; }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      started.current = Date.now(); setSeconds(0); setRecording(true); haptic.tap();
    } catch (e) { showError("Couldn't start recording", e); }
  };

  const finish = async (send: boolean) => {
    if (!recording) return;
    setRecording(false);
    const length = Math.max(1, Math.round((Date.now() - started.current) / 1000));
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
      if (!send || !recorder.uri) return;
      if (length < 1) return;
      setBusy(true);
      const data = await toBase64(recorder.uri);
      const ext = Platform.OS === "web" ? "webm" : "m4a";
      const { url } = await post<{ url: string }>("/uploads/audio", { data, ext }, UPLOAD_TIMEOUT_MS);
      await onSend(url, Math.min(length, 300));
      haptic.success();
    } catch (e) { showError("Couldn't send the voice note", e); }
    finally { setBusy(false); }
  };

  if (recording) {
    return (
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Pressable onPress={() => void finish(false)} accessibilityRole="button" accessibilityLabel="Throw away the voice note" hitSlop={8}
          style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.dangerSoft, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="trash" size={20} color={colors.danger} />
        </Pressable>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.bg, borderRadius: radius.pill, paddingHorizontal: 16, height: 42 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger }} />
          <Text style={{ fontWeight: "700" }}>{mmss(seconds)}</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>Recording, max 2 min</Text>
        </View>
        <Pressable onPress={() => void finish(true)} accessibilityRole="button" accessibilityLabel="Send the voice note" hitSlop={8}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="send" size={20} color="#fff" />
        </Pressable>
      </View>
    );
  }
  return (
    <Pressable onPress={() => void start()} disabled={disabled || busy} accessibilityRole="button" accessibilityLabel="Record a voice note" hitSlop={8}
      style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", opacity: busy ? 0.5 : 1 }}>
      <Ionicons name={busy ? "hourglass" : "mic"} size={21} color={colors.primary} />
    </Pressable>
  );
}

/** A voice note inside a chat bubble: play / pause with progress. */
export function VoicePlayer({ url, seconds, light }: { url: string; seconds: number | null; light?: boolean }) {
  const player = useAudioPlayer(mediaUrl(url) ?? null);
  const status = useAudioPlayerStatus(player);
  const total = status.duration > 0 ? status.duration : seconds ?? 0;
  const progress = total ? Math.min(1, status.currentTime / total) : 0;
  useEffect(() => { if (status.didJustFinish) void player.seekTo(0); }, [status.didJustFinish]); // eslint-disable-line react-hooks/exhaustive-deps
  const fg = light ? "#fff" : colors.primary;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minWidth: 190 }}>
      <Pressable onPress={() => { haptic.tap(); if (status.playing) player.pause(); else player.play(); }} accessibilityRole="button" accessibilityLabel={status.playing ? "Pause voice note" : "Play voice note"}
        style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: light ? "rgba(255,255,255,0.2)" : colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={status.playing ? "pause" : "play"} size={18} color={fg} />
      </Pressable>
      <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: light ? "rgba(255,255,255,0.3)" : colors.border, overflow: "hidden" }}>
        <View style={{ width: `${progress * 100}%`, height: "100%", backgroundColor: fg }} />
      </View>
      <Text style={{ fontSize: 12, fontWeight: "700", color: light ? "rgba(255,255,255,0.85)" : colors.muted }}>{mmss(status.playing ? status.currentTime : total)}</Text>
    </View>
  );
}
