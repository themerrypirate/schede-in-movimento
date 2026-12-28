import { View } from "react-native";

import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { MUSCLE_NAMES, pick, useL, useLang } from "@/lib/i18n";
import type { Exercise, MuscleId } from "@/lib/types";
import { exerciseName } from "@/lib/exercises";

import { BodyMap } from "./BodyMap";
import { Chip } from "./ui";

const NONE: Record<MuscleId, number> = { chest: 0, back: 0, shoulders: 0, biceps: 0, triceps: 0, forearms: 0, abs: 0, glutes: 0, quads: 0, hamstrings: 0, calves: 0 };

export function filterExercises(all: Exercise[], q: string, muscle: MuscleId | null, lang: "it" | "en") {
  const needle = q.trim().toLowerCase();
  return all.filter((e) => (!muscle || e.muscle === muscle || e.second?.includes(muscle)) && (!needle || exerciseName(e, lang).toLowerCase().includes(needle)));
}

/** Two ways to find an exercise: type its name, or tap a muscle on the body. The body steps aside while typing. */
export function ExerciseFilter({ q, onQ, muscle, onMuscle }: { q: string; onQ: (q: string) => void; muscle: MuscleId | null; onMuscle: (m: MuscleId | null) => void }) {
  const L = useL();
  const lang = useLang();
  return (
    <View className="gap-item pb-stack">
      <View className="px-margin">
        <Input placeholder={L("Cerca esercizio", "Search exercises")} value={q} onChangeText={onQ} autoCorrect={false} />
      </View>
      {q.trim() ? null : (
        <BodyMap
          compact
          load={muscle ? { ...NONE, [muscle]: 1 } : NONE}
          selected={muscle}
          onSelect={(m) => onMuscle(muscle === m ? null : m)}
          names={(m) => pick(MUSCLE_NAMES[m], lang)}
          frontLabel={L("Davanti", "Front")}
          backLabel={L("Dietro", "Back")}
        />
      )}
      <View className="flex-row items-center gap-item px-margin" style={{ minHeight: 44 }}>
        <Text className="flex-1 text-lg font-semibold">{muscle ? pick(MUSCLE_NAMES[muscle], lang) : L("Tutti i muscoli", "All muscles")}</Text>
        {muscle ? <Chip label={L("Tutti", "All")} onPress={() => onMuscle(null)} /> : <Text variant="caption">{L("Tocca un muscolo", "Tap a muscle")}</Text>}
      </View>
    </View>
  );
}
