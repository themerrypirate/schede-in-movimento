import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Hex mirror of the RGB channels in global.css — change a token in both places.
export const palette = {
  light: {
    background: "#eef0f4",
    foreground: "#15171a",
    card: "#ffffff",
    cardForeground: "#15171a",
    primary: "#ad4500",
    primaryForeground: "#ffffff",
    secondary: "#e8e9eb",
    secondaryForeground: "#15171a",
    muted: "#e8e9eb",
    mutedForeground: "#4e5359",
    destructive: "#c81e1e",
    destructiveForeground: "#ffffff",
    border: "#e0e1e4",
    input: "#e8e9eb",
  },
  dark: {
    background: "#14171c",
    foreground: "#f2f1ec",
    card: "#2d323a",
    cardForeground: "#f2f1ec",
    primary: "#ff9416",
    primaryForeground: "#17130a",
    secondary: "#414750",
    secondaryForeground: "#f2f1ec",
    muted: "#414750",
    mutedForeground: "#bcc1c7",
    destructive: "#ff6961",
    destructiveForeground: "#17130a",
    border: "#5a626d",
    input: "#414750",
  },
} as const;

// The flame of the icon, top to bottom: the fill of everything that is lit (components/app/Flame.tsx), in light and dark alike.
// `primary` is its colour for text and thin lines, darker in light so it can be read; `onFlame` is what is written on the fill.
export const flame = ["#ffb52e", "#ff9416", "#fb6a0c"] as const;
export const onFlame = "#17130a";

// The soft glows behind the glass (components/app/Backdrop.tsx): amber, blue, violet, and a warm one at the foot.
export const glow = {
  light: { a: { color: "#ffc648", opacity: 0.46 }, b: { color: "#8db8ff", opacity: 0.46 }, c: { color: "#d59bf0", opacity: 0.36 }, d: { color: "#ffb08a", opacity: 0.3 } },
  dark: { a: { color: "#d08a10", opacity: 0.42 }, b: { color: "#2f62c4", opacity: 0.5 }, c: { color: "#7d3fb0", opacity: 0.42 }, d: { color: "#a8492e", opacity: 0.32 } },
} as const;

// The figure of the muscle map (components/app/BodyMap.tsx): a glass body, resting muscles a shade off it, worked ones in the flame's orange.
export const figure = {
  light: { body: "rgba(255,255,255,0.9)", bodyLow: "rgba(255,255,255,0.55)", edge: "rgba(21,23,26,0.22)", rest: "rgba(21,23,26,0.10)", detail: "rgba(21,23,26,0.05)", hi: "#f07a10", lo: "#ad4500" },
  dark: { body: "rgba(255,255,255,0.16)", bodyLow: "rgba(255,255,255,0.07)", edge: "rgba(255,255,255,0.4)", rest: "rgba(255,255,255,0.14)", detail: "rgba(255,255,255,0.07)", hi: "#ffb52e", lo: "#fb6a0c" },
} as const;

// The heat scale of the muscle map: little work is yellow, more is orange, the most is red.
export const heatStops = ["#ffd23f", "#ff8c1a", "#e3262e"] as const;

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Blends two "#rrggbb" colours; `t` 0 gives the first, 1 the second. */
export function mix(a: string, b: string, t: number): string {
  const [x, y] = [channels(a), channels(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}
/** The colour of a muscle that got `t` (0 to 1) of the most worked one's sets. */
export function heat(t: number): string {
  const at = Math.min(1, Math.max(0, t)) * (heatStops.length - 1);
  const i = Math.min(heatStops.length - 2, Math.floor(at));
  return mix(heatStops[i], heatStops[i + 1], at - i);
}

/** The lighter top of a worked muscle, so it reads as rounded rather than flat. */
export const heatTop = (color: string) => mix(color, "#ffffff", 0.3);

// Display face: the heavy condensed figures cast into a weight plate.
// In a browser that blocks web fonts, the heavy condensed face of the device takes over ("Forge Local" in global.css),
// then its plain one: without a list the browser falls back to a serif.
const locals = Platform.OS === "web" ? ', "Forge Local", AvenirNextCondensed-Bold, "Avenir Next Condensed", "Roboto Condensed", system-ui, sans-serif' : "";
export const display = { bold: `BarlowCondensed_700Bold${locals}`, semi: `BarlowCondensed_600SemiBold${locals}` };

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
export function useAppColorScheme(): ColorScheme {
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

export function useThemeColors(): ThemeColors {
  return palette[useAppColorScheme()];
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

function navigationTheme(scheme: ColorScheme, base: Theme): Theme {
  const colors = palette[scheme];
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light", DefaultTheme),
  dark: navigationTheme("dark", DarkTheme),
};
