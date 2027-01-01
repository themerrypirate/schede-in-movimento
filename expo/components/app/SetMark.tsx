import { Pressable, View } from "react-native";

import { Figure } from "@/components/app/ui";
import { useL } from "@/lib/i18n";
import { useThemeColors } from "@/lib/theme";
import type { SetLog } from "@/lib/types";

/** The place of a set in front of its numbers; warm-ups have a letter and the others are counted without them. With `onToggle`, a tap marks it as a warm-up and back. */
export function SetMark({ sets, at, onToggle }: { sets: SetLog[]; at: number; onToggle?: (warm: boolean) => void }) {
  const L = useL();
  const c = useThemeColors();
  const warm = Boolean(sets[at].warm);
  const n = sets.slice(0, at + 1).filter((x) => !x.warm).length;
  const mark = <Figure value={warm ? L("R", "W") : String(n)} size={22} color={warm ? c.primary : c.mutedForeground} />;
  if (!onToggle) return <View style={{ width: 20 }}>{mark}</View>;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: warm }}
      accessibilityLabel={L(`Serie ${at + 1}: riscaldamento`, `Set ${at + 1}: warm-up`)}
      onPress={() => onToggle(!warm)}
      hitSlop={{ left: 12, right: 2 }}
      className={warm ? "items-center justify-center rounded-control border border-primary bg-primary/10 active:opacity-70" : "items-center justify-center rounded-control border border-border active:opacity-70"}
      style={{ width: 32, height: 44 }}
    >
      {mark}
    </Pressable>
  );
}
