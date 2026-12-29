import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { BigButton, Chip, FieldLabel, Page } from "@/components/app/ui";
import { Input } from "@/components/ui/Input";
import { MUSCLES } from "@/lib/exercises";
import { EQUIP_NAMES, MUSCLE_NAMES, pick, toolName, useL, useLang } from "@/lib/i18n";
import { addCustomExercise, updateCustomExercise, useStore } from "@/lib/store";
import type { Equip, MuscleId } from "@/lib/types";

const KNOWN = (Object.keys(EQUIP_NAMES) as Equip[]).filter((e) => e !== "other");
const isKnown = (t: string) => t in EQUIP_NAMES;

/** Creates an exercise of the person's own, or edits one (`id`): name, main muscle and every tool it needs. */
export default function NewExercise() {
  const L = useL();
  const lang = useLang();
  const params = useLocalSearchParams<{ id?: string; name?: string; muscle?: MuscleId }>();
  const custom = useStore((s) => s.customExercises);
  const editing = custom.find((e) => e.id === params.id);
  const [name, setName] = useState(editing?.name ?? params.name ?? "");
  const [muscle, setMuscle] = useState<MuscleId>(editing?.muscle ?? params.muscle ?? "chest");
  const [tools, setTools] = useState<string[]>(editing ? editing.tools ?? (editing.equip === "other" ? [] : [editing.equip]) : []);
  const [extra, setExtra] = useState("");

  // Tools written for other exercises come back as chips, so each is typed once.
  const own = [...new Set([...custom.flatMap((e) => e.tools ?? []), ...tools].filter((t) => !isKnown(t)))];
  const toggle = (t: string) => setTools((list) => (list.includes(t) ? list.filter((x) => x !== t) : [...list, t]));
  const addExtra = () => {
    const word = extra.trim().slice(0, 30);
    if (!word) return;
    const same = [...KNOWN.map((k) => ({ key: k as string, label: toolName(k, lang) })), ...own.map((o) => ({ key: o, label: o }))].find((x) => x.label.toLowerCase() === word.toLowerCase());
    const key = same?.key ?? word;
    setTools((list) => (list.includes(key) ? list : [...list, key]));
    setExtra("");
  };

  const save = () => {
    const equip = (tools.find(isKnown) as Equip | undefined) ?? "other";
    const data = { name: name.trim(), muscle, equip, tools: tools.length ? tools : undefined };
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
      <FieldLabel>{L("Attrezzi (anche più di uno)", "Equipment (one or more)")}</FieldLabel>
      <View className="mb-stack flex-row flex-wrap gap-stack px-margin">
        {[...KNOWN, ...own].map((t) => (
          <Chip key={t} label={toolName(t, lang)} selected={tools.includes(t)} onPress={() => toggle(t)} />
        ))}
      </View>
      <View className="flex-row items-center gap-stack px-margin">
        <View className="flex-1">
          <Input value={extra} onChangeText={setExtra} placeholder={L("Altro attrezzo, es. Fitball", "Another tool, e.g. Swiss ball")} onSubmitEditing={addExtra} returnKeyType="done" maxLength={30} />
        </View>
        {extra.trim() ? <Chip label={L("Aggiungi", "Add")} onPress={addExtra} /> : null}
      </View>
    </Page>
  );
}
