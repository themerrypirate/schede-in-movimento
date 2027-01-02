import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text as RNText, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Figure } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { tick } from "@/lib/haptics";
import { useL } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { display, space, useThemeColors } from "@/lib/theme";
import type { Mark, SetLog } from "@/lib/types";
import { cn } from "@/lib/utils";

/** What a finished or running set is marked as. */
export const markNow = (x: SetLog): Mark | undefined => (x.warm ? "warm" : x.rp ? "rp" : undefined);
/** The fields of a set marked so: one mark at a time, and a warm-up has no effort. */
export const markPatch = (mark: Mark | undefined): Partial<SetLog> => ({ warm: mark === "warm" || undefined, rp: mark === "rp" || undefined, ...(mark === "warm" ? { effort: undefined } : {}) });

/**
 * The place of a set in front of its numbers; warm-ups have a letter and the others are counted without them.
 * With `onMark` and some `kinds` in use, a tap opens them, written out; otherwise it is just a number.
 */
export function SetMark({ marks, at, kinds, onMark }: { marks: (Mark | undefined)[]; at: number; kinds: Mark[]; onMark?: (mark: Mark | undefined) => void }) {
  const L = useL();
  const c = useThemeColors();
  const [open, setOpen] = useState(false);
  const now = marks[at];
  // One marked before its kind was switched off can still be put right.
  const offer = (["warm", "rp"] as const).filter((k) => kinds.includes(k) || k === now);
  // Its number when it is not a warm-up.
  const n = String(marks.slice(0, at).filter((x) => x !== "warm").length + 1);
  const sign = (m: Mark | undefined) => (m === "warm" ? L("R", "W") : m === "rp" ? "RP" : n);
  const color = now ? c.primary : c.mutedForeground;
  if (!onMark || !offer.length) return <View style={{ width: 20 }}><Figure value={sign(now)} size={22} color={color} /></View>;
  const name = now === "warm" ? L("riscaldamento", "warm-up") : now === "rp" ? "rest-pause" : L("normale", "normal");
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={L(`Serie ${at + 1}: ${name}`, `Set ${at + 1}: ${name}`)}
        accessibilityHint={L("Cambia il tipo di serie", "Changes the kind of set")}
        onPress={() => { tick(); setOpen(true); }}
        hitSlop={{ left: 12, right: 2 }}
        className={cn("items-center justify-center rounded-control border active:opacity-70", now ? "border-primary bg-primary/10" : "border-border")}
        style={{ width: 32, height: 44 }}
      >
        {/* react-native-web ignores hitSlop: this widens the press area to 45 px. */}
        <View style={{ position: "absolute", top: 0, bottom: 0, left: -10, right: -3 }} />
        <RNText style={{ fontFamily: display.bold, fontSize: 19, lineHeight: 21, color }}>{sign(now)}</RNText>
        <SymbolView {...symbolProps("chevron.down")} size={13} tintColor={color} />
      </Pressable>
      {open ? <KindSheet title={L("Tipo di serie", "Kind of set")} now={now} offer={offer} first={at === 0} sign={sign} onClose={() => setOpen(false)} onPick={(m) => { setOpen(false); if (m !== now) onMark(m); }} /> : null}
    </>
  );
}

/** The kinds of set, at the foot of the screen where the thumb is. */
function KindSheet({ title, now, offer, first, sign, onClose, onPick }: { title: string; now: Mark | undefined; offer: Mark[]; first: boolean; sign: (m: Mark | undefined) => string; onClose: () => void; onPick: (m: Mark | undefined) => void }) {
  const L = useL();
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const kinds: { mark: Mark | undefined; name: string; detail?: string; off?: boolean }[] = [
    { mark: undefined, name: L("Normale", "Normal") },
    { mark: "warm", name: L("Riscaldamento", "Warm-up"), detail: L("Non conta nei totali", "Left out of totals") },
    // Nothing comes before the first set.
    { mark: "rp", name: L("Rest-pause o cluster", "Rest-pause or cluster"), detail: first ? L("Dalla seconda serie", "From the second set") : L("Pausa breve prima", "Short rest before"), off: first },
  ];
  return (
    <Modal transparent visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable accessibilityLabel={L("Chiudi", "Close")} onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.4)" }]} />
      <View pointerEvents="box-none" style={{ flex: 1, justifyContent: "flex-end" }}>
        <View style={[readable, { width: "100%", backgroundColor: c.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: space.inset, paddingBottom: insets.bottom + space.inset }]}>
          <RNText accessibilityRole="header" className="px-margin text-foreground" style={{ fontFamily: display.bold, fontSize: 24, lineHeight: 30, marginBottom: 4 }}>{title}</RNText>
          {kinds.filter((k) => !k.mark || offer.includes(k.mark)).map(({ mark, name, detail, off }) => (
            <Pressable
              key={name}
              accessibilityRole="radio"
              accessibilityState={{ checked: now === mark, disabled: off }}
              disabled={off}
              onPress={() => onPick(mark)}
              className={cn("flex-row items-center gap-item px-margin active:bg-secondary", off && "opacity-40")}
              style={{ minHeight: 64 }}
            >
              <View className={cn("items-center justify-center rounded-control border", mark ? "border-primary bg-primary/10" : "border-border")} style={{ width: 40, height: 40 }}>
                <Figure value={sign(mark)} size={20} color={mark ? c.primary : c.mutedForeground} />
              </View>
              <View className="flex-1">
                <Text className="font-medium">{name}</Text>
                {detail ? <Text variant="caption">{detail}</Text> : null}
              </View>
              {now === mark ? <SymbolView {...symbolProps("checkmark")} size={24} tintColor={c.primary} /> : null}
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
  );
}
