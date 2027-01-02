import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, View } from "react-native";

import { onTabGround } from "@/components/app/Backdrop";
import { ExerciseFilter, filterExercises, type Tool } from "@/components/app/ExerciseFilter";
import { BigButton, glass, Group, IconButton, Panel, Row, ScreenTitle, strip, useTabInsets } from "@/components/app/ui";
import { SegmentedControl } from "@/components/native";
import { useNow } from "@/components/native/useNow";
import { Text } from "@/components/ui/Text";
import { exerciseName, startLabel } from "@/lib/exercises";
import { go } from "@/lib/go";
import { useExercises } from "@/lib/hooks";
import { equipLabel, fmtDate, MUSCLE_NAMES, pick, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { fmtNum, keyToTime, nextPlannedDay, some } from "@/lib/stats";
import { addPlan, myPlans, useStore } from "@/lib/store";
import type { Exercise, MuscleId, Plan } from "@/lib/types";
import { cn } from "@/lib/utils";

type Part = "routines" | "plans" | "exercises";
type Item =
  | { kind: "routine"; id: string; plan: Plan; first: boolean; last: boolean }
  | { kind: "plan"; id: string; plan: Plan }
  | { kind: "exercise"; id: string; ex: Exercise; first: boolean; last: boolean };

/** Three parts: the routines saved one at a time, the structured plans, and the exercise library. */
function RoutineScreen() {
  // Tabs stay open for days: "today" must follow the clock.
  useNow("hour");
  const L = useL();
  const lang = useLang();
  const pad = useTabInsets();
  const ex = useExercises();
  const plans = useStore(myPlans);
  const schedule = useStore((s) => s.schedule);
  // A plan just saved from a link asks for its own part; `at` tells one request from the next, as the tab stays open.
  const asked = useLocalSearchParams<{ part?: string; at?: string }>();
  const wanted: Part | null = asked.part === "plans" || asked.part === "routines" ? asked.part : null;
  const [part, setPart] = useState<Part>(wanted ?? "routines");
  const [seen, setSeen] = useState(asked.at);
  if (asked.at !== seen) {
    setSeen(asked.at);
    if (wanted) setPart(wanted);
  }
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<MuscleId | null>(null);
  const [tool, setTool] = useState<Tool | null>(null);
  const planned = nextPlannedDay(schedule, Date.now());

  const items = useMemo<Item[]>(() => {
    if (part === "routines") {
      const list = plans.filter((p) => p.routine);
      return list.map((plan, i) => ({ kind: "routine", id: plan.id, plan, first: i === 0, last: i === list.length - 1 }));
    }
    if (part === "plans") return plans.filter((p) => !p.routine).map((plan) => ({ kind: "plan", id: plan.id, plan }));
    const list = filterExercises(ex.all, q, muscle, tool, lang);
    return list.map((e, i) => ({ kind: "exercise", id: e.id, ex: e, first: i === 0, last: i === list.length - 1 }));
  }, [part, plans, ex, q, muscle, tool, lang]);

  const count = (n: number) => L(some(n, "esercizio", "esercizi"), some(n, "exercise", "exercises"));

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <FlatList
        data={items}
        keyExtractor={(i) => `${i.kind}-${i.id}`}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, pad]}
        ListHeaderComponent={
          <View>
            <ScreenTitle
              right={
                <View className="flex-row">
                  <IconButton icon="calendar" label={L("Calendario", "Calendar")} onPress={() => go("/calendar")} />
                  <IconButton icon="square.and.arrow.down" label={L("Importa da link o file", "Import from a link or file")} onPress={() => go("/import")} />
                </View>
              }
            >
              Training
            </ScreenTitle>
            <View className="mb-inset mt-item px-margin">
              <SegmentedControl
                options={[
                  { label: "Routine", value: "routines" },
                  { label: L("Schede", "Plans"), value: "plans" },
                  { label: L("Libero", "Free"), value: "exercises" },
                ]}
                value={part}
                onChange={setPart}
              />
            </View>
            {part === "exercises" ? (
              <>
                <View className="mb-inset px-margin">
                  <BigButton tone="quiet" label={L("Crea personalizzato", "Create custom")} onPress={() => go(`/exercise-new${muscle ? `?muscle=${muscle}` : ""}`)} />
                </View>
                <View className={cn("mx-margin mb-item rounded-card pt-inset", glass)}>
                  <ExerciseFilter q={q} onQ={setQ} muscle={muscle} onMuscle={setMuscle} tool={tool} onTool={setTool} count={items.length} />
                </View>
              </>
            ) : undefined}
          </View>
        }
        renderItem={({ item }) => {
          if (item.kind === "routine") {
            const p = item.plan;
            const day = planned[p.id];
            return (
              <View className={strip(item.first, item.last)}>
              <Row
                title={p.name || L("Routine senza nome", "Untitled routine")}
                detail={[
                  count(p.days[0]?.items.length ?? 0),
                  day ? L(`in programma ${fmtDate(keyToTime(day), lang)}`, `planned for ${fmtDate(keyToTime(day), lang)}`) : "",
                  p.from ? (p.from.name ? L(`dal trainer ${p.from.name}`, `from trainer ${p.from.name}`) : L("ricevuta con un link", "received from a link")) : p.sample ? L("esempio", "example") : "",
                ].filter(Boolean).join(" · ")}
                onPress={() => go(`/plan/${p.id}`)}
                chevron
                last={item.last}
              />
              </View>
            );
          }
          if (item.kind === "plan") {
            const p = item.plan;
            return (
              <Group className="mb-item">
                <Row
                  title={p.name || L("Scheda senza nome", "Untitled plan")}
                  detail={[
                    L(some(p.days.length, "giorno", "giorni"), some(p.days.length, "day", "days")),
                    p.from ? (p.from.name ? L(`dal trainer ${p.from.name}`, `from trainer ${p.from.name}`) : L("ricevuta con un link", "received from a link")) : p.sample ? L("esempio", "example") : "",
                  ].filter(Boolean).join(" · ")}
                  onPress={() => go(`/plan/${p.id}`)}
                  chevron
                  last={p.days.length === 0}
                />
                {p.days.map((d, i) => (
                  <Row
                    key={d.id}
                    title={d.name || "—"}
                    detail={d.items.length ? d.items.slice(0, 3).map((it) => ex.name(it.exId)).join(", ") + (d.items.length > 3 ? ` +${d.items.length - 3}` : "") : L("Nessun esercizio", "No exercises")}
                    right={<Text variant="caption">{d.items.length}</Text>}
                    onPress={() => go(`/plan/${p.id}?day=${d.id}`)}
                    last={i === p.days.length - 1}
                  />
                ))}
              </Group>
            );
          }
          return (
            <View className={strip(item.first, item.last)}>
            <Row
              title={exerciseName(item.ex, lang)}
              detail={`${pick(MUSCLE_NAMES[item.ex.muscle], lang)} · ${equipLabel(item.ex, lang)}${item.ex.custom ? ` · ${startLabel(item.ex, fmtNum) || L("tuo", "yours")}` : ""}`}
              onPress={() => go(`/exercise/${item.ex.id}`)}
              chevron
              last={item.last}
            />
            </View>
          );
        }}
        ListEmptyComponent={
          <Panel>
            <Text variant="caption">
              {part === "routines"
                ? L("Le routine sono singoli allenamenti che salvi e riusi: mettile su un giorno del calendario o scegline una quando inizi.", "Routines are single workouts you save and reuse: put one on a calendar day, or pick one when you start.")
                : part === "plans"
                  ? L("Le schede hanno più giorni. Creane una oppure apri il link che ti ha mandato il trainer.", "Plans have several days. Create one, or open the link your trainer sent you.")
                  : L("Nessun esercizio trovato.", "No exercise found.")}
            </Text>
          </Panel>
        }
        ListFooterComponent={
          <View className="px-margin pt-item">
            {part === "routines" ? (
              <BigButton tone={items.length === 0 ? "primary" : "quiet"} label={L("Nuova routine", "New routine")} onPress={() => go(() => `/plan/${addPlan(L("Nuova routine", "New routine"), true).id}`)} />
            ) : part === "plans" ? (
              <View className="gap-stack">
                <BigButton tone={items.length === 0 ? "primary" : "quiet"} label={L("Nuova scheda", "New plan")} onPress={() => go(() => `/plan/${addPlan(L("Nuova scheda", "New plan")).id}`)} />
                <BigButton tone="quiet" label={L("Crea con l'IA", "Create with AI")} onPress={() => go("/ai-plan")} />
              </View>
            ) : undefined}
          </View>
        }
      />
    </KeyboardAvoidingView>
  );
}

export default onTabGround(RoutineScreen);
