import { NumField } from "@/components/app/NumField";
import { Text } from "@/components/ui/Text";
import { useL } from "@/lib/i18n";
import type { SetLog } from "@/lib/types";

/** The numbers of one set: kilos and repetitions, or kilos and minutes. */
export function SetFields({ set, n, onChange, dim }: { set: SetLog; n: number; onChange: (patch: Partial<SetLog>) => void; dim?: boolean }) {
  const L = useL();
  return (
    <>
      <NumField value={set.w} onChange={(w) => onChange({ w })} label={L(`Peso serie ${n}`, `Weight set ${n}`)} width={92} dim={dim} />
      {set.m != null ? (
        <>
          <Text variant="caption">kg</Text>
          <NumField value={set.m} onChange={(m) => onChange({ m })} label={L(`Minuti serie ${n}`, `Minutes set ${n}`)} width={68} dim={dim} />
          <Text variant="caption">min</Text>
        </>
      ) : (
        <>
          <Text variant="caption">kg ×</Text>
          <NumField value={set.r} onChange={(r) => onChange({ r: Math.round(r) })} label={L(`Ripetizioni serie ${n}`, `Reps set ${n}`)} width={68} dim={dim} />
        </>
      )}
    </>
  );
}
