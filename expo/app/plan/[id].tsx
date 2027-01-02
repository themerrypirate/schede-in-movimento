import { router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { FlatList, Pressable, ScrollView, Text as RNText, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { KeyboardRoom } from "@/components/app/KeyboardRoom";
import { ExerciseMotion, MotionButton } from "@/components/app/ExerciseMotion";
import { NumField } from "@/components/app/NumField";
import { RepsField } from "@/components/app/RepsField";
import { SetTargets } from "@/components/app/SetTargets";
import { BigButton, Chip, Group, meltFoot, Row, SectionTitle, strip } from "@/components/app/ui";
import { EmptyState, HeaderActions, SegmentedControl } from "@/components/native";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import { go } from "@/lib/go";
import { useExercises } from "@/lib/hooks";
import { blocksOf, dissolve, moveBlockUp, moveItemUp, putBack, tidy } from "@/lib/circuits";
import { useL } from "@/lib/i18n";
import { newId } from "@/lib/id";
import { readable } from "@/lib/layout";
import { useOnLeave } from "@/lib/leave";
import { isTimed, repsText } from "@/lib/reps";
import { kindsFor, setTarget, setTimed, showTarget, targetsOf, targetText, unify, vary } from "@/lib/set-targets";
import { trainingText } from "@/lib/rest";
import { sharePlan } from "@/lib/share/actions";
import { fmtNum, some } from "@/lib/stats";
import { copyPlan, getState, isBlank, keepBlank, removePlan, restorePlan, updateDay, updatePlan, updateSettings, useStore } from "@/lib/store";
import { symbolProps } from "@/lib/symbols";
import { display, space, useThemeColors } from "@/lib/theme";
import type { Circuit, PlanItem } from "@/lib/types";
import { cn } from "@/lib/utils";

/** What the app calls a plan or a routine before the person names it, in both languages. */
const DEFAULT_NAMES = ["Nuova routine", "New routine", "Nuova scheda", "New plan", "Nuovo modello", "New template"];

export default function PlanScreen() {
  const { id, day: dayParam } = useLocalSearchParams<{ id: string; day?: string }>();
  const L = useL();
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const ex = useExercises();
  // The buttons pinned at the foot.
  useToastClearance(space.item * 2 + 52);
  const plan = useStore((s) => s.plans.find((p) => p.id === id));
  const owner = useStore((s) => (plan?.clientId ? s.clients.find((x) => x.id === plan.clientId) : undefined));
  const own = useStore((s) => s.settings);
  const ptOn = own.ptOn;
  // The exercise whose pictures are open.
  const [shown, setShown] = useState<string | null>(null);
  // Compact: one line per exercise, and this is the one opened to be changed.
  const compact = useStore((s) => s.settings.compactPlans) ?? false;
  const [wide, setWide] = useState<string | null>(null);
  const [dayId, setDayId] = useState<string | null>(dayParam ?? null);

  // Opened with "New" and left as it was: it does not stay behind as an empty plan.
  useOnLeave(() => {
    const p = getState().plans.find((x) => x.id === id);
    const untouched = isBlank(id);
    keepBlank(id);
    if (p && untouched && !p.note && !p.from && DEFAULT_NAMES.includes(p.name) && p.days.length === 1 && p.days[0].items.length === 0 && !Object.values(getState().schedule).some((x) => x.planId === id)) removePlan(p.id);
  });

  // An exercise just added opens by itself: its numbers are the next thing to set.
  const ids = (plan?.days.find((d) => d.id === dayId) ?? plan?.days[0])?.items.map((i) => i.id);
  const seen = useRef({ day: dayId, ids });
  useEffect(() => {
    const before = seen.current;
    seen.current = { day: dayId, ids };
    if (before.day !== dayId || !ids || !before.ids || ids.length !== before.ids.length + 1) return;
    setWide(ids.find((x) => !before.ids?.includes(x)) ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayId, ids?.join()]);

  if (!plan) {
    return (
      <View className="flex-1">
        <Stack.Screen options={{ title: "" }} />
        <EmptyState title={L("Scheda non trovata", "Plan not found")} action={{ label: L("Tutte le schede", "All plans"), onPress: () => router.replace("/routine") }} />
      </View>
    );
  }
  const day = plan.days.find((d) => d.id === dayId) ?? plan.days[0];
  // A routine is one workout: no days to switch between.
  const routine = Boolean(plan.routine);
  const model = Boolean(plan.model);
  // Just created: still called what the app called it, so its name is the first thing to write.
  const unnamed = DEFAULT_NAMES.includes(plan.name);
  const fresh = unnamed && plan.days.every((d) => d.items.length === 0);

  const share = async () => {
    const r = await sharePlan(plan, L);
    if (r.outcome === "copied") toast.show({ message: L("Link copiato: incollalo nella chat", "Link copied: paste it in the chat") });
    else if (r.outcome === "saved") toast.show({ message: L("File scaricato: mandalo in chat", "File downloaded: send it in the chat") });
    else if (r.outcome === "unavailable") toast.show({ message: L("Condivisione non disponibile in questa versione", "Sharing isn't available in this version") });
  };
  // Every change is already kept: this says so and leaves. Workouts start from Home.
  const save = () => {
    keepBlank(plan.id);
    if (router.canGoBack()) router.back();
    else router.replace("/routine");
    toast.show({ message: model ? L("Modello salvato", "Template saved") : routine ? L("Routine salvata", "Routine saved") : L("Scheda salvata", "Plan saved") });
  };
  const toModel = () => {
    const made = copyPlan(plan);
    toast.show({ message: L("Salvata tra i modelli", "Saved to your templates"), action: { label: L("Annulla", "Undo"), onPress: () => removePlan(made.id) } });
  };
  const remove = () => {
    removePlan(plan.id);
    router.back();
    toast.show({ message: model ? L("Modello eliminato", "Template deleted") : routine ? L("Routine eliminata", "Routine deleted") : L("Scheda eliminata", "Plan deleted"), action: { label: L("Annulla", "Undo"), onPress: () => restorePlan(plan) } });
  };
  // A trainer writes plans for others: every kind of set, whatever they use themselves.
  const kinds = kindsFor(own, ptOn && !plan.from ? ["warm", "rp"] : plan.days.flatMap((d) => d.items.flatMap((i) => i.each?.map((t) => t.mark) ?? [])));
  const changeItem = (itemId: string, fn: (i: PlanItem) => PlanItem) =>
    updateDay(plan.id, day.id, (d) => ({ ...d, items: d.items.map((i) => (i.id === itemId ? fn(i) : i)) }));
  const setItem = (itemId: string, patch: Partial<PlanItem>) => changeItem(itemId, (i) => ({ ...i, ...patch }));
  // Where each exercise sits: in which block, and whether it opens or closes a circuit.
  const where = new Map<string, { block: number; circuit?: Circuit; first: boolean; last: boolean; at: number }>();
  if (day) blocksOf(day).forEach((b, block) => b.items.forEach((i, at) => where.set(i.id, { block, circuit: b.circuit, first: at === 0, last: at === b.items.length - 1, at })));
  const setCircuit = (cid: string, patch: Partial<Circuit>) =>
    updateDay(plan.id, day.id, (d) => ({ ...d, circuits: d.circuits?.map((x) => (x.id === cid ? { ...x, ...patch } : x)) }));
  const pick = (circuit?: string) => go(`/exercise-picker?mode=plan&planId=${plan.id}&dayId=${day.id}${circuit ? `&circuit=${circuit}` : ""}`);
  const addDay = () => {
    // The first letter not taken: with A deleted, a second B would look the same.
    const letters = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
    const name = letters.find((x) => !plan.days.some((d) => d.name.trim() === x)) ?? "A";
    const nd = { id: newId(), name, items: [] };
    updatePlan(plan.id, (p) => ({ ...p, days: [...p.days, nd] }));
    setDayId(nd.id);
  };
  const removeDay = () => {
    const at = plan.days.indexOf(day);
    updatePlan(plan.id, (p) => ({ ...p, days: p.days.filter((d) => d.id !== day.id) }));
    setDayId(null);
    toast.show({ message: L("Giorno eliminato", "Day deleted"), action: { label: L("Annulla", "Undo"), onPress: () => updatePlan(plan.id, (p) => ({ ...p, days: [...p.days.slice(0, at), day, ...p.days.slice(at)] })) } });
  };

  return (
    <KeyboardRoom>
      <Stack.Screen options={{ title: model ? L("Modello", "Template") : routine ? "Routine" : owner ? L(`Scheda per ${owner.name || "il cliente"}`, `Plan for ${owner.name || "the client"}`) : L("Scheda", "Plan") }} />
      <HeaderActions
        actions={[
          ...(model ? [] : [{ icon: "square.and.arrow.up" as const, label: L("Condividi", "Share"), onPress: share }]),
          { icon: "ellipsis.circle", label: L("Altro", "More"), menu: [
            ...(ptOn && !model && !routine && !plan.from && plan.days.some((d) => d.items.length) ? [{ label: L("Salva come modello", "Save as a template"), icon: "plus" as const, onPress: toModel }] : []),
            ...(!model && plan.days.some((d) => d.items.length) ? [{ label: L("Crea il PDF", "Make a PDF"), icon: "doc.text" as const, onPress: () => go(`/plan-pdf/${plan.id}`) }] : []),
            { label: model ? L("Elimina modello", "Delete template") : routine ? L("Elimina routine", "Delete routine") : L("Elimina scheda", "Delete plan"), icon: "trash", destructive: true, onPress: remove },
          ] },
        ]}
      />
      <FlatList
        className={meltFoot}
        data={day?.items ?? []}
        extraData={`${shown}|${wide}|${compact}`}
        keyExtractor={(i) => i.id}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group }]}
        ListHeaderComponent={
          <View>
            <View className="px-margin">
              <Text variant="caption" className="mb-inline">{L("Nome", "Name")}</Text>
              <TextInput
                autoFocus={fresh}
                selectTextOnFocus={unnamed}
                accessibilityLabel={routine ? L("Nome della routine", "Routine name") : L("Nome della scheda", "Plan name")}
                value={plan.name}
                onChangeText={(name) => updatePlan(plan.id, (p) => ({ ...p, name }))}
                placeholder={routine ? L("Nome della routine", "Routine name") : L("Nome della scheda", "Plan name")}
                placeholderTextColor={c.mutedForeground}
                className="mb-item rounded-control bg-input px-4"
                style={{ fontFamily: display.bold, fontSize: 28, color: c.foreground, minHeight: 56, paddingVertical: 0 }}
              />
              {plan.from ? <Text variant="caption" className="mb-stack">{plan.from.name ? L(`Dal trainer ${plan.from.name}`, `From trainer ${plan.from.name}`) : L("Ricevuta con un link", "Received from a link")}</Text> : null}
              <Text variant="caption" className="mb-inline">{L("Note", "Notes")}</Text>
              <Input value={plan.note ?? ""} onChangeText={(note) => updatePlan(plan.id, (p) => ({ ...p, note }))} accessibilityLabel={routine ? L("Note della routine", "Routine notes") : L("Note della scheda", "Plan notes")} placeholder={L("Facoltative", "Optional")} multiline />
            </View>
            {routine ? <View className="pt-inset" /> : (
            <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerClassName="gap-stack px-margin pt-inset pb-item">
              {plan.days.map((d) => (
                <Chip key={d.id} label={d.name || "—"} selected={d.id === day?.id} onPress={() => setDayId(d.id)} />
              ))}
              <Chip label={L("+ Giorno", "+ Day")} onPress={addDay} />
            </ScrollView>
            {day ? (
              <View className="mb-inset px-margin">
              <Text variant="caption" className="mb-inline">{L("Nome del giorno", "Day name")}</Text>
              <View className="flex-row items-center gap-stack">
                <Input className="min-w-0 flex-1" accessibilityLabel={L("Nome del giorno", "Day name")} value={day.name} onChangeText={(name) => updateDay(plan.id, day.id, (d) => ({ ...d, name }))} placeholder={L("Nome del giorno", "Day name")} />
                {plan.days.length > 1 ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={L("Elimina giorno", "Delete day")} onPress={removeDay} className="items-center justify-center rounded-full active:bg-secondary" style={{ width: 44, height: 44 }}>
                    <SymbolView {...symbolProps("trash")} size={20} tintColor={c.mutedForeground} />
                  </Pressable>
                ) : null}
              </View>
              </View>
            ) : null}
            </>
            )}
            {day?.items.length ? (
              <View className="mb-item flex-row items-center justify-between pr-margin">
                <SectionTitle>{L("Esercizi", "Exercises")}</SectionTitle>
                <View style={{ width: 172 }}>
                  <SegmentedControl
                    options={[{ label: L("Estesa", "Full"), value: "full" }, { label: L("Compatta", "Compact"), value: "compact" }]}
                    value={compact ? "compact" : "full"}
                    onChange={(v) => { setWide(null); updateSettings({ compactPlans: v === "compact" }); }}
                  />
                </View>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View className="px-margin">
            <Text variant="caption">{routine ? L("Nessun esercizio in questa routine.", "No exercises in this routine yet.") : L("Nessun esercizio in questo giorno.", "No exercises in this day yet.")}</Text>
          </View>
        }
        renderItem={({ item }) => {
          const w = where.get(item.id);
          const circuit = w?.circuit;
          const count = circuit ? Math.max(1, circuit.rounds) : item.sets;
          const each = targetsOf(item, count);
          const timed = isTimed(item.reps);
          const countIn = (time: boolean) => {
            if (time === timed) return;
            changeItem(item.id, (i) => setTimed(i, time));
            toast.show({ message: time ? L("Ora si conta il tempo", "Counting time now") : L("Ora si contano le ripetizioni", "Counting reps now"), action: { label: L("Annulla", "Undo"), onPress: () => changeItem(item.id, () => item) } });
          };
          const closed = compact && wide !== item.id;
          const canMoveUp = circuit ? (w?.at ?? 0) > 0 : (w?.block ?? 0) > 0;
          return (
          <View className={cn(strip(!circuit || Boolean(w?.first), !circuit || Boolean(w?.last)), "px-item py-item", (!circuit || w?.last) && "mb-inset")}>
            {circuit && w?.first ? (
              <View>
                <View className="flex-row items-center">
                  <RNText accessibilityRole="header" className="flex-1 uppercase text-primary" style={{ fontFamily: display.bold, fontSize: 20, lineHeight: 26, letterSpacing: 0.6 }}>
                    {L("Circuito", "Circuit")}
                  </RNText>
                  {w.block > 0 ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={L("Sposta su il circuito", "Move circuit up")} onPress={() => updateDay(plan.id, day.id, (d) => moveBlockUp(d, w.block))} className="items-center justify-center rounded-full active:bg-secondary" style={{ width: 44, height: 44 }}>
                      <SymbolView {...symbolProps("chevron.up")} size={20} tintColor={c.mutedForeground} />
                    </Pressable>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={L("Sciogli il circuito", "Dissolve circuit")}
                    onPress={() => {
                      const saved = day;
                      updateDay(plan.id, day.id, (d) => dissolve(d, circuit.id));
                      toast.show({ message: L("Circuito sciolto: gli esercizi restano", "Circuit dissolved: the exercises stay"), action: { label: L("Annulla", "Undo"), onPress: () => updateDay(plan.id, day.id, () => saved) } });
                    }}
                    className="items-center justify-center rounded-full active:bg-secondary"
                    style={{ width: 44, height: 44 }}
                  >
                    <SymbolView {...symbolProps("xmark")} size={20} tintColor={c.mutedForeground} />
                  </Pressable>
                </View>
                <View className="mb-item flex-row flex-wrap items-end gap-stack">
                  <View>
                    <Text variant="caption">{L("Giri", "Rounds")}</Text>
                    <NumField value={circuit.rounds} onChange={(n) => setCircuit(circuit.id, { rounds: Math.max(1, Math.round(n)) })} label={L("Giri del circuito", "Circuit rounds")} width={60} />
                  </View>
                  <View>
                    <Text variant="caption">{L("Recupero tra i giri s", "Rest between rounds s")}</Text>
                    <NumField value={circuit.rest ?? 0} onChange={(n) => setCircuit(circuit.id, { rest: Math.round(n) || undefined })} label={L("Recupero tra i giri in secondi", "Rest between rounds in seconds")} width={76} />
                  </View>
                </View>
              </View>
            ) : null}
            <View className={circuit && !w?.first ? "border-t-hairline border-border pt-stack" : ""}>
            {closed ? (
              <>
                <View className="flex-row items-center">
                  <Pressable accessible={false} focusable={false} onPress={() => setWide(item.id)} className="shrink justify-center" style={{ minHeight: 44 }}>
                    <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 24, lineHeight: 29 }} numberOfLines={3}>{ex.name(item.exId)}</RNText>
                  </Pressable>
                  <MotionButton id={item.exId} name={ex.name(item.exId)} open={shown === item.id} onToggle={() => setShown(shown === item.id ? null : item.id)} />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={L(`Modifica ${ex.name(item.exId)}`, `Edit ${ex.name(item.exId)}`)}
                    accessibilityState={{ expanded: false }}
                    onPress={() => setWide(item.id)}
                    className="grow items-end justify-center"
                    style={{ minWidth: 44, height: 44, paddingRight: 12 }}
                  >
                    <SymbolView {...symbolProps("chevron.down")} size={20} tintColor={c.mutedForeground} />
                  </Pressable>
                </View>
                <Pressable accessible={false} focusable={false} onPress={() => setWide(item.id)}>
                  <Text variant="caption">
                    {[
                      each ? showTarget(targetText(each)) : circuit ? `${repsText(item.reps) || "–"}${!timed && /^\d/.test(item.reps) ? ` ${L("ripetizioni", "reps")}` : ""}` : `${item.sets} × ${repsText(item.reps) || "–"}`,
                      !each && item.weight ? `${fmtNum(item.weight)} kg` : "",
                      item.side ? L("per lato", "per side") : "",
                      !circuit && item.rest ? L(`pausa ${item.rest} s`, `rest ${item.rest} s`) : "",
                    ].filter(Boolean).join(" · ")}
                  </Text>
                  {item.note ? <Text variant="caption" numberOfLines={2}>{item.note}</Text> : null}
                </Pressable>
              </>
            ) : (
            <View className="flex-row items-center">
              <View className="flex-1 flex-row items-center">
                <RNText className="shrink text-foreground" style={{ fontFamily: display.bold, fontSize: 24, lineHeight: 29 }} numberOfLines={3}>
                  {ex.name(item.exId)}
                </RNText>
                <MotionButton id={item.exId} name={ex.name(item.exId)} open={shown === item.id} onToggle={() => setShown(shown === item.id ? null : item.id)} />
              </View>
              {canMoveUp ? (
                <Pressable accessibilityRole="button" accessibilityLabel={L("Sposta su", "Move up")} onPress={() => updateDay(plan.id, day.id, (d) => (circuit ? moveItemUp(d, item.id) : moveBlockUp(d, w?.block ?? 0)))} className="items-center justify-center rounded-full active:bg-secondary" style={{ width: 44, height: 44 }}>
                  <SymbolView {...symbolProps("chevron.up")} size={20} tintColor={c.mutedForeground} />
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={L(`Rimuovi ${ex.name(item.exId)}`, `Remove ${ex.name(item.exId)}`)}
                onPress={() => {
                  updateDay(plan.id, day.id, (d) => tidy({ ...d, items: d.items.filter((i) => i.id !== item.id) }));
                  toast.show({ message: L("Esercizio rimosso", "Exercise removed"), action: { label: L("Annulla", "Undo"), onPress: () => updateDay(plan.id, day.id, (d) => putBack(d, day, item)) } });
                }}
                className="items-center justify-center rounded-full active:bg-secondary"
                style={{ width: 44, height: 44 }}
              >
                <SymbolView {...symbolProps("xmark")} size={20} tintColor={c.mutedForeground} />
              </Pressable>
            </View>
            )}
            {shown === item.id ? <View className={closed ? "mt-item" : "mb-item"}><ExerciseMotion key={item.exId} id={item.exId} name={ex.name(item.exId)} size={260} /></View> : null}
            {closed ? null : (
            <>
            <View className="mb-stack flex-row items-center gap-stack">
              <Chip label={L("Ripetizioni", "Reps")} selected={!timed} onPress={() => countIn(false)} />
              <Chip label={L("Tempo", "Time")} selected={timed} onPress={() => countIn(true)} />
              {compact ? (
                <Pressable accessibilityRole="button" onPress={() => setWide(null)} className="ml-auto items-center justify-center active:opacity-60" style={{ minHeight: 44, minWidth: 44 }}>
                  <Text className="text-[15px] font-semibold text-primary">{L("Chiudi", "Close")}</Text>
                </Pressable>
              ) : null}
            </View>
            {/* All on one line from 360 px up: each field grows from the width its numbers need. */}
            <View className="flex-row flex-wrap items-end" style={{ gap: 6 }}>
              {circuit ? null : (
              <View style={{ flexGrow: 1, flexBasis: 46 }}>
                <Text variant="caption" numberOfLines={1}>{L("Serie", "Sets")}</Text>
                <NumField value={item.sets} onChange={(n) => setItem(item.id, { sets: Math.max(1, Math.round(n)) })} label={L("Serie", "Sets")} width="100%" />
              </View>
              )}
              {each ? null : (
              <>
              <View style={{ flexGrow: 1, flexBasis: 112 }}>
                <Text variant="caption" numberOfLines={1}>{timed ? L("Tempo", "Time") : L("Ripetizioni", "Reps")}</Text>
                <View className="flex-row" style={{ gap: 6 }}>
                  <RepsField value={item.reps} onChange={(reps) => setItem(item.id, { reps })} width="100%" />
                </View>
              </View>
              <View style={{ flexGrow: 1, flexBasis: 60 }}>
                <Text variant="caption" numberOfLines={1}>kg</Text>
                <NumField value={item.weight ?? 0} onChange={(n) => setItem(item.id, { weight: n || undefined })} label={L("Peso", "Weight")} width="100%" />
              </View>
              </>
              )}
              {circuit ? null : (
              <View style={{ flexGrow: 1, flexBasis: 56, maxWidth: 110 }}>
                <Text variant="caption" numberOfLines={1}>{L("Pausa s", "Rest s")}</Text>
                <NumField value={item.rest ?? 0} onChange={(n) => setItem(item.id, { rest: Math.round(n) || undefined })} label={L("Recupero in secondi", "Rest in seconds")} width="100%" />
              </View>
              )}
            </View>
            {each ? <SetTargets each={each} rounds={Boolean(circuit)} kinds={kinds} onChange={(n, patch) => changeItem(item.id, (i) => setTarget(i, count, n, patch))} /> : null}
            <View className="mt-stack flex-row flex-wrap gap-stack">
            {count > 1 || each ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (!each) return changeItem(item.id, (i) => vary(i, count));
                  changeItem(item.id, unify);
                  toast.show({ message: circuit ? L("Ora i giri sono tutti uguali", "All rounds are the same now") : L("Ora le serie sono tutte uguali", "All sets are the same now"), action: { label: L("Annulla", "Undo"), onPress: () => changeItem(item.id, () => item) } });
                }}
                className="min-h-[44px] justify-center rounded-full bg-secondary px-4 active:opacity-70"
              >
                <Text className="text-[15px] font-semibold">
                  {each ? (circuit ? L("Giri tutti uguali", "Same for every round") : L("Serie tutte uguali", "Same for every set")) : circuit ? L("Varia ogni giro", "Vary each round") : L("Varia ogni serie", "Vary each set")}
                </Text>
              </Pressable>
            ) : null}
            {!each && !circuit && kinds.length ? (
              <Pressable accessibilityRole="button" onPress={() => changeItem(item.id, (i) => vary(i, count))} className="min-h-[44px] justify-center rounded-full bg-secondary px-4 active:opacity-70">
                <Text className="text-[15px] font-semibold">{L("Tipo di serie", "Kind of set")}</Text>
              </Pressable>
            ) : null}
              <Chip label={L("Per lato", "Per side")} selected={Boolean(item.side)} onPress={() => setItem(item.id, { side: item.side ? undefined : true })} />
            </View>
            <Input className="mt-stack" value={item.note ?? ""} onChangeText={(note) => setItem(item.id, { note: note || undefined })} placeholder={L("Nota per questo esercizio", "Note for this exercise")} />
            </>
            )}
            </View>
            {circuit && w?.last ? (
              <View className="mt-item">
                <BigButton tone="quiet" label={L("+ Esercizio nel circuito", "+ Exercise in the circuit")} onPress={() => pick(circuit.id)} />
              </View>
            ) : null}
          </View>
          );
        }}
        ListFooterComponent={
          day ? (
            <View>
            <View className="px-margin pt-stack">
              <View className="flex-row gap-item">
                <View className="flex-1">
                  <BigButton tone="quiet" label={L("+ Esercizio", "+ Exercise")} onPress={() => pick()} />
                </View>
                <View className="flex-1">
                  <BigButton tone="quiet" label={L("+ Circuito", "+ Circuit")} onPress={() => pick(newId())} />
                </View>
              </View>
              <Text variant="caption" className="mt-stack">{L("Circuito: più esercizi uno dopo l'altro senza pausa, ripetuti per un numero di giri.", "Circuit: several exercises back to back with no pause, repeated for a number of rounds.")}</Text>
            </View>
            {(ptOn || plan.training) && !plan.from ? (
              <Group className="mt-inset">
                <Row title={plan.clientId || model ? L("Durata, sforzo e recuperi", "Length, effort and rests") : L("Sforzo e recuperi", "Effort and rests")} detail={[plan.weeks ? L(some(plan.weeks, "settimana", "settimane"), some(plan.weeks, "week", "weeks")) : "", trainingText(plan.training, L)].filter(Boolean).join(" · ") || undefined} onPress={() => go(`/plan-options/${plan.id}`)} chevron last />
              </Group>
            ) : null}
            </View>
          ) : undefined
        }
      />
      <View className="border-t-hairline border-border pt-item web:border-t-0" style={{ paddingBottom: insets.bottom + space.item }}>
        <View style={readable} className="flex-row gap-item px-margin">
          {plan.clientId ? (
            <View className="flex-1">
              <BigButton label={owner?.name ? L(`Condividi con ${owner.name}`, `Share with ${owner.name}`) : L("Condividi", "Share")} onPress={share} />
            </View>
          ) : (
          <>
          {model ? null : <View className="flex-1">
            {routine ? (
              <BigButton tone="quiet" label={L("Calendario", "Calendar")} onPress={() => go(`/calendar?routine=${plan.id}`)} />
            ) : (
              <BigButton tone="quiet" label={L("Condividi", "Share")} onPress={share} />
            )}
          </View>}
          <View className="flex-1">
            <BigButton label={L("Salva", "Save")} onPress={save} />
          </View>
          </>
          )}
        </View>
      </View>
    </KeyboardRoom>
  );
}
