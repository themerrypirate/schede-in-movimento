import { router } from "expo-router";
import { FlatList, View } from "react-native";

import { BigButton, IconButton, Row, ScreenTitle, useTabInsets } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { useL } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { addPlan, useStore } from "@/lib/store";

export default function PlansScreen() {
  const L = useL();
  const pad = useTabInsets();
  const plans = useStore((s) => s.plans);
  const create = () => router.push(`/plan/${addPlan(L("Nuova scheda", "New plan")).id}`);
  return (
    <FlatList
      className="flex-1 bg-background"
      data={plans}
      keyExtractor={(p) => p.id}
      contentContainerStyle={[readable, pad]}
      ListHeaderComponent={
        <View className="mb-item">
          <ScreenTitle
            right={
              <View className="flex-row">
                <IconButton icon="square.and.arrow.down" label={L("Importa scheda", "Import a plan")} onPress={() => router.push("/import")} />
                <IconButton icon="plus" label={L("Nuova scheda", "New plan")} onPress={create} />
              </View>
            }
          >
            {L("Schede", "Plans")}
          </ScreenTitle>
        </View>
      }
      renderItem={({ item, index }) => {
        const n = item.days.reduce((a, d) => a + d.items.length, 0);
        return (
          <Row
            title={item.name}
            detail={[
              L(`${item.days.length} ${item.days.length === 1 ? "giorno" : "giorni"} · ${n} esercizi`, `${item.days.length} ${item.days.length === 1 ? "day" : "days"} · ${n} exercises`),
              item.from ? L(`dal trainer ${item.from.name || "—"}`, `from trainer ${item.from.name || "—"}`) : item.sample ? L("esempio", "example") : "",
            ].filter(Boolean).join(" · ")}
            onPress={() => router.push(`/plan/${item.id}`)}
            chevron
            last={index === plans.length - 1}
          />
        );
      }}
      ListEmptyComponent={
        <View className="gap-item px-margin pt-group">
          <Text variant="caption">{L("Qui trovi le tue schede. Creane una oppure apri il link che ti ha mandato il trainer.", "Your plans live here. Create one, or open the link your trainer sent you.")}</Text>
          <BigButton label={L("Crea una scheda", "Create a plan")} onPress={create} />
        </View>
      }
    />
  );
}
