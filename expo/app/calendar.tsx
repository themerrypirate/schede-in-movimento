import { Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { ScrollView, Text as RNText, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Group, melt, Row, SectionTitle } from "@/components/app/ui";
import { SegmentedControl } from "@/components/native";
import { useNow } from "@/components/native/useNow";
import { Text } from "@/components/ui/Text";
import { type DayMark, MonthGrid } from "@/components/ui/MonthGrid";
import { useToast } from "@/components/ui/Toast";
import { go } from "@/lib/go";
import { fmtDate, fmtDayTitle, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { dayKey, dayTitle, keyToTime, resolveSlot, sameSlot, sessionMinutes, some } from "@/lib/stats";
import { addPlan, myPlans, setSchedule, useStore } from "@/lib/store";
import { symbolProps } from "@/lib/symbols";
import { display, onFlame, space, useThemeColors } from "@/lib/theme";
import type { Slot } from "@/lib/types";
import { cn } from "@/lib/utils";

type Kind = "routine" | "plan" | "free";

/** The month: full marks on the days trained, faint ones on the days a routine is planned. Pick a day, then its routine. */
export default function CalendarScreen() {
  const { date, routine } = useLocalSearchParams<{ date?: string; routine?: string }>();
  const L = useL();
  const lang = useLang();
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const plans = useStore(myPlans);
  const sessions = useStore((s) => s.sessions);
  const schedule = useStore((s) => s.schedule);
  useNow("hour");
  const now = new Date();
  const today = dayKey(now.getTime());
  const [sel, setSel] = useState(date ?? today);
  // Which kind of workout the list under the day offers; null follows what the day already holds.
  const [picked, setPicked] = useState<Kind | null>(null);
  const routines = plans.filter((p) => p.routine);
  const assigning = routines.find((p) => p.id === routine);

  const slotName = (slot: Slot | null | undefined): string | null => {
    const r = resolveSlot(slot ?? undefined, plans);
    if (!r) return null;
    return r.kind === "free" ? L("Allenamento libero", "Free workout") : r.kind === "routine" ? r.plan?.name ?? "" : r.plan && r.plan.days.length > 1 ? `${r.plan.name} · ${r.day?.name}` : r.plan?.name ?? "";
  };

  const marks = useMemo(() => {
    const out: Record<string, DayMark> = {};
    for (const [key, slot] of Object.entries(schedule)) {
      const name = slotName(slot);
      if (name) out[key] = { level: 1, label: L(`in programma: ${name}`, `planned: ${name}`) };
    }
    for (const s of sessions) if (s.end) out[dayKey(s.start)] = { level: 3, label: L("allenamento fatto", "workout done") };
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schedule, plans, sessions, L]);

  const put = (key: string, slot: Slot | null) => {
    const before = schedule[key] ?? null;
    setSchedule(key, slot);
    const name = slotName(slot);
    toast.show({
      message: name ? L(`«${name}» il ${fmtDate(keyToTime(key), lang)}`, `"${name}" on ${fmtDate(keyToTime(key), lang)}`) : L("Giorno liberato", "Day cleared"),
      action: { label: L("Annulla", "Undo"), onPress: () => setSchedule(key, before) },
    });
  };
  const select = (key: string) => {
    if (key !== sel) {
      setSel(key);
      setPicked(null);
    }
    // Opened from a routine: a tap on a day puts that routine there.
    if (assigning && key >= today && schedule[key]?.planId !== assigning.id) put(key, { planId: assigning.id });
  };

  const done = sessions.filter((s) => s.end && dayKey(s.start) === sel);
  const assigned = schedule[sel];
  const programs = plans.filter((p) => !p.routine && p.days.length > 0);
  // One row per thing that can go on the day; the one that is there carries the tick, and a second tap clears it.
  const choice = (key: string, title: string, detail: string, slot: Slot, last: boolean) => {
    const on = sameSlot(assigned, slot);
    return (
      <View key={key} accessibilityState={{ selected: on }}>
        <Row
          title={title}
          detail={detail}
          left={
            <View className={on ? "items-center justify-center rounded-full bg-primary" : "rounded-full border-2 border-muted-foreground"} style={{ width: 24, height: 24 }}>
              {on ? <SymbolView {...symbolProps("checkmark")} size={14} tintColor={c.primaryForeground} /> : null}
            </View>
          }
          onPress={() => put(sel, on ? null : slot)}
          last={last}
        />
      </View>
    );
  };
  const held = resolveSlot(assigned, plans);
  const kind: Kind = picked ?? held?.kind ?? "routine";
  const count = (n: number) => L(some(n, "esercizio", "esercizi"), some(n, "exercise", "exercises"));
  // As far back as the first workout: an imported history can be years long.
  const oldest = new Date(sessions.reduce((a, s) => Math.min(a, s.start), new Date(now.getFullYear() - 1, now.getMonth(), 1).getTime()));
  const from = { year: Math.max(oldest.getFullYear(), now.getFullYear() - 30), month: oldest.getMonth() };
  const to = new Date(now.getFullYear(), now.getMonth() + 6, 1);
  const shown = new Date(keyToTime(sel));

  return (
    <ScrollView className={cn("flex-1", melt)} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: insets.bottom + space.group }]}>
      <Stack.Screen options={{ title: L("Calendario", "Calendar") }} />
      {assigning ? (
        <View className="mb-item px-margin">
          <Text variant="caption">{L(`Tocca un giorno per metterci «${assigning.name}».`, `Tap a day to put "${assigning.name}" on it.`)}</Text>
        </View>
      ) : null}
      <Group className="py-stack">
      <MonthGrid
        marks={marks}
        selected={sel}
        onSelect={select}
        allowFuture
        today={now}
        initialMonth={{ year: shown.getFullYear(), month: shown.getMonth() }}
        range={{ from, to: { year: to.getFullYear(), month: to.getMonth() } }}
        firstWeekday={1}
        onTint={onFlame}
      />
      </Group>

      <View className="mt-group px-margin">
        <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 28, lineHeight: 34 }}>
          {fmtDayTitle(keyToTime(sel), lang)}
        </RNText>
      </View>

      {done.length > 0 ? (
        <>
          <SectionTitle className="mb-stack mt-inset">{L("Fatto", "Done")}</SectionTitle>
          <Group>
            {done.map((s, i) => (
              <Row key={s.id} title={s.title || L("Allenamento libero", "Free workout")} detail={`${sessionMinutes(s)} min`} onPress={() => go(`/history/${s.id}`)} chevron last={i === done.length - 1} />
            ))}
          </Group>
        </>
      ) : null}

      {sel >= today ? (
        <>
          <View className="mt-stack px-margin">
            <Text variant="caption">{held ? L(`In programma: ${slotName(assigned)}`, `Planned: ${slotName(assigned)}`) : L("Niente in programma.", "Nothing planned.")}</Text>
          </View>
          <SectionTitle className="mb-stack mt-inset">{L("Assegna un allenamento", "Assign a workout")}</SectionTitle>
          <View className="mb-item px-margin">
            <SegmentedControl
              options={[
                { label: "Routine", value: "routine" },
                { label: L("Scheda", "Plan"), value: "plan" },
                { label: L("Libero", "Free"), value: "free" },
              ]}
              value={kind}
              onChange={(v) => setPicked(v as Kind)}
            />
          </View>
          {kind === "routine" ? (
            routines.length === 0 ? (
              <Group>
                <Row title={L("Nuova routine", "New routine")} detail={L("Non hai ancora routine: creane una", "You have no routines yet: create one")} onPress={() => go(() => `/plan/${addPlan(L("Nuova routine", "New routine"), true).id}`)} chevron last />
              </Group>
            ) : (
              <Group>{routines.map((p, i) => choice(p.id, p.name || L("Routine senza nome", "Untitled routine"), count(p.days[0]?.items.length ?? 0), { planId: p.id }, i === routines.length - 1))}</Group>
            )
          ) : kind === "plan" ? (
            programs.length === 0 ? (
              <Group>
                <Row title={L("Nuova scheda", "New plan")} detail={L("Non hai ancora schede: creane una", "You have no plans yet: create one")} onPress={() => go(() => `/plan/${addPlan(L("Nuova scheda", "New plan")).id}`)} chevron last />
              </Group>
            ) : (
              programs.map((p) => (
                <Group key={p.id} className="mb-item">
                  {p.days.map((d, i) => choice(d.id, dayTitle(p, d), p.days.length > 1 ? `${p.name} · ${count(d.items.length)}` : count(d.items.length), { planId: p.id, dayId: d.id }, i === p.days.length - 1))}
                </Group>
              ))
            )
          ) : (
            <Group>{choice("free", L("Allenamento libero", "Free workout"), L("Scegli gli esercizi mentre ti alleni", "Pick the exercises as you go"), {}, true)}</Group>
          )}
          <View className="mt-item px-margin">
            <Text variant="caption">{L("Tocca una voce per metterla su questo giorno; toccala di nuovo per toglierla.", "Tap an entry to put it on this day; tap it again to remove it.")}</Text>
          </View>
        </>
      ) : (
        <View className="mt-stack px-margin">
          <Text variant="caption">
            {done.length === 0 ? L("Nessun allenamento in questo giorno. ", "No workout on this day. ") : ""}
            {L("Puoi assegnare un allenamento solo a oggi o a un giorno futuro.", "You can assign a workout only to today or a future day.")}
          </Text>
        </View>
      )}
    </ScrollView>
  );
}
