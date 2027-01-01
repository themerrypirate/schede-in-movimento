import { router } from "expo-router";
import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import { useExercises } from "@/lib/hooks";
import { useL } from "@/lib/i18n";
import { DAY, fmtDelta, fmtNum, sessionVolume, some, topExercises, weeklyVolume } from "@/lib/stats";
import type { Session } from "@/lib/types";

import { LineChart } from "./LineChart";
import { Disclosure, Figure, Group, Panel, Row } from "./ui";

/** Figures, the weekly volume line and the most trained exercises: the same for the person and for each client. */
/** `boxed` sets the figures and the line in one outlined box. */
export function ProgressBlocks({ sessions, client, days = 30, maxes = true, boxed }: { sessions: Session[]; client?: string; days?: number; maxes?: boolean; boxed?: boolean }) {
  const L = useL();
  const now = Date.now();
  const done = sessions.filter((s) => s.end);
  const month = done.filter((s) => s.start >= now - days * DAY);
  const span = Math.max(4, Math.round(days / 7));
  const weeks = weeklyVolume(done, span, now);
  const Box = boxed ? Panel : View;
  const side = boxed ? "" : "px-margin";
  return (
    <View>
      <Box>
      <View className={`flex-row gap-group ${side}`}>
        <View>
          <Text variant="caption">{L(`Ultimi ${days} giorni`, `Last ${days} days`)}</Text>
          <Figure value={String(month.length)} unit={month.length === 1 ? L("allenamento", "workout") : L("allenamenti", "workouts")} size={40} />
        </View>
        <View>
          <Text variant="caption">{L("Volume", "Volume")}</Text>
          <Figure value={fmtNum(Math.round(month.reduce((a, s) => a + sessionVolume(s), 0) / 100) / 10)} unit="t" size={40} />
        </View>
      </View>
      {done.length > 1 ? (
        <View className={`mt-inset ${side}`}>
          <Text variant="caption" className="mb-inline">{L(`Volume a settimana, ultime ${span}`, `Volume per week, last ${span}`)}</Text>
          <LineChart data={weeks} format={(y) => `${fmtNum(Math.round(y / 100) / 10)} t`} label={L("Volume a settimana", "Volume per week")} height={120} zero />
        </View>
      ) : null}
      </Box>
      {maxes ? <Maxes sessions={sessions} client={client} className={boxed ? "mt-item" : "mt-group"} boxed={boxed} /> : null}
    </View>
  );
}

/** The most trained exercises with their estimated one-rep max, closed until tapped. */
export function Maxes({ sessions, client, className, boxed }: { sessions: Session[]; client?: string; className?: string; boxed?: boolean }) {
  const L = useL();
  const ex = useExercises();
  const top = topExercises(sessions.filter((s) => s.end), 5);
  if (top.length === 0) return null;
  const List = boxed ? View : Group;
  return (
    <Disclosure boxed={boxed} className={className} title={L("Massimali stimati", "Estimated maxes")} summary={L(some(top.length, "esercizio", "esercizi"), some(top.length, "exercise", "exercises"))}>
      <List>
        {top.map((t, i) => {
          const delta = Math.round((t.last - t.first) * 10) / 10;
          return (
            <Row
              key={t.exId}
              title={ex.name(t.exId, t.name)}
              detail={`${L(some(t.count, "volta", "volte"), some(t.count, "time", "times"))}${delta ? ` · ${fmtDelta(delta)} kg` : ""}`}
              right={<Figure value={fmtNum(Math.round(t.last))} unit="kg" size={22} />}
              onPress={() => router.push(`/exercise/${t.exId}${client ? `?client=${client}` : ""}`)}
              chevron
              last={i === top.length - 1}
            />
          );
        })}
      </List>
    </Disclosure>
  );
}
