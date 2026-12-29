import { router } from "expo-router";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { BigButton, FieldLabel, Group, Row, ScreenTitle, SectionTitle, useTabInsets } from "@/components/app/ui";
import { SegmentedControl, Stepper, Toggle } from "@/components/native";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { DEFAULT_SHARE_BASE_URL, isPlaceholderBase } from "@/lib/config";
import { fmtDate, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { askNotificationPermission } from "@/lib/os/notifications";
import { pendingReportCount, sendReport, shareBase } from "@/lib/share/actions";
import { clearSample, updateSettings, useStore } from "@/lib/store";

export default function SettingsScreen() {
  const L = useL();
  const lang = useLang();
  const toast = useToast();
  const pad = useTabInsets();
  const s = useStore((x) => x.settings);
  const hasSample = useStore((x) => x.hasSample);
  useStore((x) => x.sessions);
  const toSend = pendingReportCount();
  const base = shareBase();

  const send = async () => {
    const r = await sendReport(L);
    if (r.outcome === "no-address") toast.show({ message: L("Imposta prima l'indirizzo dei link, qui sotto", "Set the link address first, below") });
    else if (r.outcome === "nothing") toast.show({ message: L("Niente di nuovo da inviare", "Nothing new to send") });
    else if (r.outcome === "unavailable") toast.show({ message: L("Invio di file non disponibile in questa versione", "File sharing isn't available in this version") });
    else if (r.undo)
      toast.show({
        message: r.outcome === "copied" ? L("Link copiato: incollalo nella chat", "Link copied: paste it in the chat") : L(`${r.count} allenamenti inviati`, `${r.count} workouts sent`),
        action: { label: L("Annulla", "Undo"), onPress: r.undo },
      });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[readable, pad]}>
      <View className="mb-item">
        <ScreenTitle>{L("Opzioni", "Options")}</ScreenTitle>
      </View>

      <FieldLabel>{L("Il tuo nome (compare nei link che condividi)", "Your name (shown in the links you share)")}</FieldLabel>
      <View className="mb-group px-margin">
        <Input value={s.name} onChangeText={(name) => updateSettings({ name })} placeholder={L("Nome", "Name")} autoComplete="name" textContentType="name" />
      </View>

      <FieldLabel>{L("Lingua", "Language")}</FieldLabel>
      <View className="mb-group px-margin">
        <SegmentedControl
          options={[{ label: L("Automatica", "Automatic"), value: "auto" }, { label: "Italiano", value: "it" }, { label: "English", value: "en" }]}
          value={s.lang}
          onChange={(lang) => updateSettings({ lang })}
        />
      </View>

      <SectionTitle className="mb-stack">{L("Allenamento", "Workout")}</SectionTitle>
      <View className="mb-group gap-item px-margin">
        <Toggle label={L("Timer di recupero", "Rest timer")} detail={L("Parte da solo dopo ogni serie segnata", "Starts on its own after each logged set")} value={s.restOn} onChange={(restOn) => updateSettings({ restOn })} />
        {s.restOn ? (
          <Stepper label={L("Durata del recupero", "Rest length")} detail={L("Se l'esercizio non ne indica una", "When the exercise doesn't set one")} value={s.restSec} min={15} max={600} step={15} onChange={(restSec) => updateSettings({ restSec })} format={(v) => `${v} s`} />
        ) : null}
      </View>

      <SectionTitle className="mb-stack">Home</SectionTitle>
      <View className="mb-group px-margin">
        <Toggle
          label={L("Pass palestra", "Gym pass")}
          detail={L("Aggiunge alla Home la foto della tessera o del codice d'ingresso, pronta da mostrare", "Adds a photo of your membership card or entry code to Home, ready to show")}
          value={s.passOn}
          onChange={(passOn) => updateSettings({ passOn })}
        />
      </View>

      <SectionTitle className="mb-stack">{L("Personal trainer", "Personal trainer")}</SectionTitle>
      <View className="mb-group px-margin">
        <Toggle
          label={L("Sezione PT", "PT section")}
          detail={L("Per chi segue altre persone: aggiunge in basso la sezione PT, con i clienti, le schede che prepari per loro e i loro progressi", "For those who coach others: adds the PT section to the bottom bar, with your clients, the plans you write for them and their progress")}
          value={s.ptOn}
          onChange={(ptOn) => updateSettings({ ptOn })}
        />
      </View>

      <SectionTitle className="mb-stack">{L("Il tuo trainer", "Your trainer")}</SectionTitle>
      <Group className="mb-item">
        <Row title={L("Invia al trainer", "Send to trainer")} detail={toSend ? L(`${toSend} allenamenti dall'ultimo invio`, `${toSend} workouts since the last send`) : L("Niente di nuovo da inviare", "Nothing new to send")} onPress={send} chevron />
        <Row title={L("Importa da link o file", "Import from a link or file")} onPress={() => router.push("/import")} chevron last />
      </Group>
      <View className="mb-group gap-item px-margin">
        <Toggle
          label={L("Promemoria di invio", "Send reminder")}
          detail={L(`«Non mandi i tuoi allenamenti da ${s.remindDays} giorni»`, `“You haven't sent your workouts for ${s.remindDays} days”`)}
          value={s.remindOn}
          onChange={(remindOn) => {
            updateSettings({ remindOn });
            if (remindOn) askNotificationPermission();
          }}
        />
        {s.remindOn ? <Stepper label={L("Dopo quanti giorni", "After how many days")} value={s.remindDays} min={1} max={30} onChange={(remindDays) => updateSettings({ remindDays })} format={(v) => L(`${v} giorni`, `${v} days`)} /> : null}
      </View>

      <FieldLabel>{L("Indirizzo dei link condivisi", "Address of shared links")}</FieldLabel>
      <View className="mb-group gap-stack px-margin">
        <Input value={s.baseUrl} onChangeText={(baseUrl) => updateSettings({ baseUrl })} placeholder={DEFAULT_SHARE_BASE_URL} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Text variant="caption">
          {isPlaceholderBase(s.baseUrl) || !s.baseUrl.trim()
            ? base
              ? L(`Non ancora impostato: per ora i link usano ${base}`, `Not set yet: for now links use ${base}`)
              : L("Scrivi qui l'indirizzo della versione browser (per esempio la tua pagina GitHub Pages). Finché non lo imposti, i link non si possono creare.", "Enter the address of the browser version (for example your GitHub Pages site). Links can't be created until it is set.")
            : L("I link che condividi iniziano con questo indirizzo. I dati stanno dopo il #, quindi non arrivano a nessun server.", "The links you share start with this address. The data sits after the #, so it reaches no server.")}
        </Text>
      </View>

      <SectionTitle className="mb-stack">{L("I tuoi dati", "Your data")}</SectionTitle>
      <Group className="mb-group">
        <Row
          title="Backup"
          detail={s.lastBackupAt ? L(`Ultimo: ${fmtDate(s.lastBackupAt, lang)}`, `Last: ${fmtDate(s.lastBackupAt, lang)}`) : L("Salva tutto in un file, o ripristina da un file", "Save everything to a file, or restore from one")}
          onPress={() => router.push("/backup")}
          chevron
          last
        />
      </Group>

      {hasSample ? (
        <View className="mb-group gap-stack px-margin">
          <Text variant="caption">{L("L'app contiene una scheda e degli allenamenti di esempio.", "The app holds an example plan and example workouts.")}</Text>
          <BigButton tone="quiet" label={L("Cancella esempi", "Clear examples")} onPress={clearSample} />
        </View>
      ) : null}

      <View className="px-margin">
        <Text variant="caption">{L("Nessun account, nessun server: schede, allenamenti, misure e foto restano su questo dispositivo.", "No account, no server: plans, workouts, measurements and photos stay on this device.")}</Text>
      </View>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}
