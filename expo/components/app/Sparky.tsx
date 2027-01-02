import { useId } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";

import { flame, onFlame } from "@/lib/theme";

const BODY = "M100 24 C104 40 122 50 130 68 C133 62 133 56 131 50 C143 62 149 78 148 94 C147 119 127 134 101 134 C74 134 54 118 53 93 C52 76 61 65 69 54 C70 62 73 67 78 70 C80 52 97 44 100 24 Z";
const BELLY = "M102 78 C106 88 122 94 122 111 C122 124 113 130 101 130 C88 130 79 123 79 111 C79 97 97 92 102 78 Z";
// The embers it sits on: [centre, base, half width, height], drawn like those of the rest day.
const stones = [[58, 142, 17, 13], [142, 142, 17, 13], [86, 145, 17, 13], [115, 145, 17, 13]] as const;
const stone = ([x, y, w, h]: (typeof stones)[number]) =>
  `M${x - w} ${y} L${x - w * 0.68} ${y - h * 0.8} L${x - w * 0.1} ${y - h} L${x + w * 0.66} ${y - h * 0.78} L${x + w} ${y} L${x + w * 0.76} ${y + h * 0.42} L${x - w * 0.76} ${y + h * 0.42} Z`;
const heat = ["#6f6a74", "#4d3f45", "#8a3a1c", "#f5700f"] as const;
const iron = "#6f6a74";

/** The little fire of the Support page: it greets with one hand and lifts a dumbbell with the other, or a cup when a coffee can be offered. */
export function Sparky({ size, coffee }: { size: number; coffee?: boolean }) {
  const own = `sparky${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View pointerEvents="none" accessible={false} style={{ width: size, height: size * 0.75 }}>
      <Svg width={size} height={size * 0.75} viewBox="-4 4 208 156">
        <Defs>
          <LinearGradient id={`${own}f`} x1="0" y1="0" x2="0" y2="1">
            {flame.map((color, i) => <Stop key={color} offset={i / (flame.length - 1)} stopColor={color} />)}
          </LinearGradient>
          <LinearGradient id={`${own}c`} x1="0" y1="0" x2="0" y2="1">
            {heat.map((color, i) => <Stop key={color} offset={i / (heat.length - 1)} stopColor={color} />)}
          </LinearGradient>
          <RadialGradient id={`${own}g`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={flame[1]} stopOpacity={0.55} />
            <Stop offset="1" stopColor={flame[1]} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={100} cy={132} rx={96} ry={26} fill={`url(#${own}g)`} />
        <Path d="M60 106 C42 107 30 96 25 80" fill="none" stroke={flame[2]} strokeWidth={9} strokeLinecap="round" />
        <Path d="M141 106 C158 107 170 96 175 80" fill="none" stroke={flame[2]} strokeWidth={9} strokeLinecap="round" />
        <Path d={BODY} fill={`url(#${own}f)`} />
        <Path d={BELLY} fill="#ffe08a" opacity={0.75} />
        <Ellipse cx={86} cy={94} rx={5} ry={7} fill={onFlame} />
        <Ellipse cx={116} cy={94} rx={5} ry={7} fill={onFlame} />
        <Circle cx={87.8} cy={91} r={1.8} fill="#ffffff" />
        <Circle cx={117.8} cy={91} r={1.8} fill="#ffffff" />
        <Path d="M94 104 C97 109 105 109 108 104" fill="none" stroke={onFlame} strokeWidth={3} strokeLinecap="round" />
        {coffee ? (
          <G transform="translate(8 0)">
            <Path d="M178 62 C189 60 189 77 177 75" fill="none" stroke={iron} strokeWidth={4} />
            <Path d="M154 54 L180 54 L177 79 C176.5 82 175 83 172 83 L162 83 C159 83 157.5 82 157 79 Z" fill={iron} />
            <Path d="M162 47 C158 42 166 39 162 33 M172 47 C168 42 176 39 172 33" fill="none" stroke="#97a0b3" strokeWidth={2.6} strokeLinecap="round" />
          </G>
        ) : (
          <G transform="translate(8 0) rotate(-10 167 74)">
            <Rect x={152} y={71} width={30} height={6} rx={2} fill="#97a0b3" />
            {[[150, 62, 7, 24], [177, 62, 7, 24], [145, 66, 5, 16], [184, 66, 5, 16]].map(([x, y, w, h]) => <Rect key={x} x={x} y={y} width={w} height={h} rx={2.5} fill={iron} />)}
          </G>
        )}
        <Circle cx={175} cy={76} r={7} fill={flame[2]} />
        <Circle cx={25} cy={78} r={7} fill={flame[2]} />
        {stones.map((s) => <Path key={s[0]} d={stone(s)} fill={`url(#${own}c)`} stroke="#ff9a22" strokeWidth={1.5} strokeLinejoin="round" />)}
        {[[46, 46, 2.4], [150, 34, 2.8], [66, 30, 1.8]].map(([x, y, r]) => <Circle key={x} cx={x} cy={y} r={r} fill={flame[1]} />)}
      </Svg>
    </View>
  );
}
