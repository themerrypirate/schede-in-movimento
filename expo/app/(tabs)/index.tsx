import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { Pressable, ScrollView, Text as RNText, View } from "react-native";

import { LiveTime } from "@/components/native";
import { onTabGround } from "@/components/app/Backdrop";
import { EmberMark, FlameFill, FlameMark } from "@/components/app/Flame";
import { TrainingGrid } from "@/components/app/TrainingGrid";
import { BigButton, Group, IconButton, Panel, Row, ScreenTitle, SectionTitle, useTabInsets } from "@/components/app/ui";
import { useNow } from "@/components/native/useNow";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { backupLate } from "@/lib/backup";
import { go } from "@/lib/go";
import { fmtDate, fmtDayShort, fmtDayTitle, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { reminders } from "@/lib/reminders";
import { pendingReportCount, waitingSince } from "@/lib/share/actions";
import { shareFile } from "@/lib/share/send";
import { DAY, dayKey, dayTitle, fmtNum, keyToTime, plannedFor, resolveSlot, restDay, sessionMinutes, sessionSets, sessionVolume, some, startOfDay, startOfWeek, trainedDays } from "@/lib/stats";
import { addPlan, clearSample, closeRescued, myPlans, rescuedText, setSchedule, startSession, useStore, useUnsaved } from "@/lib/store";
import { symbolProps } from "@/lib/symbols";
import { display, onFlame, space, useThemeColors } from "@/lib/theme";

/** The card at the top: what today holds, under the flame. `calm` is for a day that asks for nothing, `done` for one whose workout is finished. */
function DayCard({ title, detail, hint, calm, done, onPress, children }: { title: string; detail?: string; hint?: string; calm?: boolean; done?: boolean; onPress?: () => void; children?: ReactNode }) {
  return (
    <Panel className={calm ? "glass-warm mt-item gap-item" : "glass-hot mt-item gap-item"}>
      <Pressable accessibilityRole={onPress ? "button" : undefined} accessibilityHint={hint} disabled={!onPress} onPress={onPress} className="flex-row items-center gap-item active:opacity-60">
        <View className="flex-1">
          <RNText className="steel self-start text-foreground" style={{ fontFamily: display.bold, fontSize: 34, lineHeight: 40 }} numberOfLines={2}>
            {title}
          </RNText>
          {detail ? <Text variant="caption">{detail}</Text> : null}
        </View>
        {done ? <FlameMark size={84} full /> : calm ? <EmberMark size={64} /> : <FlameMark size={58} />}
      </Pressable>
      {children}
    </Panel>
  );
}

function HomeScreen() {
  // Tabs stay open for days: "today" must follow the clock.
  useNow("hour");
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
  const autoFailed = Boolean(settings.autoBackup?.on && settings.autoBackup.failed);
  const noBackup = useStore((s) => backupLate(s, Date.now()));
  const now = Date.now();

  // What is up today: the routine put on today in the calendar, else the next day of the plan used last.
  const planned = plannedFor(plans, schedule, sessions, now);
  const plan = planned?.plan;
  const day = planned?.day;
  const rest = restDay(plans, schedule, now);
  const openPlan = () => { if (plan && day) go(`/plan/${plan.id}${planned?.kind === "plan" ? `?day=${day.id}` : ""}`); };
  // The workout moves to today: left on its day too, it would come up twice.
  const bringForward = () => {
    if (!rest) return;
    setSchedule(rest.key, null);
    setSchedule(dayKey(now), rest.slot);
    startSession(lang, rest.next.plan, rest.next.day, L("Allenamento libero", "Free workout"));
    go("/session");
    toast.show({
      message: L("Spostato a oggi nel calendario", "Moved to today in the calendar"),
      action: { label: L("Annulla", "Undo"), onPress: () => { setSchedule(dayKey(now), null); setSchedule(rest.key, rest.slot); } },
    });
  };

  const week = new Date(startOfWeek(now));
  const today = startOfDay(now);
  const trained = trainedDays(sessions);
  const doneToday = sessions.find((s) => s.end && startOfDay(s.start) === today);
  const hasTrainer = plans.some((p) => p.from);
  const toSend = hasTrainer || settings.remindOn ? pendingReportCount() : 0;
  const lastMark = waitingSince(now);
  const overdue = settings.remindOn && toSend > 0 && now - lastMark >= settings.remindDays * DAY;

  reminders.useSchedule(
    settings.remindOn && toSend > 0
      ? [{
          id: "send",
          kind: "send" as const,
          title: L(`Non mandi i tuoi allenamenti da ${some(settings.remindDays, "giorno", "giorni")}`, `You haven't sent your workouts for ${some(settings.remindDays, "day", "days")}`),
          body: L("Apri l'app e tocca Invia al trainer.", "Open the app and tap Send to trainer."),
          at: new Date(Math.max(lastMark + settings.remindDays * DAY, now + 60_000)),
        }]
      : [],
  );

  return (
    <ScrollView className="flex-1" contentContainerStyle={[readable, pad]}>
      <View className="px-margin">
        <Text variant="caption">{fmtDayTitle(now, lang)}</Text>
      </View>
      <ScreenTitle
        right={
          <View className="flex-row">
            <IconButton icon="calendar" label={L("Calendario", "Calendar")} onPress={() => go("/calendar")} />
          </View>
        }
      >
        Home
      </ScreenTitle>

      {unsaved ? (
        <Panel className="mt-item gap-item">
          <Text>{L("Memoria piena: le ultime modifiche non sono salvate.", "Storage is full: the latest changes aren't saved.")}</Text>
          <BigButton label={L("Salva backup", "Save backup")} onPress={() => go("/backup")} />
        </Panel>
      ) : null}
      {rescued ? (
        <Panel className="mt-item gap-item">
          <Text>{L("I dati salvati erano rovinati e l'app è ripartita vuota. Ne ho tenuto una copia.", "The saved data was damaged, so the app started empty. A copy was kept.")}</Text>
          <BigButton label={L("Ripristina un backup", "Restore a backup")} onPress={() => go("/backup")} />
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

      {/* Today's workout comes first: it is what the app is opened for. */}
      {active ? (
        <DayCard title={active.title || L("Allenamento libero", "Free workout")}>
          <View className="flex-row items-baseline gap-stack">
            <LiveTime date={new Date(active.start)} format="timer" size={22} weight="bold" color={c.primary} />
            <Text variant="caption">{L(some(sessionSets(active), "serie fatta", "serie fatte"), some(sessionSets(active), "set done", "sets done"))}</Text>
          </View>
          <BigButton label={L("Riprendi", "Resume")} onPress={() => go("/session")} />
        </DayCard>
      ) : doneToday ? (
        <DayCard
          done
          title={L("Fatto per oggi", "Done for today")}
          detail={`${doneToday.title || L("Allenamento libero", "Free workout")}\n${sessionMinutes(doneToday)} min · ${some(sessionSets(doneToday), L("serie", "set"), L("serie", "sets"))}${sessionVolume(doneToday) ? ` · ${fmtNum(sessionVolume(doneToday))} kg` : ""}`}
          onPress={() => go(`/history/${doneToday.id}`)}
        />
      ) : rest ? (
        <DayCard
          calm
          title={L("Oggi riposo", "Rest day")}
          detail={`${rest.key === dayKey(startOfDay(now) + DAY * 1.5) ? L("Domani", "Tomorrow") : fmtDayTitle(keyToTime(rest.key), lang)} · ${rest.next.kind === "free" ? L("Allenamento libero", "Free workout") : rest.next.kind === "routine" ? rest.next.plan?.name : rest.next.plan && rest.next.day ? dayTitle(rest.next.plan, rest.next.day) : ""}`}
          onPress={() => go(`/calendar?date=${rest.key}`)}
        >
          {rest.next.kind === "free" || rest.next.day?.items.length ? <BigButton tone="ember" label={L("Anticipa a oggi", "Do it today")} onPress={bringForward} /> : null}
        </DayCard>
      ) : planned?.kind === "free" ? (
        <DayCard title={L("Allenamento libero", "Free workout")} detail={L("Scegli gli esercizi mentre ti alleni", "Pick the exercises as you go")}>
          <BigButton label={L("Inizia", "Start")} onPress={() => { startSession(lang, undefined, undefined, L("Allenamento libero", "Free workout")); go("/session"); }} />
        </DayCard>
      ) : plan && day ? (
        <DayCard
          calm={day.items.length === 0}
          title={planned?.kind === "routine" ? plan.name : dayTitle(plan, day)}
          detail={day.items.length === 0 ? L("Non ha ancora esercizi", "No exercises yet") : planned?.kind === "routine" ? L(`Routine · ${some(day.items.length, "esercizio", "esercizi")}`, `Routine · ${some(day.items.length, "exercise", "exercises")}`) : plan.days.length > 1 ? L(`Scheda · ${plan.name}`, `Plan · ${plan.name}`) : L(`Scheda · ${some(day.items.length, "esercizio", "esercizi")}`, `Plan · ${some(day.items.length, "exercise", "exercises")}`)}
          hint={planned?.kind === "routine" ? L("Apre la routine", "Opens the routine") : L("Apre la scheda", "Opens the plan")}
          onPress={openPlan}
        >
          {day.items.length === 0 ? (
            <BigButton tone="ember" label={L("Aggiungi esercizi", "Add exercises")} onPress={openPlan} />
          ) : (
            <BigButton label={L("Inizia", "Start")} onPress={() => { startSession(lang, plan, day); go("/session"); }} />
          )}
        </DayCard>
      ) : (
        <DayCard calm title={L("Pronti a partire?", "Ready to begin?")} detail={L("Crea la tua prima scheda", "Create your first plan")}>
          <BigButton label={L("Crea una scheda", "Create a plan")} onPress={() => go(() => `/plan/${addPlan(L("Nuova scheda", "New plan")).id}`)} />
        </DayCard>
      )}
      {active ? null : (
        <View className="mt-item px-margin">
          <BigButton tone="quiet" label={L("Altro allenamento", "Another workout")} onPress={() => go("/start")} />
        </View>
      )}

      {/* The week so far: one mark per day, filled where a workout was done. */}
      <Panel className="mt-group flex-row justify-between px-stack">
        {Array.from({ length: 7 }, (_, i) => {
          const t = new Date(week.getFullYear(), week.getMonth(), week.getDate() + i).getTime();
          const done = trained.has(t);
          const isToday = today === t;
          const hasRoutine = !done && t >= today && Boolean(resolveSlot(schedule[dayKey(t)], plans));
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={`${fmtDate(t, lang, true)}${done ? `, ${L("allenamento fatto", "workout done")}` : hasRoutine ? `, ${L("allenamento in programma", "workout planned")}` : ""}`}
              onPress={() => go(`/calendar?date=${dayKey(t)}`)}
              className="min-h-[44px] flex-1 items-center gap-inline active:opacity-60"
            >
              <View
                className={done ? "flame-spark" : hasRoutine ? "bg-primary/25" : "bg-secondary"}
                style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", borderWidth: isToday ? 2 : 0, borderColor: c.foreground }}
              >
                {done ? <FlameFill radius={isToday ? 15 : 17} /> : null}
                <RNText className={hasRoutine && !done ? "text-foreground" : "text-muted-foreground"} style={{ fontFamily: display.bold, fontSize: 17, ...(done ? { color: onFlame } : null) }}>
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
          label={(n, w) => L(`${some(n, "allenamento", "allenamenti")} nelle ultime ${w} settimane`, `${some(n, "workout", "workouts")} in the last ${w} weeks`)}
        />
      </Panel>

      {settings.passOn ? (
        <Group className="mt-group">
          <Row
            left={<SymbolView {...symbolProps("qrcode")} size={24} tintColor={c.foreground} />}
            title={L("Pass palestra", "Gym pass")}
            detail={pass ? L("Tocca per mostrarlo all'ingresso", "Tap to show it at the entrance") : L("Aggiungi la foto della tessera o del codice", "Add a photo of your card or code")}
            onPress={() => go("/pass")}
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
              title={overdue ? L(`Non mandi i tuoi allenamenti da ${some(Math.floor((now - lastMark) / DAY), "giorno", "giorni")}`, `You haven't sent your workouts for ${some(Math.floor((now - lastMark) / DAY), "day", "days")}`) : L("Invia al trainer", "Send to trainer")}
              detail={L(`${some(toSend, "allenamento", "allenamenti")} da inviare`, `${some(toSend, "workout", "workouts")} to send`)}
              onPress={() => go("/send")}
              chevron
              last
            />
          </Group>
        </>
      ) : null}

      {autoFailed || noBackup ? (
        <Group className="mt-group">
          <Row
            title={autoFailed ? L("Backup automatico fermo", "Automatic backup stopped") : L("Salva un backup", "Save a backup")}
            detail={autoFailed ? L("Scegli di nuovo la cartella", "Pick the folder again") : settings.lastBackupAt ? L(`L'ultimo è del ${fmtDate(settings.lastBackupAt, lang)}`, `The last one is from ${fmtDate(settings.lastBackupAt, lang)}`) : L("Non ne hai ancora uno", "You don't have one yet")}
            onPress={() => go("/backup")}
            chevron
            last
          />
        </Group>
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

export default onTabGround(HomeScreen);
