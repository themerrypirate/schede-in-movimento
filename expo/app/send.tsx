import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { BigButton, Page, Panel } from "@/components/app/ui";
import { SegmentedControl, Toggle } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { MEASURE_NAMES, pick, useL, useLang } from "@/lib/i18n";
import { measuresToSend, reportChoices, type ReportScope, sendReport } from "@/lib/share/actions";
import { some } from "@/lib/stats";
import { updateSettings, useStore } from "@/lib/store";

/** What goes to the trainer: seen and chosen before the link is made. */
export default function SendScreen() {
  const L = useL();
  const lang = useLang();
  const toast = useToast();
  useStore((s) => s.sessions);
  useStore((s) => s.measures);
  const wanted = useStore((s) => s.settings).sendMeasures ?? false;
  // Weight and measurements are the person's own business: they go only while this switch is on.
  const kinds = measuresToSend();
  const measures = wanted && kinds.length > 0;
  const choices = reportChoices();
  const again = choices.all !== undefined;
  // With nothing new, what was sent before: the link may have got lost.
  const [picked, setPicked] = useState<ReportScope | null>(null);
  const scope: ReportScope = picked && choices[picked] ? picked : !again || choices.new.own > 0 || measures ? "new" : choices.last?.own ? "last" : "all";
  const [imported, setImported] = useState(false);
  const counts = choices[scope] ?? choices.new;
  const n = counts.own + (imported ? counts.imported : 0);

  const send = async () => {
    const r = await sendReport(L, scope, imported, measures);
    if (r.outcome === "unavailable") toast.show({ message: L("Invio di file non disponibile in questa versione", "File sharing isn't available in this version") });
    else if (r.outcome !== "cancelled" && r.outcome !== "nothing") {
      router.back();
      toast.show({
        message: r.outcome === "copied" ? L("Link copiato: incollalo nella chat", "Link copied: paste it in the chat") : r.outcome === "saved" ? L("File scaricato: mandalo al trainer in chat", "File downloaded: send it to your trainer in the chat") : r.count === 0 ? L("Peso e misure inviati", "Weight and measurements sent") : L(some(r.count, "allenamento inviato", "allenamenti inviati"), some(r.count, "workout sent", "workouts sent")),
        ...(r.undo ? { action: { label: L("Annulla", "Undo"), onPress: r.undo } } : {}),
      });
    }
  };

  return (
    <Page>
      <View className="gap-item">
        {again ? (
          <View className="gap-inline px-margin">
            <SegmentedControl<ReportScope>
              options={[{ label: L("Nuovi", "New"), value: "new" }, ...(choices.last ? [{ label: L("Ultimo invio", "Last send"), value: "last" as const }] : []), { label: L("Tutti", "All"), value: "all" }]}
              value={scope}
              onChange={setPicked}
            />
            <Text variant="caption">
              {scope === "new"
                ? L("Quelli fatti dopo l'ultimo invio.", "Those done since the last send.")
                : L("Se il link si è perso, mandalo di nuovo: il trainer non avrà doppioni.", "If the link got lost, send it again: your trainer gets no duplicates.")}
            </Text>
          </View>
        ) : null}
        <Panel className="gap-item">
          <Text>
            {counts.own > 0
              ? L(some(counts.own, "allenamento fatto in Forge", "allenamenti fatti in Forge"), some(counts.own, "workout done in Forge", "workouts done in Forge"))
              : L("Nessun allenamento fatto in Forge da inviare.", "No workouts done in Forge to send.")}
          </Text>
          {counts.imported > 0 ? (
            <Toggle
              label={L("Includi anche quelli importati", "Include imported ones too")}
              detail={L(`${counts.imported} da altre app`, `${counts.imported} from other apps`)}
              value={imported}
              onChange={setImported}
            />
          ) : null}
        </Panel>
        {kinds.length > 0 ? (
          <Panel>
            <Toggle
              label={kinds.length > 1 || kinds[0] !== "weight" ? L("Includi peso e misure", "Include weight and measurements") : L("Includi il peso", "Include weight")}
              detail={kinds.length > 1 ? kinds.map((k, i) => (i ? pick(MEASURE_NAMES[k], lang).toLowerCase() : pick(MEASURE_NAMES[k], lang))).join(", ") : L("Il trainer vede come cambia", "Your trainer sees how it changes")}
              value={measures}
              onChange={(sendMeasures) => updateSettings({ sendMeasures })}
            />
          </Panel>
        ) : null}
        <View className="px-margin">
          <BigButton label={n > 0 ? L(`Invia ${some(n, "allenamento", "allenamenti")}`, `Send ${some(n, "workout", "workouts")}`) : measures ? kinds.length > 1 ? L("Invia peso e misure", "Send weight and measurements") : L("Invia il peso", "Send weight") : L("Niente da inviare", "Nothing to send")} disabled={n === 0 && !measures} onPress={send} />
        </View>
      </View>
    </Page>
  );
}
