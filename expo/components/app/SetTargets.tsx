import { View } from "react-native";

import { NumField } from "@/components/app/NumField";
import { RepsField } from "@/components/app/RepsField";
import { SetMark } from "@/components/app/SetMark";
import { Text } from "@/components/ui/Text";
import { useL } from "@/lib/i18n";
import type { Mark, SetTarget } from "@/lib/types";

/** A plan's exercise set by set (or round by round): repetitions or time, and kilos; a set can be marked as one of these `kinds`. */
export function SetTargets({ each, rounds, kinds, onChange }: { each: SetTarget[]; rounds: boolean; kinds: Mark[]; onChange: (index: number, patch: Partial<SetTarget>) => void }) {
  const L = useL();
  return (
    <View className="mt-stack gap-stack">
      {each.map((t, i) => {
        const name = rounds ? L(` giro ${i + 1}`, ` round ${i + 1}`) : L(` serie ${i + 1}`, ` set ${i + 1}`);
        return (
          <View key={i} className="flex-row items-center gap-stack">
            <SetMark marks={rounds ? each.map(() => undefined) : each.map((x) => x.mark)} at={i} kinds={kinds} onMark={rounds ? undefined : (mark) => onChange(i, { mark })} />
            <RepsField value={t.reps} onChange={(reps) => onChange(i, { reps })} name={name} />
            <NumField value={t.weight ?? 0} onChange={(w) => onChange(i, { weight: w || undefined })} label={L(`Peso${name}`, `Weight${name}`)} width={76} />
            <Text variant="caption" numberOfLines={1} style={{ flexShrink: 0 }}>kg</Text>
          </View>
        );
      })}
    </View>
  );
}
