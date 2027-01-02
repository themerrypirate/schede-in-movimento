import { router, useLocalSearchParams } from "expo-router";
import { useRef } from "react";
import { View } from "react-native";

import { Group, Page, Row, SectionTitle } from "@/components/app/ui";
import { EmptyState } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { useL } from "@/lib/i18n";
import { some } from "@/lib/stats";
import { copyPlan, plansToCopy, useStore } from "@/lib/store";
import type { Plan } from "@/lib/types";

/** A client's new plan, started from one already written. */
export default function PlanCopyScreen() {
  const { client: id } = useLocalSearchParams<{ client: string }>();
  const L = useL();
  const toast = useToast();
  const clients = useStore((s) => s.clients);
  const plans = plansToCopy(useStore((s) => s.plans));
  const made = useRef(false);
  const client = clients.find((c) => c.id === id);
  if (!client) {
    return (
      <View className="flex-1">
        <EmptyState title={L("Cliente non trovato", "Client not found")} action={{ label: L("Tutti i clienti", "All clients"), onPress: () => router.replace("/pt") }} />
      </View>
    );
  }
  const copy = (plan: Plan) => {
    // A quick second tap must not make two.
    if (made.current) return;
    made.current = true;
    const fresh = copyPlan(plan, client.id);
    router.replace(`/plan/${fresh.id}`);
    toast.show({ message: L("Scheda copiata", "Plan copied") });
  };
  const group = (title: string, list: Plan[], whose = false) =>
    list.length === 0 ? null : (
      <View className="mb-group">
        <SectionTitle className="mb-stack">{title}</SectionTitle>
        <Group>
          {list.map((p, i) => (
            <Row
              key={p.id}
              title={p.name || L("Scheda senza nome", "Untitled plan")}
              detail={[...(whose ? [clients.find((c) => c.id === p.clientId)?.name || L("Cliente senza nome", "Unnamed client")] : []), L(some(p.days.length, "giorno", "giorni"), some(p.days.length, "day", "days"))].join(" · ")}
              onPress={() => copy(p)}
              chevron
              last={i === list.length - 1}
            />
          ))}
        </Group>
      </View>
    );
  return (
    <Page>
      <View className="mb-inset px-margin">
        <Text variant="caption">{L("L'originale non cambia. Si copiano anche carichi e note: controllali.", "The original stays as it is. Weights and notes are copied too: check them.")}</Text>
      </View>
      {group(L("I tuoi modelli", "Your templates"), plans.filter((p) => p.model))}
      {group(L("Di questo cliente", "This client's"), plans.filter((p) => p.clientId === id))}
      {group(L("Di altri clienti", "Other clients'"), plans.filter((p) => p.clientId && p.clientId !== id), true)}
      {group(L("Le tue schede", "Your plans"), plans.filter((p) => !p.clientId && !p.model))}
    </Page>
  );
}
