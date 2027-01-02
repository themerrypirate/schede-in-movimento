import { router } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";

import { BigButton, Group, Page, Panel, Row, SectionTitle } from "@/components/app/ui";
import { SegmentedControl, Toggle } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { useL, useLang } from "@/lib/i18n";
import { addOtherApp, type OtherAppFile, type OtherAppOptions, readOtherApp, type Unit } from "@/lib/other-apps";
import { filesAvailable, pickTextFile } from "@/lib/share/send";
import { some } from "@/lib/stats";
import { commit, getState, setState, useStore } from "@/lib/store";

/** For who comes from another workout app: its exported file becomes workouts here. Nothing changes until the person confirms. */
export default function OtherAppScreen() {
  const L = useL();
  const lang = useLang();
  const toast = useToast();
  const state = useStore((s) => s);
  const [file, setFile] = useState<OtherAppFile | null>(null);
  const [bad, setBad] = useState(false);
  const [unit, setUnit] = useState<Unit>("kg");
  const [routines, setRoutines] = useState(true);
  const [busy, setBusy] = useState(false);

  const options: OtherAppOptions = { unit, routines: true, untitled: L("Allenamento", "Workout"), lang };
  // Counted with the routines, so the switch can say how many it is about.
  const preview = useMemo(() => (file ? addOtherApp(state, file, options) : null), [state, file, unit, lang]);

  const pick = async () => {
    const text = await pickTextFile();
    if (text == null) return;
    const found = readOtherApp(text);
    setFile(found);
    setBad(!found);
  };

  const add = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const before = getState();
      const r = addOtherApp(before, file, { ...options, routines });
      if (!(await commit(() => r.state))) {
        toast.show({ message: L("Non c'è abbastanza spazio: non è cambiato nulla", "Not enough room: nothing was changed") });
        return;
      }
      toast.show({
        message: r.added ? L(some(r.added, "allenamento importato", "allenamenti importati"), some(r.added, "workout imported", "workouts imported")) : L("Importazione completata", "Import complete"),
        action: { label: L("Annulla", "Undo"), onPress: () => setState(before) },
      });
      router.replace("/progress");
    } finally {
      setBusy(false);
    }
  };

  if (file && preview) {
    const year = (t: number) => new Date(t).toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" });
    const n = file.workouts.length;
    const nothing = preview.added + preview.measures + preview.routines.length === 0;
    return (
      <Page>
        <SectionTitle className="mb-stack">{file.app === "CSV" ? L("Il tuo file", "Your file") : file.app}</SectionTitle>
        <Panel className="gap-item">
          {n ? (
            <View>
              <Text className="font-semibold">{L(some(n, "allenamento", "allenamenti"), some(n, "workout", "workouts"))}</Text>
              <Text variant="caption">{`${year(file.workouts[n - 1].start)} – ${year(file.workouts[0].start)}`}</Text>
            </View>
          ) : null}
          {file.measures.length ? <Text className="font-semibold">{L(some(file.measures.length, "giorno di misure", "giorni di misure"), some(file.measures.length, "day of measurements", "days of measurements"))}</Text> : null}
          {preview.already ? <Text variant="caption">{L(`${preview.already} già presenti: non vengono duplicati.`, `${preview.already} already there: not duplicated.`)}</Text> : null}
          {file.unread ? <Text variant="caption">{L(`${file.unread} righe non leggibili, saltate.`, `${file.unread} unreadable rows, skipped.`)}</Text> : null}
          {file.askUnit ? (
            <View className="gap-inline">
              <Text variant="caption">{L("I pesi nel file sono in", "The weights in the file are in")}</Text>
              <SegmentedControl options={[{ label: "kg", value: "kg" }, { label: L("libbre", "pounds"), value: "lb" }]} value={unit} onChange={setUnit} />
            </View>
          ) : null}
          {preview.routines.length ? (
            <Toggle
              label={L("Ricrea le routine", "Rebuild routines")}
              detail={L(`Dagli allenamenti ripetuti: ${preview.routines.join(", ")}`, `From repeated workouts: ${preview.routines.join(", ")}`)}
              value={routines}
              onChange={setRoutines}
            />
          ) : null}
          <BigButton label={L("Importa", "Import")} disabled={busy || nothing} onPress={add} />
          <BigButton tone="quiet" label={L("Non ora", "Not now")} onPress={() => setFile(null)} />
        </Panel>
        {preview.exercises.length ? (
          <>
            <SectionTitle className="mb-stack mt-group">{L("Esercizi nuovi", "New exercises")}</SectionTitle>
            <Panel className="gap-inline">
              <Text>{preview.exercises.join(", ")}</Text>
              <Text variant="caption">{L("Non sono nel catalogo: li trovi tra i tuoi, dove puoi correggere il muscolo.", "Not in the catalog: they join your own, where you can correct the muscle.")}</Text>
            </Panel>
          </>
        ) : null}
      </Page>
    );
  }

  return (
    <Page>
      <SectionTitle className="mb-stack">{L("Dove trovi il file", "Where to find the file")}</SectionTitle>
      <Group className="mb-group">
        <Row title="Hevy" detail={L("Settings → Export & Import Data → Export", "Settings → Export & Import Data → Export")} />
        <Row title="Strong" detail={L("Settings → Export Strong Data", "Settings → Export Strong Data")} />
        <Row title="FitNotes" detail={L("Settings → Spreadsheet Export", "Settings → Spreadsheet Export")} />
        <Row title={L("Altre app", "Other apps")} detail={L("Fitbod, Lyfta, Liftosaur, StrongLifts, o un CSV con data, esercizio, peso e ripetizioni", "Fitbod, Lyfta, Liftosaur, StrongLifts, or a CSV with date, exercise, weight and reps")} last />
      </Group>
      <View className="gap-item px-margin">
        {bad ? <Text className="text-destructive">{L("In questo file non ci sono allenamenti leggibili. Serve il file CSV esportato dall'altra app.", "No readable workouts in this file. It must be the CSV file exported by the other app.")}</Text> : null}
        <BigButton label={L("Scegli il file", "Pick the file")} disabled={!filesAvailable.pick} onPress={pick} />
        {!filesAvailable.pick ? <Text variant="caption">{L("La scelta dei file non è disponibile in questa versione dell'app.", "Picking files isn't available in this version of the app.")}</Text> : null}
        <Text variant="caption">{L("Quello che c'è già nell'app resta.", "What is already in the app stays.")}</Text>
      </View>
    </Page>
  );
}
