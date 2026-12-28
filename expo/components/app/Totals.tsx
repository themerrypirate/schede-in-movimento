import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import { type Lang, useL } from "@/lib/i18n";
import { fmtNum, startOfWeek, streak, totals, trainedDays } from "@/lib/stats";
import type { Session } from "@/lib/types";

import { TrainingGrid } from "./TrainingGrid";
import { Figure } from "./ui";

function Tile({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View className="flex-1 rounded-card bg-card p-inset" accessible accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ""}`}>
      <Text variant="caption" className="mb-inline uppercase" style={{ letterSpacing: 1.5 }}>{label}</Text>
      <Figure value={value} unit={unit} size={36} />
    </View>
  );
}

/** Consistency squares with the current streak, then the all-time totals in four tiles. */
export function Totals({ sessions, now, lang }: { sessions: Session[]; now: number; lang: Lang }) {
  const L = useL();
  const trained = trainedDays(sessions);
  const run = streak(trained, now);
  const week = startOfWeek(now);
  const thisWeek = [...trained].filter((t) => t >= week).length;
  const t = totals(sessions);
  return (
    <View>
      <TrainingGrid
        trained={trained}
        now={now}
        lang={lang}
        label={(n, w) => L(`${n} allenamenti nelle ultime ${w} settimane`, `${n} workouts in the last ${w} weeks`)}
      />
      <View className="mt-stack flex-row items-center px-margin">
        <Text className="flex-1 font-semibold">{run === 1 ? L("Serie di 1 giorno", "1-day streak") : L(`Serie di ${run} giorni`, `${run}-day streak`)}</Text>
        <Text variant="caption">{L(`${thisWeek} questa settimana`, `${thisWeek} this week`)}</Text>
      </View>
      <View className="mt-inset gap-stack px-margin">
        <View className="flex-row gap-stack">
          <Tile label={L("Sessioni", "Sessions")} value={String(t.sessions)} />
          <Tile label={L("Serie", "Sets")} value={String(t.sets)} />
        </View>
        <View className="flex-row gap-stack">
          <Tile label={L("Tempo", "Time")} value={fmtNum(t.minutes < 600 ? Math.round(t.minutes / 6) / 10 : Math.round(t.minutes / 60))} unit="h" />
          <Tile label={L("Sollevato", "Lifted")} value={fmtNum(t.volume < 100_000 ? Math.round(t.volume / 100) / 10 : Math.round(t.volume / 1000))} unit="t" />
        </View>
      </View>
    </View>
  );
}
