import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { get, put } from "./api";
import { useAuth } from "./auth";
import { DEFAULT_UI, UiPrefs, applyUi } from "./ui";

// Loads this person's display choices (role, text size, simple mode, language). A copy is kept on the phone so the
// app opens with the right size and language straight away, before the server answers.
const CACHE_KEY = "kz_ui_prefs";
const cacheGet = async (): Promise<UiPrefs | null> => {
  try { const v = Platform.OS === "web" ? globalThis.localStorage?.getItem(CACHE_KEY) : await SecureStore.getItemAsync(CACHE_KEY); return v ? (JSON.parse(v) as UiPrefs) : null; } catch { return null; }
};
const cacheSet = async (p: UiPrefs) => {
  try { const v = JSON.stringify(p); if (Platform.OS === "web") globalThis.localStorage?.setItem(CACHE_KEY, v); else await SecureStore.setItemAsync(CACHE_KEY, v); } catch { /* best effort */ }
};

type Ctx = { prefs: UiPrefs; loaded: boolean; save: (p: Partial<UiPrefs>) => Promise<void> };
const UiContext = createContext<Ctx>({ prefs: DEFAULT_UI, loaded: false, save: async () => undefined });
export const useUi = () => useContext(UiContext);

export function UiProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState<UiPrefs>(DEFAULT_UI);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!user) { setPrefs(DEFAULT_UI); applyUi(DEFAULT_UI); setLoaded(true); return; }
    setLoaded(false);
    void (async () => {
      const cached = await cacheGet();
      if (cached && alive) { applyUi(cached); setPrefs(cached); setLoaded(true); }
      try {
        const fresh = await get<UiPrefs>("/prefs/ui");
        if (!alive) return;
        applyUi(fresh); setPrefs(fresh); setLoaded(true); void cacheSet(fresh);
      } catch { if (alive) setLoaded(true); } // offline: keep the cached (or default) look
    })();
    return () => { alive = false; };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useCallback(async (p: Partial<UiPrefs>) => {
    const next = { ...prefs, ...p };
    applyUi(next); setPrefs(next); void cacheSet(next); // feels instant; the server copy follows
    const fresh = await put<UiPrefs>("/prefs/ui", p);
    applyUi(fresh); setPrefs(fresh); void cacheSet(fresh);
  }, [prefs]);

  const value = useMemo(() => ({ prefs, loaded, save }), [prefs, loaded, save]);
  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}
