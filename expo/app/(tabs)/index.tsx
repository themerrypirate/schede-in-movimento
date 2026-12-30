import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, ScrollView, Text as RNText, View } from "react-native";

import { LiveTime } from "@/components/native";
import { TrainingGrid } from "@/components/app/TrainingGrid";
import { BigButton, Group, IconButton, Panel, Row, ScreenTitle, SectionTitle, useTabInsets } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { fmtDate, fmtDayShort, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { reminders } from "@/lib/reminders";
import { pendingReportCount, sendReport } from "@/lib/share/actions";
import { shareFile } from "@/lib/share/send";
import { DAY, dayKey, plannedFor, resolveSlot, sessionMinutes, sessionSets, startOfDay, startOfWeek, trainedDays } from "@/lib/stats";
import { clearSample, closeRescued, myPlans, rescuedText, startSession, useStore, useUnsaved } from "@/lib/store";
import { symbolProps } from "@/lib/symbols";
import { display, space, useThemeColors } from "@/lib/theme";

export default function HomeScreen() {
  const L = useL();
  const lang = useLang();
  const c = useThemeColors();
  const pad = useTabInsets();
  const toast = useToast();
  const plans = useStore(myPlans);
  const sessions = useStore((s) => s.sessions);
  const schedule = useStore((s) => s.schedule);
  const active = useStore((s) => s.active);
  const hasSample = useStore((s) => s.hasSample);
  const settings = useStore((s) => s.settings);
  const unsaved = useUnsaved();
  const rescued = useStore((s) => s.rescued);
  const pass = useStore((s) => s.pass);
  const now = Date.now();

  // What is up today: the routine put on today in the calendar, else the next day of the plan used last.
  const planned = plannedFor(plans, schedule, sessions, now);
  const plan = planned?.plan;
  const day = planned?.day;

  const week = startOfWeek(now);
  const today = startOfDay(now);
  const trained = trainedDays(sessions);
  const doneToday = sessions.find((s) => s.end && startOfDay(s.start) === today);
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
    <ScrollView className="flex-1" contentContainerStyle={[readable, pad]}>
      <View className="px-margin">
        <Text variant="caption" className="capitalize">{fmtDate(now, lang, true)}</Text>
      </View>
      <ScreenTitle
        right={
          <View className="flex-row">
            <IconButton icon="calendar" label={L("Calendario", "Calendar")} onPress={() => router.push("/calendar")} />
          </View>
        }
      >
        Home
      </ScreenTitle>

      {unsaved ? (
        <Panel className="mt-item gap-item">
          <Text>{L("Memoria piena: le ultime modifiche non sono salvate.", "Storage is full: the latest changes aren't saved.")}</Text>
          <BigButton label={L("Salva backup", "Save backup")} onPress={() => router.push("/backup")} />
        </Panel>
      ) : null}
      {rescued ? (
        <Panel className="mt-item gap-item">
          <Text>{L("I dati salvati erano rovinati e l'app è ripartita vuota. Ne ho tenuto una copia.", "The saved data was damaged, so the app started empty. A copy was kept.")}</Text>
          <BigButton label={L("Ripristina un backup", "Restore a backup")} onPress={() => router.push("/backup")} />
          <BigButton
            tone="quiet"
            label={L("Salva la copia", "Save the copy")}
            onPress={async () => {
              const text = await rescuedText();
              const outcome = text == null ? "unavailable" : await shareFile("dati-rovinati.txt", text);
              if (outcome === "unavailable") toast.show({ message: L("Copia non disponibile", "Copy not available") });
            }}
          />
          <BigButton tone="quiet" label={L("Chiudi", "Close")} onPress={closeRescued} />
        </Panel>
      ) : null}

      {/* The week so far: one mark per day, filled where a workout was done. */}
      <Panel className="mt-item flex-row justify-between px-stack">
        {Array.from({ length: 7 }, (_, i) => {
          const t = week + i * DAY;
          const done = trained.has(t);
          const isToday = today === t;
          const hasRoutine = !done && t >= today && Boolean(resolveSlot(schedule[dayKey(t)], plans));
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={`${fmtDate(t, lang, true)}${done ? `, ${L("allenamento fatto", "workout done")}` : hasRoutine ? `, ${L("allenamento in programma", "workout planned")}` : ""}`}
              onPress={() => router.push(`/calendar?date=${dayKey(t)}`)}
              className="min-h-[44px] min-w-[44px] items-center gap-inline active:opacity-60"
            >
              <View
                className={done ? "bg-primary" : hasRoutine ? "bg-primary/25" : "bg-secondary"}
                style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", borderWidth: isToday ? 2 : 0, borderColor: c.foreground }}
              >
                <RNText className={done ? "text-primary-foreground" : hasRoutine ? "text-foreground" : "text-muted-foreground"} style={{ fontFamily: display.bold, fontSize: 17 }}>
                  {new Date(t).getDate()}
                </RNText>
              </View>
              <Text variant="caption" className="text-[13px] capitalize">{fmtDayShort(t, lang)}</Text>
            </Pressable>
          );
        })}
      </Panel>

      <Panel className="mt-item">
        <TrainingGrid
          inset={space.inset}
          trained={trained}
          now={now}
          lang={lang}
          label={(n, w) => L(`${n} allenamenti nelle ultime ${w} settimane`, `${n} workouts in the last ${w} weeks`)}
        />
      </Panel>

      <SectionTitle className="mt-group mb-stack">{L("Oggi", "Today")}</SectionTitle>
      {active ? (
        <Panel>
          <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 34, lineHeight: 40 }} numberOfLines={2}>
            {active.title || L("Allenamento libero", "Free workout")}
          </RNText>
          <View className="mb-item flex-row items-baseline gap-stack">
            <LiveTime date={new Date(active.start)} format="timer" size={22} weight="bold" color={c.primary} />
            <Text variant="caption">{L(`${sessionSets(active)} serie fatte`, `${sessionSets(active)} sets done`)}</Text>
          </View>
          <BigButton label={L("Riprendi", "Resume")} onPress={() => router.push("/session")} />
        </Panel>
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
      ) : planned?.kind === "free" ? (
        <Panel className="gap-item">
          <View>
            <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 34, lineHeight: 40 }} numberOfLines={2}>
              {L("Allenamento libero", "Free workout")}
            </RNText>
            <Text variant="caption">{L("Scegli gli esercizi mentre ti alleni", "Pick the exercises as you go")}</Text>
          </View>
          <BigButton label={L("Inizia", "Start")} onPress={() => { startSession(lang, undefined, undefined, L("Allenamento libero", "Free workout")); router.push("/session"); }} />
        </Panel>
      ) : plan && day ? (
        <Panel className="gap-item">
          <Pressable accessibilityRole="button" accessibilityHint={planned?.kind === "routine" ? L("Apre la routine", "Opens the routine") : L("Apre la scheda", "Opens the plan")} className="active:opacity-60" onPress={() => router.push(`/plan/${plan.id}${planned?.kind === "plan" ? `?day=${day.id}` : ""}`)}>
            <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 34, lineHeight: 40 }} numberOfLines={2}>
              {planned?.kind === "routine" ? plan.name : day.name}
            </RNText>
            <Text variant="caption">{planned?.kind === "routine" ? L(`Routine · ${day.items.length} esercizi`, `Routine · ${day.items.length} exercises`) : L(`Scheda · ${plan.name}`, `Plan · ${plan.name}`)}</Text>
          </Pressable>
          <BigButton label={L("Inizia", "Start")} disabled={day.items.length === 0} onPress={() => { startSession(lang, plan, day); router.push("/session"); }} />
        </Panel>
      ) : (
        <Panel className="gap-item">
          <Text variant="caption">{L("Niente in programma.", "Nothing planned.")}</Text>
          <BigButton label={L("Inizia allenamento", "Start a workout")} onPress={() => router.push("/start")} />
        </Panel>
      )}
      {!active && (doneToday || planned) ? (
        <View className="mt-item px-margin">
          <BigButton tone="quiet" label={L("Altro allenamento", "Another workout")} onPress={() => router.push("/start")} />
        </View>
      ) : null}

      {settings.passOn ? (
        <Group className="mt-group">
          <Row
            left={<SymbolView {...symbolProps("qrcode")} size={24} tintColor={c.foreground} />}
            title={L("Pass palestra", "Gym pass")}
            detail={pass ? L("Tocca per mostrarlo all'ingresso", "Tap to show it at the entrance") : L("Aggiungi la foto della tessera o del codice", "Add a photo of your card or code")}
            onPress={() => router.push("/pass")}
            chevron
            last
          />
        </Group>
      ) : null}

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


      {hasSample ? (
        <Panel className="mt-group flex-row items-center gap-item">
          <Text variant="caption" className="flex-1">{L("Scheda e allenamenti di esempio.", "Example plan and workouts.")}</Text>
          <Pressable accessibilityRole="button" onPress={clearSample} className="min-h-[44px] justify-center rounded-control bg-secondary px-4 active:opacity-70">
            <Text className="text-[15px] font-semibold">{L("Cancella esempi", "Clear examples")}</Text>
          </Pressable>
        </Panel>
      ) : null}
    </ScrollView>
  );
}
