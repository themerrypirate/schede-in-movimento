import { useFocusEffect } from "expo-router";
import { memo, useCallback, useId, useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";

import { useReduceMotion } from "@/lib/motion";

const TURN = 2 * Math.PI;
const BOX = "0 0 350 220";
const night = "#0d0c16";
/** The fire repeats itself after this long, and is redrawn this often: a fire needs no more, and the phone stays cool. */
const LOOP = 4000;
const FRAME = 1000 / 30;

type Stops = readonly (readonly [offset: number, color: string, opacity?: number])[];
const fade = (color: string, o: number): Stops => [[0, color, o], [0.25, color, o * 0.72], [0.5, color, o * 0.34], [0.75, color, o * 0.09], [1, color, 0]];
const stops = (list: Stops) => list.map(([offset, color, opacity = 1]) => <Stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />);
const down = (id: string, y1: number, y2: number, list: Stops) => <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1={y1} x2="0" y2={y2}>{stops(list)}</LinearGradient>;

const pine = ([x, y, h]: readonly [number, number, number]) => {
  let d = "";
  for (let k = 0; k < 4; k++) {
    const top = y - h + h * 0.2 * k;
    const w = h * (0.11 + 0.06 * k);
    d += `M${x} ${top} L${x + w} ${top + h * 0.33} L${x - w} ${top + h * 0.33} Z `;
  }
  return `${d}M${x - 1.5} ${y - 6} h3 v8 h-3 Z`;
};
const pines = ([[14, 186, 70], [36, 182, 52], [58, 180, 38], [336, 186, 76], [312, 182, 54], [292, 180, 40]] as const).map(pine).join(" ");

/** The night, the mountains and the ground: everything behind the fire. */
const Behind = memo(function Behind({ own }: { own: string }) {
  return (
    <Svg width="100%" height="100%" viewBox={BOX}>
      <Defs>
        {down(`${own}sky`, 0, 160, [[0, "#0d1230"], [0.45, "#2a2358"], [0.75, "#6b2f62"], [1, "#c9573a"]])}
        {down(`${own}far`, 70, 160, [[0, "#4a2c5e"], [1, "#7d3a58"]])}
        {down(`${own}near`, 95, 175, [[0, "#2a1d42"], [1, "#452443"]])}
        {down(`${own}soil`, 165, 220, [[0, "#1d1526"], [1, "#0c0a14"]])}
        <RadialGradient id={`${own}air`} cx="50%" cy="50%" r="50%">{stops(fade("#ff7a14", 0.75))}</RadialGradient>
        <RadialGradient id={`${own}lit`} cx="50%" cy="50%" r="50%">{stops(fade("#ff8a1e", 0.8))}</RadialGradient>
      </Defs>
      <Rect width={350} height={220} fill={`url(#${own}sky)`} />
      <Path d="M0 132 L38 98 L62 116 L104 72 L134 104 L160 88 L196 122 L236 80 L262 106 L296 84 L350 128 L350 190 L0 190 Z" fill={`url(#${own}far)`} />
      <Path d="M104 72 L118 87 L109 92 L103 86 L95 92 L92 84.5 Z M236 80 L247 91 L239 96 L232 90 L226 92 Z" fill="#e9a18a" opacity={0.55} />
      <Path d="M0 158 L46 128 L92 152 L140 130 L186 154 L240 126 L292 152 L350 124 L350 200 L0 200 Z" fill={`url(#${own}near)`} />
      <Path d={pines} fill="#140f20" />
      <Path d="M0 180 C80 170 270 170 350 180 L350 220 L0 220 Z" fill={`url(#${own}soil)`} />
      <Circle cx={175} cy={160} r={120} fill={`url(#${own}air)`} />
      <Ellipse cx={175} cy={194} rx={135} ry={26} fill={`url(#${own}lit)`} />
      <Path d="M152 199 L196 190" stroke="#3a1a10" strokeWidth={7} strokeLinecap="round" />
      <Path d="M198 199 L154 190" stroke="#57260f" strokeWidth={7} strokeLinecap="round" />
    </Svg>
  );
});

/** A tongue of fire from the logs: a leaf `h` tall that leans by `lean` and sways. */
function tongue(x: number, h: number, w: number, lean: number, phase: number, t: number) {
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let j = 0; j <= 12; j++) {
    const u = j / 12;
    const mid = x + lean * u * u * h + h * 0.075 * Math.sin(5 * u + phase - TURN * t) * u;
    const half = w * Math.sin(Math.PI * (u * 0.985 + 0.015) ** 0.55) ** 0.9 * (1 - 0.35 * u);
    left.push([mid - half, 196 - h * u]);
    right.unshift([mid + half, 196 - h * u]);
  }
  const p = [...left, ...right];
  let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, e] = [p[i - 1] ?? p[i], p[i], p[i + 1], p[i + 2] ?? p[i + 1]];
    d += ` C${[b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]].map((n) => n.toFixed(1)).join(" ")}`;
  }
  return `${d} Z`;
}
// [from the centre, height, half width, lean, phase, colour, opacity], back to front.
const tongues = [
  [-16.8, 65, 12.3, -0.1, 0, "a", 0.85], [17.9, 71.7, 12.3, 0.08, 2, "a", 0.85], [-6.7, 107.5, 16.8, -0.04, 1, "a", 0.95], [7.8, 89.6, 15.7, 0.07, 3.4, "b", 0.9],
  [-12.3, 60.5, 11.2, -0.03, 4, "b", 0.95], [0, 78.4, 13.4, 0, 2.2, "c", 0.95], [11.2, 47, 9, 0.05, 5, "c", 0.9], [-3.4, 44.8, 9, 0.02, 0.6, "d", 0.95],
] as const;
const stars = [[22, 24], [48, 52], [70, 16], [96, 40], [118, 20], [206, 14], [232, 44], [258, 22], [286, 50], [306, 18], [330, 38], [146, 34], [190, 52], [28, 76], [322, 74]] as const;
const sparks = Array.from({ length: 9 }, (_, i) => i);

