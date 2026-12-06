import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, useWindowDimensions, View } from "react-native";
import { Logo } from "../components/Logo";
import { Text } from "../components/Text";
import { Button } from "../components/ui";
import { LinearGradient } from "expo-linear-gradient";
import { Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import * as Linking from "expo-linking";
import { useFonts } from "expo-font";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../auth";
import { UiProvider, useUi } from "../uiPrefs";
import { FallWatch, fallListeners, isFallWatchOn } from "../components/FallWatch";
import { NotificationsBridge, RemindersBridge } from "../components/NotificationsBridge";
import { colors, isDarkTheme } from "../theme";

// Only the five weights the app uses (loading the package index would bundle all 14 files).
const FONT_FILES = {
  PlusJakartaSans_400Regular: require("@expo-google-fonts/plus-jakarta-sans/400Regular/PlusJakartaSans_400Regular.ttf"),
  PlusJakartaSans_500Medium: require("@expo-google-fonts/plus-jakarta-sans/500Medium/PlusJakartaSans_500Medium.ttf"),
  PlusJakartaSans_600SemiBold: require("@expo-google-fonts/plus-jakarta-sans/600SemiBold/PlusJakartaSans_600SemiBold.ttf"),
  PlusJakartaSans_700Bold: require("@expo-google-fonts/plus-jakarta-sans/700Bold/PlusJakartaSans_700Bold.ttf"),
  PlusJakartaSans_800ExtraBold: require("@expo-google-fonts/plus-jakarta-sans/800ExtraBold/PlusJakartaSans_800ExtraBold.ttf"),
};

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000 } } });

/** Links a phone shortcut may open (kizayu://sos and friends). */
const SHORTCUT_LINK = /^[a-z][a-z0-9+.-]*:\/\/\/?(sos|task-add|test-add|expense-add|shortcuts)\/?(\?.*)?$/i;

function Offline({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 28, backgroundColor: colors.bg, gap: 12 }}>
      <Logo size={64} />
      <Text style={{ fontSize: 22, fontWeight: "800", textAlign: "center" }}>Can't reach Kizayu</Text>
      <Text style={{ color: colors.muted, textAlign: "center", lineHeight: 21 }}>You're still signed in. Check your internet connection. We'll keep trying, or you can try now.</Text>
      <ActivityIndicator color={colors.primary} />
      <Button title="Try again" onPress={onRetry} style={{ alignSelf: "stretch", marginTop: 8 }} />
    </View>
  );
}

