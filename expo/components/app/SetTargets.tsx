import { View } from "react-native";

import { NumField } from "@/components/app/NumField";
import { RepsField } from "@/components/app/RepsField";
import { Figure } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { useL } from "@/lib/i18n";
import { useThemeColors } from "@/lib/theme";
import type { SetTarget } from "@/lib/types";

/** A plan's exercise set by set (or round by round): repetitions or time, and kilos. */
export function SetTargets({ each, rounds, onChange }: { each: SetTarget[]; rounds: boolean; onChange: (index: number, patch: Partial<SetTarget>) => void }) {
  const L = useL();
  const c = useThemeColors();
  return (
    <View className="mt-stack gap-stack">
      {each.map((t, i) => {
        const name = rounds ? L(` giro ${i + 1}`, ` round ${i + 1}`) : L(` serie ${i + 1}`, ` set ${i + 1}`);
        return (
          <View key={i} className="flex-row items-center gap-stack">
            <View style={{ width: 20 }}>
              <Figure value={String(i + 1)} size={22} color={c.mutedForeground} />
            </View>
            <RepsField value={t.reps} onChange={(reps) => onChange(i, { reps })} name={name} />
            <NumField value={t.weight ?? 0} onChange={(w) => onChange(i, { weight: w || undefined })} label={L(`Peso${name}`, `Weight${name}`)} width={76} />
            <Text variant="caption" numberOfLines={1} style={{ flexShrink: 0 }}>kg</Text>
          </View>
        );
      })}
    </View>
  );
}
