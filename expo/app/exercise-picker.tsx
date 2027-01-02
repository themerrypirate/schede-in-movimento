import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ExerciseFilter, filterExercises, type Tool } from "@/components/app/ExerciseFilter";
import { glass, melt, Row, strip } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { answerExercise } from "@/lib/ask-exercise";
import { exerciseName, startOf } from "@/lib/exercises";
import { go } from "@/lib/go";
import { useExercises } from "@/lib/hooks";
import { equipLabel, MUSCLE_NAMES, pick, useL, useLang } from "@/lib/i18n";
import { newId } from "@/lib/id";
import { readable } from "@/lib/layout";
import { addToCircuit } from "@/lib/circuits";
import { addEntryToActive, addEntryToSession, updateDay } from "@/lib/store";
import { space } from "@/lib/theme";
import type { MuscleId } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Opened to add an exercise to the running workout (`mode=session`), to a finished one (`mode=history`) to a plan's day (`mode=plan`), or for whoever called `askExercise` (`mode=ask`). */
export default function ExercisePicker() {
  const L = useL();
  const lang = useLang();
  const insets = useSafeAreaInsets();
  const { mode, q: asked, planId, dayId, circuit, sessionId } = useLocalSearchParams<{ mode: string; q?: string; planId?: string; dayId?: string; circuit?: string; sessionId?: string }>();
  const ex = useExercises();
  const [q, setQ] = useState(asked ?? "");
  const [muscle, setMuscle] = useState<MuscleId | null>(null);
  const [tool, setTool] = useState<Tool | null>(null);

  const needle = q.trim().toLowerCase();
  const list = filterExercises(ex.all, q, muscle, tool, lang);

  // A second tap while the screen closes must not add it twice, nor go back twice.
  const chosen = useRef(false);
  const choose = (exId: string) => {
    if (chosen.current) return;
    chosen.current = true;
    if (mode === "ask") answerExercise(exId);
    else if (mode === "plan" && planId && dayId) {
      const item = { id: newId(), exId, ...startOf(ex.find(exId)) };
      updateDay(planId, dayId, (d) => (circuit ? addToCircuit(d, circuit, item) : { ...d, items: [...d.items, item] }));
    } else if (mode === "history" && sessionId) addEntryToSession(sessionId, exId, lang);
    else addEntryToActive(exId, lang);
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <FlatList
        className={melt}
        data={list}
        keyExtractor={(e) => e.id}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
        ListHeaderComponent={
          <View className={cn("mx-margin mb-item rounded-card pt-inset", glass)}>
            <ExerciseFilter q={q} onQ={setQ} muscle={muscle} onMuscle={setMuscle} tool={tool} onTool={setTool} count={list.length} />
          </View>
        }
        renderItem={({ item, index }) => (
          <View className={strip(index === 0, index === list.length - 1)}>
          <Row
            title={exerciseName(item, lang)}
            detail={`${pick(MUSCLE_NAMES[item.muscle], lang)} · ${equipLabel(item, lang)}`}
            onPress={() => choose(item.id)}
            last={index === list.length - 1}
          />
          </View>
        )}
        ListEmptyComponent={
          <View className="px-margin py-inset">
            <Text variant="caption">{L("Nessun esercizio con questo nome.", "No exercise with that name.")}</Text>
          </View>
        }
        ListFooterComponent={
          <View className={cn(strip(true, true), "mt-item")}>
          <Row
            title={needle ? L(`Crea «${q.trim()}»`, `Create "${q.trim()}"`) : L("Crea personalizzato", "Create custom")}
            onPress={() => go(`/exercise-new?name=${encodeURIComponent(q.trim())}${muscle ? `&muscle=${muscle}` : ""}`)}
            chevron
            last
          />
          </View>
        }
      />
    </KeyboardAvoidingView>
  );
}
