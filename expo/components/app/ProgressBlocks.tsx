import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import { go } from "@/lib/go";
import { useExercises } from "@/lib/hooks";
import { useL } from "@/lib/i18n";
import { DAY, fmtDelta, fmtNum, repsUnit, sessionReps, sessionSets, sessionVolume, some, topExercises, weeklyVolume } from "@/lib/stats";
import type { Session } from "@/lib/types";

import { LineChart } from "./LineChart";
import { Disclosure, Figure, Group, Panel, Row } from "./ui";

/** What a workout adds up to, for a list: the kilos lifted or, without weights, the repetitions. */
export function WorkFigure({ session }: { session: Session }) {
  const volume = sessionVolume(session);
  const reps = volume ? 0 : sessionReps(session);
  return volume || reps ? <Figure value={fmtNum(volume || reps)} unit={volume ? "kg" : repsUnit(reps)} size={22} /> : null;
}

/** Figures, the weekly volume line and the most trained exercises: the same for the person and for each client. */
/** `boxed` sets the figures and the line in one outlined box. */
export function ProgressBlocks({ sessions, client, days = 30, maxes = true, boxed }: { sessions: Session[]; client?: string; days?: number; maxes?: boolean; boxed?: boolean }) {
  const L = useL();
  const now = Date.now();
  const done = sessions.filter((s) => s.end);
  const month = done.filter((s) => s.start >= now - days * DAY);
  const span = Math.max(4, Math.round(days / 7));
  const weeks = weeklyVolume(done, span, now);
  // Someone who trains without weights has no kilos to show: the sets say it better than a zero.
  const volume = month.reduce((a, s) => a + sessionVolume(s), 0);
  const sets = month.reduce((a, s) => a + sessionSets(s), 0);
  const light = volume === 0 && sets > 0;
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
          <Text variant="caption">{light ? L("Serie", "Sets") : L("Volume", "Volume")}</Text>
          {light ? <Figure value={fmtNum(sets)} size={40} /> : <Figure value={fmtNum(Math.round(volume / 100) / 10)} unit="t" size={40} />}
        </View>
      </View>
      {done.length > 1 && weeks.some((w) => w.y > 0) ? (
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
              onPress={() => go(`/exercise/${t.exId}${client ? `?client=${client}` : ""}`)}
              chevron
              last={i === top.length - 1}
            />
          );
        })}
      </List>
    </Disclosure>
  );
}
