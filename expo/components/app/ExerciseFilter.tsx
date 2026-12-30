import { ScrollView, View } from "react-native";

import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { EQUIP_NAMES, MUSCLE_NAMES, pick, useL, useLang } from "@/lib/i18n";
import type { Equip, Exercise, ExerciseKind, MuscleId } from "@/lib/types";
import { exerciseName } from "@/lib/exercises";
import { space } from "@/lib/theme";

import { BodyMap } from "./BodyMap";
import { Chip } from "./ui";

const NONE: Record<MuscleId, number> = { chest: 0, back: 0, shoulders: 0, biceps: 0, triceps: 0, forearms: 0, abs: 0, glutes: 0, quads: 0, hamstrings: 0, calves: 0 };

/** One tool for strength work, or a whole kind (cardio, stretching). */
export type Tool = Equip | ExerciseKind;
const TOOLS: Tool[] = ["barbell", "dumbbell", "machine", "cable", "body", "kettlebell", "band", "other", "cardio", "stretch"];

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function hasTool(e: Exercise, tool: Tool): boolean {
  if (tool === "cardio" || tool === "stretch") return e.kind === tool;
  return !e.kind && (e.equip === tool || !!e.tools?.includes(tool));
}

/** Every typed word must be in the name, in any order; exercises that train the muscle first come before those that only help it. */
export function filterExercises(all: Exercise[], q: string, muscle: MuscleId | null, tool: Tool | null, lang: "it" | "en") {
  const words = plain(q).split(/\s+/).filter(Boolean);
  const found = all.filter((e) => {
    if (muscle && e.muscle !== muscle && !e.second?.includes(muscle)) return false;
    if (tool && !hasTool(e, tool)) return false;
    const name = words.length ? plain(exerciseName(e, lang)) : "";
    return words.every((w) => name.includes(w));
  });
  return muscle ? [...found.filter((e) => e.muscle === muscle), ...found.filter((e) => e.muscle !== muscle)] : found;
}

/** Three ways to find an exercise: type its name, tap a muscle on the body, pick a tool. The body steps aside while typing. */
export function ExerciseFilter({ q, onQ, muscle, onMuscle, tool, onTool, count }: { q: string; onQ: (q: string) => void; muscle: MuscleId | null; onMuscle: (m: MuscleId | null) => void; tool: Tool | null; onTool: (t: Tool | null) => void; count: number }) {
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
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: space.margin }}>
        {TOOLS.map((t) => (
          <Chip
            key={t}
            label={t === "cardio" ? "Cardio" : t === "stretch" ? "Stretching" : pick(EQUIP_NAMES[t], lang)}
            selected={tool === t}
            onPress={() => onTool(tool === t ? null : t)}
          />
        ))}
      </ScrollView>
      <View className="flex-row items-center gap-item px-margin" style={{ minHeight: 44 }}>
        <Text className="flex-1 text-lg font-semibold">{muscle ? pick(MUSCLE_NAMES[muscle], lang) : L("Tutti i muscoli", "All muscles")}</Text>
        <Text variant="caption">{L(`${count} ${count === 1 ? "esercizio" : "esercizi"}`, `${count} ${count === 1 ? "exercise" : "exercises"}`)}</Text>
        {muscle ? <Chip label={L("Tutti", "All")} onPress={() => onMuscle(null)} /> : null}
      </View>
    </View>
  );
}