/** What moves: the fire, the sparks that rise to the stars, and the stars. `t` goes from 0 to 1 and starts over. */
function Alive({ own, t }: { own: string; t: number }) {
  return (
    <Svg width="100%" height="100%" viewBox={BOX}>
      <Defs>
        {down(`${own}a`, 196, 88, [[0, "#ff7a10"], [0.5, "#f4500c"], [1, "#c4260a", 0.15]])}
        {down(`${own}b`, 196, 106, [[0, "#ffa01c"], [0.6, "#ff7d12"], [1, "#ff5a0a", 0.2]])}
        {down(`${own}c`, 196, 118, [[0, "#ffd75e"], [0.6, "#ffab24"], [1, "#ff8412", 0.2]])}
        {down(`${own}d`, 196, 151, [[0, "#fffbe6"], [0.6, "#ffeaa0"], [1, "#ffc94a", 0.3]])}
      </Defs>
      {stars.map(([x, y], i) => <Circle key={x} cx={x} cy={y} r={i % 3 ? 0.9 : 1.4} fill="#ffffff" opacity={0.55 + 0.4 * Math.sin(TURN * t + i * 1.7)} />)}
      {tongues.map(([x, h, w, lean, phase, color, opacity]) => (
        <Path key={x} d={tongue(175 + x, h * (1 + 0.05 * Math.sin(TURN * t * 2 + phase)), w, lean, phase, t)} fill={`url(#${own}${color})`} opacity={opacity} />
      ))}
      {sparks.map((i) => {
        const k = (t + i * 0.37) % 1;
        return <Circle key={i} cx={175 + (i % 2 ? 1 : -1) * (6 + i * 3.2) * k + 5 * Math.sin(TURN * k + i)} cy={132 - 118 * k} r={1.7 - 0.9 * k} fill={k > 0.6 ? "#fff3cf" : "#ffb52e"} opacity={Math.min(1, 2.4 * Math.sin(Math.PI * k))} />;
      })}
    </Svg>
  );
}

