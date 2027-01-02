import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { effort, EFFORTS, effortOn, type Scale } from "@/lib/effort";
import { tick } from "@/lib/haptics";
import { useL } from "@/lib/i18n";
import { effortText, fmtNum } from "@/lib/stats";
import type { SetLog } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Under a done set: how hard it was. Closed it is a few words; open, one tap on a number writes it, and on the chosen one takes it away. */
export function EffortLine({ set, n, scale, open, onOpen, onChange }: { set: SetLog; n: number; scale: Scale; open: boolean; onOpen: (open: boolean) => void; onChange: (effort: string | undefined) => void }) {
  const L = useL();
  const name = scale.toUpperCase();
  const now = effortOn(scale, set);
  if (!open) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${L("Serie", "Set")} ${n}: ${effortText(set) || L("aggiungi lo sforzo", "add effort")}`}
        onPress={() => onOpen(true)}
        className="-mt-1 mb-stack min-h-[36px] justify-center self-start rounded-control px-2 active:bg-secondary"
        style={{ marginLeft: 32 }}
      >
        <Text className={cn("text-[15px]", set.effort ? "font-semibold text-primary" : "text-muted-foreground")}>{effortText(set) || L("+ Sforzo", "+ Effort")}</Text>
      </Pressable>
    );
  }
  return (
    <View className="mb-item gap-inline">
      <Text variant="caption">{scale === "rpe" ? L("Sforzo: 10 = al limite, 8 = ne avevi ancora 2", "Effort: 10 = all out, 8 = 2 more in you") : L("Quante ripetizioni avevi ancora?", "How many reps had you left?")}</Text>
      <View className="flex-row" style={{ gap: 4 }}>
        {EFFORTS[scale].map((v) => (
          <Pressable
            key={v}
            accessibilityRole="button"
            accessibilityState={{ selected: now === v }}
            accessibilityLabel={`${L("Serie", "Set")} ${n}: ${name} ${fmtNum(v)}`}
            onPress={() => { tick(); onChange(now === v ? undefined : effort(scale, v)); onOpen(false); }}
            className={cn("flex-1 items-center justify-center rounded-control border active:opacity-70", now === v ? "border-primary bg-primary/10" : "border-transparent bg-secondary")}
            style={{ height: 44 }}
          >
            <Text numberOfLines={1} className={cn("text-[15px] font-semibold", now === v && "text-primary")}>{fmtNum(v)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
