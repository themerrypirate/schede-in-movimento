import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, View } from "react-native";

import { BodyMap } from "@/components/app/BodyMap";
import { Chip, Figure, IconButton, Row, ScreenTitle, SectionTitle, useTabInsets } from "@/components/app/ui";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { exerciseName } from "@/lib/exercises";
import { useExercises } from "@/lib/hooks";
import { EQUIP_NAMES, MUSCLE_NAMES, pick, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { DAY, fmtNum, muscleLoad } from "@/lib/stats";
import { useStore } from "@/lib/store";
import type { MuscleId } from "@/lib/types";

export default function MusclesScreen() {
  const L = useL();
  const lang = useLang();
  const pad = useTabInsets();
  const ex = useExercises();
  const sessions = useStore((s) => s.sessions);
  const [muscle, setMuscle] = useState<MuscleId | null>(null);
  const [q, setQ] = useState("");
  const load = useMemo(() => muscleLoad(sessions, Date.now() - 7 * DAY, ex.find), [sessions, ex]);
  const needle = q.trim().toLowerCase();
  const list = ex.all.filter((e) => (!muscle || e.muscle === muscle || e.second?.includes(muscle)) && (!needle || exerciseName(e, lang).toLowerCase().includes(needle)));
  const total = Object.values(load).reduce((a, b) => a + b, 0);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <FlatList
        data={list}
        keyExtractor={(e) => e.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, pad]}
        ListHeaderComponent={
          <View>
            <ScreenTitle right={<IconButton icon="plus" label={L("Nuovo esercizio", "New exercise")} onPress={() => router.push(`/exercise-new${muscle ? `?muscle=${muscle}` : ""}`)} />}>
              {L("Muscoli", "Muscles")}
            </ScreenTitle>
            <View className="mb-item px-margin">
              <Text variant="caption">{L("Serie degli ultimi 7 giorni. Tocca un muscolo per i suoi esercizi.", "Sets in the last 7 days. Tap a muscle for its exercises.")}</Text>
            </View>
            <BodyMap
              load={load}
              selected={muscle}
              onSelect={(m) => setMuscle(muscle === m ? null : m)}
              names={(m) => pick(MUSCLE_NAMES[m], lang)}
              frontLabel={L("Davanti", "Front")}
              backLabel={L("Dietro", "Back")}
            />
            <View className="mt-inset flex-row items-center justify-between px-margin" style={{ minHeight: 44 }}>
              <View className="flex-1">
                <Text className="text-lg font-semibold">{muscle ? pick(MUSCLE_NAMES[muscle], lang) : L("Tutto il corpo", "Whole body")}</Text>
              </View>
              <Figure value={fmtNum(Math.round((muscle ? load[muscle] : total) * 10) / 10)} unit={L("serie", "sets")} size={28} />
              {muscle ? <View className="ml-item"><Chip label={L("Tutti", "All")} onPress={() => setMuscle(null)} /></View> : null}
            </View>
            <SectionTitle className="mt-group mb-stack">{L("Libreria esercizi", "Exercise library")}</SectionTitle>
            <View className="mb-stack px-margin">
              <Input placeholder={L("Cerca esercizio", "Search exercises")} value={q} onChangeText={setQ} autoCorrect={false} />
            </View>
          </View>
        }
        renderItem={({ item, index }) => (
          <Row
            title={exerciseName(item, lang)}
            detail={`${pick(MUSCLE_NAMES[item.muscle], lang)} · ${pick(EQUIP_NAMES[item.equip], lang)}${item.custom ? ` · ${L("tuo", "yours")}` : ""}`}
            onPress={() => router.push(`/exercise/${item.id}`)}
            chevron
            last={index === list.length - 1}
          />
        )}
        ListEmptyComponent={
          <View className="px-margin py-inset">
            <Text variant="caption">{L("Nessun esercizio trovato. Tocca + per crearne uno.", "No exercise found. Tap + to create one.")}</Text>
          </View>
        }
      />
    </KeyboardAvoidingView>
  );
}
