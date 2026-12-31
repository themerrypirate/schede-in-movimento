import { NumField } from "@/components/app/NumField";
import { TimeField } from "@/components/app/TimeField";
import { Text } from "@/components/ui/Text";
import { useL } from "@/lib/i18n";
import type { SetLog } from "@/lib/types";

/** The numbers of one set: kilos and repetitions, or kilos and a time. */
export function SetFields({ set, n, onChange, dim }: { set: SetLog; n: number; onChange: (patch: Partial<SetLog>) => void; dim?: boolean }) {
  const L = useL();
  return (
    <>
      <NumField value={set.w} onChange={(w) => onChange({ w })} label={L(`Peso serie ${n}`, `Weight set ${n}`)} width={84} dim={dim} />
      {set.m != null ? (
        <>
          <Text variant="caption" numberOfLines={1} style={{ flexShrink: 0 }}>kg</Text>
          <TimeField value={set.m} onChange={(m) => onChange({ m })} label={L(`Tempo serie ${n}, minuti e secondi`, `Time set ${n}, minutes and seconds`)} width={76} dim={dim} placeholder="0:00" />
        </>
      ) : (
        <>
          <Text variant="caption" numberOfLines={1} style={{ flexShrink: 0 }}>kg ×</Text>
          <NumField value={set.r} onChange={(r) => onChange({ r: Math.round(r) })} label={L(`Ripetizioni serie ${n}`, `Reps set ${n}`)} width={64} dim={dim} />
        </>
      )}
    </>
  );
}
