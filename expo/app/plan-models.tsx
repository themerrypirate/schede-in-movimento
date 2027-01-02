import { View } from "react-native";

import { BigButton, Group, Page, Row } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { go } from "@/lib/go";
import { useL } from "@/lib/i18n";
import { some } from "@/lib/stats";
import { addPlan, useStore } from "@/lib/store";

/** The plans a trainer starts from: nobody's, ready to be copied for a client. */
export default function PlanModelsScreen() {
  const L = useL();
  const models = useStore((s) => s.plans).filter((p) => p.model);
  return (
    <Page>
      <View className="mb-inset px-margin">
        <Text variant="caption">{L("Le schede che usi più spesso. Per darne una a un cliente, apri il cliente e tocca «Copia».", "The plans you use most. To give one to a client, open the client and tap “Copy”.")}</Text>
      </View>
      {models.length > 0 ? (
        <Group className="mb-inset">
          {models.map((p, i) => {
            const n = p.days.reduce((a, d) => a + d.items.length, 0);
            return (
              <Row
                key={p.id}
                title={p.name || L("Modello senza nome", "Untitled template")}
                detail={L(`${some(p.days.length, "giorno", "giorni")} · ${some(n, "esercizio", "esercizi")}`, `${some(p.days.length, "day", "days")} · ${some(n, "exercise", "exercises")}`)}
                onPress={() => go(`/plan/${p.id}`)}
                chevron
                last={i === models.length - 1}
              />
            );
          })}
        </Group>
      ) : null}
      <View className="px-margin">
        <BigButton tone={models.length > 0 ? "quiet" : "primary"} label={L("Nuovo modello", "New template")} onPress={() => go(() => `/plan/${addPlan(L("Nuovo modello", "New template"), false, undefined, true).id}`)} />
      </View>
    </Page>
  );
}
