import { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { Text } from "@/components/ui/Text";
import { figure, heat, heatStops, heatTop, useAppColorScheme, useThemeColors } from "@/lib/theme";
import type { MuscleId } from "@/lib/types";

import { BACK, BACK_DETAIL, BODY, FIGURE_BOX, FRONT, FRONT_DETAIL, HEAD } from "./figure";

function Side({
  side,
  load,
  max,
  selected,
  onSelect,
  names,
  heat: scale,
}: {
  side: "front" | "back";
  heat?: readonly [string, string];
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
  // Each drawing keeps its own gradient names: in the browser a name also used by a hidden screen paints nothing.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const skin = `skin${uid}`;
  const lit = `lit${uid}`;
  return (
    // The box gives the size: left to size itself, on Android the drawing grew far past the screen and closed the app.
    <View style={{ width: "100%", aspectRatio: FIGURE_BOX.width / FIGURE_BOX.height }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${FIGURE_BOX.width} ${FIGURE_BOX.height}`} style={StyleSheet.absoluteFill}>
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
          // On the heat scale the colour says how much, so it stays solid; otherwise the orange fades in with the load.
          const hot = worked && scale ? heat(t) : null;
          const own = `${lit}-${m}`;
          return (
            <G key={m}>
              {hot ? (
                <Defs>
                  <LinearGradient id={own} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={heatTop(hot)} />
                    <Stop offset="1" stopColor={hot} />
                  </LinearGradient>
                </Defs>
              ) : null}
              {shapes[m]!.map((d, i) => (
                <Path
                  key={i}
                  d={d}
                  fill={hot ? `url(#${own})` : worked ? `url(#${lit})` : f.rest}
                  fillOpacity={worked && !hot ? 0.3 + 0.7 * t : 1}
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
    </View>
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
  /** Colour the worked muscles on the heat scale and show its legend, with these words for its two ends. */
  heat?: readonly [low: string, high: string];
}) {
  const scale = `heat${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const max = Math.max(...Object.values(props.load), 1);
  const figures = (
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
  if (!props.heat) return figures;
  return (
    <View className="gap-item">
      {figures}
      <View className={props.flush ? "flex-row items-center justify-center gap-stack" : "flex-row items-center justify-center gap-stack px-margin"}>
        <Text variant="caption">{props.heat[0]}</Text>
        <Svg width={120} height={8}>
          <Defs>
            <LinearGradient id={scale} x1="0" y1="0" x2="1" y2="0">
              {heatStops.map((color, i) => (
                <Stop key={color} offset={i / (heatStops.length - 1)} stopColor={color} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect width={120} height={8} rx={4} fill={`url(#${scale})`} />
        </Svg>
        <Text variant="caption">{props.heat[1]}</Text>
      </View>
    </View>
  );
}
