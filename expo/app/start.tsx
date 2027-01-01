import { router, Stack } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { BigButton, Group, Page, Row } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { useL, useLang } from "@/lib/i18n";
import { dayKey, dayTitle, nextDay, some } from "@/lib/stats";
import { addPlan, myPlans, setSchedule, startSession, useStore } from "@/lib/store";
import type { Plan, PlanDay } from "@/lib/types";

/** Where a workout begins: from a routine, from a day of a plan, or free. */
export default function StartScreen() {
  const L = useL();
  const lang = useLang();
  const plans = useStore(myPlans);
  const sessions = useStore((s) => s.sessions);
  const schedule = useStore((s) => s.schedule);
  // Three buttons; a tapped one shows its own list beneath it, one at a time.
  const [open, setOpen] = useState<"plan" | "routine" | null>(null);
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
      <Stack.Screen options={{ title: L("Scegli allenamento", "Choose a workout") }} />
      <View className="gap-item">
        <View className="px-margin">
          <BigButton tone={open === "plan" ? "primary" : "quiet"} label={L("Da scheda", "From a plan")} onPress={() => setOpen(open === "plan" ? null : "plan")} />
        </View>
        {open !== "plan" ? null : programs.length === 0 ? (
          <View className="px-margin">
            <Text variant="caption">{L("Non hai ancora schede.", "You have no plans yet.")}</Text>
          </View>
        ) : (
          programs.map((p) => {
            const next = nextDay(p, sessions);
            return (
              <Group key={p.id}>
                {p.days.map((d, i) => (
                  <Row
                    key={d.id}
                    title={dayTitle(p, d)}
                    detail={[p.days.length > 1 ? p.name : "", L(some(d.items.length, "esercizio", "esercizi"), some(d.items.length, "exercise", "exercises")), next?.id === d.id && p.days.length > 1 ? L("prossimo", "next up") : ""].filter(Boolean).join(" · ")}
                    onPress={() => go(p, d)}
                    chevron
                    last={i === p.days.length - 1}
                  />
                ))}
              </Group>
            );
          })
        )}

        <View className="px-margin">
          <BigButton tone={open === "routine" ? "primary" : "quiet"} label="Routine" onPress={() => setOpen(open === "routine" ? null : "routine")} />
        </View>
        {open !== "routine" ? null : (
          <Group>
            {routines.map((p) => (
              <Row
                key={p.id}
                title={p.name || L("Routine senza nome", "Untitled routine")}
                detail={[L(some(p.days[0]?.items.length ?? 0, "esercizio", "esercizi"), some(p.days[0]?.items.length ?? 0, "exercise", "exercises")), schedule[today]?.planId === p.id ? L("in programma oggi", "planned for today") : ""].filter(Boolean).join(" · ")}
                onPress={() => go(p, p.days[0])}
                chevron
              />
            ))}
            <Row title={L("Nuova routine", "New routine")} detail={L("Un allenamento che salvi e riusi", "A workout you save and reuse")} onPress={() => router.replace(`/plan/${addPlan(L("Nuova routine", "New routine"), true).id}`)} chevron last />
          </Group>
        )}

        <View className="px-margin">
          <BigButton tone="quiet" label={L("Libero", "Free")} onPress={() => go()} />
        </View>
      </View>
    </Page>
  );
}
