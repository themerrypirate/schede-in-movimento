import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import { useL } from "@/lib/i18n";
import { fmtNum, totals } from "@/lib/stats";
import type { Session } from "@/lib/types";

import { cn } from "@/lib/utils";

import { Figure, glass } from "./ui";

function Tile({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View className={cn("flex-1 rounded-card p-inset", glass)} accessible accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ""}`}>
      <Text variant="caption" className="mb-inline uppercase" style={{ letterSpacing: 1.5 }}>{label}</Text>
      <Figure value={value} unit={unit} size={36} />
    </View>
  );
}

/** The all-time totals in four tiles. */
export function Totals({ sessions }: { sessions: Session[] }) {
  const L = useL();
  const t = totals(sessions);
  return (
    <View>
      <View className="gap-stack px-margin">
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
