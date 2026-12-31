import { LinearGradient } from "expo-linear-gradient";
import { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Ellipse, LinearGradient as SvgGradient, Path, RadialGradient, Stop } from "react-native-svg";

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

// A low bed of small stones, dark above and hot below, as [centre, base, half width, height].
const stones = [[24, 88, 12, 10], [76, 88, 12, 10], [42, 89, 12, 11], [60, 89, 12, 11]] as const;
const stone = ([x, y, w, h]: (typeof stones)[number]) =>
  `M${x - w} ${y} L${x - w * 0.68} ${y - h * 0.8} L${x - w * 0.1} ${y - h} L${x + w * 0.66} ${y - h * 0.78} L${x + w} ${y} L${x + w * 0.76} ${y + h * 0.42} L${x - w * 0.76} ${y + h * 0.42} Z`;
const heat = ["#6f6a74", "#4d3f45", "#8a3a1c", "#f5700f"] as const;
const TONGUE = "M0 0 C-6 0 -7.5 -5 -4.6 -9 C-3 -11.4 -2.6 -14 -1 -20 C1.4 -16 2 -13.4 2.6 -11 C3.6 -12 3.8 -13 3.9 -14.4 C7.6 -9 7 0 0 0 Z";
const sparks = [[36, 60, 1.7], [64, 56, 2], [58, 42, 1.4]] as const;

/** The embers: the fire of a day that asks for nothing, almost out, with a thread of smoke. */
export function EmberMark({ size }: { size: number }) {
  const own = useOwnName();
  return (
    <View pointerEvents="none" accessible={false} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <SvgGradient id={`${own}f`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#ffc64a" />
            <Stop offset="0.5" stopColor={flame[1]} />
            <Stop offset="1" stopColor={flame[2]} />
          </SvgGradient>
          <SvgGradient id={`${own}c`} x1="0" y1="0" x2="0" y2="1">
            {heat.map((color, i) => <Stop key={color} offset={i / (heat.length - 1)} stopColor={color} />)}
          </SvgGradient>
          <SvgGradient id={`${own}s`} gradientUnits="userSpaceOnUse" x1="0" y1="8" x2="0" y2="58">
            <Stop offset="0" stopColor="#97a0b3" stopOpacity={0} />
            <Stop offset="0.5" stopColor="#97a0b3" stopOpacity={0.9} />
            <Stop offset="1" stopColor="#97a0b3" stopOpacity={0.25} />
          </SvgGradient>
          <RadialGradient id={`${own}g`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={flame[1]} stopOpacity={0.8} />
            <Stop offset="1" stopColor={flame[1]} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={50} cy={82} rx={46} ry={18} fill={`url(#${own}g)`} />
        <Path d="M50 66 C41 56 60 47 50 37 C43 29 53 21 50 12" fill="none" stroke={`url(#${own}s)`} strokeWidth={3.4} strokeLinecap="round" opacity={0.75} />
        <Path d={TONGUE} transform="translate(39 82) scale(0.45)" fill={`url(#${own}f)`} />
        <Path d={TONGUE} transform="translate(61 82) scale(-0.5 0.5)" fill={`url(#${own}f)`} />
        {stones.map((s) => <Path key={s[0]} d={stone(s)} fill={`url(#${own}c)`} stroke="#ff9a22" strokeWidth={1.5} strokeLinejoin="round" />)}
        {sparks.map(([x, y, r]) => <Circle key={x} cx={x} cy={y} r={r} fill={flame[1]} />)}
      </Svg>
    </View>
  );
}

/** A name of its own for each drawing: in the browser every open screen shares one document. */
function useOwnName() {
  return `flame${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
}
