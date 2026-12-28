import { router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { ScrollView, Text as RNText, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BigButton, Group, Row, SectionTitle } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { type DayMark, MonthGrid } from "@/components/ui/MonthGrid";
import { useToast } from "@/components/ui/Toast";
import { fmtDate, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { dayKey, keyToTime, sessionMinutes } from "@/lib/stats";
import { addPlan, setSchedule, useStore } from "@/lib/store";
import { symbolProps } from "@/lib/symbols";
import { display, space, useThemeColors } from "@/lib/theme";

/** The month: full marks on the days trained, faint ones on the days a routine is planned. Pick a day, then its routine. */
export default function CalendarScreen() {
  const { date, routine } = useLocalSearchParams<{ date?: string; routine?: string }>();
  const L = useL();
  const lang = useLang();
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const plans = useStore((s) => s.plans);
  const sessions = useStore((s) => s.sessions);
  const schedule = useStore((s) => s.schedule);
  const now = new Date();
  const today = dayKey(now.getTime());
  const [sel, setSel] = useState(date ?? today);
  const routines = plans.filter((p) => p.routine);
  const assigning = routines.find((p) => p.id === routine);

  const marks = useMemo(() => {
    const out: Record<string, DayMark> = {};
    for (const [key, id] of Object.entries(schedule)) {
      const p = plans.find((x) => x.routine && x.id === id);
      if (p) out[key] = { level: 1, label: L(`in programma: ${p.name}`, `planned: ${p.name}`) };
    }
    for (const s of sessions) if (s.end) out[dayKey(s.start)] = { level: 3, label: L("allenamento fatto", "workout done") };
    return out;
  }, [schedule, plans, sessions, L]);

  const put = (key: string, id: string | null) => {
    const before = schedule[key] ?? null;
    setSchedule(key, id);
    const p = routines.find((x) => x.id === id);
    toast.show({
      message: p ? L(`«${p.name}» il ${fmtDate(keyToTime(key), lang)}`, `"${p.name}" on ${fmtDate(keyToTime(key), lang)}`) : L("Giorno liberato", "Day cleared"),
      action: { label: L("Annulla", "Undo"), onPress: () => setSchedule(key, before) },
    });
  };
  const select = (key: string) => {
    setSel(key);
    // Opened from a routine: a tap on a day puts that routine there.
    if (assigning && key >= today && schedule[key] !== assigning.id) put(key, assigning.id);
  };

  const done = sessions.filter((s) => s.end && dayKey(s.start) === sel);
  const assigned = schedule[sel];
  const from = { year: now.getFullYear() - 1, month: now.getMonth() };
  const to = new Date(now.getFullYear(), now.getMonth() + 6, 1);
  const shown = new Date(keyToTime(sel));

  return (
    <ScrollView className="flex-1 bg-background" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: insets.bottom + space.group }]}>
      <Stack.Screen options={{ title: L("Calendario", "Calendar") }} />
      {assigning ? (
        <View className="mb-item px-margin">
          <Text variant="caption">{L(`Tocca un giorno per metterci «${assigning.name}».`, `Tap a day to put "${assigning.name}" on it.`)}</Text>
        </View>
      ) : null}
      <MonthGrid
        marks={marks}
        selected={sel}
        onSelect={select}
        allowFuture
        today={now}
        initialMonth={{ year: shown.getFullYear(), month: shown.getMonth() }}
        range={{ from, to: { year: to.getFullYear(), month: to.getMonth() } }}
        firstWeekday={1}
        onTint={c.primaryForeground}
      />

      <View className="mt-item px-margin">
        <RNText className="capitalize text-foreground" style={{ fontFamily: display.bold, fontSize: 28, lineHeight: 34 }}>
          {fmtDate(keyToTime(sel), lang, true)}
        </RNText>
      </View>

      {done.length > 0 ? (
        <>
          <SectionTitle className="mb-stack mt-inset">{L("Fatto", "Done")}</SectionTitle>
          <Group>
            {done.map((s, i) => (
              <Row key={s.id} title={s.title || L("Allenamento libero", "Free workout")} detail={`${sessionMinutes(s)} min`} onPress={() => router.push(`/history/${s.id}`)} chevron last={i === done.length - 1} />
            ))}
          </Group>
        </>
      ) : null}

      {sel >= today ? (
        <>
          <SectionTitle className="mb-stack mt-inset">{L("Routine del giorno", "Routine for the day")}</SectionTitle>
          {routines.length === 0 ? (
            <View className="gap-item px-margin">
              <Text variant="caption">{L("Non hai ancora routine da mettere in calendario.", "You have no routines to put on the calendar yet.")}</Text>
              <BigButton label={L("Nuova routine", "New routine")} onPress={() => router.push(`/plan/${addPlan(L("Nuova routine", "New routine"), true).id}`)} />
            </View>
          ) : (
            <Group>
              {routines.map((p, i) => {
                const on = assigned === p.id;
                return (
                  <View key={p.id} accessibilityState={{ selected: on }}>
                    <Row
                      title={p.name || L("Routine senza nome", "Untitled routine")}
                      detail={L(`${p.days[0]?.items.length ?? 0} esercizi`, `${p.days[0]?.items.length ?? 0} exercises`)}
                      right={on ? <SymbolView {...symbolProps("checkmark")} size={20} tintColor={c.primary} /> : undefined}
                      onPress={() => put(sel, on ? null : p.id)}
                      last={i === routines.length - 1}
                    />
                  </View>
                );
              })}
            </Group>
          )}
        </>
      ) : done.length === 0 ? (
        <View className="mt-stack px-margin">
          <Text variant="caption">{L("Nessun allenamento in questo giorno.", "No workout on this day.")}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}
