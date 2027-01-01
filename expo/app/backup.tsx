import { useState } from "react";
import { View } from "react-native";

import { BigButton, Page, Panel, SectionTitle } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { type Backup, backupName, makeBackup, parseBackup, photoNames } from "@/lib/backup";
import { fmtDate, useL, useLang } from "@/lib/i18n";
import { readPhoto, writePhoto } from "@/lib/photos";
import { filesAvailable, pickTextFile, shareFile } from "@/lib/share/send";
import { some } from "@/lib/stats";
import { getState, restoreBackup, setState, updateSettings, useStore } from "@/lib/store";

/** One file with everything on this device, saved wherever the person likes, and the way back from it. */
export default function BackupScreen() {
  const L = useL();
  const lang = useLang();
  const toast = useToast();
  const last = useStore((s) => s.settings.lastBackupAt);
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Backup | null>(null);
  const [bad, setBad] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const state = getState();
      const now = Date.now();
      const photos: Record<string, string> = {};
      for (const name of photoNames(state)) {
        const data = await readPhoto(name);
        if (data) photos[name] = data;
      }
      const outcome = await shareFile(backupName(now), makeBackup(state, photos, now));
      if (outcome === "unavailable") toast.show({ message: L("Il salvataggio di file non è disponibile in questa versione dell'app", "Saving files isn't available in this version of the app") });
      else if (outcome !== "cancelled") updateSettings({ lastBackupAt: now });
    } finally {
      setBusy(false);
    }
  };

  const pick = async () => {
    const text = await pickTextFile();
    if (text == null) return;
    const backup = parseBackup(text);
    setFound(backup);
    setBad(!backup);
  };

  const restore = async () => {
    if (!found) return;
    setBusy(true);
    try {
      for (const [name, data] of Object.entries(found.photos)) await writePhoto(name, data).catch(() => {});
      const before = await restoreBackup(found.state);
      if (!before) {
        toast.show({ message: L("Non c'è abbastanza spazio: non è cambiato nulla", "Not enough room: nothing was changed") });
        return;
      }
      setFound(null);
      toast.show({ message: L("Backup ripristinato", "Backup restored"), action: { label: L("Annulla", "Undo"), onPress: () => setState(before) } });
    } finally {
      setBusy(false);
    }
  };

  const day = (t: number) => new Date(t).toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric" });
  const plans = found?.state.plans.filter((p) => !p.clientId).length ?? 0;
  const sessions = found?.state.sessions.length ?? 0;
  const clients = found?.state.clients?.length ?? 0;
  const pictures = found ? Object.keys(found.photos).length : 0;

  return (
    <Page>
      <SectionTitle className="mb-stack">{L("Salva", "Save")}</SectionTitle>
      <Panel className="gap-item">
        <Text>
          {L(
            "Crea un file con tutto quello che c'è nell'app: schede, routine, allenamenti, misure, foto, clienti e opzioni. Lo salvi dove vuoi tu: nei file del telefono, nel tuo cloud, o te lo mandi per email.",
            "Makes one file with everything in the app: plans, routines, workouts, measurements, photos, clients and options. You keep it where you like: in the phone's files, in your cloud, or emailed to yourself.",
          )}
        </Text>
        <Text variant="caption">{last ? L(`Ultimo backup: ${fmtDate(last, lang)}`, `Last backup: ${fmtDate(last, lang)}`) : L("Nessun backup ancora.", "No backup yet.")}</Text>
        <BigButton label={L("Salva backup", "Save backup")} disabled={busy || !filesAvailable.share} onPress={save} />
        {!filesAvailable.share ? <Text variant="caption">{L("Il salvataggio di file non è disponibile in questa versione dell'app.", "Saving files isn't available in this version of the app.")}</Text> : null}
      </Panel>

      <SectionTitle className="mb-stack mt-group">{L("Ripristina", "Restore")}</SectionTitle>
      <Panel className="gap-item">
        {found ? (
          <>
            <Text className="font-semibold">{found.at ? L(`Backup del ${day(found.at)}`, `Backup from ${day(found.at)}`) : "Backup"}</Text>
            <Text variant="caption">{L(`${some(sessions, "allenamento", "allenamenti")} · ${plans} tra schede e routine · ${pictures} foto${clients ? ` · ${some(clients, "cliente", "clienti")}` : ""}`, `${some(sessions, "workout", "workouts")} · ${plans} plans and routines · ${some(pictures, "photo", "photos")}${clients ? ` · ${some(clients, "client", "clients")}` : ""}`)}</Text>
            <Text>{L("Sostituisce tutto quello che c'è adesso nell'app su questo dispositivo.", "It replaces everything that is in the app on this device now.")}</Text>
            <BigButton label={L("Ripristina", "Restore")} disabled={busy} onPress={restore} />
            <BigButton tone="quiet" label={L("Non ora", "Not now")} onPress={() => setFound(null)} />
          </>
        ) : (
          <>
            <Text>{L("Su un telefono nuovo, o dopo aver reinstallato l'app, scegli il file di backup per ritrovare tutto.", "On a new phone, or after reinstalling the app, pick the backup file to get everything back.")}</Text>
            {bad ? <Text className="text-destructive">{L("Questo file non è un backup dell'app.", "This file isn't a backup of the app.")}</Text> : null}
            <BigButton tone="quiet" label={L("Scegli il file", "Pick the file")} disabled={busy || !filesAvailable.pick} onPress={pick} />
            {!filesAvailable.pick ? <Text variant="caption">{L("La scelta dei file non è disponibile in questa versione dell'app.", "Picking files isn't available in this version of the app.")}</Text> : null}
          </>
        )}
      </Panel>
      <View className="mt-item px-margin">
        <Text variant="caption">{L("Il file non passa da nessun server: resta dove lo metti tu.", "The file goes through no server: it stays where you put it.")}</Text>
      </View>
    </Page>
  );
}
