import { KeyboardAvoidingView, Linking, Platform, ScrollView, View } from "react-native";

import { onTabGround } from "@/components/app/Backdrop";
import { BigButton, Group, Panel, Row, ScreenTitle, SectionTitle, useTabInsets } from "@/components/app/ui";
import { Toggle } from "@/components/native";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { go } from "@/lib/go";
import { fmtDate, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { pendingReportCount } from "@/lib/share/actions";
import { askInstall, useInstallWay } from "@/lib/share/install";
import { some } from "@/lib/stats";
import { clearSample, updateSettings, useStore } from "@/lib/store";

function SettingsScreen() {
  const L = useL();
  const lang = useLang();
  const pad = useTabInsets();
  const s = useStore((x) => x.settings);
  const hasSample = useStore((x) => x.hasSample);
  useStore((x) => x.sessions);
  const toSend = pendingReportCount();
  const install = useInstallWay();

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[readable, pad]}>
      <View className="mb-item">
        <ScreenTitle>{L("Opzioni", "Options")}</ScreenTitle>
      </View>

      {install ? (
        <Group className="mb-item">
          <Row
            title={L("Installa Forge", "Install Forge")}
            detail={L("Con la sua icona, a schermo intero", "With its own icon, full screen")}
            onPress={async () => {
              if (install !== "ask" || !(await askInstall())) go("/install");
            }}
            chevron
            last
          />
        </Group>
      ) : null}

      <Group className="mb-group">
        <Row title={L("Generale", "General")} detail={L("Lingua, aspetto e pass palestra", "Language, appearance and gym pass")} onPress={() => go("/general-options")} chevron />
        <Row title={L("Allenamento", "Workout")} detail={L("Recuperi, serie e sforzo", "Rests, sets and effort")} onPress={() => go("/workout-options")} chevron />
        <Row title={L("Dati e backup", "Data and backup")} detail={s.autoBackup?.on && s.autoBackup.failed ? L("Backup automatico fermo", "Automatic backup stopped") : s.lastBackupAt ? L(`Ultimo backup: ${fmtDate(s.lastBackupAt, lang)}`, `Last backup: ${fmtDate(s.lastBackupAt, lang)}`) : L("Salva, ripristina, importa", "Save, restore, import")} onPress={() => go("/backup")} chevron />
        <Row title={L("Supporto", "Support")} detail={L("Segnala un problema o proponi un'idea", "Report a problem or suggest an idea")} onPress={() => go("/support")} chevron last />
      </Group>

      <SectionTitle className="mb-stack">{L("Il tuo trainer", "Your trainer")}</SectionTitle>
      <Group className="mb-group">
        <Row title={L("Invia al trainer", "Send to trainer")} detail={toSend ? L(`${some(toSend, "allenamento", "allenamenti")} da inviare`, `${some(toSend, "workout", "workouts")} to send`) : !s.lastSentAt ? L("Gli allenamenti fatti qui, con un link", "The workouts done here, in a link") : L("Niente di nuovo; puoi rimandare quelli già inviati", "Nothing new; you can resend earlier ones")} onPress={() => go("/send")} chevron />
        <Row title={L("Importa da link o file", "Import from a link or file")} onPress={() => go("/import")} chevron last />
      </Group>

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
