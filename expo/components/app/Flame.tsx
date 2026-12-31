import { LinearGradient } from "expo-linear-gradient";
import { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient as SvgGradient, Path, RadialGradient, Stop } from "react-native-svg";

import { flame } from "@/lib/theme";

/** Fills its box with the colours of the flame: put it first inside a view that clips (`overflow-hidden`) or pass the corner radius. */
export function FlameFill({ radius = 0 }: { radius?: number }) {
  return <LinearGradient pointerEvents="none" colors={flame} style={[StyleSheet.absoluteFill, { borderRadius: radius }]} />;
}

/** The ground of the main button: the flame, its two ends cut on a slant like the arms of the F in the icon. */
export function SlantFill({ quiet }: { quiet?: boolean }) {
  return (
    <View
      pointerEvents="none"
      className={quiet ? undefined : "flame-glow"}
      style={{ position: "absolute", top: 0, bottom: 0, left: 7, right: 7, borderRadius: 12, overflow: "hidden", transform: [{ skewX: "-14deg" }], ...(quiet ? { borderWidth: 1.5, borderColor: flame[1], backgroundColor: "rgba(255,148,22,0.16)" } : null) }}
    >
      {quiet ? null : <FlameFill />}
    </View>
  );
}

const SHAPE =
  "M645 106 C672 126 694 146 712 168 C744 210 759 252 758 298 C757 362 712 420 660 478 C716 452 764 440 790 406 C816 374 814 330 805 287 C852 330 880 386 879 446 C878 506 850 556 808 597 C826 558 816 526 770 523 C690 520 610 562 555 619 C556 556 590 494 618 432 C520 432 402 498 383 601 C362 566 353 534 354 500 C358 414 436 352 524 304 C592 266 648 238 660 176 C665 150 658 126 645 106 Z";

// A flame at its brightest, for a workout done.
const blaze = ["#fff3b0", "#ffc02e", "#ff7a10"] as const;

/** The flame of the icon; `full` is the same one blazing, with its light and its sparks around it. */
export function FlameMark({ size, full }: { size: number; full?: boolean }) {
  const own = useOwnName();
  const colors = full ? blaze : flame;
  return (
    <View pointerEvents="none" accessible={false} className={full ? "flame-blaze" : "flame-mark"} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={full ? "235 -40 765 765" : "335 90 565 545"}>
        <Defs>
          <SvgGradient id={own} x1="0" y1="0" x2="0" y2="1">
            {colors.map((color, i) => <Stop key={color} offset={i / (colors.length - 1)} stopColor={color} />)}
          </SvgGradient>
          <RadialGradient id={`${own}h`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={flame[1]} stopOpacity={0.75} />
            <Stop offset="0.5" stopColor={flame[1]} stopOpacity={0.28} />
            <Stop offset="1" stopColor={flame[1]} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {full ? <Ellipse cx={617} cy={400} rx={380} ry={325} fill={`url(#${own}h)`} /> : null}
        <Path d={SHAPE} fill={`url(#${own})`} stroke={full ? flame[2] : "none"} strokeWidth={full ? 10 : 0} strokeLinejoin="round" />
        {full ? flares.map(([x, y, r]) => <Circle key={x} cx={x} cy={y} r={r} fill={flame[1]} />) : null}
      </Svg>
    </View>
  );
}
const flares = [[500, 170, 20], [800, 150, 24], [890, 250, 15], [410, 270, 14], [745, 40, 14]] as const;

// A small heap of coals, back to front; each is a rough stone with its hot cracks.
const coals = [
  { d: "M31 57 L39 45 L55 42 L68 49 L71 62 L60 71 L40 71 Z", crack: "M39 45 L48 55 L68 49 M48 55 L50 71" },
  { d: "M8 77 L13 63 L28 57 L43 64 L46 79 L36 90 L16 90 Z", crack: "M13 63 L27 73 L43 64 M27 73 L25 90" },
  { d: "M56 78 L62 64 L77 58 L90 66 L93 80 L84 90 L64 90 Z", crack: "M62 64 L75 75 L90 66 M75 75 L77 90" },
  { d: "M35 82 L43 70 L57 68 L67 77 L65 90 L38 90 Z", crack: "M43 70 L51 80 L67 77 M51 80 L49 90" },
] as const;
const sparks = [[34, 30, 2.6], [52, 16, 2], [64, 32, 3], [47, 33, 1.6]] as const;

/** The embers: the fire of a day that asks for nothing, still warm. */
export function EmberMark({ size }: { size: number }) {
  const own = useOwnName();
  return (
    <View pointerEvents="none" accessible={false} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <SvgGradient id={`${own}c`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#4a3a38" />
            <Stop offset="0.45" stopColor="#6b2f1c" />
            <Stop offset="1" stopColor="#f0650f" />
          </SvgGradient>
          <RadialGradient id={`${own}g`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={flame[1]} stopOpacity={0.6} />
            <Stop offset="1" stopColor={flame[1]} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={50} cy={74} rx={50} ry={26} fill={`url(#${own}g)`} />
        {coals.map((k) => (
          <G key={k.d} strokeLinejoin="round" strokeLinecap="round" fill="none">
            <Path d={k.d} fill={`url(#${own}c)`} stroke={flame[2]} strokeWidth={2.2} />
            <Path d={k.crack} stroke={flame[0]} strokeWidth={2} />
          </G>
        ))}
        {sparks.map(([x, y, r]) => <Circle key={x} cx={x} cy={y} r={r} fill={flame[1]} />)}
      </Svg>
    </View>
  );
}

/** A name of its own for each drawing: in the browser every open screen shares one document. */
function useOwnName() {
  return `flame${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
}
