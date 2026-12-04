import { View } from "react-native";

/** A progress ring drawn with plain views (no extra native library), so it works in the app that is already installed. */
export function Ring({ size, width, pct, color, track, children }: { size: number; width: number; pct: number; color: string; track: string; children?: React.ReactNode }) {
  const deg = Math.min(1, Math.max(0, pct)) * 360;
  const first = Math.min(deg, 180), second = Math.max(0, deg - 180);
  const half = { position: "absolute" as const, top: 0, width: size / 2, height: size, overflow: "hidden" as const };
  const circle = { position: "absolute" as const, top: 0, width: size, height: size, borderRadius: size / 2, borderWidth: width, borderColor: "transparent" };
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View style={{ ...circle, left: 0, borderColor: track }} />
      {first > 0 && <View style={{ ...half, left: size / 2 }}>
        <View style={{ ...circle, left: -size / 2, borderTopColor: color, borderRightColor: color, transform: [{ rotate: `${-135 + first}deg` }] }} />
      </View>}
      {second > 0 && <View style={{ ...half, left: 0 }}>
        <View style={{ ...circle, left: 0, borderBottomColor: color, borderLeftColor: color, transform: [{ rotate: `${-135 + second}deg` }] }} />
      </View>}
      {children}
    </View>
  );
}
