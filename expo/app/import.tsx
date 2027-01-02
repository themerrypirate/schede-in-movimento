import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { Text as RNText, View } from "react-native";

import { BigButton, Group, Page, Row } from "@/components/app/ui";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { APP_SCHEME } from "@/lib/config";
import { fmtDate, useL, useLang } from "@/lib/i18n";
import { useOnLeave } from "@/lib/leave";
import { mergeMeasures } from "@/lib/measures";
import { buildLink, decodePayload, extractCode, type Payload } from "@/lib/share/codec";
import { currentSiteBase, isAndroidBrowser, isIphoneBrowser, openInApp } from "@/lib/share/incoming";
import { changedHere, importPlan, likelyClient, linkedClient, mergeReport, ownCopy, planImportStatus, reportStatus } from "@/lib/share/merge";
import { trainingText } from "@/lib/rest";
import { dropPending, readPending } from "@/lib/share/pending";
import { canPaste, copyText, filesAvailable, pasteText, pickTextFile } from "@/lib/share/send";
import { some } from "@/lib/stats";
import { commit, getState, restorePlan, useStore, withoutSample } from "@/lib/store";
import { symbolProps } from "@/lib/symbols";
import { display, useThemeColors } from "@/lib/theme";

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
  const c = useThemeColors();
  // Whose workouts they are, as the trainer says: a client's id, or null for a new one.
  const [chosen, setChosen] = useState<{ code: string | null; id: string | null } | null>(null);
  const [changing, setChanging] = useState(false);
  const [newName, setNewName] = useState<string | null>(null);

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
        onPress={async () => setCopied(await copyText(buildLink(currentSiteBase(), code ?? "")))}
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
    return (
      <Page>
        <View className="gap-item px-margin">
          <Text variant="caption">{payload.tr.n ? L(`Scheda da ${payload.tr.n}`, `Plan from ${payload.tr.n}`) : L("Scheda condivisa", "Shared plan")}</Text>
          <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 40, lineHeight: 46 }}>{payload.p.n.trim() || L("Scheda senza nome", "Untitled plan")}</RNText>
          <Text>{L(`${some(payload.p.d.length, "giorno", "giorni")} · ${some(n, "esercizio", "esercizi")}`, `${some(payload.p.d.length, "day", "days")} · ${some(n, "exercise", "exercises")}`)}</Text>
          {payload.p.no ? <Text variant="caption">{payload.p.no}</Text> : null}
          {trainingText(payload.p.w, L) ? <Text variant="caption">{trainingText(payload.p.w, L)}</Text> : null}
          <Text variant="caption">
            {status === "new"
              ? L("Verrà aggiunta alle tue schede.", "It will be added to your plans.")
              : status === "update"
                ? `${L("Hai già questa scheda: verrà sostituita con la versione aggiornata, senza duplicarla. I tuoi allenamenti restano.", "You already have this plan: it will be replaced by the updated version, not duplicated. Your workouts stay.")}${changedHere({ plans }, payload) ? ` ${L("Le modifiche che hai fatto tu alla scheda si perdono.", "The changes you made to the plan yourself will be lost.")}` : ""}`
                : status === "same"
                  ? L("Hai già questa versione della scheda.", "You already have this version of the plan.")
                  : L("Attenzione: qui hai una versione più recente di questa scheda, o modificata da te. Se salvi, torna quella del link.", "Careful: the plan you have here is newer, or you changed it. Saving goes back to the one in the link.")}
          </Text>
          {openApp}
          {toApp}
          <BigButton
            tone={aside ? "quiet" : "primary"}
            label={aside ? L("Salva qui nel browser", "Save here in the browser") : payload.p.r ? L("Salva tra le mie routine", "Save to my routines") : L("Salva tra le mie schede", "Save to my plans")}
            onPress={async () => {
              const before = ownCopy(getState(), payload.p.sid);
              // With a trainer's plan the examples have done their job: left there, Home would go on proposing theirs.
              const first = status === "new" && payload.tr.id !== getState().settings.userId;
              if (status !== "same" && !(await commit((s) => importPlan(first ? withoutSample(s) : s, payload)))) return full();
              toast.show({
                message:
                  status === "same"
                    ? L("L'avevi già: nessun doppione", "You already had it: no duplicate")
                    : status !== "new"
                      ? L("Scheda aggiornata", "Plan updated")
                      : payload.p.r ? L("Salvata tra le tue routine", "Saved to your routines") : L("Salvata tra le tue schede", "Saved to your plans"),
                // The copy it took the place of, with the changes made to it.
                ...(before && status !== "same" ? { action: { label: L("Annulla", "Undo"), onPress: () => restorePlan(before) } } : {}),
              });
              // To the list, where it is now: inside the plan, its own "Save" looked like one more step to do.
              router.dismissTo({ pathname: "/routine", params: { part: payload.p.r ? "routines" : "plans", at: String(Date.now()) } });
            }}
          />
          <BigButton tone="quiet" label={L("Non ora", "Not now")} onPress={close} />
        </View>
      </Page>
    );
  }

  const linked = linkedClient({ clients }, payload);
  const likely = linked ?? likelyClient({ clients, plans }, payload);
  // The first time someone sends, the trainer says who it is: a wrong guess would mix two people's workouts.
  const ask = !linked || changing;
  const pick = chosen?.code === code ? chosen.id : likely ? likely.id : clients.length === 0 ? null : undefined;
  const known = clients.find((x) => x.id === pick);
  const sender = payload.c.n.trim();
  const fresh = payload.s.filter((s) => reportStatus(known, s) === "new").length;
  const corrected = payload.s.filter((s) => reportStatus(known, s) === "update").length;
  // Weight and measurements, when the client chose to send them; they can also come with no workouts.
  const body = payload.m !== undefined;
  const bodyNew = mergeMeasures(known, payload.m, payload.at) !== null;
  const alone = body && payload.s.length === 0;
  const tick = <SymbolView {...symbolProps("checkmark")} size={22} tintColor={c.primary} accessibilityLabel={L("Scelto", "Chosen")} />;
  const range = payload.s.length ? [Math.min(...payload.s.map((s) => s.st)), Math.max(...payload.s.map((s) => s.st))] : null;
  return (
    <Page>
      <View className="gap-item px-margin">
        <Text variant="caption">{ask && !sender ? L("Dal link", "From the link") : alone ? L("Peso e misure da", "Weight and measurements from") : L("Allenamenti da", "Workouts from")}</Text>
        <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 40, lineHeight: 46 }}>{ask ? sender || (alone ? L("Peso e misure", "Weight and measurements") : L("Allenamenti ricevuti", "Workouts received")) : known?.name || L("Cliente senza nome", "Unnamed client")}</RNText>
        <Text>
          {alone
            ? L(some(payload.m?.length ?? 0, "giorno di misure", "giorni di misure"), some(payload.m?.length ?? 0, "day of measurements", "days of measurements"))
            : L(some(payload.s.length, "allenamento", "allenamenti"), some(payload.s.length, "workout", "workouts"))}
          {body && !alone ? L(", peso e misure", ", weight and measurements") : ""}
          {range ? ` · ${[...new Set(range.map((t) => fmtDate(t, lang)))].join(" – ")}` : ""}
        </Text>
        {ask ? (
          <View className="gap-stack">
            <Text className="font-semibold">{L("Di chi sono?", "Whose are they?")}</Text>
            <Text variant="caption">{L("Lo chiedo solo la prima volta: poi gli invii di questa persona vanno lì da soli.", "Asked only the first time: later sends from this person go there on their own.")}</Text>
            {clients.length > 0 ? <View className="-mx-margin"><Group>
              {[...(likely ? [likely] : []), ...clients.filter((x) => x.id !== likely?.id)].map((x) => (
                <Row key={x.id} title={x.name || L("Cliente senza nome", "Unnamed client")} detail={L(some(x.sessions.length, "allenamento", "allenamenti"), some(x.sessions.length, "workout", "workouts"))} right={pick === x.id ? tick : null} onPress={() => setChosen({ code, id: x.id })} />
              ))}
              <Row title={L("Nuovo cliente", "New client")} right={pick === null ? tick : null} onPress={() => setChosen({ code, id: null })} last />
            </Group></View> : null}
            {pick === null ? <Input accessibilityLabel={L("Nome del cliente", "Client name")} placeholder={L("Nome del cliente", "Client name")} value={newName ?? sender} onChangeText={setNewName} /> : null}
          </View>
        ) : null}
        {pick === undefined ? null : (
          <Text variant="caption">
            {alone && known
              ? bodyNew
                ? L("Aggiornano l'andamento di questo cliente.", "They update this client's trend.")
                : L("Li hai già: non cambia nulla.", "You already have them: nothing changes.")
              : fresh === payload.s.length
              ? known
                ? L("Verranno aggiunti allo storico di questo cliente.", "They will be added to this client's history.")
                : L("Nuovo cliente: verrà aggiunto all'elenco.", "New client: they will be added to your list.")
              : corrected > 0
                ? L(`${some(fresh, "nuovo", "nuovi")}, ${some(corrected, "corretto", "corretti")} (${corrected === 1 ? "sostituisce il precedente" : "sostituiscono i precedenti"}).`, `${fresh} new, ${corrected} corrected (they replace the earlier ones).`)
              : fresh === 0
                ? L("Li hai già tutti: non verrà aggiunto nessun doppione.", "You already have all of them: no duplicate will be added.")
                : L(`${some(fresh, "nuovo", "nuovi")}, ${some(payload.s.length - fresh, "già presente (non viene duplicato)", "già presenti (non vengono duplicati)")}.`, `${fresh} new, ${payload.s.length - fresh} already there (not duplicated).`)}
          </Text>
        )}
        {linked && pick !== undefined && pick !== linked.id && linked.sessions.some((x) => payload.s.some((y) => y.id === x.id)) ? (
          <Text variant="caption">{linked.name ? L(`Verranno tolti da ${linked.name}.`, `They will be taken off ${linked.name}.`) : L("Verranno tolti dal cliente di prima.", "They will be taken off the client they were under.")}</Text>
        ) : null}
        {openApp}
        {toApp}
        <BigButton
          tone={aside ? "quiet" : "primary"}
          disabled={pick === undefined}
          label={fresh + corrected === 0 && !bodyNew && !ask ? L("Apri il cliente", "Open the client") : aside ? L("Aggiungi qui nel browser", "Add here in the browser") : pick === undefined ? L("Scegli di chi sono", "Choose whose they are") : known?.name ? L(`Aggiungi a ${known.name}`, `Add to ${known.name}`) : known ? L("Aggiungi al cliente", "Add to client") : L("Aggiungi come nuovo cliente", "Add as a new client")}
          onPress={async () => {
            const r = mergeReport(getState(), payload, pick, newName ?? sender);
            if (!(await commit(() => ({ ...r.state, settings: { ...r.state.settings, ptOn: true } })))) return full();
            if (r.added > 0) toast.show({ message: L(some(r.added, "allenamento aggiunto", "allenamenti aggiunti"), some(r.added, "workout added", "workouts added")) });
            else if (r.updated > 0) toast.show({ message: L(some(r.updated, "allenamento corretto", "allenamenti corretti"), some(r.updated, "workout corrected", "workouts corrected")) });
            else if (r.measured) toast.show({ message: L("Peso e misure aggiornati", "Weight and measurements updated") });
            router.replace(`/clients/${r.clientId}`);
          }}
        />
        {linked && !ask ? <BigButton tone="quiet" label={L("Non è questo cliente", "Not this client")} onPress={() => setChanging(true)} /> : null}
        <BigButton tone="quiet" label={L("Non ora", "Not now")} onPress={close} />
      </View>
    </Page>
  );
}
