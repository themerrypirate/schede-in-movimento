import { View } from "react-native";
import Svg, { Defs, G, LinearGradient, Path, Stop } from "react-native-svg";

import { Text } from "@/components/ui/Text";
import { figure, useAppColorScheme, useThemeColors } from "@/lib/theme";
import type { MuscleId } from "@/lib/types";

import { BACK, BACK_DETAIL, BODY, FIGURE_BOX, FRONT, FRONT_DETAIL, HEAD } from "./figure";

function Side({
  side,
  load,
  max,
  selected,
  onSelect,
  names,
}: {
  side: "front" | "back";
  load: Record<MuscleId, number>;
  max: number;
  selected: MuscleId | null;
  onSelect: (m: MuscleId) => void;
  names: (m: MuscleId) => string;
}) {
  const c = useThemeColors();
  const scheme = useAppColorScheme();
  const f = figure[scheme];
  const shapes = side === "front" ? FRONT : BACK;
  const detail = side === "front" ? FRONT_DETAIL : BACK_DETAIL;
  // Each drawing keeps its own gradient names: two on one page must not share them.
  const skin = `figure-skin-${scheme}-${side}`;
  const lit = `figure-lit-${scheme}-${side}`;
  return (
    <Svg viewBox={`0 0 ${FIGURE_BOX.width} ${FIGURE_BOX.height}`} style={{ flex: 1, aspectRatio: FIGURE_BOX.width / FIGURE_BOX.height }}>
      <Defs>
        <LinearGradient id={skin} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={f.body} />
          <Stop offset="1" stopColor={f.bodyLow} />
        </LinearGradient>
        <LinearGradient id={lit} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={f.hi} />
          <Stop offset="1" stopColor={f.lo} />
        </LinearGradient>
      </Defs>
      <Path d={BODY} fill={`url(#${skin})`} stroke={f.edge} strokeWidth={1.2} />
      <Path d={HEAD} fill={f.body} stroke={f.edge} strokeWidth={1.2} />
      {detail.map((d, i) => (
        <Path key={i} d={d} fill={f.detail} />
      ))}
      {(Object.keys(shapes) as MuscleId[]).map((m) => {
        const worked = load[m] > 0;
        const t = max > 0 ? Math.min(1, load[m] / max) : 0;
        return (
          <G key={m}>
            {shapes[m]!.map((d, i) => (
              <Path
                key={i}
                d={d}
                fill={worked ? `url(#${lit})` : f.rest}
                fillOpacity={worked ? 0.3 + 0.7 * t : 1}
                stroke={selected === m ? c.foreground : undefined}
                strokeWidth={selected === m ? 1.8 : 0}
                onPress={() => onSelect(m)}
                accessibilityLabel={names(m)}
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
        <Side side="front" max={max} {...props} />
        <Text variant="caption">{props.frontLabel}</Text>
      </View>
      <View className="flex-1 items-center gap-stack">
        <Side side="back" max={max} {...props} />
        <Text variant="caption">{props.backLabel}</Text>
      </View>
    </View>
  );
}
