import type { ReactNode } from "react";
import { Platform, StyleSheet, View, type ViewStyle } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";

import { glow, useAppColorScheme } from "@/lib/theme";

// Four wide glows that run into each other, as fractions of the screen: glass only reads as glass with something behind it.
const spots = [
  { key: "a", cx: 0.05, cy: 0.02, rx: 1.0, ry: 0.55 },
  { key: "b", cx: 1.0, cy: 0.38, rx: 1.0, ry: 0.55 },
  { key: "c", cx: 0.0, cy: 0.78, rx: 1.0, ry: 0.5 },
  { key: "d", cx: 0.95, cy: 1.02, rx: 0.95, ry: 0.45 },
] as const;
// A bell curve, so no glow shows where it ends.
const fade = [[0, 1], [0.2, 0.88], [0.4, 0.6], [0.6, 0.3], [0.8, 0.09], [1, 0]] as const;

// In the browser the backdrop is pinned to the window, so it also shows through the see-through header of a pushed screen.
const fill: ViewStyle = Platform.OS === "web" ? ({ position: "fixed", top: 0, right: 0, bottom: 0, left: 0 } as object) : StyleSheet.absoluteFill;

const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;

/** The ground every screen sits on: the background colour with its soft glows, fixed while the content scrolls. */
export function Backdrop() {
  const scheme = useAppColorScheme();
  const g = glow[scheme];
  return (
    <View pointerEvents="none" style={fill} className="bg-background">
      <Svg width="100%" height="100%">
        <Defs>
          {spots.map((s) => (
            <RadialGradient key={s.key} id={`glow-${scheme}-${s.key}`} cx="50%" cy="50%" r="50%">
              {fade.map(([at, k]) => (
                <Stop key={at} offset={at} stopColor={g[s.key].color} stopOpacity={g[s.key].opacity * k} />
              ))}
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
