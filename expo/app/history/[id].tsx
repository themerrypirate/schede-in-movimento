import { router, Stack, useLocalSearchParams } from "expo-router";
import { ScrollView, Text as RNText, View } from "react-native";

import { FlameMark } from "@/components/app/Flame";
import { BigButton, Figure, Group, Page, Panel } from "@/components/app/ui";
import { EmptyState, HeaderActions } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { useExercises } from "@/lib/hooks";
import { fmtDate, useL, useLang } from "@/lib/i18n";
import { clock } from "@/lib/reps";
import { fmtNum, sessionMinutes, sessionSets, sessionVolume } from "@/lib/stats";
import { removePlan, removeSession, restoreSession, saveAsRoutine, useStore } from "@/lib/store";
import { useNarrow } from "@/lib/layout";
import { display } from "@/lib/theme";

export default function HistoryScreen() {
  const { id, client, done } = useLocalSearchParams<{ id: string; client?: string; done?: string }>();
  const L = useL();
  const lang = useLang();
  const toast = useToast();
  const ex = useExercises();
  const big = useNarrow() ? 32 : 40;
  const own = useStore((s) => s.sessions);
  const clientRow = useStore((s) => s.clients.find((c) => c.id === client));
  const all = client ? clientRow?.sessions ?? [] : own;
  const session = all.find((s) => s.id === id);

  if (!session) {
    return (
      <View className="flex-1">
        <Stack.Screen options={{ title: "" }} />
        <EmptyState title={L("Allenamento non trovato", "Workout not found")} action={{ label: L("Torna alla Home", "Back to Home"), onPress: () => router.replace("/") }} />
      </View>
    );
  }

  const keep = () => {
    const made = saveAsRoutine(session, session.title || L("Nuova routine", "New routine"));
    toast.show({ message: L("Salvata tra le routine", "Saved to your routines"), action: { label: L("Annulla", "Undo"), onPress: () => removePlan(made.id) } });
  };

  // A record: the heaviest set of an exercise beats every earlier workout.
  const records = session.entries.filter((e) => {
    const top = Math.max(0, ...e.sets.filter((x) => x.done).map((x) => x.w));
    const before = all.filter((s) => s.start < session.start).flatMap((s) => s.entries.filter((x) => x.exId === e.exId).flatMap((x) => x.sets.filter((y) => y.done).map((y) => y.w)));
    return top > 0 && before.length > 0 && top > Math.max(...before);
  });

  return (
    <Page footer={done ? <BigButton label={L("Torna alla Home", "Back to Home")} onPress={() => router.replace("/")} /> : undefined}>
      <Stack.Screen options={{ title: clientRow ? clientRow.name : done ? "" : L("Allenamento", "Workout") }} />
      {!client ? (
        <HeaderActions
          actions={[{ icon: "pencil", label: L("Modifica", "Edit"), onPress: () => router.push(`/history-edit/${session.id}`) }, ...(done ? [] : [{
            icon: "ellipsis.circle" as const,
            label: L("Altro", "More"),
            menu: [{ label: L("Salva come routine", "Save as a routine"), icon: "plus" as const, onPress: keep }, {
              label: L("Elimina allenamento", "Delete workout"),
              icon: "trash" as const,
              destructive: true,
              onPress: () => {
                removeSession(session.id);
                router.back();
                toast.show({ message: L("Allenamento eliminato", "Workout deleted"), action: { label: L("Annulla", "Undo"), onPress: () => restoreSession(session) } });
              },
            }],
          }])]}
        />
      ) : null}
      <View className="px-margin">
        {done ? (
          <View className="mb-stack flex-row items-center gap-item">
            <FlameMark size={76} />
            <RNText className="flame-text text-primary" style={{ fontFamily: display.bold, fontSize: 72, lineHeight: 82, textTransform: "uppercase" }}>
              {L("Fatto!", "Done!")}
            </RNText>
          </View>
        ) : null}
        <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 30, lineHeight: 36 }}>
          {session.title || L("Allenamento libero", "Free workout")}
        </RNText>
        <Text variant="caption" className="capitalize">{fmtDate(session.start, lang, true)}</Text>
      </View>
      <Group className="mt-inset">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-6 p-inset">
        <View>
          <Text variant="caption">{L("Volume", "Volume")}</Text>
          <Figure value={fmtNum(sessionVolume(session))} unit="kg" size={big} />
        </View>
        <View>
          <Text variant="caption">{L("Serie", "Sets")}</Text>
          <Figure value={String(sessionSets(session))} size={big} />
        </View>
        <View>
          <Text variant="caption">{L("Durata", "Time")}</Text>
          <Figure value={String(sessionMinutes(session))} unit="min" size={big} />
        </View>
      </ScrollView>
      </Group>
      {records.length > 0 ? (
        <Panel className="glass-hot mt-inset flex-row items-center gap-item">
          <FlameMark size={34} />
          <View className="flex-1">
            <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 24, lineHeight: 29 }}>{L("Nuovo record", "New record")}</RNText>
            <Text variant="caption">{records.map((r) => ex.name(r.exId, r.exName)).join(", ")}</Text>
          </View>
        </Panel>
      ) : null}
      {session.note ? <View className="mt-inset px-margin"><Text>{session.note}</Text></View> : null}
      {session.entries.length > 0 ? (
      <Group className="my-inset">
        {session.entries.map((e, i) => (
          <View key={i} className={i ? "border-t-hairline border-border p-inset" : "p-inset"}>
            <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 24, lineHeight: 29 }}>{ex.name(e.exId, e.exName)}</RNText>
            <View className="flex-row flex-wrap gap-x-inset gap-y-inline">
              {e.sets.filter((x) => x.done).map((x, j) => (
                <View key={j} className="flex-row items-baseline">
                  {x.m == null || x.w ? (
                    <>
                      <Figure value={fmtNum(x.w)} unit="kg" size={22} />
                      <Text className="text-muted-foreground"> × </Text>
                    </>
                  ) : null}
                  {x.m == null ? <Figure value={String(x.r)} size={22} /> : <Figure value={clock(x.m)[0]} unit={clock(x.m)[1]} size={22} />}
                </View>
              ))}
            </View>
            {e.note ? <Text variant="caption">{e.note}</Text> : null}
          </View>
        ))}
      </Group>
      ) : null}
      {done && !client && !session.planId && session.entries.length > 0 ? (
        <View className="px-margin">
          <BigButton tone="quiet" label={L("Salva come routine", "Save as a routine")} onPress={keep} />
        </View>
      ) : null}
    </Page>
  );
}