function Navigator({ fontsReady }: { fontsReady: boolean }) {
  const { user, loading, offline, retry } = useAuth();
  // A shortcut tapped while signed out lands on sign-in. Remember it and open it once they're in.
  const url = Linking.useURL();
  const pendingLink = useRef<string | null>(null);
  useEffect(() => {
    const m = url && !loading && !user ? SHORTCUT_LINK.exec(url) : null;
    if (m) pendingLink.current = m[1].toLowerCase();
  }, [url, user, loading]);
  const ready = fontsReady && !loading;
  useEffect(() => { if (ready) void SplashScreen.hideAsync().catch(() => undefined); }, [ready]);
  // Last line of defence: never leave the logo screen up for more than 20 seconds.
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => { const t = setTimeout(() => setGaveUp(true), 20_000); return () => clearTimeout(t); }, []);
  useEffect(() => { if (gaveUp) void SplashScreen.hideAsync().catch(() => undefined); }, [gaveUp]);
  // New accounts pick their role, language and text size once, before anything else.
  const { prefs, loaded } = useUi();
  const [fallOn, setFallOn] = useState(isFallWatchOn());
  useEffect(() => { fallListeners.add(setFallOn); return () => { fallListeners.delete(setFallOn); }; }, []);
  useEffect(() => { if (ready && user && loaded && !prefs.onboarded) router.replace("/welcome"); }, [ready, user?.id, loaded, prefs.onboarded]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (ready && user && loaded && prefs.onboarded && pendingLink.current) {
      const to = pendingLink.current; pendingLink.current = null;
      setTimeout(() => router.push(`/${to}` as never), 400);
    }
  }, [ready, user?.id, loaded, prefs.onboarded]);
  // Signed in on this phone but the server is slow or unreachable: wait here instead of showing sign-in.
  if (offline && fontsReady) return <Offline onRetry={retry} />;
  if (!ready && !(gaveUp && fontsReady)) return null; // the splash screen stays up until fonts and the session are ready
  return (
    <>
      <NotificationsBridge />
      {user && <RemindersBridge />}
      {user && <FallWatch enabled={fallOn} />}
      {/* Text size and language are read when screens draw, so a change redraws them all. */}
      <Stack key={`${prefs.textSize}-${prefs.language}`} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: "slide_from_right" }}>
        <Stack.Protected guard={!!user} redirectTo="/sign-in">
          <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
          <Stack.Screen name="post/[id]" />
          <Stack.Screen name="health/[userId]" />
          <Stack.Screen name="doctor" />
          <Stack.Screen name="doctor-setup" />
          <Stack.Screen name="doctor-chat/[doctorId]" />
          <Stack.Screen name="doctor-inbox/index" />
          <Stack.Screen name="doctor-inbox/[threadId]" />
          <Stack.Screen name="games/index" />
          <Stack.Screen name="games/ludo" />
          <Stack.Screen name="games/wordhunt" />
          <Stack.Screen name="chat/[circleId]" />
          <Stack.Screen name="safety" />
          <Stack.Screen name="lists" />
          <Stack.Screen name="sos" options={{ animation: "fade", gestureEnabled: false }} />
          <Stack.Screen name="sos-contacts" />
          <Stack.Screen name="fitness" />
          <Stack.Screen name="workout" options={{ gestureEnabled: false }} />
          <Stack.Screen name="activity/[id]" />
          <Stack.Screen name="emergency" />
          <Stack.Screen name="circles" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="notification-settings" />
          <Stack.Screen name="checkin" />
          <Stack.Screen name="calendar" />
          <Stack.Screen name="chores" />
          <Stack.Screen name="albums" />
          <Stack.Screen name="badges" />
          <Stack.Screen name="buddy" />
          <Stack.Screen name="meetings" />
          <Stack.Screen name="search" options={{ animation: "fade" }} />
          <Stack.Screen name="expenses" />
          <Stack.Screen name="ok" />
          <Stack.Screen name="welcome" options={{ animation: "fade", gestureEnabled: false }} />
          <Stack.Screen name="appearance" />
          <Stack.Screen name="split" />
          <Stack.Screen name="expense-add" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="task-add" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="test-add" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="shortcuts" />
          <Stack.Screen name="care-tips" />
          <Stack.Screen name="family" />
          <Stack.Screen name="more" />
          <Stack.Screen name="food" />
          <Stack.Screen name="new-chat" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="water" />
          <Stack.Screen name="fridge" />
          <Stack.Screen name="sleep" />
          <Stack.Screen name="body" />
          <Stack.Screen name="food-add" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="moments" />
          <Stack.Screen name="brain" />
          <Stack.Screen name="brain-play" options={{ gestureEnabled: false }} />
          <Stack.Screen name="study-timetable" />
          <Stack.Screen name="study-assignments" />
          <Stack.Screen name="study-syllabus" />
          <Stack.Screen name="study-materials" />
          <Stack.Screen name="premium" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="help" />
          <Stack.Screen name="about" />
          <Stack.Screen name="account" />
        </Stack.Protected>
        <Stack.Protected guard={!user}>
          <Stack.Screen name="sign-in" options={{ animation: "fade" }} />
          <Stack.Screen name="sign-up" />
          <Stack.Screen name="forgot-password" />
        </Stack.Protected>
        <Stack.Screen name="legal/[doc]" />
      </Stack>
    </>
  );
}

// Pop-ups (bottom sheets, story viewer) are rendered by the browser outside the app column, pinned to the whole
// window. On wide screens, keep them inside the same 440px column so desktop matches what phones show.
if (Platform.OS === "web" && typeof document !== "undefined" && !document.getElementById("kizayu-frame-css")) {
  const style = document.createElement("style");
  style.id = "kizayu-frame-css";
  style.textContent = `*:focus, *:focus-visible { outline: none !important; }
  @media (min-width: 600px) {
    [role="dialog"][aria-modal="true"] { left: 50% !important; right: auto !important; width: 440px !important; transform: translateX(-50%); }
  }`;
  document.head.appendChild(style);
}

/** On a wide desktop browser, show the app in a centred phone-width column instead of stretching it edge to edge. */
function WebFrame({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  if (Platform.OS !== "web" || width < 600) return <>{children}</>;
  return (
    <LinearGradient colors={["#05080C", "#0B1F2B", "#00506A"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: "center" }}>
      <View style={{ flex: 1, width: 440, overflow: "hidden", backgroundColor: colors.bg, shadowColor: "#00D4FF", shadowOpacity: 0.25, shadowRadius: 40 }}>
        {children}
      </View>
    </LinearGradient>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <StatusBar style={isDarkTheme() ? "light" : "dark"} />
          {/* If a font fails to load, carry on with the system font rather than blocking the app. */}
          <UiProvider>
            <WebFrame>
              <Navigator fontsReady={fontsLoaded || !!fontError} />
            </WebFrame>
          </UiProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
