import { router } from "expo-router";
import { useReducer, useRef, useState } from "react";
import { SymbolView } from "expo-symbols";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text as RNText, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EffortLine } from "@/components/app/EffortLine";
import { ExerciseMotion, MotionButton } from "@/components/app/ExerciseMotion";
import { FlameFill } from "@/components/app/Flame";
import { SetFields } from "@/components/app/SetFields";
import { type Mark, markPatch, SetMark } from "@/components/app/SetMark";
import { BigButton, glass, meltFoot, Panel, strip } from "@/components/app/ui";
import { go } from "@/lib/go";
import { cn } from "@/lib/utils";
import { Countdown, EmptyState, HeaderActions, LiveTime, Toggle } from "@/components/native";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import { readyChime } from "@/lib/chime";
import { success, tick } from "@/lib/haptics";
import { useL } from "@/lib/i18n";
import { readable, useNarrow } from "@/lib/layout";
import { changeSets, nextSet, withEntry, withoutEntry } from "@/lib/circuits";
import { DEFAULT_PAUSE, restAfter, trainingFor } from "@/lib/rest";
import { setsAs, showTarget } from "@/lib/set-targets";
import { fmtNum, lastSets, sessionSets, sessionVolume, setText, some } from "@/lib/stats";
import { discardActive, finishActive, getState, resumeActive, setRest, setState, updateActive, updateSettings, useStore } from "@/lib/store";
import { symbolProps } from "@/lib/symbols";
import { display, onFlame, space, useThemeColors } from "@/lib/theme";
import type { SessionEntry, SetLog } from "@/lib/types";

