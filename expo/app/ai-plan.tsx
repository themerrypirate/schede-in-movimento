import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Text as RNText, View } from "react-native";

import { BigButton, Chip, Group, Page, Panel, Row, SectionTitle } from "@/components/app/ui";
import { SegmentedControl, Toggle } from "@/components/native";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { aiRequest, type Draft, type DraftItem, draftPlan, hasLoads, readAnswer, searchFor, type Wish } from "@/lib/ai-plan";
import { askExercise } from "@/lib/ask-exercise";
import { useExercises } from "@/lib/hooks";
import { useL, useLang } from "@/lib/i18n";
import { canPaste, copyText, pasteText, shareText } from "@/lib/share/send";
import { repsText } from "@/lib/reps";
import { fmtNum, some } from "@/lib/stats";
import { commit, getState, removePlan, useStore, withoutSample } from "@/lib/store";
import { symbolProps } from "@/lib/symbols";
import { display, useThemeColors } from "@/lib/theme";

/** A plan written by any AI: the request goes out, the answer comes back pasted. Nothing is saved until the person has seen it. */
export default function AiPlanScreen() {
  const L = useL();
  const c = useThemeColors();
  const lang = useLang();
  const toast = useToast();
  const ex = useExercises();
  const loads = useStore((s) => hasLoads(s.sessions));
  const [wish, setWish] = useState<Wish>({ days: 3, goal: "muscle", gear: "gym", more: "", loads: false });
  const set = (patch: Partial<Wish>) => setWish((w) => ({ ...w, ...patch }));
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<"none" | "cut" | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    const text = aiRequest(wish, getState(), lang);
    // In the browser it is copied; the phone's own sheet offers both "Copy" and the AI apps.
    const done = canPaste ? await copyText(text) : false;
    const r = done ? "copied" : await shareText(text);
    if (r === "copied") toast.show({ message: L("Copiata: incollala nella tua IA", "Copied: paste it in your AI") });
    else if (r === "unavailable") toast.show({ message: L("Copia non riuscita", "Couldn't copy") });
  };
  const read = (text: string) => {
    const r = readAnswer(text, getState().customExercises);
    setError("error" in r ? r.error : null);
    if ("draft" in r) setDraft(r.draft);
  };

  if (draft) {
    const items = draft.days.flatMap((d) => d.items);
    const unknown = items.filter((i) => !i.exId).length;
    const change = (item: DraftItem) =>
      askExercise(item.exId ? "" : searchFor(item.said, ex.all, lang), (exId) =>
        setDraft((d) => d && { ...d, days: d.days.map((x) => ({ ...x, items: x.items.map((i) => (i === item ? { ...i, exId } : i)) })) }),
      );
    const save = async () => {
      setBusy(true);
      try {
        // The same as with a trainer's plan: Home offers it, and the examples have done their job.
        const plan = draftPlan(draft, L("Scheda con l'IA", "AI plan"));
        if (!(await commit((s) => { const own = withoutSample(s); return { ...own, plans: [plan, ...own.plans] }; }))) return toast.show({ message: L("Non c'è abbastanza spazio: non è cambiato nulla", "Not enough room: nothing was changed") });
        toast.show({ message: L("Salvata tra le tue schede", "Saved to your plans"), action: { label: L("Annulla", "Undo"), onPress: () => removePlan(plan.id) } });
        router.dismissTo({ pathname: "/routine", params: { part: "plans", at: String(Date.now()) } });
      } finally {
        setBusy(false);
      }
    };
    const numbers = (i: DraftItem) =>
      [`${i.sets} × ${repsText(i.reps)}${i.side ? L(" per lato", " per side") : ""}`, i.weight ? `${fmtNum(i.weight)} kg` : "", i.rest ? L(`rec. ${i.rest} s`, `rest ${i.rest} s`) : ""].filter(Boolean).join(" · ");
    return (
      // Its own key: on the same scroll view it would open halfway down, where the form was left.
      <Page
        key="draft"
        footer={
          <View className="gap-stack">
            <BigButton label={L("Salva tra le mie schede", "Save to my plans")} disabled={busy || unknown === items.length} onPress={save} />
            <BigButton tone="quiet" label={L("Indietro", "Back")} onPress={() => setDraft(null)} />
          </View>
        }
      >
        <View className="mb-group gap-inline px-margin">
          <RNText className="text-foreground" style={{ fontFamily: display.bold, fontSize: 34, lineHeight: 40 }}>{draft.name || L("Scheda con l'IA", "AI plan")}</RNText>
          <Text variant="caption">{L("Tocca un esercizio per cambiarlo.", "Tap an exercise to change it.")}</Text>
          {unknown ? (
            <Text className="text-destructive">
              {L(`${some(unknown, "esercizio non riconosciuto", "esercizi non riconosciuti")}: se non lo scegli, resta fuori.`, `${some(unknown, "exercise", "exercises")} not recognised: left out unless you pick one.`)}
            </Text>
          ) : null}
        </View>
        {draft.days.map((d, n) => (
          <View key={n} className="mb-group">
            <SectionTitle className="mb-stack">{d.name}</SectionTitle>
            <Group>
              {d.items.map((i, at) => (
                <Row
                  key={at}
                  title={i.exId ? ex.name(i.exId) : i.said}
                  detail={numbers(i)}
                  right={i.exId ? null : <Text className="font-semibold text-destructive">{L("Scegli", "Pick")}</Text>}
                  onPress={() => change(i)}
                  chevron
                  last={at === d.items.length - 1}
                />
              ))}
            </Group>
          </View>
        ))}
      </Page>
    );
  }

  return (
    <Page key="form">
      <Panel className="mb-group flex-row items-center gap-item">
        <SymbolView {...symbolProps("info.circle")} size={26} tintColor={c.primary} />
        <View className="flex-1">
          <Text className="font-semibold">{L("Serve un'IA esterna", "An outside AI is needed")}</Text>
          <Text variant="caption">
            {canPaste
              ? L("Forge non integra alcuna IA. Copia la richiesta nel servizio che preferisci, poi incolla qui la risposta.", "Forge has no built-in AI. Copy the request into the service you prefer, then paste its answer here.")
              : L("Forge non integra alcuna IA. Invia la richiesta al servizio che preferisci, poi incolla qui la risposta.", "Forge has no built-in AI. Send the request to the service you prefer, then paste its answer here.")}
          </Text>
        </View>
      </Panel>
      <SectionTitle className="mb-stack">{L("1. Cosa vuoi", "1. What you want")}</SectionTitle>
      <Panel className="gap-item">
        <View className="gap-inline">
          <Text variant="caption">{L("Giorni a settimana", "Days a week")}</Text>
          <View className="flex-row justify-between">
            {[1, 2, 3, 4, 5, 6].map((n) => <Chip key={n} label={String(n)} selected={wish.days === n} onPress={() => set({ days: n })} />)}
          </View>
        </View>
        <View className="gap-inline">
          <Text variant="caption">{L("Obiettivo", "Goal")}</Text>
          <SegmentedControl options={[{ label: L("Massa", "Muscle"), value: "muscle" }, { label: L("Forza", "Strength"), value: "strength" }, { label: L("Forma", "Fitness"), value: "fitness" }]} value={wish.goal} onChange={(goal) => set({ goal })} />
        </View>
        <View className="gap-inline">
          <Text variant="caption">{L("Attrezzi", "Equipment")}</Text>
          <SegmentedControl options={[{ label: L("Palestra", "Gym"), value: "gym" }, { label: L("Manubri", "Dumbbells"), value: "dumbbells" }, { label: L("Nessuno", "None"), value: "body" }]} value={wish.gear} onChange={(gear) => set({ gear })} />
        </View>
        <Input value={wish.more} onChangeText={(more) => set({ more })} accessibilityLabel={L("Altro", "Anything else")} placeholder={L("Altro: tempo, esercizi preferiti", "Else: time, favourite exercises")} multiline />
        {loads ? <Toggle label={L("Aggiungi i miei carichi", "Add my loads")} detail={L("Gli ultimi pesi che hai usato", "The last weights you used")} value={wish.loads} onChange={(v) => set({ loads: v })} /> : null}
        <BigButton label={canPaste ? L("Copia la richiesta", "Copy the request") : L("Manda la richiesta", "Send the request")} onPress={send} />
      </Panel>

      <SectionTitle className="mb-stack mt-group">{L("2. La risposta", "2. The answer")}</SectionTitle>
      <Panel className="gap-item">
        {canPaste ? (
          <BigButton
            tone="quiet"
            label={L("Incolla la risposta", "Paste the answer")}
            onPress={async () => {
              const t = await pasteText();
              if (!t) return;
              setAnswer(t);
              read(t);
            }}
          />
        ) : null}
        <Input value={answer} onChangeText={(t) => { setAnswer(t); setError(null); }} accessibilityLabel={L("Risposta dell'IA", "The AI's answer")} placeholder={canPaste ? L("Oppure incollala qui", "Or paste it here") : L("Incolla qui la risposta", "Paste the answer here")} autoCapitalize="none" autoCorrect={false} multiline style={{ maxHeight: 120 }} />
        {error ? (
          <Text className="text-destructive" accessibilityLiveRegion="polite">
            {error === "cut"
              ? L("La risposta è incompleta: copiala tutta.", "The answer is incomplete: copy all of it.")
              : L("Qui non trovo una scheda. Copia tutta la risposta dell'IA.", "No plan found here. Copy the AI's whole answer.")}
          </Text>
        ) : null}
        {answer.trim() ? <BigButton tone="quiet" label={L("Vedi la scheda", "See the plan")} onPress={() => read(answer)} /> : null}
      </Panel>
    </Page>
  );
}
