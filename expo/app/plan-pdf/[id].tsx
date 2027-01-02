import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { BigButton, Page, Panel, SectionTitle } from "@/components/app/ui";
import { EmptyState, Toggle } from "@/components/native";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { useL, useLang } from "@/lib/i18n";
import { makePlanPdf, pdfName } from "@/lib/pdf/plan-pdf";
import { canSharePdf, saveFile, shareFile } from "@/lib/share/send";
import { useStore } from "@/lib/store";

const PDF = "application/pdf";

/** A plan as a PDF to print or send: who it is for, what it holds, and out it goes. */
export default function PlanPdfScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const L = useL();
  const lang = useLang();
  const toast = useToast();
  const plan = useStore((s) => s.plans.find((p) => p.id === id));
  const owner = useStore((s) => (plan?.clientId ? s.clients.find((x) => x.id === plan.clientId)?.name : undefined));
  // With the PT section off there is no field for the name, and an old one must not come out on paper.
  const own = useStore((s) => (s.settings.ptOn ? s.settings.name : ""));
  const [client, setClient] = useState(owner ?? "");
  const [trainer, setTrainer] = useState((plan?.from ? plan.from.name : own).trim());
  const [pictures, setPictures] = useState(true);
  const [log, setLog] = useState(true);
  const [file, setFile] = useState<Uint8Array | "failed" | null>(null);

  // Made as soon as something changes, so it is ready at the tap: Safari shares a file only right after one.
  useEffect(() => {
    if (!plan) return;
    let over = false;
    setFile(null);
    const t = setTimeout(() => {
      makePlanPdf(plan, { client, trainer, pictures, log }).then((f) => { if (!over) setFile(f); }, () => { if (!over) setFile("failed"); });
    }, 400);
    return () => { over = true; clearTimeout(t); };
  }, [plan, client, trainer, pictures, log, lang]);

  if (!plan) {
    return (
      <View className="flex-1">
        <EmptyState title={L("Scheda non trovata", "Plan not found")} action={{ label: L("Tutte le schede", "All plans"), onPress: () => router.replace("/routine") }} />
      </View>
    );
  }

  const ready = file instanceof Uint8Array;
  const out = async (send: typeof shareFile) => {
    if (!ready) return;
    const r = await send(pdfName(plan, client), file, PDF);
    if (r === "saved") toast.show({ message: L("PDF salvato", "PDF saved") });
    else if (r === "unavailable") toast.show({ message: L("Non sono riuscito a salvare il PDF", "The PDF could not be saved") });
  };
  const wait = file === "failed" ? L("PDF non riuscito", "PDF failed") : L("Preparo il PDF…", "Making the PDF…");

  return (
    <Page
      footer={
        canSharePdf() ? (
          <View className="flex-row gap-item">
            <View className="flex-1"><BigButton tone="quiet" label={L("Salva", "Save")} onPress={() => out(saveFile)} disabled={!ready} /></View>
            <View className="flex-1"><BigButton label={ready ? L("Condividi", "Share") : file === "failed" ? L("Non riuscito", "Failed") : L("Preparo…", "Wait…")} onPress={() => out(shareFile)} disabled={!ready} /></View>
          </View>
        ) : (
          <BigButton label={ready ? L("Scarica il PDF", "Download the PDF") : wait} onPress={() => out(saveFile)} disabled={!ready} />
        )
      }
    >
      <SectionTitle className="mb-stack">{L("In copertina", "On the cover")}</SectionTitle>
      <Panel className="mb-group">
        <Text variant="caption" className="mb-inline">{L("Per", "For")}</Text>
        <Input value={client} onChangeText={setClient} maxLength={60} accessibilityLabel={L("Per chi è la scheda", "Who the plan is for")} placeholder={L("Facoltativo", "Optional")} autoCapitalize="words" />
        <Text variant="caption" className="mb-inline mt-item">{L("Preparata da", "Prepared by")}</Text>
        <Input value={trainer} onChangeText={setTrainer} maxLength={60} accessibilityLabel={L("Chi l'ha preparata", "Who prepared it")} placeholder={L("Facoltativo", "Optional")} autoCapitalize="words" />
      </Panel>
      <SectionTitle className="mb-stack">{L("Nel PDF", "In the PDF")}</SectionTitle>
      <Panel className="gap-item">
        <Toggle label={L("Immagini degli esercizi", "Exercise pictures")} value={pictures} onChange={setPictures} />
        <Toggle label={L("Registro dei carichi", "Weight log")} detail={L("Pagine da compilare a penna", "Pages to fill in by pen")} value={log} onChange={setLog} />
      </Panel>
    </Page>
  );
}
