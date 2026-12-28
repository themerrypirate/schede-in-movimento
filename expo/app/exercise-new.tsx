import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { BigButton, Chip, FieldLabel, Page } from "@/components/app/ui";
import { Input } from "@/components/ui/Input";
import { MUSCLES } from "@/lib/exercises";
import { EQUIP_NAMES, MUSCLE_NAMES, pick, useL, useLang } from "@/lib/i18n";
import { addCustomExercise } from "@/lib/store";
import type { Equip, MuscleId } from "@/lib/types";

export default function NewExercise() {
  const L = useL();
  const lang = useLang();
  const params = useLocalSearchParams<{ name?: string; muscle?: MuscleId }>();
  const [name, setName] = useState(params.name ?? "");
  const [muscle, setMuscle] = useState<MuscleId>(params.muscle ?? "chest");
  const [equip, setEquip] = useState<Equip>("dumbbell");
  return (
    <Page
      footer={
        <BigButton
          label={L("Salva esercizio", "Save exercise")}
          disabled={!name.trim()}
          onPress={() => {
            addCustomExercise({ name: name.trim(), muscle, equip });
            router.back();
          }}
        />
      }
    >
      <Stack.Screen options={{ title: L("Nuovo esercizio", "New exercise") }} />
      <FieldLabel>{L("Nome", "Name")}</FieldLabel>
      <View className="mb-group px-margin">
        <Input value={name} onChangeText={setName} placeholder={L("Es. Tirate con elastico", "E.g. Band pull-apart")} autoFocus />
      </View>
      <FieldLabel>{L("Muscolo principale", "Main muscle")}</FieldLabel>
      <View className="mb-group flex-row flex-wrap gap-stack px-margin">
        {MUSCLES.map((m) => (
          <Chip key={m} label={pick(MUSCLE_NAMES[m], lang)} selected={muscle === m} onPress={() => setMuscle(m)} />
        ))}
      </View>
      <FieldLabel>{L("Attrezzo", "Equipment")}</FieldLabel>
      <View className="flex-row flex-wrap gap-stack px-margin">
        {(Object.keys(EQUIP_NAMES) as Equip[]).map((e) => (
          <Chip key={e} label={pick(EQUIP_NAMES[e], lang)} selected={equip === e} onPress={() => setEquip(e)} />
        ))}
      </View>
    </Page>
  );
}
