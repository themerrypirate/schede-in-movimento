import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { exercisePoses } from "@/lib/exercise-images";
import { useL } from "@/lib/i18n";
import { useReduceMotion } from "@/lib/motion";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/** How long each pose stays, and how fast one turns into the other: short, so two bodies are hardly seen at once. */
const HOLD = 1000;
const SWITCH = 140;

/** The exercise's two poses, alternating; a tap stops or restarts them. Nothing for an exercise without pictures. */
export function ExerciseMotion({ id, name, size = 360 }: { id: string; name: string; size?: number }) {
  const L = useL();
  const still = useReduceMotion();
  const poses = exercisePoses(id);
  const moves = poses.length > 1;
  // null until tapped: then the person's choice wins over Reduce Motion.
  const [choice, setChoice] = useState<boolean | null>(null);
  const playing = moves && (choice ?? !still);
  const peak = useSharedValue(0);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      peak.value = withTiming(peak.value > 0.5 ? 0 : 1, { duration: SWITCH, reduceMotion: ReduceMotion.Never });
    }, HOLD + SWITCH);
    return () => clearInterval(timer);
  }, [playing, peak]);

  const top = useAnimatedStyle(() => ({ opacity: peak.value }));
  if (!poses.length) return null;

  const fill = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
  const picture = (
    <View className="overflow-hidden rounded-card" style={{ width: "100%", maxWidth: size, aspectRatio: 1, backgroundColor: "#d7effb" }}>
      <Image source={poses[0]} style={fill} contentFit="cover" accessibilityLabel={moves ? undefined : name} />
      {moves ? (
        <Animated.View style={[fill, top]}>
          <Image source={poses[1]} style={fill} contentFit="cover" />
        </Animated.View>
      ) : null}
    </View>
  );
  if (!moves) return <View className="items-center">{picture}</View>;
  return (
    <Pressable
      className="items-center"
      accessibilityRole="button"
      accessibilityLabel={playing ? L(`${name}: ferma l'animazione`, `${name}: pause the animation`) : L(`${name}: avvia l'animazione`, `${name}: play the animation`)}
      onPress={() => setChoice(!playing)}
    >
      {picture}
    </Pressable>
  );
}

/** The button beside an exercise's name that opens and closes its pictures. Nothing for an exercise without any. */
export function MotionButton({ id, name, open, onToggle }: { id: string; name: string; open: boolean; onToggle: () => void }) {
  const L = useL();
  const c = useThemeColors();
  if (!exercisePoses(id).length) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={open ? L(`Nascondi come si fa ${name}`, `Hide how to do ${name}`) : L(`Mostra come si fa ${name}`, `Show how to do ${name}`)}
      accessibilityState={{ expanded: open }}
      onPress={onToggle}
      className="items-center justify-center rounded-full active:bg-secondary"
      style={{ width: 44, height: 44 }}
    >
      <SymbolView {...symbolProps(open ? "chevron.up" : "play.circle")} size={26} tintColor={c.primary} />
    </Pressable>
  );
}
