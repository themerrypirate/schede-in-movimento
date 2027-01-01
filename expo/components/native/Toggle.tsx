import { createElement } from "react";
import { Text, View, type ViewStyle } from "react-native";

import { FlameFill } from "@/components/app/Flame";
import { useAppColorScheme, useThemeColors } from "@/lib/theme";

import type { ToggleProps } from "./types";

const W = 52;
const H = 32;
const GAP = 3;
const slide = { transitionProperty: "transform, background-color", transitionDuration: "180ms" } as object as ViewStyle;

/** Web (phones have their own files): a drawn switch over a real checkbox, which keeps the keyboard and screen readers working. */
export function Toggle({ label, detail, value, onChange, disabled, tint }: ToggleProps) {
  const c = useThemeColors();
  const dark = useAppColorScheme() === "dark";
  const off = dark ? "rgba(255,255,255,0.16)" : "rgba(40,45,80,0.16)";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44, opacity: disabled ? 0.4 : 1 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, lineHeight: 22, fontWeight: "500", color: c.foreground }}>{label}</Text>
        {detail ? <Text style={{ fontSize: 14, lineHeight: 20, color: c.mutedForeground }}>{detail}</Text> : null}
      </View>
      <View className="switch" style={[{ width: W, height: H, borderRadius: H / 2, padding: GAP, backgroundColor: value ? (tint ?? c.primary) : off }, slide]}>
        {value && !tint ? <FlameFill radius={H / 2} /> : null}
        <View className="switch-thumb" style={[{ width: H - GAP * 2, height: H - GAP * 2, borderRadius: H / 2, backgroundColor: "#ffffff", transform: [{ translateX: value ? W - H : 0 }] }, slide]} />
        {createElement("input", {
          type: "checkbox",
          role: "switch",
          "aria-label": label,
          checked: value,
          disabled,
          onChange: (e: { target: { checked: boolean } }) => onChange(e.target.checked),
          // Taller than what is drawn: a 44 px target.
          style: { position: "absolute", left: 0, top: -6, width: W, height: 44, margin: 0, opacity: 0, cursor: "pointer" },
        })}
      </View>
    </View>
  );
}
