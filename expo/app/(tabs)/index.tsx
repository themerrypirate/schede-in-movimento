import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text as RNText, View } from "react-native";

import { LiveTime } from "@/components/native";
import { BigButton, Chip, Figure, Group, IconButton, Row, ScreenTitle, SectionTitle, useTabInsets } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { useExercises } from "@/lib/hooks";
import { daysAgo, fmtDate, fmtDayShort, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { reminders } from "@/lib/reminders";
import { pendingReportCount, sendReport } from "@/lib/share/actions";
import { DAY, fmtNum, lastSets, nextDay, sessionMinutes, sessionSets, sessionVolume, startOfDay, startOfWeek } from "@/lib/stats";
import { clearSample, startSession, useStore } from "@/lib/store";
import { display, useThemeColors } from "@/lib/theme";

export default function TodayScreen() {
  const L = useL();
  const lang = useLang();
  const c = useThemeColors();
  const pad = useTabInsets();
  const toast = useToast();
  const ex = useExercises();
  const plans = useStore((s) => s.plans);
  const sessions = useStore((s) => s.sessions);
  const active = useStore((s) => s.active);
  const hasSample = useStore((s) => s.hasSample);
  const clients = useStore((s) => s.clients);
  const settings = useStore((s) => s.settings);
  const now = Date.now();

  // The plan used last leads; its next day is already chosen.
  const lastPlanId = sessions.find((s) => s.planId && plans.some((p) => p.id === s.planId))?.planId;
  const [planId, setPlanId] = useState<string | null>(null);
  const plan = plans.find((p) => p.id === (planId ?? lastPlanId)) ?? plans[0];
  const suggested = plan ? nextDay(plan, sessions) : undefined;
  const [dayId, setDayId] = useState<string | null>(null);
  const day = plan?.days.find((d) => d.id === dayId) ?? suggested;

  const week = startOfWeek(now);
  const trained = new Set(sessions.filter((s) => s.end && s.start >= week).map((s) => startOfDay(s.start)));
  const last = sessions.find((s) => s.end);
  const hasTrainer = plans.some((p) => p.from);
  const toSend = hasTrainer || settings.remindOn ? pendingReportCount() : 0;
  const lastMark = settings.lastSentAt || (sessions.length ? sessions[sessions.length - 1].start : now);
  const overdue = settings.remindOn && toSend > 0 && now - lastMark >= settings.remindDays * DAY;

  reminders.useSchedule(
    settings.remindOn && toSend > 0
      ? [{
          id: "send",
          kind: "send" as const,
          title: L(`Non mandi i tuoi allenamenti da ${settings.remindDays} giorni`, `You haven't sent your workouts for ${settings.remindDays} days`),
          body: L("Apri l'app e tocca Invia al trainer.", "Open the app and tap Send to trainer."),
          at: new Date(Math.max(lastMark + settings.remindDays * DAY, now + 60_000)),
        }]
      : [],
  );

  const send = async () => {
    const r = await sendReport(L);
    if (r.outcome === "no-address") {
      toast.show({ message: L("Imposta prima l'indirizzo dei link", "Set the link address first") });
      router.push("/settings");
    } else if (r.outcome === "nothing") toast.show({ message: L("Niente di nuovo da inviare", "Nothing new to send") });
    else if (r.outcome === "unavailable") toast.show({ message: L("Invio di file non disponibile in questa versione", "File sharing isn't available in this version") });
    else if (r.undo)
      toast.show({
        message: r.outcome === "copied" ? L("Link copiato: incollalo nella chat", "Link copied: paste it in the chat") : L(`${r.count} allenamenti inviati`, `${r.count} workouts sent`),
        action: { label: L("Annulla", "Undo"), onPress: r.undo },
      });
  };

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={[readable, pad]}>
      <View className="px-margin">
        <Text variant="caption" className="capitalize">{fmtDate(now, lang, true)}</Text>
      </View>
      <ScreenTitle
        right={
          <View className="flex-row">
            <IconButton icon="person.2" label={L("Clienti", "Clients")} onPress={() => router.push("/clients")} />
            <IconButton icon="gearshape" label={L("Impostazioni", "Settings")} onPress={() => router.push("/settings")} />
          </View>
        }
      >
        {L("Oggi", "Today")}
      </ScreenTitle>

      {/* The week so far: one mark per day, filled where a workout was done. */}
      <View className="mt-item flex-row justify-between px-margin" accessibilityLabel={L(`${trained.size} allenamenti questa settimana`, `${trained.size} workouts this week`)}>
        {Array.from({ length: 7 }, (_, i) => {
          const t = week + i * DAY;
          const done = trained.has(t);
          const today = startOfDay(now) === t;
          return (
            <View key={i} className="items-center gap-inline">
              <View
                className={done ? "bg-primary" : "bg-secondary"}
                style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", borderWidth: today ? 2 : 0, borderColor: c.foreground }}
              >
                <RNText className={done ? "text-primary-foreground" : "text-muted-foreground"} style={{ fontFamily: display.bold, fontSize: 17 }}>
                  {new Date(t).getDate()}
                </RNText>
              </View>
              <Text variant="caption" className="text-[13px] capitalize">{fmtDayShort(t, lang)}</Text>
            </View>
          );
        })}
      </View>

      {active ? (
        <View className="mt-group px-margin">
          <Text variant="caption">{L("Allenamento in corso", "Workout in progress")}</Text>
          <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 34, lineHeight: 40 }} numberOfLines={2}>
            {active.title || L("Allenamento libero", "Free workout")}
          </RNText>
          <View className="mb-item flex-row items-baseline gap-stack">
            <LiveTime date={new Date(active.start)} format="timer" size={22} weight="bold" color={c.primary} />
            <Text variant="caption">{L(`${sessionSets(active)} serie fatte`, `${sessionSets(active)} sets done`)}</Text>
          </View>
          <BigButton label={L("Riprendi", "Resume")} onPress={() => router.push("/session")} />
        </View>
      ) : plan && day ? (
        <View className="mt-group">
          <View className="px-margin">
            <Text variant="caption">{L("Prossimo allenamento", "Next workout")} · {plan.name}</Text>
            <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 40, lineHeight: 46 }} numberOfLines={2}>
              {day.name}
            </RNText>
          </View>
          {plans.length > 1 || plan.days.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-stack px-margin py-stack">
              {plan.days.map((d) => (
                <Chip key={d.id} label={d.name} selected={d.id === day.id} onPress={() => setDayId(d.id)} />
              ))}
              {plans.filter((p) => p.id !== plan.id).map((p) => (
                <Chip key={p.id} label={p.name} onPress={() => { setPlanId(p.id); setDayId(null); }} />
              ))}
            </ScrollView>
          ) : null}
          <View className="mt-stack px-margin">
            {day.items.map((item, i) => {
              const prev = lastSets(sessions, item.exId);
              const top = prev.length ? Math.max(...prev.map((x) => x.w)) : item.weight;
              return (
                <View key={item.id}>
                  <View className="flex-row items-center gap-item" style={{ minHeight: 48 }}>
                    <Text className="flex-1 font-medium" numberOfLines={1}>{ex.name(item.exId)}</Text>
                    <Text variant="caption">{item.sets} × {item.reps}</Text>
                    <View style={{ minWidth: 64, alignItems: "flex-end" }}>
                      {top ? <Figure value={fmtNum(top)} unit="kg" size={22} /> : <Text variant="caption">—</Text>}
                    </View>
                  </View>
                  {i < day.items.length - 1 ? <View className="h-hairline bg-border" /> : null}
                </View>
              );
            })}
            {day.items.length === 0 ? <Text variant="caption">{L("Questo giorno non ha ancora esercizi.", "This day has no exercises yet.")}</Text> : null}
          </View>
          <View className="mt-inset gap-stack px-margin">
            <BigButton label={L("Inizia", "Start")} onPress={() => { startSession(lang, plan, day); router.push("/session"); }} />
            <Pressable accessibilityRole="button" className="min-h-[44px] items-center justify-center active:opacity-60" onPress={() => { startSession(lang, undefined, undefined, L("Allenamento libero", "Free workout")); router.push("/session"); }}>
              <Text className="font-medium text-muted-foreground">{L("Allenamento libero, senza scheda", "Free workout, no plan")}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View className="mt-group gap-item px-margin">
          <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 34, lineHeight: 40 }}>
            {L("Nessuna scheda ancora", "No plan yet")}
          </RNText>
          <Text variant="caption">{L("Crea la tua scheda, importane una dal trainer oppure allenati liberamente.", "Create your plan, import one from your trainer, or just train.")}</Text>
          <BigButton label={L("Crea una scheda", "Create a plan")} onPress={() => router.push("/plans")} />
          <BigButton tone="quiet" label={L("Allenamento libero", "Free workout")} onPress={() => { startSession(lang, undefined, undefined, L("Allenamento libero", "Free workout")); router.push("/session"); }} />
        </View>
      )}

      {toSend > 0 && (hasTrainer || overdue) ? (
        <>
          <SectionTitle className="mt-group mb-stack">{L("Il tuo trainer", "Your trainer")}</SectionTitle>
          <Group>
            <Row
              title={overdue ? L(`Non mandi i tuoi allenamenti da ${Math.floor((now - lastMark) / DAY)} giorni`, `You haven't sent your workouts for ${Math.floor((now - lastMark) / DAY)} days`) : L("Invia al trainer", "Send to trainer")}
              detail={L(`${toSend} allenamenti da inviare`, `${toSend} workouts to send`)}
              onPress={send}
              chevron
              last
            />
          </Group>
        </>
      ) : null}

      {last ? (
        <>
          <SectionTitle className="mt-group mb-stack">{L("Ultima volta", "Last time")}</SectionTitle>
          <Group>
            <Row
              title={last.title || L("Allenamento libero", "Free workout")}
              detail={`${daysAgo(last.start, now, lang)} · ${sessionMinutes(last)} min · ${sessionSets(last)} ${L("serie", "sets")}`}
              right={<Figure value={fmtNum(sessionVolume(last))} unit="kg" size={22} />}
              onPress={() => router.push(`/history/${last.id}`)}
              last
            />
          </Group>
        </>
      ) : null}

      {clients.length > 0 ? (
        <>
          <SectionTitle className="mt-group mb-stack">{L("Clienti", "Clients")}</SectionTitle>
          <Group>
            <Row title={L(`${clients.length} persone seguite`, `${clients.length} people you coach`)} onPress={() => router.push("/clients")} chevron last />
          </Group>
        </>
      ) : null}

      {hasSample ? (
        <View className="mt-group flex-row items-center gap-item px-margin">
          <Text variant="caption" className="flex-1">{L("Scheda e allenamenti di esempio.", "Example plan and workouts.")}</Text>
          <Pressable accessibilityRole="button" onPress={clearSample} className="min-h-[44px] justify-center rounded-control bg-secondary px-4 active:opacity-70">
            <Text className="text-[15px] font-semibold">{L("Cancella esempi", "Clear examples")}</Text>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}
