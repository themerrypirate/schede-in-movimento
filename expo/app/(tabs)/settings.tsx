import { KeyboardAvoidingView, Linking, Platform, ScrollView, View } from "react-native";

import { onTabGround } from "@/components/app/Backdrop";
import { BigButton, Group, Panel, Row, ScreenTitle, SectionTitle, useTabInsets } from "@/components/app/ui";
import { SegmentedControl, Stepper, Toggle } from "@/components/native";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { playChime, readyChime } from "@/lib/chime";
import { go } from "@/lib/go";
import { fmtDate, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { askNotificationPermission } from "@/lib/os/notifications";
import { pendingReportCount } from "@/lib/share/actions";
import { some } from "@/lib/stats";
import { clearSample, setRest, updateSettings, useStore } from "@/lib/store";

function SettingsScreen() {
  const L = useL();
  const lang = useLang();
  const toast = useToast();
  const pad = useTabInsets();
  const s = useStore((x) => x.settings);
  const hasSample = useStore((x) => x.hasSample);
  useStore((x) => x.sessions);
  const toSend = pendingReportCount();

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[readable, pad]}>
      <View className="mb-item">
        <ScreenTitle>{L("Opzioni", "Options")}</ScreenTitle>
      </View>

      <Panel className="mb-group gap-inset">
        <View className="gap-inline">
          <Text variant="caption">{L("Lingua", "Language")}</Text>
          <SegmentedControl
            options={[{ label: "Auto", value: "auto" }, { label: "Italiano", value: "it" }, { label: "English", value: "en" }]}
            value={s.lang}
            onChange={(lang) => updateSettings({ lang })}
          />
        </View>
        <View className="gap-inline">
          <Text variant="caption">{L("Aspetto", "Appearance")}</Text>
          <SegmentedControl
            options={[{ label: "Auto", value: "auto" }, { label: L("Chiaro", "Light"), value: "light" }, { label: L("Scuro", "Dark"), value: "dark" }]}
            value={s.theme ?? "auto"}
            onChange={(theme) => updateSettings({ theme })}
          />
        </View>
      </Panel>

      <SectionTitle className="mb-stack">{L("Allenamento", "Workout")}</SectionTitle>
      <Panel className="mb-group gap-item">
        <Toggle label={L("Timer di recupero", "Rest timer")} detail={L("Parte da solo dopo ogni serie segnata", "Starts on its own after each logged set")} value={s.restOn} onChange={(restOn) => { updateSettings({ restOn }); if (!restOn) setRest(null); }} />
        {s.restOn ? (
          <>
          <Stepper label={L("Durata del recupero", "Rest length")} detail={L("Se l'esercizio non la indica", "When the exercise has none")} value={s.restSec} min={15} max={600} step={15} onChange={(restSec) => updateSettings({ restSec })} format={(v) => `${v} s`} />
          <Toggle
            label={L("Suono", "Sound")}
            detail={L("Tre bip a fine recupero", "Three beeps when the rest ends")}
            value={s.restSound ?? false}
            onChange={(restSound) => {
              updateSettings({ restSound });
              // Heard once, to know what to expect.
              if (restSound) {
                readyChime();
                playChime();
              }
            }}
          />
          {Platform.OS === "web" ? null : (
            <Toggle
              label={L("Notifica", "Notification")}
              detail={L("Anche a schermo bloccato", "Even with the screen locked")}
              value={s.restNotify ?? false}
              onChange={async (restNotify) => {
                updateSettings({ restNotify });
                if (!restNotify || (await askNotificationPermission().catch(() => false))) return;
                updateSettings({ restNotify: false });
                toast.show({ message: L("Notifiche bloccate nelle impostazioni del telefono", "Notifications are blocked in the phone's settings") });
              }}
            />
          )}
          </>
        ) : null}
      </Panel>

      <SectionTitle className="mb-stack">Home</SectionTitle>
      <Panel className="mb-group">
        <Toggle
          label={L("Pass palestra", "Gym pass")}
          detail={L("Aggiunge alla Home la foto della tessera o del codice d'ingresso, pronta da mostrare", "Adds a photo of your membership card or entry code to Home, ready to show")}
          value={s.passOn}
          onChange={(passOn) => updateSettings({ passOn })}
        />
      </Panel>

      <SectionTitle className="mb-stack">{L("Il tuo trainer", "Your trainer")}</SectionTitle>
      <Group className="mb-item">
        <Row title={L("Invia al trainer", "Send to trainer")} detail={toSend ? L(`${some(toSend, "allenamento", "allenamenti")} da inviare`, `${some(toSend, "workout", "workouts")} to send`) : !s.lastSentAt ? L("Gli allenamenti fatti qui, con un link", "The workouts done here, in a link") : L("Niente di nuovo; puoi rimandare quelli già inviati", "Nothing new; you can resend earlier ones")} onPress={() => go("/send")} chevron />
        <Row title={L("Importa da link o file", "Import from a link or file")} onPress={() => go("/import")} chevron last />
      </Group>
      <Panel className="mb-group gap-item">
        <Toggle
          label={L("Promemoria di invio", "Send reminder")}
          detail={L(`«Non mandi i tuoi allenamenti da ${some(s.remindDays, "giorno", "giorni")}»`, `“You haven't sent your workouts for ${some(s.remindDays, "day", "days")}”`)}
          value={s.remindOn}
          onChange={(remindOn) => {
            updateSettings({ remindOn });
            if (remindOn) askNotificationPermission();
          }}
        />
        {s.remindOn ? <Stepper label={L("Dopo quanti giorni", "After how many days")} value={s.remindDays} min={1} max={30} onChange={(remindDays) => updateSettings({ remindDays })} format={(v) => L(some(v, "giorno", "giorni"), some(v, "day", "days"))} /> : null}
      </Panel>

      <SectionTitle className="mb-stack">{L("Se segui altre persone", "If you coach others")}</SectionTitle>
      <Panel className="mb-group">
        <Toggle
          label={L("Sezione PT", "PT section")}
          detail={L("I tuoi clienti, le loro schede e i loro progressi, in basso accanto a Opzioni", "Your clients, their plans and their progress, in the bottom bar next to Options")}
          value={s.ptOn}
          onChange={(ptOn) => updateSettings({ ptOn })}
        />
        {s.ptOn ? (
          <View className="gap-inline pt-stack">
            <Text variant="caption">{L("Il tuo nome da trainer (i clienti lo vedono sulle schede che mandi)", "Your name as a trainer (clients see it on the plans you send)")}</Text>
            <Input value={s.name} onChangeText={(name) => updateSettings({ name })} placeholder={L("Nome", "Name")} autoComplete="name" textContentType="name" />
          </View>
        ) : null}
      </Panel>

      <SectionTitle className="mb-stack">{L("I tuoi dati", "Your data")}</SectionTitle>
      <Group className="mb-group">
        <Row
          title="Backup"
          detail={s.lastBackupAt ? L(`Ultimo: ${fmtDate(s.lastBackupAt, lang)}`, `Last: ${fmtDate(s.lastBackupAt, lang)}`) : L("Salva tutto in un file, o ripristina da un file", "Save everything to a file, or restore from one")}
          onPress={() => go("/backup")}
          chevron
        />
        <Row
          title={L("Importa da un'altra app", "Import from another app")}
          detail={L("Hevy, Strong, FitNotes e altre", "Hevy, Strong, FitNotes and others")}
          onPress={() => go("/other-app")}
          chevron
          last
        />
      </Group>

      {hasSample ? (
        <Panel className="mb-group gap-stack">
          <Text variant="caption">{L("L'app contiene una scheda e degli allenamenti di esempio.", "The app holds an example plan and example workouts.")}</Text>
          <BigButton tone="quiet" label={L("Cancella esempi", "Clear examples")} onPress={clearSample} />
        </Panel>
      ) : null}

      <View className="px-margin">
        <Text variant="caption">{L("Nessun account, nessun server: schede, allenamenti, misure e foto restano su questo dispositivo.", "No account, no server: plans, workouts, measurements and photos stay on this device.")}</Text>
        <Text variant="caption" className="mt-stack underline" accessibilityRole="link" onPress={() => Linking.openURL("https://repdb.co")}>Exercise data by RepDB (repdb.co)</Text>
      </View>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

export default onTabGround(SettingsScreen);
