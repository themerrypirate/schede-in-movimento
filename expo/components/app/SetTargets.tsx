import { useState } from "react";
import { TextInput, View } from "react-native";

import { NumField } from "@/components/app/NumField";
import { Figure } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { minutesOf } from "@/lib/exercises";
import { useL } from "@/lib/i18n";
import { display, useThemeColors } from "@/lib/theme";
import type { SetTarget } from "@/lib/types";

/** Just minutes ("1,5 min"), so a number is all there is to type; a range such as "5-10 min" stays text. */
const plainMinutes = (reps: string) => /^\s*\d+([.,]\d+)?\s*min\s*$/i.test(reps);

/** A plan's exercise set by set (or round by round): repetitions or minutes, and kilos. */
export function SetTargets({ each, rounds, onChange }: { each: SetTarget[]; rounds: boolean; onChange: (index: number, patch: Partial<SetTarget>) => void }) {
  const L = useL();
  return (
    <View className="mt-stack gap-stack">
      {each.map((t, i) => (
        <TargetRow key={i} target={t} name={rounds ? L(`giro ${i + 1}`, `round ${i + 1}`) : L(`serie ${i + 1}`, `set ${i + 1}`)} n={i + 1} onChange={(patch) => onChange(i, patch)} />
      ))}
      {each.some((t) => minutesOf(t.reps) != null) ? null : <Text variant="caption">{L("A tempo? Scrivi per esempio 1 min al posto delle ripetizioni.", "Timed? Write for example 1 min instead of the reps.")}</Text>}
    </View>
  );
}

function TargetRow({ target, name, n, onChange }: { target: SetTarget; name: string; n: number; onChange: (patch: Partial<SetTarget>) => void }) {
  const L = useL();
  const c = useThemeColors();
  // Decided once: the field must not change under the fingers of someone writing "1 min".
  const [timed] = useState(() => plainMinutes(target.reps));
  const minutes = timed && plainMinutes(target.reps);
  return (
    <View className="flex-row items-center gap-stack">
      <View style={{ width: 20 }}>
        <Figure value={String(n)} size={22} color={c.mutedForeground} />
      </View>
      {minutes ? (
        <NumField value={minutesOf(target.reps) ?? 0} onChange={(m) => onChange({ reps: `${m} min` })} label={L(`Minuti ${name}`, `Minutes ${name}`)} width={76} />
      ) : (
        <TextInput
          accessibilityLabel={L(`Ripetizioni ${name}`, `Reps ${name}`)}
          value={target.reps}
          onChangeText={(reps) => onChange({ reps })}
          placeholder="8-10"
          placeholderTextColor={c.mutedForeground}
          selectTextOnFocus
          className="rounded-control bg-input text-center"
          style={{ width: 76, flexShrink: 1, minWidth: 0, minHeight: 44, paddingVertical: 4, fontFamily: display.bold, fontSize: 24, color: c.foreground }}
        />
      )}
      <Text variant="caption" numberOfLines={1} style={{ width: 28, flexShrink: 0 }}>{minutes ? "min" : minutesOf(target.reps) != null ? "" : "rep"}</Text>
      <NumField value={target.weight ?? 0} onChange={(w) => onChange({ weight: w || undefined })} label={L(`Peso ${name}`, `Weight ${name}`)} width={76} />
      <Text variant="caption" numberOfLines={1} style={{ flexShrink: 0 }}>kg</Text>
    </View>
  );
}
