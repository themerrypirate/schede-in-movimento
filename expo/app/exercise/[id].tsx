import { router, Stack, useLocalSearchParams } from "expo-router";
import { ScrollView, Text as RNText, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ExerciseMotion } from "@/components/app/ExerciseMotion";
import { LineChart } from "@/components/app/LineChart";
import { Figure, Group, melt, Panel, Row, SectionTitle } from "@/components/app/ui";
import { HeaderActions } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { startLabel } from "@/lib/exercises";
import { go } from "@/lib/go";
import { useExercises } from "@/lib/hooks";
import { equipLabel, fmtDate, MUSCLE_NAMES, pick, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { clock, fmtTime } from "@/lib/reps";
import { counts, exerciseHistory, fmtNum, repsUnit, setText } from "@/lib/stats";
import { removeCustomExercise, restoreCustomExercise, useStore } from "@/lib/store";
import { display, space } from "@/lib/theme";
import { cn } from "@/lib/utils";

export default function ExerciseScreen() {
  const { id, client } = useLocalSearchParams<{ id: string; client?: string }>();
  const L = useL();
  const lang = useLang();
  const insets = useSafeAreaInsets();
  const ex = useExercises();
  const toast = useToast();
  const own = useStore((s) => s.sessions);
  const clientRow = useStore((s) => s.clients.find((c) => c.id === client));
  const sessions = client ? clientRow?.sessions ?? [] : own;
  const e = ex.find(id);
  const fallback = sessions.flatMap((s) => s.entries).find((x) => x.exId === id)?.exName;
  const name = ex.name(id, fallback);
  const points = exerciseHistory(sessions, id);
  const best = points.reduce((a, p) => Math.max(a, p.e1rm), 0);
  const top = points.reduce((a, p) => Math.max(a, p.top), 0);
  // Done for a time: the minutes take the place of the estimated max.
  const longest = points.reduce((a, p) => Math.max(a, p.minutes), 0);
  const timed = longest > 0 && best === 0;
  // Always done without weight: the repetitions of the best set.
  const most = points.reduce((a, p) => Math.max(a, p.reps), 0);
  const light = !timed && top === 0 && most > 0;
  // A day without a max (done for a time, or no repetitions) is not a fall to zero.
  const line = timed ? points.filter((p) => p.minutes > 0).map((p) => ({ x: p.date, y: p.minutes })) : light ? points.filter((p) => p.reps > 0).map((p) => ({ x: p.date, y: p.reps })) : points.filter((p) => p.e1rm > 0).map((p) => ({ x: p.date, y: p.e1rm }));
  const recent = sessions.filter((s) => s.end && s.entries.some((x) => x.exId === id && x.sets.some(counts))).slice(0, 8);

  return (
    <ScrollView className={cn("flex-1", melt)} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: insets.bottom + space.group }]}>
      <Stack.Screen options={{ title: clientRow ? clientRow.name : L("Esercizio", "Exercise") }} />
      {e?.custom && !client ? (
        <HeaderActions actions={[{ icon: "ellipsis.circle", label: L("Altro", "More"), menu: [{ label: L("Modifica esercizio", "Edit exercise"), icon: "pencil", onPress: () => go(`/exercise-new?id=${id}`) }, { label: L("Elimina esercizio", "Delete exercise"), icon: "trash", destructive: true, onPress: () => {
          removeCustomExercise(id);
          router.back();
          toast.show({ message: L("Esercizio eliminato", "Exercise deleted"), action: { label: L("Annulla", "Undo"), onPress: () => restoreCustomExercise(e) } });
        } }] }]} />
      ) : null}
      <View className="px-margin">
        <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 34, lineHeight: 40 }}>{name}</RNText>
        {e ? <Text variant="caption">{pick(MUSCLE_NAMES[e.muscle], lang)}{e.second?.length ? `, ${e.second.map((m) => pick(MUSCLE_NAMES[m], lang).toLowerCase()).join(", ")}` : ""} · {equipLabel(e, lang)}</Text> : null}
        {startLabel(e, fmtNum) ? <Text variant="caption">{L("Si parte da", "Starts at")} {startLabel(e, fmtNum)}</Text> : null}
        {e && !e.custom ? <View className="mt-inset"><ExerciseMotion key={id} id={id} name={name} /></View> : null}
      </View>
      {points.length === 0 ? (
        <View className="mt-group px-margin">
          <Text variant="caption">{L("Ancora nessuna serie segnata. Dopo il primo allenamento qui trovi il grafico dei progressi.", "No sets logged yet. After the first workout your progress chart shows up here.")}</Text>
        </View>
      ) : (
        <>
          <Panel className="mt-inset">
          <View className="flex-row gap-group">
            {top === 0 ? null : (
            <View>
              <Text variant="caption">{L("Peso massimo", "Top weight")}</Text>
              <Figure value={fmtNum(top)} unit="kg" size={40} />
            </View>
            )}
            <View>
              <Text variant="caption">{timed ? L("Tempo massimo", "Longest time") : light ? L("Ripetizioni massime in una serie", "Most reps in a set") : L("Massimale stimato", "Estimated 1RM")}</Text>
              <Figure value={timed ? clock(longest)[0] : light ? String(most) : fmtNum(Math.round(best))} unit={timed ? clock(longest)[1] : light ? undefined : "kg"} size={40} />
            </View>
          </View>
          {line.length > 1 ? (
            <View className="mt-inset">
              <LineChart
                data={line}
                format={(y) => (timed ? fmtTime(y) : light ? `${y} ${repsUnit(y)}` : `${fmtNum(Math.round(y))} kg`)}
                label={timed ? L("Tempo massimo per allenamento", "Longest time per workout") : light ? L("Ripetizioni massime per allenamento", "Most reps per workout") : L("Massimale stimato nel tempo", "Estimated 1RM over time")}
              />
            </View>
          ) : null}
          </Panel>
          <SectionTitle className="mt-group mb-stack">{L("Ultime volte", "Recent")}</SectionTitle>
          <Group>
            {recent.map((s, i) => (
              <Row
                key={s.id}
                title={fmtDate(s.start, lang)}
                detail={s.entries.filter((x) => x.exId === id).flatMap((x) => x.sets.filter(counts).map(setText)).join("   ")}
                onPress={() => go(`/history/${s.id}${client ? `?client=${client}` : ""}`)}
                last={i === recent.length - 1}
              />
            ))}
          </Group>
        </>
      )}
    </ScrollView>
  );
}
