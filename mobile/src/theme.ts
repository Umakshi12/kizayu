import { Appearance, DevSettings, Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import * as Updates from "expo-updates";
// Kizayu design tokens, matched to the logo: electric cyan on deep black.
// Cyan is the accent (icons, links, highlights); deep ink gradients carry white text, so contrast stays high.

const LIGHT = {
  primary: "#0088B8",      // readable cyan for text, icons and borders on white
  primaryDark: "#00668C",
  primarySoft: "#DDF5FC",
  primaryTint: "#EFFAFD",
  accent: "#00D4FF",       // logo cyan, for glows and highlights on dark surfaces
  ink: "#0A9CC8",          // strong cyan: send buttons, selected chips
  night: "#0A0D12",        // full-screen dark backgrounds (SOS, workout)
  bg: "#F2F8FB",
  card: "#FFFFFF",
  text: "#0B1220",
  muted: "#5E6A78",
  faint: "#A2ACB8",
  border: "#E2EAEF",
  hairline: "rgba(0, 136, 184, 0.10)",
  success: "#18B26B",
  successSoft: "#E3F8EE",
  warn: "#F2A100",
  warnSoft: "#FFF4D9",
  danger: "#EF4565",
  dangerSoft: "#FDE8EC",
  gold: "#FFC845",
  scrim: "rgba(10, 13, 18, 0.55)",
  // soft tints and text-on-tint colours that used to be written inline
  pinkSoft: "#FDE7F1",
  greySoft: "#EEEDF3",
  blueSoft: "#E3F1FD",
  violetSoft: "#EEEDFF",
  orangeSoft: "#FFEEDF",
  warnText: "#8A5A00",
  successText: "#0E7D4B",
  inputFocus: "#FBFEFF",
};

/** Dark mode: deep blue-black surfaces, brighter cyan so it stays readable, softer tints. */
const DARK: typeof LIGHT = {
  primary: "#2EC5F0", primaryDark: "#8BE2F8", primarySoft: "#0E3242", primaryTint: "#0B2430", accent: "#00D4FF",
  ink: "#1C86A6", night: "#05080C", bg: "#070B10", card: "#111821", text: "#E8EEF3", muted: "#97A6B4", faint: "#5C6B78", border: "#223040",
  hairline: "rgba(46, 197, 240, 0.14)", success: "#2FD08A", successSoft: "#0F2E22", warn: "#FFB938", warnSoft: "#33270C",
  danger: "#FF6B86", dangerSoft: "#3A1520", gold: "#FFC845", scrim: "rgba(0, 0, 0, 0.7)",
  pinkSoft: "#3A1A2A", greySoft: "#1B2430", blueSoft: "#10263A", violetSoft: "#1E1C3A", orangeSoft: "#3A2614",
  warnText: "#FFCF70", successText: "#7FE8B4", inputFocus: "#0F1E28",
};

/** The live palette. Screens read it while drawing, so switching the theme and redrawing changes every screen. */
export const colors = { ...LIGHT };


/** Gradient stops (top-left → bottom-right). */
const LIGHT_GRADIENTS = {
  primary: ["#19B6D8", "#0A9CC8", "#0587B3"] as const,   // bright cyan buttons with white text, like the logo
  hero: ["#0791BC", "#0A7FA8", "#0B5F86"] as const,       // cyan banners
  premium: ["#0B3A52", "#0A5C7E", "#0791BC"] as const,
  screen: ["#F2FAFD", "#E8F6FB", "#F8FCFE"] as const,
  ring: ["#00D4FF", "#0096D6", "#7FF0FF"] as const,
  danger: ["#FF6B86", "#EF4565"] as const,
  success: ["#2FD08A", "#18B26B"] as const,
  sunrise: ["#FFB36B", "#FF7A9C"] as const,
  ocean: ["#3FD8FF", "#0088B8"] as const,
};
const DARK_GRADIENTS: typeof LIGHT_GRADIENTS = {
  ...LIGHT_GRADIENTS,
  primary: ["#1E86A6", "#146E8C", "#0C5670"] as unknown as typeof LIGHT_GRADIENTS.primary, // teal buttons stand out on dark backgrounds
  screen: ["#070B10", "#0A121A", "#070B10"] as unknown as typeof LIGHT_GRADIENTS.screen,
};
export const gradients = { ...LIGHT_GRADIENTS };

export const radius = { xs: 8, sm: 12, md: 18, lg: 24, xl: 30, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const fonts = {
  regular: "PlusJakartaSans_400Regular",
  medium: "PlusJakartaSans_500Medium",
  semibold: "PlusJakartaSans_600SemiBold",
  bold: "PlusJakartaSans_700Bold",
  extrabold: "PlusJakartaSans_800ExtraBold",
};

export const type = {
  display: { fontSize: 30, fontWeight: "800" as const, letterSpacing: -0.6 },
  title: { fontSize: 24, fontWeight: "800" as const, letterSpacing: -0.4 },
  heading: { fontSize: 18, fontWeight: "700" as const, letterSpacing: -0.2 },
  body: { fontSize: 15, fontWeight: "400" as const },
  label: { fontSize: 13, fontWeight: "600" as const },
  caption: { fontSize: 12, fontWeight: "500" as const },
};

export const shadow = {
  shadowColor: "#000000",
  shadowOpacity: 0.07,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 8 },
  elevation: 3,
} as const;

/** A soft, neutral lift under buttons and hero cards. No coloured glow. */
export const glow = {
  shadowColor: "#0B2533",
  shadowOpacity: 0.1,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 4 },
  elevation: 3,
} as const;

export const statusColor = (s: string) =>
  s === "Busy" ? colors.warn : s === "All good" || s === "Active" ? colors.success : colors.faint;

// ---------------------------------------------------------------- choosing light or dark
// The theme is decided once, when the app starts and before any screen code runs, so every colour (including colour
// lists defined at the top of files) is right. Changing it saves the choice and restarts the app's screens.
export type ThemePref = "system" | "light" | "dark";
const THEME_KEY = "kz_theme";

function readPref(): ThemePref {
  try {
    const v = Platform.OS === "web" ? globalThis.localStorage?.getItem(THEME_KEY) : SecureStore.getItem(THEME_KEY);
    return v === "light" || v === "dark" || v === "system" ? v : "light";
  } catch { return "light"; }
}

const pref = readPref();
const dark = pref === "dark" || (pref === "system" && Appearance.getColorScheme() === "dark");
if (dark) { Object.assign(colors, DARK); Object.assign(gradients, DARK_GRADIENTS); }

export const isDarkTheme = () => dark;
export const themePref = () => pref;

async function restartScreens() {
  if (Platform.OS === "web") { globalThis.location?.reload(); return; }
  try { await Updates.reloadAsync(); } catch { DevSettings.reload(); }
}

/** Save the choice and restart the screens so every colour switches. */
export async function setThemePref(p: ThemePref) {
  try { if (Platform.OS === "web") globalThis.localStorage?.setItem(THEME_KEY, p); else SecureStore.setItem(THEME_KEY, p); } catch { /* keep going */ }
  const nextDark = p === "dark" || (p === "system" && Appearance.getColorScheme() === "dark");
  if (nextDark !== dark) await restartScreens();
}

// Following the phone: if it switches between light and dark while the app is open, follow along.
if (pref === "system") {
  Appearance.addChangeListener(({ colorScheme }) => { if ((colorScheme === "dark") !== dark) void restartScreens(); });
}
