import type { ReactNode } from "react";
import { Platform, StyleSheet, View, type ViewStyle } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";

import { glow, useAppColorScheme } from "@/lib/theme";

// Three soft glows on the ground, as fractions of the screen: glass only reads as glass with something behind it.
const spots = [
  { key: "a", cx: 0.15, cy: 0.08, rx: 0.6, ry: 0.4 },
  { key: "b", cx: 0.95, cy: 0.45, rx: 0.55, ry: 0.4 },
  { key: "c", cx: 0.2, cy: 0.95, rx: 0.6, ry: 0.4 },
] as const;

// In the browser the backdrop is pinned to the window, so it also shows through the see-through header of a pushed screen.
const fill: ViewStyle = Platform.OS === "web" ? ({ position: "fixed", top: 0, right: 0, bottom: 0, left: 0 } as object) : StyleSheet.absoluteFill;

const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;

/** The ground every screen sits on: the background colour with three soft glows, fixed while the content scrolls. */
export function Backdrop() {
  const scheme = useAppColorScheme();
  const g = glow[scheme];
  return (
    <View pointerEvents="none" style={fill} className="bg-background">
      <Svg width="100%" height="100%">
        <Defs>
          {spots.map((s) => (
            <RadialGradient key={s.key} id={`glow-${scheme}-${s.key}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={g[s.key].color} stopOpacity={g[s.key].opacity} />
              <Stop offset="0.7" stopColor={g[s.key].color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {spots.map((s) => (
          <Rect key={s.key} x={pct(s.cx - s.rx)} y={pct(s.cy - s.ry)} width={pct(s.rx * 2)} height={pct(s.ry * 2)} fill={`url(#glow-${scheme}-${s.key})`} />
        ))}
      </Svg>
    </View>
  );
}

/** Wraps one screen so its own backdrop sits behind it; screens then stay opaque while they slide over each other. */
export function Ground({ children }: { children: ReactNode }) {
  return (
    <View style={{ flex: 1 }}>
      <Backdrop />
      {children}
    </View>
  );
}
