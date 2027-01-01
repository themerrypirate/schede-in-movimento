import { router } from "expo-router";
import { KeyboardAvoidingView, Linking, Platform, ScrollView, View } from "react-native";

import { onTabGround } from "@/components/app/Backdrop";
import { BigButton, Disclosure, Group, Panel, Row, ScreenTitle, SectionTitle, useTabInsets } from "@/components/app/ui";
import { SegmentedControl, Stepper, Toggle } from "@/components/native";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { playChime, readyChime } from "@/lib/chime";
import { isPlaceholderBase } from "@/lib/config";
import { fmtDate, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { askNotificationPermission } from "@/lib/os/notifications";
import { pendingReportCount, resendCounts, sendReport, shareBase } from "@/lib/share/actions";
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
  const again = resendCounts();
  const base = shareBase();

  const send = async (what: "new" | "last" | "all") => {
    const r = await sendReport(L, what);
    if (r.outcome === "no-address") toast.show({ message: L("Imposta prima l'indirizzo dei link, qui sotto", "Set the link address first, below") });
    else if (r.outcome === "nothing") toast.show({ message: L("Niente di nuovo da inviare", "Nothing new to send") });
    else if (r.outcome === "unavailable") toast.show({ message: L("Invio di file non disponibile in questa versione", "File sharing isn't available in this version") });
    else if (r.undo)
      toast.show({
        message: r.outcome === "copied" ? L("Link copiato: incollalo nella chat", "Link copied: paste it in the chat") : L(some(r.count, "allenamento inviato", "allenamenti inviati"), some(r.count, "workout sent", "workouts sent")),
        action: { label: L("Annulla", "Undo"), onPress: r.undo },
      });
  };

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
      <Panel className="mb-item gap-inline">
        <Text variant="caption">{L("Il tuo nome (compare nei link che condividi)", "Your name (shown in the links you share)")}</Text>
        <Input value={s.name} onChangeText={(name) => updateSettings({ name })} placeholder={L("Nome", "Name")} autoComplete="name" textContentType="name" />
      </Panel>
      <Group className="mb-item">
        <Row title={L("Invia al trainer", "Send to trainer")} detail={toSend ? L(`${some(toSend, "allenamento", "allenamenti")} dall'ultimo invio`, `${some(toSend, "workout", "workouts")} since the last send`) : L("Niente di nuovo da inviare", "Nothing new to send")} onPress={() => send("new")} chevron />
        {again.last ? <Row title={L("Rimanda l'ultimo invio", "Send the last one again")} detail={L(`${some(again.last, "allenamento", "allenamenti")}, se il link si è perso`, `${some(again.last, "workout", "workouts")}, if the link got lost`)} onPress={() => send("last")} chevron /> : null}
        {again.all ? <Row title={L("Rimanda tutti gli allenamenti", "Send all workouts again")} detail={L(`${some(again.all, "allenamento", "allenamenti")}: il trainer non avrà doppioni`, `${some(again.all, "workout", "workouts")}: your trainer gets no duplicates`)} onPress={() => send("all")} chevron /> : null}
        <Row title={L("Importa da link o file", "Import from a link or file")} onPress={() => router.push("/import")} chevron last />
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
      </Panel>

      <SectionTitle className="mb-stack">{L("I tuoi dati", "Your data")}</SectionTitle>
      <Group className="mb-group">
        <Row
          title="Backup"
          detail={s.lastBackupAt ? L(`Ultimo: ${fmtDate(s.lastBackupAt, lang)}`, `Last: ${fmtDate(s.lastBackupAt, lang)}`) : L("Salva tutto in un file, o ripristina da un file", "Save everything to a file, or restore from one")}
          onPress={() => router.push("/backup")}
          chevron
        />
        <Row
          title={L("Importa da un'altra app", "Import from another app")}
          detail={L("Hevy, Strong, FitNotes e altre", "Hevy, Strong, FitNotes and others")}
          onPress={() => router.push("/other-app")}
          chevron
          last
        />
      </Group>

      {/* Rarely touched: folded, unless links cannot be made without it. */}
      <Disclosure boxed className="mb-group" title={L("Indirizzo dei link", "Link address")} defaultOpen={!base}>
        <View className="gap-stack px-inset pb-inset">
        <Input accessibilityLabel={L("Indirizzo dei link condivisi", "Address of shared links")} value={isPlaceholderBase(s.baseUrl) ? "" : s.baseUrl} onChangeText={(baseUrl) => updateSettings({ baseUrl })} placeholder="https://…" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Text variant="caption">
          {isPlaceholderBase(s.baseUrl) || !s.baseUrl.trim()
            ? base
              ? L(`Non ancora impostato: per ora i link usano ${base}`, `Not set yet: for now links use ${base}`)
              : L("Scrivi qui l'indirizzo della versione browser (per esempio la tua pagina GitHub Pages). Finché non lo imposti, i link non si possono creare.", "Enter the address of the browser version (for example your GitHub Pages site). Links can't be created until it is set.")
            : L("I link che condividi iniziano con questo indirizzo. I dati stanno dopo il #, quindi non arrivano a nessun server.", "The links you share start with this address. The data sits after the #, so it reaches no server.")}
        </Text>
        </View>
      </Disclosure>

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
