import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ApiError, get, post, setToken, setUnauthorizedHandler } from "./api";
import { secure } from "./secure";
import type { Me } from "./types";

const KEY = "kizayu.token";
type Session = { token: string; user: Me };

interface AuthState {
  user: Me | null;
  loading: boolean;
  /** Signed in on this phone, but the server could not be reached. The session is kept and retried; the person is not sent to sign-in. */
  offline: boolean;
  retry: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (b: { name: string; username: string; email: string; password: string }) => Promise<void>;
  /** Accept a session returned by any sign-in flow (phone OTP, Google, password reset). */
  accept: (s: Session) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);
export const useAuth = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used inside <AuthProvider>");
  return c;
};

let beforeSignOut: (() => Promise<void>) | null = null;
/** Lets the push module unregister this device's token before the session ends. */
export const setBeforeSignOut = (fn: (() => Promise<void>) | null) => { beforeSignOut = fn; };

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const clear = useCallback(async () => { setToken(null); setUser(null); await secure.del(KEY); }, []);
  const signOut = useCallback(async () => { await beforeSignOut?.().catch(() => undefined); await clear(); }, [clear]);

  useEffect(() => { setUnauthorizedHandler(() => { void clear(); }); }, [clear]);

  // Open the app: use the saved token. Only a real "not signed in" answer (401) ends the session. A slow or missing connection
  // (a sleeping server, bad signal) keeps the token and retries, so people are not asked to sign in again for no reason.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const t = await secure.get(KEY);
      if (!t) { setLoading(false); return; }
      setToken(t);
      for (let n = 0; !cancelled; n++) {
        try { setUser(await get<Me>("/me", 20_000)); setOffline(false); break; }
        catch (e) {
          if (e instanceof ApiError && e.status === 401) { await clear(); break; }
          if (cancelled) return;
          setOffline(true);
          setLoading(false);
          await new Promise(r => setTimeout(r, Math.min(2000 + n * 2000, 10_000)));
        }
      }
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [attempt, clear]);

  const accept = useCallback(async (r: Session) => {
    setToken(r.token);
    await secure.set(KEY, r.token);
    setUser(r.user);
  }, []);

  const value = useMemo<AuthState>(() => ({
    user, loading, offline: offline && !user, retry: () => setAttempt(a => a + 1), signOut, accept,
    signIn: async (email, password) => accept(await post<Session>("/auth/login", { email, password })),
    signUp: async b => accept(await post<Session>("/auth/signup", b)),
    refresh: async () => setUser(await get<Me>("/me")),
  }), [user, loading, offline, signOut, accept]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
