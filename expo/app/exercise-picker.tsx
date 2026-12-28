import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ExerciseFilter, filterExercises } from "@/components/app/ExerciseFilter";
import { Row } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { exerciseName } from "@/lib/exercises";
import { useExercises } from "@/lib/hooks";
import { EQUIP_NAMES, MUSCLE_NAMES, pick, useL, useLang } from "@/lib/i18n";
import { newId } from "@/lib/id";
import { readable } from "@/lib/layout";
import { addToCircuit } from "@/lib/circuits";
import { addEntryToActive, updateDay } from "@/lib/store";
import { space } from "@/lib/theme";
import type { MuscleId } from "@/lib/types";

/** Opened to add an exercise to the running workout (`mode=session`) or to a plan's day (`mode=plan`). */
export default function ExercisePicker() {
  const L = useL();
  const lang = useLang();
  const insets = useSafeAreaInsets();
  const { mode, planId, dayId, circuit } = useLocalSearchParams<{ mode: string; planId?: string; dayId?: string; circuit?: string }>();
  const ex = useExercises();
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<MuscleId | null>(null);

  const needle = q.trim().toLowerCase();
  const list = filterExercises(ex.all, q, muscle, lang);

  const choose = (exId: string) => {
    if (mode === "plan" && planId && dayId) {
      const item = { id: newId(), exId, sets: 3, reps: "10" };
      updateDay(planId, dayId, (d) => (circuit ? addToCircuit(d, circuit, item) : { ...d, items: [...d.items, item] }));
    } else addEntryToActive(exId, lang);
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <FlatList
        data={list}
        keyExtractor={(e) => e.id}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
        ListHeaderComponent={
          <ExerciseFilter q={q} onQ={setQ} muscle={muscle} onMuscle={setMuscle} />
        }
        renderItem={({ item }) => (
          <Row
            title={exerciseName(item, lang)}
            detail={`${pick(MUSCLE_NAMES[item.muscle], lang)} · ${pick(EQUIP_NAMES[item.equip], lang)}`}
            onPress={() => choose(item.id)}
          />
        )}
        ListEmptyComponent={
          <View className="px-margin py-inset">
            <Text variant="caption">{L("Nessun esercizio con questo nome.", "No exercise with that name.")}</Text>
          </View>
        }
        ListFooterComponent={
          <Row
            title={needle ? L(`Crea «${q.trim()}»`, `Create "${q.trim()}"`) : L("Crea un esercizio tuo", "Create your own exercise")}
            onPress={() => router.push(`/exercise-new?name=${encodeURIComponent(q.trim())}${muscle ? `&muscle=${muscle}` : ""}`)}
            chevron
            last
          />
        }
      />
    </KeyboardAvoidingView>
  );
}
