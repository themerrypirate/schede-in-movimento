import { router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, Text as RNText, View } from "react-native";

import { EffortLine } from "@/components/app/EffortLine";
import { NumField } from "@/components/app/NumField";
import { SetFields } from "@/components/app/SetFields";
import { markNow, markPatch, SetMark } from "@/components/app/SetMark";
import { BigButton, Page, Panel } from "@/components/app/ui";
import { DateField, EmptyState, HeaderActions } from "@/components/native";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { go } from "@/lib/go";
import { useExercises } from "@/lib/hooks";
import { useL } from "@/lib/i18n";
import { kindsFor } from "@/lib/set-targets";
import { sessionMinutes } from "@/lib/stats";
import { restoreSession, updateSession, useStore } from "@/lib/store";
import { symbolProps } from "@/lib/symbols";
import { display, useThemeColors } from "@/lib/theme";
import type { SessionEntry } from "@/lib/types";

/** Corrects a finished workout. Changes are kept as they are made, like in a plan; the menu takes them all back. */
export default function EditWorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const L = useL();
  const c = useThemeColors();
  const ex = useExercises();
  const toast = useToast();
  const session = useStore((s) => s.sessions.find((x) => x.id === id));
  const [before] = useState(session);
  const scale = useStore((s) => session?.training?.effort ?? s.settings.effort);
  const own = useStore((s) => s.settings);
  const [asked, setAsked] = useState<string | null>(null);

  if (!session) {
    return (
      <View className="flex-1">
        <Stack.Screen options={{ title: "" }} />
        <EmptyState title={L("Allenamento non trovato", "Workout not found")} action={{ label: L("Torna alla Home", "Back to Home"), onPress: () => router.replace("/") }} />
      </View>
    );
  }

  // Those this workout was done with too, whatever Options say now.
  const kinds = kindsFor(own, [...(before?.kinds ?? []), ...(before?.entries.flatMap((e) => e.sets.map(markNow)) ?? [])]);
  const close = () => (router.canGoBack() ? router.back() : router.replace(`/history/${session.id}`));
  const setEntry = (i: number, fn: (e: SessionEntry) => SessionEntry) =>
    updateSession(session.id, (s) => ({ ...s, entries: s.entries.map((e, n) => (n === i ? fn(e) : e)) }));
  const move = (d: Date) => {
    const start = Math.min(d.getTime(), Date.now());
    if (Number.isFinite(start)) updateSession(session.id, (s) => ({ ...s, start, end: start + ((s.end ?? s.start) - s.start) }));
  };

  return (
    <Page footer={<BigButton label={L("Fatto", "Done")} onPress={close} />}>
      <Stack.Screen options={{ title: L("Modifica", "Edit") }} />
      {before && before !== session ? (
        <HeaderActions actions={[{ icon: "ellipsis.circle", label: L("Altro", "More"), menu: [{ label: L("Annulla le modifiche", "Undo changes"), icon: "arrow.uturn.backward", onPress: () => { restoreSession(before); close(); } }] }]} />
      ) : (
        <HeaderActions actions={[]} />
      )}
      <Panel className="gap-stack">
        <Input accessibilityLabel={L("Nome dell'allenamento", "Workout name")} value={session.title} onChangeText={(title) => updateSession(session.id, (s) => ({ ...s, title }))} placeholder={L("Allenamento libero", "Free workout")} />
        <DateField label={L("Data", "Date")} value={new Date(session.start)} onChange={move} />
        <DateField label={L("Inizio", "Start")} mode="time" value={new Date(session.start)} onChange={move} />
        <View className="flex-row items-center gap-stack">
          <Text className="flex-1">{L("Durata", "Time")}</Text>
          <NumField value={sessionMinutes(session)} onChange={(n) => updateSession(session.id, (s) => ({ ...s, end: s.start + Math.max(1, Math.round(n)) * 60_000 }))} label={L("Durata in minuti", "Time in minutes")} />
          <Text variant="caption">min</Text>
        </View>
      </Panel>

      <View className="mt-inset">
        {session.entries.map((entry, i) => {
          const name = ex.name(entry.exId, entry.exName);
          return (
            <Panel key={`${entry.exId}-${i}`} className="mb-inset px-item py-item">
              <View className="flex-row items-center">
                <RNText className="flex-1 text-foreground" style={{ fontFamily: display.bold, fontSize: 24, lineHeight: 29 }} numberOfLines={2}>{name}</RNText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={L(`Rimuovi ${name}`, `Remove ${name}`)}
                  onPress={() => {
                    updateSession(session.id, (s) => ({ ...s, entries: s.entries.filter((_, n) => n !== i) }));
                    toast.show({ message: L("Esercizio rimosso", "Exercise removed"), action: { label: L("Annulla", "Undo"), onPress: () => updateSession(session.id, (s) => ({ ...s, entries: [...s.entries.slice(0, i), entry, ...s.entries.slice(i)] })) } });
                  }}
                  className="items-center justify-center rounded-full active:bg-secondary"
                  style={{ width: 44, height: 44 }}
                >
                  <SymbolView {...symbolProps("xmark")} size={20} tintColor={c.mutedForeground} />
                </Pressable>
              </View>
              {entry.sets.map((set, j) => (
                <View key={j}>
                <View className="mb-stack flex-row items-center gap-stack">
                  <SetMark marks={entry.sets.map(markNow)} at={j} kinds={kinds} onMark={entry.circuit ? undefined : (m) => setEntry(i, (e) => ({ ...e, sets: e.sets.map((x, n) => (n === j ? { ...x, ...markPatch(m) } : x)) }))} />
                  <SetFields set={set} n={j + 1} onChange={(patch) => setEntry(i, (e) => ({ ...e, sets: e.sets.map((x, n) => (n === j ? { ...x, ...patch } : x)) }))} />
                  <View className="flex-1" />
                  {entry.sets.length > 1 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={L(`Elimina serie ${j + 1}`, `Delete set ${j + 1}`)}
                      onPress={() => setEntry(i, (e) => ({ ...e, sets: e.sets.filter((_, n) => n !== j) }))}
                      className="items-center justify-center rounded-full active:bg-secondary"
                      style={{ width: 44, height: 44 }}
                    >
                      <SymbolView {...symbolProps("trash")} size={20} tintColor={c.mutedForeground} />
                    </Pressable>
                  ) : null}
                </View>
                {scale && !set.warm ? <EffortLine set={set} n={j + 1} scale={scale} open={asked === `${i}-${j}`} onOpen={(o) => setAsked(o ? `${i}-${j}` : null)} onChange={(effort) => setEntry(i, (e) => ({ ...e, sets: e.sets.map((x, n) => (n === j ? { ...x, effort } : x)) }))} /> : null}
                </View>
              ))}
              <View className="flex-row">
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setEntry(i, (e) => ({ ...e, sets: [...e.sets, { ...(e.sets[e.sets.length - 1] ?? { w: 0, r: 0 }), warm: undefined, effort: undefined, done: true }] }))}
                  className="min-h-[44px] justify-center rounded-control bg-secondary px-4 active:opacity-70"
                >
                  <Text className="text-[15px] font-semibold">+ {L("Serie", "Set")}</Text>
                </Pressable>
              </View>
              <Input className="mt-stack" placeholder={L("Nota", "Note")} value={entry.note ?? ""} onChangeText={(note) => setEntry(i, (e) => ({ ...e, note: note || undefined }))} />
            </Panel>
          );
        })}
        <View className="gap-stack px-margin">
          <BigButton tone="quiet" label={L("+ Esercizio", "+ Exercise")} onPress={() => go(`/exercise-picker?mode=history&sessionId=${session.id}`)} />
          <Input placeholder={L("Nota sull'allenamento", "Workout note")} value={session.note ?? ""} onChangeText={(note) => updateSession(session.id, (s) => ({ ...s, note: note || undefined }))} />
        </View>
      </View>
    </Page>
  );
}
