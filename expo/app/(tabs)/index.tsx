import { router } from "expo-router";
import { Pressable, ScrollView, Text as RNText, View } from "react-native";

import { LiveTime } from "@/components/native";
import { TrainingGrid } from "@/components/app/TrainingGrid";
import { BigButton, Group, IconButton, Row, ScreenTitle, SectionTitle, useTabInsets } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { fmtDate, fmtDayShort, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { reminders } from "@/lib/reminders";
import { pendingReportCount, sendReport } from "@/lib/share/actions";
import { DAY, nextDay, sessionMinutes, sessionSets, startOfDay, startOfWeek, trainedDays } from "@/lib/stats";
import { clearSample, startSession, useStore } from "@/lib/store";
import { display, useThemeColors } from "@/lib/theme";

export default function HomeScreen() {
  const L = useL();
  const lang = useLang();
  const c = useThemeColors();
  const pad = useTabInsets();
  const toast = useToast();
  const plans = useStore((s) => s.plans);
  const sessions = useStore((s) => s.sessions);
  const active = useStore((s) => s.active);
  const hasSample = useStore((s) => s.hasSample);
  const clients = useStore((s) => s.clients);
  const settings = useStore((s) => s.settings);
  const now = Date.now();

  // What is up next: the day after the last one trained, on the plan used last.
  const lastPlanId = sessions.find((s) => s.planId && plans.some((p) => p.id === s.planId))?.planId;
  const plan = plans.find((p) => p.id === lastPlanId) ?? plans[0];
  const day = plan ? nextDay(plan, sessions) : undefined;

  const week = startOfWeek(now);
  const today = startOfDay(now);
  const trained = trainedDays(sessions);
  const doneToday = sessions.find((s) => s.end && startOfDay(s.start) === today);
  const free = () => { startSession(lang, undefined, undefined, L("Allenamento libero", "Free workout")); router.push("/session"); };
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
          <IconButton icon="person.2" label={L("Clienti", "Clients")} onPress={() => router.push("/clients")} />
        }
      >
        Home
      </ScreenTitle>

      {/* The week so far: one mark per day, filled where a workout was done. */}
      <View className="mt-item flex-row justify-between px-margin" >
        {Array.from({ length: 7 }, (_, i) => {
          const t = week + i * DAY;
          const done = trained.has(t);
          const isToday = today === t;
          return (
            <View key={i} className="items-center gap-inline">
              <View
                className={done ? "bg-primary" : "bg-secondary"}
                style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", borderWidth: isToday ? 2 : 0, borderColor: c.foreground }}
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

      <View className="mt-group">
        <TrainingGrid
          trained={trained}
          now={now}
          lang={lang}
          label={(n, w) => L(`${n} allenamenti nelle ultime ${w} settimane`, `${n} workouts in the last ${w} weeks`)}
        />
      </View>

      <SectionTitle className="mt-group mb-stack">{L("Oggi", "Today")}</SectionTitle>
      {active ? (
        <View className="px-margin">
          <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 34, lineHeight: 40 }} numberOfLines={2}>
            {active.title || L("Allenamento libero", "Free workout")}
          </RNText>
          <View className="mb-item flex-row items-baseline gap-stack">
            <LiveTime date={new Date(active.start)} format="timer" size={22} weight="bold" color={c.primary} />
            <Text variant="caption">{L(`${sessionSets(active)} serie fatte`, `${sessionSets(active)} sets done`)}</Text>
          </View>
          <BigButton label={L("Riprendi", "Resume")} onPress={() => router.push("/session")} />
        </View>
      ) : doneToday ? (
        <Group>
          <Row
            title={doneToday.title || L("Allenamento libero", "Free workout")}
            detail={L(`Fatto · ${sessionMinutes(doneToday)} min`, `Done · ${sessionMinutes(doneToday)} min`)}
            onPress={() => router.push(`/history/${doneToday.id}`)}
            chevron
            last
          />
        </Group>
      ) : plan && day ? (
        <View className="gap-item px-margin">
          <Pressable accessibilityRole="button" accessibilityHint={L("Apre la scheda", "Opens the plan")} className="active:opacity-60" onPress={() => router.push(`/plan/${plan.id}`)}>
            <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 34, lineHeight: 40 }} numberOfLines={2}>
              {day.name}
            </RNText>
            <Text variant="caption">{plan.name}</Text>
          </Pressable>
          <BigButton label={L("Inizia", "Start")} disabled={day.items.length === 0} onPress={() => { startSession(lang, plan, day); router.push("/session"); }} />
        </View>
      ) : (
        <View className="px-margin">
          <Text variant="caption">{L("Niente in programma.", "Nothing planned.")}</Text>
        </View>
      )}
      {active ? null : (
        <Pressable accessibilityRole="button" className="mt-stack min-h-[44px] items-center justify-center active:opacity-60" onPress={free}>
          <Text className="font-medium text-muted-foreground">{L("Allenamento libero, senza scheda", "Free workout, no plan")}</Text>
        </Pressable>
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