export default function SessionScreen() {
  const L = useL();
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const narrow = useNarrow();
  const { fontScale } = useWindowDimensions();
  const toast = useToast();
  const active = useStore((s) => s.active);
  const restUntil = useStore((s) => s.restUntil);
  const restOn = useStore((s) => s.active?.timer ?? s.settings.restOn);
  const restSec = useStore((s) => s.settings.restSec);
  const scale = useStore((s) => trainingFor(s.settings, s.active?.training).effort);
  const sessions = useStore((s) => s.sessions);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  // The one exercise whose picture is open.
  const [shown, setShown] = useState<string | null>(null);
  // The done set whose effort is being asked.
  const [asked, setAsked] = useState<string | null>(null);
  // The message that explains a mark.
  const told = useRef<number | null>(null);
  // The set whose tick started the rest, and when.
  const restFrom = useRef<{ key: string; at: number } | null>(null);

  // What is pinned at the foot: the finish button, with the rest box above it while there is one.
  useToastClearance(space.item * 2 + 52 + (restOn && restUntil !== null ? 56 + space.item : 0));

  if (!active) {
    return (
      <View className="flex-1">
        <EmptyState title={L("Nessun allenamento in corso", "No workout in progress")} action={{ label: L("Torna alla Home", "Back to Home"), onPress: () => router.replace("/") }} />
      </View>
    );
  }

  const setEntry = (i: number, fn: (e: SessionEntry) => SessionEntry) =>
    updateActive((a) => ({ ...a, entries: a.entries.map((e, n) => (n === i ? fn(e) : e)) }));
  const setSet = (i: number, j: number, patch: Partial<SetLog>) =>
    setEntry(i, (e) => ({ ...e, sets: e.sets.map((x, n) => (n === j ? { ...x, ...patch } : x)) }));

  const toggle = (i: number, j: number) => {
    const entry = active.entries[i];
    const done = !entry.sets[j].done;
    // Ticked by mistake and taken back: the pause it had started goes too.
    if (!done && restFrom.current?.key === `${entry.exId}-${i}-${j}`) setRest(null);
    setSet(i, j, { done });
    setAsked(done && !entry.sets[j].warm && !entry.sets[j].effort ? `${i}-${j}` : null);
    if (done) updateActive((a) => ({ ...a, lastSetAt: Date.now() }));
    tick();
    // The rest timer is optional: it starts only while it is switched on.
    // Inside a circuit round there is no pause: only its last exercise carries the rest between rounds.
    const rest = restAfter(active.entries, i, j, trainingFor(getState().settings, active.training));
    if (done && restOn && rest > 0) {
      setRest(Date.now() + rest * 1000);
      restFrom.current = { key: `${entry.exId}-${i}-${j}`, at: Date.now() };
      if (getState().settings.restSound) readyChime();
    }
  };

  const mark = (i: number, j: number, m: Mark) => {
    // Each is explained once per workout, at the first one.
    const first = m && !active.entries.some((e) => e.sets.some((x) => x[m]));
    const opts = trainingFor(getState().settings, active.training);
    const before = j > 0 ? restAfter(active.entries, i, j - 1, opts) : 0;
    setSet(i, j, markPatch(m));
    tick();
    // The rest before this set is already running: it becomes the one this kind of set asks for.
    const now = getState();
    const from = restFrom.current;
    if (j > 0 && now.active && now.restUntil && now.restUntil > Date.now() && from?.key === `${active.entries[i].exId}-${i}-${j - 1}`) {
      const rest = restAfter(now.active.entries, i, j - 1, opts);
      if (rest !== before) setRest(from.at + rest * 1000);
    }
    // The explanation of the mark just passed over goes away.
    if (told.current) toast.dismiss(told.current);
    told.current = null;
    if (first && m === "rp") told.current = toast.show({ message: restOn ? L(`Rest-pause o cluster: prima di questa serie recuperi ${opts.restPauseSec ?? DEFAULT_PAUSE} s`, `Rest-pause or cluster: ${opts.restPauseSec ?? DEFAULT_PAUSE} s of rest before this set`) : L("Serie in rest-pause o cluster", "Rest-pause or cluster set") });
    else if (first) told.current = toast.show({ message: L("Riscaldamento: non conta in volume, record e grafici", "Warm-up: left out of volume, records and charts") });
  };

  const finish = () => {
    const left = active.entries.reduce((n, e) => n + e.sets.filter((x) => !x.done).length, 0);
    const done = finishActive();
    // Tapped twice: the first tap has already closed it.
    if (!done) return;
    const resume = { label: L("Riprendi", "Resume"), onPress: () => { resumeActive(active, done.id); router.replace("/session"); } };
    if (done.entries.length > 0) {
      success();
      router.replace(`/history/${done.id}?done=1`);
      // Ended early, or by mistake: the way back is one tap.
      if (left) toast.show({ message: L(`${some(left, "serie non segnata", "serie non segnate")}`, `${some(left, "set not ticked", "sets not ticked")}`), action: resume });
    } else {
      // Nothing was logged: there is no workout to keep.
      setState((s) => ({ ...s, sessions: s.sessions.filter((x) => x.id !== done.id) }));
      router.replace("/");
      if (active.entries.length) toast.show({ message: L("Nessuna serie segnata: non ho salvato nulla", "No set ticked: nothing was saved"), action: resume });
    }
  };

  const discard = () => {
    const saved = getState().active;
    discardActive();
    router.replace("/");
    toast.show({ message: L("Allenamento annullato", "Workout discarded"), action: { label: L("Ripristina", "Restore"), onPress: () => setState((s) => ({ ...s, active: saved })) } });
  };

  const up = nextSet(active.entries);
  const resting = restOn && restUntil !== null && restUntil > Date.now();
  const rested = restOn && restUntil !== null && !resting;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <HeaderActions actions={[{ icon: "ellipsis.circle", label: L("Altro", "More"), menu: [{ label: L("Annulla allenamento", "Discard workout"), icon: "trash", destructive: true, onPress: discard }] }]} />
      <FlatList
        className={meltFoot}
        data={active.entries}
        keyExtractor={(_, i) => String(i)}
        keyboardShouldPersistTaps="handled"
        extraData={shown}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: space.group }]}
        ListHeaderComponent={
          <View className="mb-inset">
            <View className="px-margin">
            <RNText className="steel text-foreground" style={{ fontFamily: display.bold, fontSize: 34, lineHeight: 40 }} numberOfLines={2}>
              {active.title || L("Allenamento libero", "Free workout")}
            </RNText>
            <View className="mb-item flex-row items-baseline gap-inset">
              <LiveTime date={new Date(active.start)} format="timer" size={22} weight="bold" color={c.primary} />
              <Text variant="caption">{some(sessionSets(active), L("serie", "set"), L("serie", "sets"))}{sessionVolume(active) ? ` · ${fmtNum(sessionVolume(active))} kg` : ""}</Text>
            </View>
            </View>
            <Panel className="py-stack">
            <Toggle
              label={L("Timer di recupero", "Rest timer")}
              detail={restOn ? L(`Parte dopo ogni serie · ${restSec}\u00a0s`, `Starts after each set · ${restSec}\u00a0s`) : L("Spento", "Off")}
              value={restOn}
              onChange={(v) => { if (active.timer === undefined) updateSettings({ restOn: v }); else updateActive((a) => ({ ...a, timer: v })); if (!v) setRest(null); }}
            />
            </Panel>
          </View>
        }
        ListEmptyComponent={
          <View className="px-margin">
            <Text variant="caption">{L("Aggiungi il primo esercizio per iniziare a segnare le serie.", "Add your first exercise to start logging sets.")}</Text>
          </View>
        }
        renderItem={({ item: entry, index: i }) => {
          const prev = lastSets(sessions, entry.exId);
          const timed = entry.sets[0]?.m != null;
          const inCircuit = Boolean(entry.circuit);
          const opens = inCircuit && active.entries[i - 1]?.circuit !== entry.circuit;
          const closes = inCircuit && active.entries[i + 1]?.circuit !== entry.circuit;
          let end = i;
          while (inCircuit && active.entries[end + 1]?.circuit === entry.circuit) end++;
          const pause = active.entries[end].rest !== 0;
          return (
            <View className={cn(strip(!inCircuit || opens, !inCircuit || closes), "px-item py-item", (!inCircuit || closes) && "mb-inset")}>
              {opens ? (
                <View className="mb-stack">
                  <RNText accessibilityRole="header" className="uppercase text-primary" style={{ fontFamily: display.bold, fontSize: 20, lineHeight: 26, letterSpacing: 0.6 }}>
                    {L(`Circuito · ${some(entry.sets.length, "giro", "giri")}`, `Circuit · ${some(entry.sets.length, "round", "rounds")}`)}
                  </RNText>
                  <Text variant="caption">{`${L("Un giro: una serie di ogni esercizio, senza pausa.", "One round: a set of each exercise, no pause.")}${pause ? ` ${L("Il recupero parte dopo l'ultimo.", "Rest starts after the last one.")}` : ""}`}</Text>
                </View>
              ) : null}
              <View className={inCircuit && !opens ? "border-t-hairline border-border pt-stack" : ""}>
              <View className="flex-row items-center">
                <View className="flex-1 flex-row items-center">
                  <RNText className="shrink text-foreground" style={{ fontFamily: display.bold, fontSize: 26, lineHeight: 31 }} numberOfLines={2}>
                    {entry.exName}
                  </RNText>
                  <MotionButton id={entry.exId} name={entry.exName} open={shown === entry.exId} onToggle={() => setShown(shown === entry.exId ? null : entry.exId)} />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={L(`Rimuovi ${entry.exName}`, `Remove ${entry.exName}`)}
                  onPress={() => {
                    const saved = active.entries;
                    updateActive((a) => ({ ...a, entries: withoutEntry(a.entries, i) }));
                    // Put back where it was; what was ticked meanwhile stays.
                    toast.show({ message: L("Esercizio rimosso", "Exercise removed"), action: { label: L("Annulla", "Undo"), onPress: () => updateActive((a) => ({ ...a, entries: withEntry(a.entries, saved, i) })) } });
                  }}
                  className="items-center justify-center rounded-full active:bg-secondary"
                  style={{ width: 44, height: 44 }}
                >
                  <SymbolView {...symbolProps("xmark")} size={20} tintColor={c.mutedForeground} />
                </Pressable>
              </View>
              <Text variant="caption" className="mb-stack">
                {[entry.target ? `${L("Obiettivo", "Target")} ${showTarget(entry.target)}${entry.side ? L(" per lato", " per side") : ""}` : "", prev.length ? `${L("Ultima volta", "Last time")} ${prev.map(setText).join("  ")}` : ""].filter(Boolean).join("\n") || L("Prima volta", "First time")}
              </Text>
              {entry.planNote ? <Text className="mb-stack">{entry.planNote}</Text> : null}
              {shown === entry.exId ? <View className="mb-item"><ExerciseMotion key={entry.exId} id={entry.exId} name={entry.exName} size={260} /></View> : null}
              {entry.sets.map((set, j) => (
                <View key={j}>
                <View className="mb-stack flex-row items-center gap-stack">
                  {up?.entry === i && up.set === j ? (
                    <View pointerEvents="none" className="flame-ring border-primary bg-primary/10" style={{ position: "absolute", top: -3, bottom: -3, left: -7, right: -5, borderWidth: 1.5, borderRadius: 15 }} />
                  ) : null}
                  <SetMark sets={entry.sets} at={j} onMark={inCircuit ? undefined : (m) => mark(i, j, m)} />
                  <SetFields set={set} n={j + 1} onChange={(patch) => setSet(i, j, patch)} dim={set.done} />
                  <View className="flex-1" />
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: set.done }}
                    accessibilityLabel={inCircuit ? L(`${entry.exName}, giro ${j + 1} fatto`, `${entry.exName}, round ${j + 1} done`) : L(`Serie ${j + 1} fatta`, `Set ${j + 1} done`)}
                    onPress={() => toggle(i, j)}
                    className={set.done ? "items-center justify-center rounded-control flame-spark active:opacity-80" : "items-center justify-center rounded-control bg-secondary active:opacity-70"}
                    style={{ width: 52, height: 44 }}
                  >
                    {set.done ? <FlameFill radius={12} /> : null}
                    <SymbolView {...symbolProps("checkmark")} size={24} tintColor={set.done ? onFlame : c.mutedForeground} />
                  </Pressable>
                </View>
                {scale && set.done && !set.warm ? <EffortLine set={set} n={j + 1} scale={scale} open={asked === `${i}-${j}`} onOpen={(o) => setAsked(o ? `${i}-${j}` : null)} onChange={(effort) => setSet(i, j, { effort })} /> : null}
                </View>
              ))}
              <View className="flex-row flex-wrap gap-stack">
                <Pressable
                  accessibilityRole="button"
                  onPress={() => updateActive((a) => ({ ...a, entries: changeSets(a.entries, i, true) }))}
                  className="min-h-[44px] justify-center rounded-control bg-secondary px-4 active:opacity-70"
                >
                  <Text className="text-[15px] font-semibold">+ {inCircuit ? L("Giro", "Round") : L("Serie", "Set")}</Text>
                </Pressable>
                {entry.sets.length > 1 ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => updateActive((a) => ({ ...a, entries: changeSets(a.entries, i, false) }))}
                    className="min-h-[44px] justify-center rounded-control px-4 active:bg-secondary"
                  >
                    <Text className="text-[15px] font-medium text-muted-foreground">− {inCircuit ? L("Giro", "Round") : L("Serie", "Set")}</Text>
                  </Pressable>
                ) : null}
                {entry.free && !entry.sets.some((x) => x.done) ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setEntry(i, (e) => ({ ...e, target: undefined, sets: setsAs(e.sets, !timed, prev) }))}
                    className="min-h-[44px] justify-center rounded-control px-4 active:bg-secondary"
                  >
                    <Text className="text-[15px] font-medium text-muted-foreground">{timed ? L("A ripetizioni", "By reps") : L("A tempo", "By time")}</Text>
                  </Pressable>
                ) : null}
              </View>
              <Input
                className="mt-stack"
                placeholder={L("Nota", "Note")}
                value={entry.note ?? ""}
                onChangeText={(note) => setEntry(i, (e) => ({ ...e, note }))}
              />
              </View>
            </View>
          );
        }}
        ListFooterComponent={
          <View className="gap-stack px-margin">
            <BigButton tone="quiet" label={L("+ Esercizio", "+ Exercise")} onPress={() => go("/exercise-picker?mode=session")} />
            <Input placeholder={L("Nota sull'allenamento", "Workout note")} value={active.note ?? ""} onChangeText={(note) => updateActive((a) => ({ ...a, note }))} />
          </View>
        }
      />
      <View className="border-t-hairline border-border pt-item web:border-t-0" style={{ paddingBottom: insets.bottom + space.item }}>
        <View style={readable} className="gap-item px-margin">
          {resting ? (
            <View className={cn("flex-row flex-wrap items-center gap-item rounded-control px-inset", glass)} style={{ minHeight: 56 }} accessibilityLiveRegion="polite">
              {narrow || fontScale > 1.15 ? null : <Text variant="caption">{L("Recupero", "Rest")}</Text>}
              {/* Room for "0:00" at the phone's text size: with large text the buttons go below instead of squeezing it. */}
              <View className="flex-1" style={{ minWidth: 60 * fontScale }}>
                <Countdown to={new Date(restUntil)} size={28} weight="bold" color={c.primary} onEnd={redraw} />
              </View>
              <Pressable accessibilityRole="button" onPress={() => setRest(restUntil + 30_000)} className="min-h-[44px] justify-center rounded-control bg-secondary px-4 active:opacity-70">
                <Text className="text-[15px] font-semibold">+30 s</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => setRest(null)} className="min-h-[44px] justify-center rounded-control px-2 active:bg-secondary">
                <Text className="text-[15px] font-semibold">{L("Salta", "Skip")}</Text>
              </Pressable>
            </View>
          ) : null}
          {rested ? (
            <Pressable accessibilityRole="button" accessibilityHint={L("Chiude l'avviso", "Closes the notice")} onPress={() => setRest(null)} className="items-center justify-center rounded-control flame-glow active:opacity-80" style={{ minHeight: 56 }}>
              <FlameFill radius={12} />
              <RNText accessibilityLiveRegion="assertive" className="uppercase" style={{ color: onFlame, fontFamily: display.bold, fontSize: 26, lineHeight: 32 }}>{L("Recupero finito", "Rest is over")}</RNText>
            </Pressable>
          ) : null}
          <BigButton tone={rested ? "quiet" : "primary"} label={L("Termina allenamento", "Finish workout")} onPress={finish} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
