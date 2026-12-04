import { useCallback, useEffect, useState } from "react";
import { Linking, Platform } from "react-native";

/**
 * Steps counted by the phone or a watch (Fitbit, Pixel Watch, Galaxy Watch...) through Android's Health Connect.
 * Needs the app build that includes the native module; in anything else every call quietly reports "not available".
 */
type HC = typeof import("react-native-health-connect");
const load = (): HC | null => { if (Platform.OS !== "android") return null; try { return require("react-native-health-connect") as HC; } catch { return null; } };

const PERMS = [
  { accessType: "read", recordType: "Steps" }, { accessType: "read", recordType: "Distance" }, { accessType: "read", recordType: "ActiveCaloriesBurned" },
] as const;

export type WatchState = "unavailable" | "needs-update" | "off" | "on";
export type WatchDay = { steps: number; distanceM: number; kcal: number };

async function ready(hc: HC): Promise<WatchState> {
  const s = await hc.getSdkStatus();
  if (s === hc.SdkAvailabilityStatus.SDK_UNAVAILABLE) return "unavailable";
  if (s === hc.SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) return "needs-update";
  if (!(await hc.initialize())) return "unavailable";
  const granted = await hc.getGrantedPermissions();
  return granted.some(g => g.recordType === "Steps") ? "on" : "off";
}

async function today(hc: HC): Promise<WatchDay> {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const timeRangeFilter = { operator: "between" as const, startTime: start.toISOString(), endTime: new Date().toISOString() };
  const [st, di, ca] = await Promise.all([
    hc.aggregateRecord({ recordType: "Steps", timeRangeFilter }).catch(() => null),
    hc.aggregateRecord({ recordType: "Distance", timeRangeFilter }).catch(() => null),
    hc.aggregateRecord({ recordType: "ActiveCaloriesBurned", timeRangeFilter }).catch(() => null),
  ]);
  return { steps: Math.round(st?.COUNT_TOTAL ?? 0), distanceM: Math.round(di?.DISTANCE?.inMeters ?? 0), kcal: Math.round(ca?.ACTIVE_CALORIES_TOTAL?.inKilocalories ?? 0) };
}

export function useWatch() {
  const [state, setState] = useState<WatchState>("unavailable");
  const [day, setDay] = useState<WatchDay | null>(null);
  const refresh = useCallback(async () => {
    const hc = load(); if (!hc) return;
    try { const s = await ready(hc); setState(s); setDay(s === "on" ? await today(hc) : null); } catch { setState("unavailable"); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  const connect = useCallback(async () => {
    const hc = load(); if (!hc) return;
    try {
      if (state === "needs-update") { Linking.openURL("market://details?id=com.google.android.apps.healthdata").catch(() => {}); return; }
      await hc.requestPermission([...PERMS]);
    } catch { /* the person closed the dialog */ }
    await refresh();
  }, [state, refresh]);
  const openSettings = useCallback(() => { try { load()?.openHealthConnectSettings(); } catch { /* ignore */ } }, []);
  return { state, day, connect, refresh, openSettings };
}
