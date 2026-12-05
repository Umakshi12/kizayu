import type { ComponentProps } from "react";
import { StyleSheet, Text as RNText, TextInput as RNTextInput, TextStyle } from "react-native";
import { colors, fonts } from "../theme";
import { textScale } from "../ui";

// App-wide text that uses Plus Jakarta Sans. Custom fonts need one family per weight (Android ignores
// fontWeight with custom fonts), so fontWeight is translated into the matching font file here.
// React 19 passes `ref` as a normal prop, so it flows through ...props.
const FAMILY: Record<string, string> = {
  "100": fonts.regular, "200": fonts.regular, "300": fonts.regular, "400": fonts.regular, normal: fonts.regular,
  "500": fonts.medium, "600": fonts.semibold, "700": fonts.bold, bold: fonts.bold, "800": fonts.extrabold, "900": fonts.extrabold,
};

const BIG = 0.9;

function withFont(style: unknown, base: TextStyle): TextStyle {
  const flat = (StyleSheet.flatten(style as TextStyle) ?? {}) as TextStyle;
  // "Large text" (Profile → Appearance) scales every size in the app from this one place.
  // Sizes follow the Material guide: captions 12-14, body 14, list rows and inputs 16, titles 20-22. Only large headings are
  // drawn smaller than they were designed (BIG); small and medium text keeps its size (15 becomes the 14 body default).
  const raw = flat.fontSize ?? base.fontSize ?? 16;
  const px = raw >= 18 ? Math.round(raw * BIG * 2) / 2 : raw === 15 ? 14 : Math.max(12, raw);
  const k = textScale();
  const sized = { fontSize: Math.round(px * k * 2) / 2, ...(flat.lineHeight ? { lineHeight: Math.round(flat.lineHeight * (px / raw) * k) } : {}) };
  if (flat.fontFamily) return { ...base, ...flat, ...sized };
  const { fontWeight, ...rest } = flat;
  return { ...base, ...rest, ...sized, fontFamily: FAMILY[String(fontWeight ?? "400")] ?? fonts.regular };
}

export function Text({ style, ...props }: ComponentProps<typeof RNText>) {
  return <RNText maxFontSizeMultiplier={1.25} {...props} style={withFont(style, { color: colors.text, fontSize: 16 })} />;
}

export function TextInput({ style, ...props }: ComponentProps<typeof RNTextInput>) {
  return <RNTextInput placeholderTextColor={colors.faint} maxFontSizeMultiplier={1.25} {...props} style={withFont(style, { color: colors.text, fontSize: 16 })} />;
}
