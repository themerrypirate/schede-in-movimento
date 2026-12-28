import { router, Stack } from "expo-router";
import { View } from "react-native";

import { Group, Page, Row, SectionTitle } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { useL, useLang } from "@/lib/i18n";
import { dayKey, nextDay } from "@/lib/stats";
import { addPlan, myPlans, setSchedule, startSession, useStore } from "@/lib/store";
import type { Plan, PlanDay } from "@/lib/types";

/** Where a workout begins: from a routine, from a day of a plan, or free. */
export default function StartScreen() {
  const L = useL();
  const lang = useLang();
  const plans = useStore(myPlans);
  const sessions = useStore((s) => s.sessions);
  const schedule = useStore((s) => s.schedule);
  const today = dayKey(Date.now());
  const routines = plans.filter((p) => p.routine);
  const programs = plans.filter((p) => !p.routine && p.days.length > 0);

  const go = (plan?: Plan, day?: PlanDay) => {
    // A routine picked here is today's routine: the calendar shows it from now on.
    if (plan?.routine) setSchedule(today, { planId: plan.id });
    startSession(lang, plan, day, L("Allenamento libero", "Free workout"));
    router.replace("/session");
  };

  return (
    <Page>
      <Stack.Screen options={{ title: L("Inizia allenamento", "Start a workout") }} />
      <SectionTitle className="mb-stack">Routine</SectionTitle>
      {routines.length === 0 ? (
        <Group>
          <Row title={L("Nuova routine", "New routine")} detail={L("Un allenamento che salvi e riusi", "A workout you save and reuse")} onPress={() => router.replace(`/plan/${addPlan(L("Nuova routine", "New routine"), true).id}`)} chevron last />
        </Group>
      ) : (
        <Group>
          {routines.map((p, i) => (
            <Row
              key={p.id}
              title={p.name || L("Routine senza nome", "Untitled routine")}
              detail={[L(`${p.days[0]?.items.length ?? 0} esercizi`, `${p.days[0]?.items.length ?? 0} exercises`), schedule[today]?.planId === p.id ? L("in programma oggi", "planned for today") : ""].filter(Boolean).join(" · ")}
              onPress={() => go(p, p.days[0])}
              chevron
              last={i === routines.length - 1}
            />
          ))}
        </Group>
      )}

      <SectionTitle className="mb-stack mt-group">{L("Dalla scheda", "From a plan")}</SectionTitle>
      {programs.length === 0 ? (
        <View className="px-margin">
          <Text variant="caption">{L("Non hai ancora schede.", "You have no plans yet.")}</Text>
        </View>
      ) : (
        programs.map((p) => {
          const next = nextDay(p, sessions);
          return (
            <Group key={p.id} className="mb-item">
              {p.days.map((d, i) => (
                <Row
                  key={d.id}
                  title={d.name || "—"}
                  detail={[p.name, L(`${d.items.length} esercizi`, `${d.items.length} exercises`), next?.id === d.id && p.days.length > 1 ? L("prossimo", "next up") : ""].filter(Boolean).join(" · ")}
                  onPress={() => go(p, d)}
                  chevron
                  last={i === p.days.length - 1}
                />
              ))}
            </Group>
          );
        })
      )}

      <SectionTitle className="mb-stack mt-group">{L("Libero", "Free")}</SectionTitle>
      <Group>
        <Row title={L("Allenamento libero", "Free workout")} detail={L("Scegli gli esercizi mentre ti alleni", "Pick the exercises as you go")} onPress={() => go()} chevron last />
      </Group>
    </Page>
  );
}
