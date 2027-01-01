import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { BigButton, Chip, Disclosure, FieldLabel, Page } from "@/components/app/ui";
import { NumField } from "@/components/app/NumField";
import { TimeField } from "@/components/app/TimeField";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { MUSCLES } from "@/lib/exercises";
import { EQUIP_NAMES, MUSCLE_NAMES, pick, toolName, useL, useLang } from "@/lib/i18n";
import { addCustomExercise, updateCustomExercise, useStore } from "@/lib/store";
import type { Equip, MuscleId } from "@/lib/types";

const KNOWN = (Object.keys(EQUIP_NAMES) as Equip[]).filter((e) => e !== "other");
const isKnown = (t: string) => t in EQUIP_NAMES;

/** Creates an exercise of the person's own, or edits one (`id`): name, main and secondary muscles and every tool it needs. */
export default function NewExercise() {
  const L = useL();
  const lang = useLang();
  const params = useLocalSearchParams<{ id?: string; name?: string; muscle?: MuscleId }>();
  const custom = useStore((s) => s.customExercises);
  const editing = custom.find((e) => e.id === params.id);
  const [name, setName] = useState(editing?.name ?? params.name ?? "");
  const [muscle, setMuscle] = useState<MuscleId>(editing?.muscle ?? params.muscle ?? "chest");
  const [second, setSecond] = useState<MuscleId[]>(editing?.second ?? []);
  const [tools, setTools] = useState<string[]>(editing ? editing.tools ?? (editing.equip === "other" ? [] : [editing.equip]) : []);
  const [extra, setExtra] = useState("");
  const [sets, setSets] = useState(editing?.sets ?? 0);
  const [timed, setTimed] = useState(!!editing?.minutes);
  const [reps, setReps] = useState(editing?.minutes ?? editing?.reps ?? 0);
  const [weight, setWeight] = useState(editing?.weight ?? 0);

  const chosen = second.filter((m) => m !== muscle);

  // Tools written for other exercises come back as chips, so each is typed once.
  const own = [...new Set([...custom.flatMap((e) => e.tools ?? []), ...tools].filter((t) => !isKnown(t)))];
  const toggle = (t: string) => setTools((list) => (list.includes(t) ? list.filter((x) => x !== t) : [...list, t]));
  /** The tools with the one just typed, if any. */
  const withExtra = (): string[] => {
    const word = extra.trim().slice(0, 30);
    if (!word) return tools;
    const same = [...KNOWN.map((k) => ({ key: k as string, label: toolName(k, lang) })), ...own.map((o) => ({ key: o, label: o }))].find((x) => x.label.toLowerCase() === word.toLowerCase());
    const key = same?.key ?? word;
    return tools.includes(key) ? tools : [...tools, key];
  };
  const addExtra = () => {
    setTools(withExtra());
    setExtra("");
  };
  // Fifteen repetitions are not fifteen minutes.
  const countIn = (time: boolean) => {
    if (time !== timed) setReps(0);
    setTimed(time);
  };

  const save = () => {
    // A tool typed and not confirmed with its button counts too.
    const tools = withExtra();
    const equip = (tools.find(isKnown) as Equip | undefined) ?? "other";
    const data = { name: name.trim(), muscle, second: chosen.length ? chosen : undefined, equip, tools: tools.length ? tools : undefined, sets: Math.round(sets) || undefined, reps: timed ? undefined : Math.round(reps) || undefined, minutes: timed ? reps || undefined : undefined, weight: weight || undefined };
    if (editing) updateCustomExercise(editing.id, data);
    else addCustomExercise(data);
    router.back();
  };

  return (
    <Page footer={<BigButton label={L("Salva esercizio", "Save exercise")} disabled={!name.trim()} onPress={save} />}>
      <Stack.Screen options={{ title: editing ? L("Modifica esercizio", "Edit exercise") : L("Nuovo esercizio", "New exercise") }} />
      <FieldLabel>{L("Nome", "Name")}</FieldLabel>
      <View className="mb-group px-margin">
        <Input value={name} onChangeText={setName} placeholder={L("Es. Rotazioni esterne con elastico", "E.g. Band external rotation")} autoFocus={!editing} />
      </View>
      <FieldLabel>{L("Muscolo principale", "Main muscle")}</FieldLabel>
      <View className="mb-group flex-row flex-wrap gap-stack px-margin">
        {MUSCLES.map((m) => (
          <Chip key={m} label={pick(MUSCLE_NAMES[m], lang)} selected={muscle === m} onPress={() => setMuscle(m)} />
        ))}
      </View>
      <Disclosure
        className="mb-group"
        title={L("Muscoli secondari", "Secondary muscles")}
        summary={chosen.length === 0 ? undefined : chosen.length <= 2 ? chosen.map((m) => pick(MUSCLE_NAMES[m], lang)).join(", ") : L(`${chosen.length} scelti`, `${chosen.length} chosen`)}
      >
        <View className="mb-stack flex-row flex-wrap gap-stack px-margin">
          {MUSCLES.filter((m) => m !== muscle).map((m) => (
            <Chip key={m} label={pick(MUSCLE_NAMES[m], lang)} selected={second.includes(m)} onPress={() => setSecond((list) => (list.includes(m) ? list.filter((x) => x !== m) : [...list, m]))} />
          ))}
        </View>
        <View className="px-margin">
          <Text variant="caption">{L("Facoltativi. Lavorano anche loro, ma meno: nella mappa e nelle proporzioni ogni serie vale metà.", "Optional. They work too, but less: on the map and in the proportions each set counts half.")}</Text>
        </View>
      </Disclosure>
      <FieldLabel>{L("Attrezzi (anche più di uno)", "Equipment (one or more)")}</FieldLabel>
      <View className="mb-stack flex-row flex-wrap gap-stack px-margin">
        {[...KNOWN, ...own].map((t) => (
          <Chip key={t} label={toolName(t, lang)} selected={tools.includes(t)} onPress={() => toggle(t)} />
        ))}
      </View>
      <View className="mb-group flex-row items-center gap-stack px-margin">
        <View className="flex-1">
          <Input value={extra} onChangeText={setExtra} placeholder={L("Altro attrezzo, es. Fitball", "Another tool, e.g. Swiss ball")} onSubmitEditing={addExtra} returnKeyType="done" maxLength={30} />
        </View>
        {extra.trim() ? <Chip label={L("Aggiungi", "Add")} onPress={addExtra} /> : null}
      </View>
      <FieldLabel>{L("Serie, ripetizioni o tempo, chili", "Sets, reps or time, kilos")}</FieldLabel>
      <View className="mb-stack flex-row gap-stack px-margin">
        <Chip label={L("A ripetizioni", "By reps")} selected={!timed} onPress={() => countIn(false)} />
        <Chip label={L("A tempo", "By time")} selected={timed} onPress={() => countIn(true)} />
      </View>
      <View className="flex-row gap-item px-margin">
        <View className="items-center gap-inline">
          <NumField value={sets} onChange={setSets} label={L("Serie", "Sets")} width={84} />
          <Text variant="caption">{L("Serie", "Sets")}</Text>
        </View>
        <View className="items-center gap-inline">
          {timed ? (
            <TimeField value={reps} onChange={setReps} label={L("Tempo, minuti e secondi", "Time, minutes and seconds")} width={84} />
          ) : (
            <NumField value={reps} onChange={setReps} label={L("Ripetizioni", "Reps")} width={84} />
          )}
          <Text variant="caption">{timed ? L("Tempo", "Time") : L("Ripetizioni", "Reps")}</Text>
        </View>
        <View className="items-center gap-inline">
          <NumField value={weight} onChange={setWeight} label={L("Chili", "Kilos")} width={84} />
          <Text variant="caption">kg</Text>
        </View>
      </View>
      <View className="mt-stack px-margin">
        <Text variant="caption">{L("Facoltativi: quando aggiungi l'esercizio a un allenamento parte da questi numeri, e lì puoi sempre cambiarli.", "Optional: the exercise starts from these numbers when you add it to a workout, where you can still change them.")}</Text>
      </View>
    </Page>
  );
}
