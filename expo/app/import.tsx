import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Text as RNText, View } from "react-native";

import { BigButton, Page } from "@/components/app/ui";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { APP_SCHEME } from "@/lib/config";
import { fmtDate, useL, useLang } from "@/lib/i18n";
import { useOnLeave } from "@/lib/leave";
import { buildLink, decodePayload, extractCode, type Payload } from "@/lib/share/codec";
import { currentSiteBase, isAndroidBrowser, isIphoneBrowser, openInApp } from "@/lib/share/incoming";
import { clientFor, heldPlan, importPlan, mergeReport, planImportStatus, reportStatus } from "@/lib/share/merge";
import { dropPending, readPending } from "@/lib/share/pending";
import { canPaste, copyText, filesAvailable, pasteText, pickTextFile } from "@/lib/share/send";
import { some } from "@/lib/stats";
import { commit, getState, useStore } from "@/lib/store";
import { display } from "@/lib/theme";

/** Opened by a shared link, or by hand to paste a link or pick a file. Nothing changes until the person confirms. */
export default function ImportScreen() {
  const L = useL();
  const lang = useLang();
  const toast = useToast();
  const params = useLocalSearchParams<{ d?: string }>();
  const [code, setCode] = useState<string | null>(() => params.d ?? readPending());
  const [opened] = useState(code);
  useOnLeave(() => dropPending(opened));
  // On the phone a second link can reach this screen while it is still open: it shows the new one.
  const [from, setFrom] = useState(params.d);
  if (params.d !== from) {
    setFrom(params.d);
    if (params.d) setCode(params.d);
  }
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);
  const plans = useStore((s) => s.plans);
  const clients = useStore((s) => s.clients);
  // Own data in here means this browser is where the person trains.
  const usedHere = useStore((s) => s.plans.some((p) => !p.sample) || s.sessions.some((x) => !x.sample) || s.clients.length > 0);
  const [copied, setCopied] = useState<boolean | null>(null);

  const payload = useMemo<Payload | null>(() => {
    if (!code) return null;
    try {
      return decodePayload(code);
    } catch {
      return null;
    }
  }, [code]);

  const read = (input: string) => {
    setCopied(null);
    const found = extractCode(input);
    let ok = false;
    if (found) {
      try {
        decodePayload(found);
        ok = true;
      } catch {
        ok = false;
      }
    }
    setFailed(!ok);
    if (ok) setCode(found);
  };

  const full = () => toast.show({ message: L("Non c'è abbastanza spazio: non è cambiato nulla", "Not enough room: nothing was changed") });
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

  if (!payload) {
    return (
      <Page>
        <View className="gap-item px-margin">
          <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 34, lineHeight: 40 }}>
            {L("Importa da link o file", "Import from a link or file")}
          </RNText>
          <Text variant="caption">
            {L("Incolla qui il link che hai ricevuto (una scheda dal trainer, o gli allenamenti di un cliente). Se ti è arrivato un file, sceglilo.", "Paste the link you received (a plan from your trainer, or a client's workouts). If you got a file, pick it.")}
          </Text>
          {(code || failed) ? <Text className="text-destructive">{L("Questo link non contiene dati validi. Controlla di averlo copiato tutto.", "This link holds no valid data. Check you copied all of it.")}</Text> : null}
          {canPaste ? (
            <BigButton
              label={L("Incolla", "Paste")}
              onPress={async () => {
                const t = await pasteText();
                if (!t) return;
                setText(t);
                read(t);
              }}
            />
          ) : null}
          <Input value={text} onChangeText={setText} placeholder="https://…#d=…" autoCapitalize="none" autoCorrect={false} multiline style={{ maxHeight: 120 }} />
          <BigButton tone={canPaste ? "quiet" : "primary"} label={L("Leggi il link", "Read the link")} disabled={!text.trim()} onPress={() => read(text)} />
          <BigButton
            tone="quiet"
            label={L("Scegli un file", "Pick a file")}
            disabled={!filesAvailable.pick}
            onPress={async () => {
              const content = await pickTextFile();
              if (content) read(content);
            }}
          />
          {!filesAvailable.pick ? <Text variant="caption">{L("La scelta dei file non è disponibile in questa versione dell'app.", "Picking files isn't available in this version of the app.")}</Text> : null}
        </View>
      </Page>
    );
  }

  const appLink = `${APP_SCHEME}://import?d=${code}`;
  // In an Android browser the installed app is the place for it; importing here stays possible.
  const android = isAndroidBrowser();
  const openApp = android ? <BigButton label={L("Apri nell'app Android", "Open in the Android app")} onPress={() => openInApp(appLink)} /> : null;
  // On iPhone a link always opens in the browser, whose data is not that of the app on the home screen: the link is copied over.
  const iphone = isIphoneBrowser();
  const aside = android || (iphone && !usedHere);
  const toApp = iphone ? (
    <>
      <BigButton
        tone={aside ? "primary" : "quiet"}
        label={L("Copia per l'app", "Copy for the app")}
        onPress={async () => setCopied(await copyText(buildLink(currentSiteBase() ?? "", code ?? "")))}
      />
      {copied == null ? null : (
        <Text variant="caption" accessibilityLiveRegion="polite">
          {!copied
            ? L("Copia non riuscita: copia il link dalla chat.", "Couldn't copy: copy the link from the chat.")
            : L("Copiato. Nell'app: Training, freccia in alto, Incolla.", "Copied. In the app: Training, arrow at the top, Paste.")}
        </Text>
      )}
    </>
  ) : null;

  if (payload.t === "p") {
    const status = planImportStatus({ plans }, payload);
    const n = payload.p.d.reduce((a, d) => a + d.i.length, 0);
    // A trainer who opens a client's link where the plan was written holds only the client's copy, which cannot be trained: they can save their own.
    const held = heldPlan({ plans }, payload);
    const ofClient = held?.clientId ? held : null;
    const clientName = ofClient ? clients.find((c) => c.id === ofClient.clientId)?.name : undefined;
    const bring = async (own: boolean) => {
      const keep = status === "same" && !own;
      if (!keep && !(await commit((s) => importPlan(s, payload, own)))) return full();
      const plan = heldPlan(getState(), payload);
      if (!keep) toast.show({ message: status === "new" || own ? L("Scheda importata", "Plan imported") : L("Scheda aggiornata", "Plan updated") });
      router.replace(plan ? `/plan/${plan.id}` : "/routine");
    };
    return (
      <Page>
        <View className="gap-item px-margin">
          <Text variant="caption">{payload.tr.n ? L(`Scheda da ${payload.tr.n}`, `Plan from ${payload.tr.n}`) : L("Scheda condivisa", "Shared plan")}</Text>
          <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 40, lineHeight: 46 }}>{payload.p.n}</RNText>
          <Text>{L(`${some(payload.p.d.length, "giorno", "giorni")} · ${some(n, "esercizio", "esercizi")}`, `${some(payload.p.d.length, "day", "days")} · ${some(n, "exercise", "exercises")}`)}</Text>
          {payload.p.no ? <Text variant="caption">{payload.p.no}</Text> : null}
          <Text variant="caption">
            {status === "new"
              ? L("Verrà aggiunta alle tue schede.", "It will be added to your plans.")
              : ofClient
                ? L(`È già tra le schede di ${clientName || "un cliente"}. Per allenarti tu, salvala anche tra le tue.`, `It is already among ${clientName || "a client"}'s plans. To train with it yourself, save it to yours too.`)
              : status === "update"
                ? L("Hai già questa scheda: verrà sostituita con la versione aggiornata, senza duplicarla. I tuoi allenamenti restano.", "You already have this plan: it will be replaced by the updated version, not duplicated. Your workouts stay.")
                : status === "same"
                  ? L("Hai già questa versione della scheda.", "You already have this version of the plan.")
                  : L("Attenzione: sul telefono hai una versione più recente di questa scheda.", "Careful: this phone has a newer version of this plan.")}
          </Text>
          {openApp}
          {toApp}
          {ofClient ? <BigButton tone={aside ? "quiet" : "primary"} label={L("Salva tra le mie schede", "Save to my plans")} onPress={() => bring(true)} /> : null}
          <BigButton
            tone={aside || ofClient ? "quiet" : "primary"}
            label={status === "new" ? L(aside ? "Importa qui nel browser" : "Importa scheda", aside ? "Import here in the browser" : "Import plan") : status === "same" ? (ofClient ? L("Apri la scheda del cliente", "Open the client's plan") : L("Apri la scheda", "Open the plan")) : status === "older" ? (ofClient ? L("Sostituisci quella del cliente", "Replace the client's") : L("Sostituisci comunque", "Replace anyway")) : ofClient ? L("Aggiorna quella del cliente", "Update the client's") : L("Aggiorna scheda", "Update plan")}
            onPress={() => bring(false)}
          />
          <BigButton tone="quiet" label={L("Non ora", "Not now")} onPress={close} />
        </View>
      </Page>
    );
  }

  const known = clientFor({ clients, plans }, payload);
  const fresh = payload.s.filter((s) => reportStatus(known, s) === "new").length;
  const corrected = payload.s.filter((s) => reportStatus(known, s) === "update").length;
  const range = payload.s.length ? [Math.min(...payload.s.map((s) => s.st)), Math.max(...payload.s.map((s) => s.st))] : null;
  return (
    <Page>
      <View className="gap-item px-margin">
        <Text variant="caption">{L("Allenamenti da", "Workouts from")}</Text>
        <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 40, lineHeight: 46 }}>{known?.name || payload.c.n || L("Cliente senza nome", "Unnamed client")}</RNText>
        <Text>
          {L(some(payload.s.length, "allenamento", "allenamenti"), some(payload.s.length, "workout", "workouts"))}
          {range ? ` · ${fmtDate(range[0], lang)} – ${fmtDate(range[1], lang)}` : ""}
        </Text>
        <Text variant="caption">
          {fresh === payload.s.length
            ? known
              ? L("Verranno aggiunti allo storico di questo cliente.", "They will be added to this client's history.")
              : L("Nuovo cliente: verrà aggiunto all'elenco.", "New client: they will be added to your list.")
            : corrected > 0
              ? L(`${fresh} nuovi, ${corrected} corretti (sostituiscono i precedenti).`, `${fresh} new, ${corrected} corrected (they replace the earlier ones).`)
            : fresh === 0
              ? L("Li hai già tutti: non verrà aggiunto nessun doppione.", "You already have all of them: no duplicate will be added.")
              : L(`${fresh} nuovi, ${payload.s.length - fresh} già presenti (non vengono duplicati).`, `${fresh} new, ${payload.s.length - fresh} already there (not duplicated).`)}
        </Text>
        {openApp}
        {toApp}
        <BigButton
          tone={aside ? "quiet" : "primary"}
          label={fresh + corrected === 0 ? L("Apri il cliente", "Open the client") : L(aside ? "Aggiungi qui nel browser" : "Aggiungi al cliente", aside ? "Add here in the browser" : "Add to client")}
          onPress={async () => {
            const r = mergeReport(getState(), payload);
            if (!(await commit(() => ({ ...r.state, settings: { ...r.state.settings, ptOn: true } })))) return full();
            if (r.added > 0) toast.show({ message: L(some(r.added, "allenamento aggiunto", "allenamenti aggiunti"), some(r.added, "workout added", "workouts added")) });
            else if (r.updated > 0) toast.show({ message: L(some(r.updated, "allenamento corretto", "allenamenti corretti"), some(r.updated, "workout corrected", "workouts corrected")) });
            router.replace(`/clients/${r.clientId}`);
          }}
        />
        <BigButton tone="quiet" label={L("Non ora", "Not now")} onPress={close} />
      </View>
    </Page>
  );
}
