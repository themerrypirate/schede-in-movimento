import { useState } from "react";
import { type DimensionValue, Pressable, TextInput } from "react-native";

import { TimeField } from "@/components/app/TimeField";
import { Text } from "@/components/ui/Text";
import { useL } from "@/lib/i18n";
import { isMax, isTimed, MAX, MAX_TIME, tidyReps, timeOf, timeText } from "@/lib/reps";
import { display, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** What a set asks for: repetitions ("8", "6-8") or a time, and beside it "Max", to failure. */
export function RepsField({ value, onChange, name = "", width = 76 }: { value: string; onChange: (reps: string) => void; name?: string; width?: DimensionValue }) {
  const L = useL();
  const c = useThemeColors();
  // Someone may write "30 sec" by hand: it turns into a time when they leave the field, not under their fingers.
  const [typing, setTyping] = useState(false);
  const max = isMax(value);
  const timed = isTimed(value);
  const minutes = timeOf(value);
  return (
    <>
      {!typing && (value === MAX_TIME || minutes !== undefined) ? (
        <TimeField value={minutes ?? 0} onChange={(m) => onChange(timeText(m))} label={L(`Tempo${name}`, `Time${name}`)} placeholder={max ? MAX : "0:00"} width={width} />
      ) : (
        <TextInput
          accessibilityLabel={L(`Ripetizioni${name}`, `Reps${name}`)}
          value={max ? "" : value}
          onFocus={() => setTyping(true)}
          onChangeText={onChange}
          onBlur={() => {
            setTyping(false);
            if (tidyReps(value) !== value) onChange(tidyReps(value));
          }}
          placeholder={max ? MAX : "8-10"}
          placeholderTextColor={max ? c.foreground : c.mutedForeground}
          selectTextOnFocus
          className="rounded-control bg-input text-center"
          style={{ width, flexShrink: 1, minWidth: 0, minHeight: 44, paddingVertical: 4, fontFamily: display.bold, fontSize: 24, color: c.foreground }}
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: max }}
        accessibilityLabel={L(`Al massimo${name}`, `To failure${name}`)}
        onPress={() => onChange(max ? (timed ? timeText(1) : "10") : timed ? MAX_TIME : MAX)}
        className={cn("items-center justify-center rounded-control active:opacity-70", max ? "bg-foreground" : "bg-secondary")}
        style={{ width: 44, height: 44 }}
      >
        <Text className={cn("text-[15px] font-semibold", max ? "text-background" : "text-foreground")}>Max</Text>
      </Pressable>
    </>
  );
}
