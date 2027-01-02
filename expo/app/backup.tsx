import { useState } from "react";
import { Platform, View } from "react-native";

import { BigButton, Group, Page, Panel, Row, SectionTitle } from "@/components/app/ui";
import { SegmentedControl, Toggle } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { backupText, runAutoBackup, saveInFolder } from "@/lib/auto-backup";
import { type Backup, backupName, folderName, KEEP, parseBackup, REMIND_DAYS } from "@/lib/backup";
import { foldersAvailable, pickFolder } from "@/lib/folder";
import { go } from "@/lib/go";
import { fmtDate, useL, useLang } from "@/lib/i18n";
import { writePhoto } from "@/lib/photos";
import { filesAvailable, pickTextFile, shareFile } from "@/lib/share/send";
import { some } from "@/lib/stats";
import { getState, restoreBackup, setState, updateSettings, useStore } from "@/lib/store";

/** One file with everything on this device, saved wherever the person likes, and the way back from it. */
export default function BackupScreen() {
  const L = useL();
  const lang = useLang();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Backup | null>(null);
  const [bad, setBad] = useState(false);

  const s = useStore((x) => x.settings);
  const auto = s.autoBackup;
  const last = s.lastBackupAt;

  const noFolder = () => void toast.show({ message: L("Non riesco a salvare in questa cartella", "Can't save in this folder") });
  const savedIn = (folder: string) => void toast.show({ message: folderName(folder) ? L(`Salvato in ${folderName(folder)}`, `Saved in ${folderName(folder)}`) : L("Backup salvato", "Backup saved") });

  /** One thing at a time, with the buttons off meanwhile. */
  const during = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };

  const send = () => during(async () => {
    const now = Date.now();
    const outcome = await shareFile(backupName(now), await backupText(now));
    if (outcome === "unavailable") toast.show({ message: L("Il salvataggio di file non è disponibile in questa versione dell'app", "Saving files isn't available in this version of the app") });
    else if (outcome !== "cancelled") updateSettings({ lastBackupAt: now });
  });

  /** In the folder of the automatic copies when there is one, else in a folder picked now. */
  const keep = () => during(async () => {
    const folder = auto?.on && !auto.failed ? auto.folder : await pickFolder();
    if (!folder) return;
    if (folder !== "failed" && (await saveInFolder(folder))) savedIn(folder);
    else noFolder();
  });

  /** A first copy is saved at once: it shows that the folder works. */
  const chooseFolder = () => during(async () => {
    const folder = await pickFolder();
    if (!folder) return;
    if (folder === "failed") return noFolder();
    const before = getState().settings.autoBackup;
    updateSettings({ autoBackup: { on: true, every: before?.every ?? (s.ptOn ? "day" : "workout"), folder, at: 0, files: before?.folder === folder ? before.files : [] } });
    if (await runAutoBackup(true)) savedIn(folder);
    else noFolder();
  });

  const switchAuto = (on: boolean) => {
    if (!auto) {
      if (on) chooseFolder();
      return;
    }
    updateSettings({ autoBackup: { ...auto, on } });
  };

  const pick = async () => {
    const text = await pickTextFile();
    if (text == null) return;
    const backup = parseBackup(text);
    setFound(backup);
    setBad(!backup);
  };

  const restore = () => during(async () => {
    if (!found) return;
    for (const [name, data] of Object.entries(found.photos)) await writePhoto(name, data).catch(() => {});
    const before = await restoreBackup(found.state);
    if (!before) {
      toast.show({ message: L("Non c'è abbastanza spazio: non è cambiato nulla", "Not enough room: nothing was changed") });
      return;
    }
    // The file itself is a backup of what is here now.
    if (found.at) updateSettings({ lastBackupAt: found.at });
    setFound(null);
    toast.show({ message: L("Backup ripristinato", "Backup restored"), action: { label: L("Annulla", "Undo"), onPress: () => setState(before) } });
  });

  const day = (t: number) => new Date(t).toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric" });
  const plans = found?.state.plans.filter((p) => !p.clientId && !p.model).length ?? 0;
  const sessions = found?.state.sessions.length ?? 0;
  const clients = found?.state.clients?.length ?? 0;
  const pictures = found ? Object.keys(found.photos).length : 0;

  return (
    <Page>
      <SectionTitle className="mb-stack">{L("Salva", "Save")}</SectionTitle>
      <Panel className="gap-item">
        <View>
          <Text>{L("Tutto in un file: schede, allenamenti, misure, foto, clienti e opzioni.", "Everything in one file: plans, workouts, measurements, photos, clients and options.")}</Text>
          <Text variant="caption">{last ? L(`Ultimo backup: ${fmtDate(last, lang)}`, `Last backup: ${fmtDate(last, lang)}`) : L("Nessun backup ancora", "No backup yet")}</Text>
        </View>
        {foldersAvailable ? (
          <>
            <BigButton label={L("Salva sul telefono", "Save on the phone")} disabled={busy} onPress={keep} />
            <BigButton tone="quiet" label={L("Invia", "Send")} disabled={busy || !filesAvailable.share} onPress={send} />
          </>
        ) : (
          <BigButton label={L("Salva backup", "Save backup")} disabled={busy || !filesAvailable.share} onPress={send} />
        )}
      </Panel>

      {foldersAvailable ? (
        <>
          <SectionTitle className="mb-stack mt-group">{L("Automatico", "Automatic")}</SectionTitle>
          <Panel className="gap-item">
            <Toggle label={L("Backup automatico", "Automatic backup")} detail={L("In una cartella che scegli tu", "In a folder you pick")} value={auto?.on ?? false} disabled={busy} onChange={switchAuto} />
            {auto?.on ? (
              <>
                <SegmentedControl
                  options={[{ label: L("Allenamento", "Workout"), value: "workout" }, { label: L("Giorno", "Day"), value: "day" }, { label: L("Settimana", "Week"), value: "week" }]}
                  value={auto.every}
                  onChange={(every) => updateSettings({ autoBackup: { ...auto, every } })}
                />
                <Text variant="caption">{`${auto.every === "workout" ? L("Dopo ogni allenamento", "After each workout") : auto.every === "day" ? L("Ogni giorno, quando apri l'app", "Each day, when you open the app") : L("Ogni settimana, quando apri l'app", "Each week, when you open the app")} · ${L(`ultime ${KEEP} copie`, `last ${KEEP} copies`)}`}</Text>
                {auto.failed ? <Text className="text-destructive">{L("L'ultima copia non è riuscita. Scegli di nuovo la cartella.", "The last copy failed. Pick the folder again.")}</Text> : null}
                <BigButton tone="quiet" label={folderName(auto.folder) ? L(`Cartella: ${folderName(auto.folder)}`, `Folder: ${folderName(auto.folder)}`) : L("Cambia cartella", "Change folder")} disabled={busy} onPress={chooseFolder} />
              </>
            ) : null}
          </Panel>
        </>
      ) : null}

      {auto?.on ? null : (
        <Panel className="mt-item">
          <Toggle label={L("Ricordamelo", "Remind me")} detail={L(`Avviso in Home dopo ${REMIND_DAYS} giorni senza backup`, `A note on Home after ${REMIND_DAYS} days without a backup`)} value={s.backupRemind ?? false} onChange={(backupRemind) => updateSettings({ backupRemind })} />
        </Panel>
      )}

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
            <Text>{Platform.OS === "web" ? L("Su un altro telefono, browser o icona in Home, scegli il file e ritrovi tutto.", "On another phone, browser or Home Screen icon, pick the file to get everything back.") : L("Su un telefono nuovo, o dopo aver reinstallato l'app, scegli il file e ritrovi tutto.", "On a new phone, or after reinstalling the app, pick the file to get everything back.")}</Text>
            {bad ? <Text className="text-destructive">{L("Questo file non è un backup dell'app.", "This file isn't a backup of the app.")}</Text> : null}
            <BigButton tone="quiet" label={L("Scegli il file", "Pick the file")} disabled={busy || !filesAvailable.pick} onPress={pick} />
            {!filesAvailable.pick ? <Text variant="caption">{L("La scelta dei file non è disponibile in questa versione dell'app.", "Picking files isn't available in this version of the app.")}</Text> : null}
          </>
        )}
      </Panel>
      <SectionTitle className="mb-stack mt-group">{L("Importa", "Import")}</SectionTitle>
      <Group>
        <Row title={L("Da un'altra app", "From another app")} detail={L("Hevy, Strong, FitNotes e altre", "Hevy, Strong, FitNotes and others")} onPress={() => go("/other-app")} chevron last />
      </Group>
      <View className="mt-item px-margin">
        <Text variant="caption">{L("Nessun server: i file restano dove li metti tu.", "No server: files stay where you put them.")}</Text>
      </View>
    </Page>
  );
}
