import { useState } from "react";
import { ScrollView, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { fmtDate, MEASURE_NAMES, pick, useL, useLang } from "@/lib/i18n";
import { keysIn, seriesOf } from "@/lib/measures";
import { fmtDelta, fmtNum } from "@/lib/stats";
import type { Measure, MeasureKey } from "@/lib/types";

import { LineChart } from "./LineChart";
import { Chip, Figure } from "./ui";

/** One measurement: its latest value, the change since the first and the line. Up or down is only said, never judged. */
export function MeasureTrend({ measures, kind, size = 48, height = 120 }: { measures: Measure[]; kind: MeasureKey; size?: number; height?: number }) {
  const L = useL();
  const lang = useLang();
  const series = seriesOf(measures, kind);
  const latest = series[series.length - 1];
  if (!latest) return <Text variant="caption">{L("Ancora nessun valore per questa misura.", "No value for this measurement yet.")}</Text>;
  const unit = MEASURE_NAMES[kind][2];
  const delta = Math.round((latest.y - series[0].y) * 10) / 10;
  return (
    <>
      <Figure value={fmtNum(latest.y)} unit={unit} size={size} />
      <Text variant="caption">
        {fmtDate(latest.x, lang)}
        {delta ? ` · ${fmtDelta(delta)} ${unit} ${L("dall'inizio", "since the start")}` : ""}
      </Text>
      {series.length > 1 ? (
        <View className="mt-item">
          <LineChart data={series} format={(y) => `${fmtNum(y)} ${unit}`} label={pick(MEASURE_NAMES[kind], lang)} height={height} />
        </View>
      ) : null}
    </>
  );
}

/** The measurements to pick from, in one row. */
export function MeasureChips({ keys, value, onChange, className }: { keys: readonly MeasureKey[]; value: MeasureKey; onChange: (k: MeasureKey) => void; className: string }) {
  const lang = useLang();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerClassName={className}>
      {keys.map((k) => (
        <Chip key={k} label={pick(MEASURE_NAMES[k], lang)} selected={value === k} onPress={() => onChange(k)} />
      ))}
    </ScrollView>
  );
}

/** Weight and measurements in a box: the same for the person and for each client. Only what was measured is offered. */
export function BodyTrend({ measures }: { measures: Measure[] }) {
  const keys = keysIn(measures);
  const [picked, setPicked] = useState<MeasureKey>("weight");
  const kind = keys.includes(picked) ? picked : keys[0];
  if (!kind) return null;
  return (
    <View>
      {keys.length > 1 ? <MeasureChips keys={keys} value={kind} onChange={setPicked} className="gap-stack px-inset pb-item" /> : null}
      <View className="px-inset">
        <MeasureTrend measures={measures} kind={kind} />
      </View>
    </View>
  );
}