const BODY = "M-15 4 C-18 -14 -13 -29 -2 -32 C5 -33 9 -28 9 -22 L8 -11 L20 -17 C24 -19 28 -16 28 -12 L30 2 L36 3 C38 4 38 6 36 6 L22 6 L19 -5 L9 3 C6 6 -2 6 -15 4 Z M0 -34 L10 -34 L9 -24 L-4 -28 Z";
const EDGE = "M11.5 -45 C14.5 -41 14.5 -37 11.5 -33 M9 -27 L22 -21.5 L33 -27 M10 -12 L20 -18 C24 -20 28.5 -17 28.5 -12 L30.5 2";

/** One of the two by the fire, dark against it, with its light on the side that faces it. */
const Person = () => (
  <>
    <Path d={BODY} fill={night} />
    <Circle cx={6} cy={-39} r={8} fill={night} />
    <Path d="M5 -27 L22 -20 L33 -25" fill="none" stroke={night} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d={EDGE} fill="none" stroke="#ff9a2a" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
  </>
);

const Before = memo(function Before({ coffee }: { coffee?: boolean }) {
  return (
    <Svg width="100%" height="100%" viewBox={BOX}>
      <Path d="M157 200 L193 200" stroke="#ffb52e" strokeWidth={2.5} strokeLinecap="round" opacity={0.8} />
      <Path d="M141 168 L166 186" stroke="#4a2412" strokeWidth={4.5} strokeLinecap="round" />
      <Path d="M141 166.5 L165 183.5" stroke="#ff9a2a" strokeWidth={1.3} strokeLinecap="round" />
      <G transform="translate(106 190)"><Person /></G>
      <G transform="translate(246 190) scale(-1 1)"><Person /></G>
      {coffee ? (
        <>
          <Path d="M219 153 C223 152 223 161 218 160" fill="none" stroke="#c3cada" strokeWidth={2} />
          <Path d="M206 150 L219 150 L218 163 C218 164.5 217 165 216 165 L209 165 C208 165 207 164.5 207 163 Z" fill="#c3cada" />
          <Path d="M206 150 L209.5 150 L210.5 165 L209 165 C208 165 207 164.5 207 163 Z" fill="#ff9a2a" />
          <Path d="M210 146 C207 142 213 140 210 135 M215 146 C212 142 218 140 215 135" fill="none" stroke="#ffffff" strokeWidth={1.5} strokeLinecap="round" opacity={0.7} />
        </>
      ) : null}
    </Svg>
  );
});

/**
 * The picture of the Support page, "Keep the fire burning": two people by a fire at night, one adding wood to it.
 * It moves only while its screen is in front, and stays still for those who asked the device for less motion.
 * With `coffee` the other one holds a cup.
 */
export function Campfire({ coffee }: { coffee?: boolean }) {
  const own = `camp${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const still = useReduceMotion();
  const [t, setT] = useState(0.1);
  useFocusEffect(
    useCallback(() => {
      if (still) return;
      let id = 0;
      let last = 0;
      const step = (now: number) => {
        // A little early is on time: waiting for the exact moment would skip every other frame of the screen.
        if (now - last >= FRAME - 4) {
          last = now;
          setT((now % LOOP) / LOOP);
        }
        id = requestAnimationFrame(step);
      };
      id = requestAnimationFrame(step);
      return () => cancelAnimationFrame(id);
    }, [still]),
  );
  return (
    <View pointerEvents="none" accessible={false} aria-hidden className="w-full overflow-hidden rounded-card" style={{ aspectRatio: 350 / 220, maxWidth: 480 }}>
      <Behind own={own} />
      <View style={StyleSheet.absoluteFill}><Alive own={own} t={t} /></View>
      <View style={StyleSheet.absoluteFill}><Before coffee={coffee} /></View>
    </View>
  );
}
