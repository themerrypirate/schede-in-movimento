import { useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Polygon, Text as SvgText } from "react-native-svg";

import { flame, useAppColorScheme, useThemeColors } from "@/lib/theme";

export interface RadarAxis { label: string; value: number; text: string }


/** One spoke per body section; the shape reaches further where more was trained. The widest spoke is the largest value. */
export function RadarChart({ axes, label }: { axes: RadarAxis[]; label: string }) {
  const c = useThemeColors();
  const hot = useAppColorScheme() === "dark" ? flame[1] : flame[2];
  const [w, setW] = useState(0);
  const n = axes.length;
  const cx = w / 2;
  // The side labels take 60 pt each; the box is only as tall as the shape and its labels need.
  const R = Math.max(40, Math.min((w / 2 - 74) / Math.cos(Math.PI / 6), 100));
  const height = R * 2 + 108;
  const cy = height / 2;
  const max = Math.max(...axes.map((a) => a.value), 0.0001);
  const dir = (i: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return { x: Math.cos(a), y: Math.sin(a) };
  };
  const at = (i: number, r: number) => `${(cx + dir(i).x * r).toFixed(1)},${(cy + dir(i).y * r).toFixed(1)}`;
  const ring = (f: number) => axes.map((_, i) => at(i, R * f)).join(" ");
  // A section with no sets still gets a small corner, so the shape never collapses to a line.
  const reach = (v: number) => R * Math.max(0.06, v / max);

  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${axes.map((a) => `${a.label} ${a.text}`).join(", ")}`}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{ height }}
    >
      {w > 0 ? (
        <Svg width={w} height={height}>
          {[1 / 3, 2 / 3, 1].map((f) => (
            <Polygon key={f} points={ring(f)} fill="none" stroke={c.border} strokeWidth={1} />
          ))}
          {axes.map((_, i) => (
            <Line key={i} x1={cx} y1={cy} x2={cx + dir(i).x * R} y2={cy + dir(i).y * R} stroke={c.border} strokeWidth={1} />
          ))}
          <Polygon points={axes.map((a, i) => at(i, reach(a.value))).join(" ")} fill={flame[1]} fillOpacity={0.38} stroke={hot} strokeWidth={2.5} strokeLinejoin="round" />
          {axes.map((a, i) => (
            <Circle key={i} cx={cx + dir(i).x * reach(a.value)} cy={cy + dir(i).y * reach(a.value)} r={3.5} fill={hot} />
          ))}
          {axes.map((a, i) => {
            const d = dir(i);
            const x = cx + d.x * (R + 12);
            const anchor = Math.abs(d.x) < 0.3 ? "middle" : d.x > 0 ? "start" : "end";
            // Two lines per corner, kept clear of the shape: above it at the top, below at the bottom.
            const y = cy + d.y * (R + 12) + (d.y < -0.9 ? -22 : d.y > 0.9 ? 16 : -2);
            return (
              <SvgText key={i} x={x} y={y} textAnchor={anchor} fontSize={13} fill={c.mutedForeground}>
                {a.label}
              </SvgText>
            );
          })}
          {axes.map((a, i) => {
            const d = dir(i);
            const x = cx + d.x * (R + 12);
            const anchor = Math.abs(d.x) < 0.3 ? "middle" : d.x > 0 ? "start" : "end";
            const y = cy + d.y * (R + 12) + (d.y < -0.9 ? -22 : d.y > 0.9 ? 16 : -2) + 17;
            return (
              <SvgText key={i} x={x} y={y} textAnchor={anchor} fontSize={16} fontWeight="700" fill={c.foreground}>
                {a.text}
              </SvgText>
            );
          })}
        </Svg>
      ) : null}
    </View>
  );
}
