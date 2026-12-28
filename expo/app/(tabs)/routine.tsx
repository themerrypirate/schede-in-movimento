import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, View } from "react-native";

import { ExerciseFilter, filterExercises } from "@/components/app/ExerciseFilter";
import { BigButton, IconButton, Row, ScreenTitle, SectionTitle, useTabInsets } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { exerciseName } from "@/lib/exercises";
import { useExercises } from "@/lib/hooks";
import { EQUIP_NAMES, MUSCLE_NAMES, pick, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { addPlan, useStore } from "@/lib/store";
import type { Exercise, MuscleId, Plan } from "@/lib/types";

type Item =
  | { kind: "plan"; id: string; plan: Plan; last: boolean }
  | { kind: "plans-end"; id: string }
  | { kind: "exercise"; id: string; ex: Exercise; last: boolean }
  | { kind: "none"; id: string };

/** Plans first, then the exercise library, found by typing or by tapping a muscle on the body. */
export default function RoutineScreen() {
  const L = useL();
  const lang = useLang();
  const pad = useTabInsets();
  const ex = useExercises();
  const plans = useStore((s) => s.plans);
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<MuscleId | null>(null);
  const create = () => router.push(`/plan/${addPlan(L("Nuova scheda", "New plan")).id}`);

  const items = useMemo<Item[]>(() => {
    const list = filterExercises(ex.all, q, muscle, lang);
    return [
      ...plans.map((plan, i): Item => ({ kind: "plan", id: `p-${plan.id}`, plan, last: i === plans.length - 1 })),
      { kind: "plans-end", id: "plans-end" },
      ...list.map((e, i): Item => ({ kind: "exercise", id: `e-${e.id}`, ex: e, last: i === list.length - 1 })),
      ...(list.length === 0 ? [{ kind: "none", id: "none" } as Item] : []),
    ];
  }, [plans, ex, q, muscle, lang]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, pad]}
        ListHeaderComponent={
          <View>
            <ScreenTitle right={<IconButton icon="square.and.arrow.down" label={L("Importa scheda", "Import a plan")} onPress={() => router.push("/import")} />}>Routine</ScreenTitle>
            <SectionTitle className="mt-item mb-stack">{L("Schede", "Plans")}</SectionTitle>
          </View>
        }
        renderItem={({ item }) => {
          if (item.kind === "plan") {
            const p = item.plan;
            const n = p.days.reduce((a, d) => a + d.items.length, 0);
            return (
              <Row
                title={p.name}
                detail={[
                  L(`${p.days.length} ${p.days.length === 1 ? "giorno" : "giorni"} · ${n} esercizi`, `${p.days.length} ${p.days.length === 1 ? "day" : "days"} · ${n} exercises`),
                  p.from ? L(`dal trainer ${p.from.name || "—"}`, `from trainer ${p.from.name || "—"}`) : p.sample ? L("esempio", "example") : "",
                ].filter(Boolean).join(" · ")}
                onPress={() => router.push(`/plan/${p.id}`)}
                chevron
                last={item.last}
              />
            );
          }
          if (item.kind === "plans-end")
            return (
              <View>
                <View className="gap-item px-margin pt-stack">
                  {plans.length === 0 ? (
                    <Text variant="caption">{L("Qui trovi le tue schede. Creane una oppure apri il link che ti ha mandato il trainer.", "Your plans live here. Create one, or open the link your trainer sent you.")}</Text>
                  ) : null}
                  <BigButton tone={plans.length === 0 ? "primary" : "quiet"} label={L("Nuova scheda", "New plan")} onPress={create} />
                </View>
                <SectionTitle
                  className="mt-group mb-stack"
                  right={<IconButton icon="plus" label={L("Nuovo esercizio", "New exercise")} onPress={() => router.push(`/exercise-new${muscle ? `?muscle=${muscle}` : ""}`)} />}
                >
                  {L("Esercizi", "Exercises")}
                </SectionTitle>
                <ExerciseFilter q={q} onQ={setQ} muscle={muscle} onMuscle={setMuscle} />
              </View>
            );
          if (item.kind === "none")
            return (
              <View className="px-margin py-inset">
                <Text variant="caption">{L("Nessun esercizio trovato. Tocca + per crearne uno.", "No exercise found. Tap + to create one.")}</Text>
              </View>
            );
          return (
            <Row
              title={exerciseName(item.ex, lang)}
              detail={`${pick(MUSCLE_NAMES[item.ex.muscle], lang)} · ${pick(EQUIP_NAMES[item.ex.equip], lang)}${item.ex.custom ? ` · ${L("tuo", "yours")}` : ""}`}
              onPress={() => router.push(`/exercise/${item.ex.id}`)}
              chevron
              last={item.last}
            />
          );
        }}
      />
    </KeyboardAvoidingView>
  );
}
