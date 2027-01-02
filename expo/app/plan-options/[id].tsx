import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { Page, Panel, SectionTitle } from "@/components/app/ui";
import { EmptyState, SegmentedControl, Stepper } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useL } from "@/lib/i18n";
import { cleanTraining } from "@/lib/rest";
import { updatePlan, useStore } from "@/lib/store";
import type { Training } from "@/lib/types";

/** What a trainer asks for in every workout of a plan; it travels with the plan's link. */
export default function PlanOptionsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const L = useL();
  const plan = useStore((s) => s.plans.find((p) => p.id === id));

  if (!plan) {
    return (
      <View className="flex-1">
        <EmptyState title={L("Scheda non trovata", "Plan not found")} action={{ label: L("Tutte le schede", "All plans"), onPress: () => router.replace("/routine") }} />
      </View>
    );
  }
  const t = plan.training ?? {};
  const set = (patch: Training) => updatePlan(plan.id, (p) => ({ ...p, training: cleanTraining({ ...p.training, ...patch }) }));
  const secs = (v: number) => (v ? `${v} s` : L("Libero", "Free"));

  return (
    <Page>
      <View className="mb-inset px-margin">
        <Text variant="caption">{L("Valgono solo negli allenamenti di questa scheda, anche se chi la riceve le ha spente nelle sue Opzioni, che non cambiano. Dove lasci «Libero» decide chi si allena.", "They apply only to this plan's workouts, even when they are off in the other person's Options, which don't change. Where you leave “Free”, they decide.")}</Text>
      </View>
      <SectionTitle className="mb-stack">{L("Sforzo dopo ogni serie", "Effort after each set")}</SectionTitle>
      <Panel className="mb-group">
        <SegmentedControl
          options={[{ label: L("Libero", "Free"), value: "free" }, { label: "RPE", value: "rpe" }, { label: "RIR", value: "rir" }]}
          value={t.effort ?? "free"}
          onChange={(v) => set({ effort: v === "free" ? undefined : v })}
        />
      </Panel>
      <SectionTitle className="mb-stack">{L("Recuperi", "Rests")}</SectionTitle>
      <Panel className="gap-item">
        <Stepper label={L("Rest-pause e cluster", "Rest-pause and cluster")} detail={L("Prima delle serie segnate RP", "Before sets marked RP")} value={t.rp ?? 0} min={0} max={120} step={5} onChange={(rp) => set({ rp })} format={secs} />
        <Stepper label={L("Tra gli esercizi", "Between exercises")} detail={L("Dopo l'ultima serie", "After the last set")} value={t.next ?? 0} min={0} max={600} step={15} onChange={(next) => set({ next })} format={secs} />
      </Panel>
      <View className="mt-stack px-margin">
        <Text variant="caption">{L("I recuperi di questa scheda partono anche se chi la riceve ha il timer spento nelle sue Opzioni.", "The rests of this plan start even if the other person's timer is off in their Options.")}</Text>
      </View>
    </Page>
  );
}
