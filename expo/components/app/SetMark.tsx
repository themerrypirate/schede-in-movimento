import { Pressable, View } from "react-native";

import { Figure } from "@/components/app/ui";
import { useL } from "@/lib/i18n";
import { useThemeColors } from "@/lib/theme";
import type { SetLog } from "@/lib/types";

export type Mark = "warm" | "rp" | undefined;
/** The fields of a set marked so: one mark at a time, and a warm-up has no effort. */
export const markPatch = (mark: Mark): Partial<SetLog> => ({ warm: mark === "warm" || undefined, rp: mark === "rp" || undefined, ...(mark === "warm" ? { effort: undefined } : {}) });

/**
 * The place of a set in front of its numbers; warm-ups have a letter and the others are counted without them.
 * With `onMark`, each tap goes on: number, warm-up, rest-pause or cluster (never the first set: nothing comes before it), number.
 */
export function SetMark({ sets, at, onMark }: { sets: SetLog[]; at: number; onMark?: (mark: Mark) => void }) {
  const L = useL();
  const c = useThemeColors();
  const now: Mark = sets[at].warm ? "warm" : sets[at].rp ? "rp" : undefined;
  const next: Mark = !now ? "warm" : now === "warm" && at > 0 ? "rp" : undefined;
  const n = sets.slice(0, at + 1).filter((x) => !x.warm).length;
  const mark = <Figure value={now === "warm" ? L("R", "W") : now === "rp" ? "RP" : String(n)} size={now === "rp" ? 19 : 22} color={now ? c.primary : c.mutedForeground} />;
  if (!onMark) return <View style={{ width: 20 }}>{mark}</View>;
  const said = (m: Mark) => (m === "warm" ? L("riscaldamento", "warm-up") : m === "rp" ? L("rest-pause o cluster", "rest-pause or cluster") : L("normale", "normal"));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={L(`Serie ${at + 1}: ${said(now)}`, `Set ${at + 1}: ${said(now)}`)}
      accessibilityHint={L(`La segna come ${said(next)}`, `Marks it as ${said(next)}`)}
      onPress={() => onMark(next)}
      hitSlop={{ left: 12, right: 2 }}
      className={now ? "items-center justify-center rounded-control border border-primary bg-primary/10 active:opacity-70" : "items-center justify-center rounded-control border border-border active:opacity-70"}
      style={{ width: 32, height: 44 }}
    >
      {mark}
    </Pressable>
  );
}
