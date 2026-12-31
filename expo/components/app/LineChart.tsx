import { useId, useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from "react-native-svg";

import { Text } from "@/components/ui/Text";
import { useThemeColors } from "@/lib/theme";

export interface Point { x: number; y: number }

/** A plain trend line: where it started, where it is now. Drawn with shapes, so it is the same in the browser. */
export function LineChart({ data, height = 140, format, label, zero }: { data: Point[]; /** Starts from zero, for amounts: a small week must not look like an empty one. */ zero?: boolean; height?: number; format: (y: number) => string; label: string }) {
  const c = useThemeColors();
  const [w, setW] = useState(0);
  const fill = `area${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const pad = 10;
  const ys = data.map((p) => p.y);
  const min = zero ? 0 : Math.min(...ys);
  const max = Math.max(...ys);
  const span = max - min || 1;
  const x0 = data[0]?.x ?? 0;
  const xs = (data[data.length - 1]?.x ?? 1) - x0 || 1;
  const px = (p: Point) => pad + ((p.x - x0) / xs) * (w - pad * 2);
  const py = (p: Point) => pad + (1 - (p.y - min) / span) * (height - pad * 2);
  const line = data.map((p, i) => `${i ? "L" : "M"}${px(p).toFixed(1)} ${py(p).toFixed(1)}`).join(" ");
  const last = data[data.length - 1];
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${data.length ? `${format(data[0].y)} → ${format(last.y)}` : ""}`}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
    >
      {data.length > 1 ? <Text variant="caption">max {format(max)}</Text> : null}
      <View style={{ height }}>
      {w > 0 && data.length > 1 ? (
        <Svg width={w} height={height}>
          <Defs>
            <LinearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.primary} stopOpacity={0.32} />
              <Stop offset="1" stopColor={c.primary} stopOpacity={0.02} />
            </LinearGradient>
          </Defs>
          <Line x1={pad} x2={w - pad} y1={height - pad} y2={height - pad} stroke={c.border} strokeWidth={1} />
          <Path d={`${line} L${px(last).toFixed(1)} ${height - pad} L${px(data[0]).toFixed(1)} ${height - pad} Z`} fill={`url(#${fill})`} />
          <Path d={line} stroke={c.primary} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {data.map((p, i) => (
            <Circle key={i} cx={px(p)} cy={py(p)} r={i === data.length - 1 ? 5 : 2.5} fill={c.primary} />
          ))}
        </Svg>
      ) : null}
      </View>
    </View>
  );
}
