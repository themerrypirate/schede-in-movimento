import { View } from "react-native";
import Svg, { Ellipse, G, Rect } from "react-native-svg";

import { Text } from "@/components/ui/Text";
import { useThemeColors } from "@/lib/theme";
import type { MuscleId } from "@/lib/types";

type Shape = ["e", cx: number, cy: number, rx: number, ry: number] | ["r", x: number, y: number, w: number, h: number, r: number];

// A schematic figure 120 wide; shapes left of centre are mirrored to the right.
const pair = (cx: number, cy: number, rx: number, ry: number): Shape[] => [["e", cx, cy, rx, ry], ["e", 120 - cx, cy, rx, ry]];

const FRONT: Partial<Record<MuscleId, Shape[]>> = {
  shoulders: pair(34, 49, 10, 8),
  chest: [["r", 40, 44, 19, 21, 7], ["r", 61, 44, 19, 21, 7]],
  biceps: pair(27, 72, 6.5, 13),
  forearms: pair(21, 102, 5.5, 15),
  abs: [["r", 47, 68, 26, 36, 8]],
  quads: pair(49, 147, 10.5, 27),
  calves: pair(48, 207, 7, 22),
};
const BACK: Partial<Record<MuscleId, Shape[]>> = {
  shoulders: pair(34, 49, 10, 8),
  back: [["r", 45, 39, 30, 14, 6], ["r", 40, 55, 40, 31, 9], ["r", 48, 88, 24, 15, 6]],
  triceps: pair(27, 72, 6.5, 13),
  forearms: pair(21, 102, 5.5, 15),
  glutes: pair(50, 117, 10, 11),
  hamstrings: pair(49, 156, 10.5, 23),
  calves: pair(48, 208, 8, 22),
};
const NEUTRAL: Shape[] = [
  ["e", 60, 18, 11, 13],
  ["r", 54, 29, 12, 10, 3],
  ["r", 40, 42, 40, 66, 10],
  ["r", 41, 100, 38, 20, 8],
  ...pair(18, 123, 5, 6),
  ...pair(49, 178, 7, 7),
  ...pair(47, 236, 8, 4.5),
];

function Draw({ s, fill, stroke, onPress, label }: { s: Shape; fill: string; stroke?: string; onPress?: () => void; label?: string }) {
  const common = { fill, stroke, strokeWidth: stroke ? 1.5 : 0, onPress, accessibilityLabel: label };
  return s[0] === "e" ? <Ellipse cx={s[1]} cy={s[2]} rx={s[3]} ry={s[4]} {...common} /> : <Rect x={s[1]} y={s[2]} width={s[3]} height={s[4]} rx={s[5]} {...common} />;
}

function Side({
  shapes,
  load,
  max,
  selected,
  onSelect,
  names,
}: {
  shapes: Partial<Record<MuscleId, Shape[]>>;
  load: Record<MuscleId, number>;
  max: number;
  selected: MuscleId | null;
  onSelect: (m: MuscleId) => void;
  names: (m: MuscleId) => string;
}) {
  const c = useThemeColors();
  return (
    <Svg viewBox="0 0 120 246" style={{ flex: 1, aspectRatio: 120 / 246 }}>
      {NEUTRAL.map((s, i) => (
        <Draw key={i} s={s} fill={c.secondary} />
      ))}
      {(Object.keys(shapes) as MuscleId[]).map((m) => {
        const t = max > 0 ? Math.min(1, load[m] / max) : 0;
        return (
          <G key={m} opacity={load[m] > 0 ? 0.3 + 0.7 * t : 1}>
            {shapes[m]!.map((s, i) => (
              <Draw
                key={i}
                s={s}
                fill={load[m] > 0 ? c.primary : c.border}
                stroke={selected === m ? c.foreground : undefined}
                onPress={() => onSelect(m)}
                label={names(m)}
              />
            ))}
          </G>
        );
      })}
    </Svg>
  );
}

/** Front and back of the body; each muscle glows with the sets it got. Tap one to filter. */
export function BodyMap(props: {
  load: Record<MuscleId, number>;
  selected: MuscleId | null;
  onSelect: (m: MuscleId) => void;
  names: (m: MuscleId) => string;
  frontLabel: string;
  backLabel: string;
  /** Narrower, for choosing a muscle above a list. */
  compact?: boolean;
  /** Inside a box that already has its own padding. */
  flush?: boolean;
}) {
  const max = Math.max(...Object.values(props.load), 1);
  return (
    <View className={props.flush ? "flex-row gap-inset" : "flex-row gap-inset px-margin"} style={props.compact ? { width: "100%", maxWidth: 300, alignSelf: "center" } : undefined}>
      <View className="flex-1 items-center gap-stack">
        <Side shapes={FRONT} max={max} {...props} />
        <Text variant="caption">{props.frontLabel}</Text>
      </View>
      <View className="flex-1 items-center gap-stack">
        <Side shapes={BACK} max={max} {...props} />
        <Text variant="caption">{props.backLabel}</Text>
      </View>
    </View>
  );
}
