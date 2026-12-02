import { useEffect, useRef, useState } from "react";
import { AppState, Modal, Platform, Pressable, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as SecureStore from "expo-secure-store";
import { Accelerometer } from "expo-sensors";
import { haptic } from "../haptics";
import { colors } from "../theme";
import { t } from "../ui";
import { Text } from "./Text";

// Fall alert (beta). While Kizayu is open, the phone's motion sensor watches for a fall: a moment of free fall followed
// by a hard impact. Then a loud "Are you OK?" screen counts down 30 seconds; if nobody answers, the SOS screen opens,
// which alerts the family with the location after its own 5 second countdown.
// Limits: it only works while the app is open on screen, and a dropped phone can look like a fall (that's what the
// countdown is for).

const KEY = "kz_fall_watch";
const ANSWER_SECONDS = 30;
const FREE_FALL_G = 0.4, IMPACT_G = 2.7, WINDOW_MS = 1000, QUIET_MS = 60_000;

export const fallSupported = Platform.OS !== "web";
/** Screens that change the setting tell the watcher straight away. */
export const fallListeners = new Set<(on: boolean) => void>();
export const isFallWatchOn = () => { try { return fallSupported && SecureStore.getItem(KEY) === "1"; } catch { return false; } };
export const setFallWatch = (on: boolean) => { try { if (on) SecureStore.setItem(KEY, "1"); else SecureStore.deleteItemAsync(KEY); } catch { /* ignore */ } };

/** Pure detector, so it can be reasoned about apart from the sensor: returns true on free fall then impact. */
export function makeFallDetector() {
  let freeFallAt = 0, lastAlert = 0;
  return (g: number, now: number) => {
    if (g < FREE_FALL_G) { freeFallAt = now; return false; }
    if (g > IMPACT_G && freeFallAt && now - freeFallAt < WINDOW_MS && now - lastAlert > QUIET_MS) { lastAlert = now; freeFallAt = 0; return true; }
    return false;
  };
}

export function FallWatch({ enabled }: { enabled: boolean }) {
  const [asking, setAsking] = useState(false);
  const [left, setLeft] = useState(ANSWER_SECONDS);
  const [active, setActive] = useState(AppState.currentState === "active");

  useEffect(() => { const s = AppState.addEventListener("change", st => setActive(st === "active")); return () => s.remove(); }, []);

  // Listen to the motion sensor only while the app is on screen and the user turned this on.
  useEffect(() => {
    if (!enabled || !active || !fallSupported) return;
    const detect = makeFallDetector();
    Accelerometer.setUpdateInterval(40);
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      if (detect(Math.sqrt(x * x + y * y + z * z), Date.now())) { setLeft(ANSWER_SECONDS); setAsking(true); }
    });
    return () => sub.remove();
  }, [enabled, active]);

  // The countdown: buzz every few seconds, open SOS at zero.
  const done = useRef(false);
  useEffect(() => {
    if (!asking) { done.current = false; return; }
    const tm = setInterval(() => setLeft(s => {
      if (s % 5 === 0) haptic.warning();
      if (s <= 1 && !done.current) { done.current = true; setAsking(false); router.push("/sos"); }
      return Math.max(0, s - 1);
    }), 1000);
    return () => clearInterval(tm);
  }, [asking]);

  return (
    <Modal visible={asking} animationType="fade" onRequestClose={() => setAsking(false)}>
      <View style={{ flex: 1, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center", padding: 24, gap: 18 }}>
        <Ionicons name="warning" size={64} color="#fff" />
        <Text style={{ color: "#fff", fontSize: 30, fontWeight: "800", textAlign: "center" }}>{t("Are you OK?")}</Text>
        <Text style={{ color: "#fff", fontSize: 17, textAlign: "center" }}>{t("It looks like you may have fallen. If you don't answer, your family is alerted in {n} seconds.", { n: left })}</Text>
        <Pressable onPress={() => { haptic.success(); setAsking(false); }} accessibilityRole="button" accessibilityLabel={t("I'm OK")}
          style={{ alignSelf: "stretch", backgroundColor: "#fff", borderRadius: 999, paddingVertical: 22, alignItems: "center" }}>
          <Text style={{ color: colors.danger, fontSize: 24, fontWeight: "800" }}>{t("I'm OK")}</Text>
        </Pressable>
        <Pressable onPress={() => { setAsking(false); router.push("/sos"); }} accessibilityRole="button" accessibilityLabel={t("Get help now")}
          style={{ alignSelf: "stretch", borderWidth: 2, borderColor: "#fff", borderRadius: 999, paddingVertical: 16, alignItems: "center" }}>
          <Text style={{ color: "#fff", fontSize: 19, fontWeight: "800" }}>{t("Get help now")}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}
