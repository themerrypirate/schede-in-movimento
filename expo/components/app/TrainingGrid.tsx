import { Text as RNText, useWindowDimensions, View } from "react-native";

import { FlameFill } from "@/components/app/Flame";
import { type Lang } from "@/lib/i18n";
import { READABLE_WIDTH } from "@/lib/layout";
import { DAY, startOfDay, startOfWeek } from "@/lib/stats";
import { space, useThemeColors } from "@/lib/theme";

const GAP = 4;
const TARGET = 20;

function monthLabel(t: number, lang: Lang) {
  const m = new Date(t).toLocaleDateString(lang, { month: "short" }).replace(".", "");
  return m.charAt(0).toUpperCase() + m.slice(1);
}

/** The past weeks as small squares, one column per week, Monday on top; a square lights up on a day with a workout. */
/** `inset` is the padding of the box it sits in, taken off the width; without one it keeps the screen margin itself. */
export function TrainingGrid({ trained, now, lang, label, inset = 0 }: { trained: Set<number>; now: number; lang: Lang; label: (count: number, weeks: number) => string; inset?: number }) {
  const c = useThemeColors();
  const win = useWindowDimensions();
  const width = Math.min(win.width, READABLE_WIDTH) - space.margin * 2 - inset * 2 - (inset ? 2 : 0);
  const cols = Math.max(8, Math.min(26, Math.floor((width + GAP) / (TARGET + GAP))));
  const cell = Math.floor((width - GAP * (cols - 1)) / cols);
  // What the whole squares leave over goes between the columns, so both sides end flush.
  const gap = (width - cell * cols) / (cols - 1);
  const today = startOfDay(now);
  const thisWeek = startOfWeek(now);

  // Noon keeps a day on its date across daylight-saving changes.
  const dayAt = (col: number, row: number) => {
    const d = new Date(thisWeek);
    d.setDate(d.getDate() - (cols - 1 - col) * 7 + row);
    return startOfDay(d.getTime() + DAY / 2);
  };
  let count = 0;
  const columns = Array.from({ length: cols }, (_, col) =>
    Array.from({ length: 7 }, (_, row) => {
      const t = dayAt(col, row);
      const lit = trained.has(t);
      if (lit) count++;
      return { t, lit, future: t > today, today: t === today };
    }),
  );

  return (
    <View className={inset ? undefined : "px-margin"} accessible accessibilityLabel={label(count, cols)}>
      <View style={{ height: 20 * Math.max(1, win.fontScale) }}>
        {columns.map((week, col) => {
          const first = week.find((d) => new Date(d.t).getDate() === 1);
          if (!first || col > cols - 3) return null;
          return (
            <RNText key={col} numberOfLines={1} className="text-muted-foreground" style={{ position: "absolute", left: col * (cell + gap), fontSize: 13, lineHeight: 18}}>
              {monthLabel(first.t, lang)}
            </RNText>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", gap }}>
        {columns.map((week, col) => (
          <View key={col} style={{ gap: GAP }}>
            {week.map((d) => (
              <View
                key={d.t}
                className={d.lit ? "flame-spark" : "bg-secondary"}
                style={{ width: cell, height: cell, borderRadius: 5, opacity: d.future ? 0.4 : 1, borderWidth: d.today ? 2 : 0, borderColor: c.foreground }}
              >
                {d.lit ? <FlameFill radius={d.today ? 3 : 5} /> : null}
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}
