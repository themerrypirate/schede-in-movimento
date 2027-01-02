import { type SFSymbol, SymbolView } from "expo-symbols";
import { useState } from "react";
import { FlatList, View } from "react-native";

import { onTabGround } from "@/components/app/Backdrop";
import { BigButton, Group, IconButton, Row, ScreenTitle, SectionTitle, strip, useTabInsets } from "@/components/app/ui";
import { useNow } from "@/components/native/useNow";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { type FollowUp, followUp } from "@/lib/follow-up";
import { go } from "@/lib/go";
import { daysAgo, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { some } from "@/lib/stats";
import { addClient, useStore } from "@/lib/store";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const ICON: Record<FollowUp["kind"], SFSymbol> = { resend: "square.and.arrow.up", send: "square.and.arrow.up", over: "calendar", ending: "calendar", none: "plus", still: "timer" };
/** What the trainer can settle at once comes first. */
const ORDER = Object.keys(ICON);

/** The trainer's side: the people they coach. A client opens to the plans written for them and what they sent back. */
function PtScreen() {
  // Tabs stay open for days: "today" must follow the clock.
  useNow("hour");
  const L = useL();
  const lang = useLang();
  const c = useThemeColors();
  const pad = useTabInsets();
  const clients = useStore((s) => s.clients);
  const plans = useStore((s) => s.plans);
  const models = plans.filter((p) => p.model).length;
  const [find, setFind] = useState("");
  const now = Date.now();
  const watch = clients.flatMap((client) => {
    const why = followUp(client, plans, now);
    return why ? [{ client, why }] : [];
  }).sort((a, b) => ORDER.indexOf(a.why.kind) - ORDER.indexOf(b.why.kind));
  const query = find.trim().toLowerCase();
  // With a handful of clients there is nothing to search.
  const search = clients.length > 5;
  const shown = clients
    .filter((x) => !search || x.name.toLowerCase().includes(query))
    .sort((a, b) => Number(!a.name.trim()) - Number(!b.name.trim()) || a.name.localeCompare(b.name, lang));
  const reason = (w: FollowUp): string => {
    switch (w.kind) {
      case "none": return L("Senza scheda", "No plan");
      case "send": return L("Scheda pronta, da mandare", "Plan ready, to send");
      case "resend": return L("Scheda modificata, da rimandare", "Plan changed, to send again");
      case "over": return L("Scheda finita", "Plan over");
      case "ending": return w.days === 1 ? L("La scheda finisce domani", "The plan ends tomorrow") : L(`La scheda finisce tra ${w.days} giorni`, `The plan ends in ${w.days} days`);
      case "still": return w.ever ? L(`Nessun allenamento ricevuto da ${w.days} giorni`, `No workouts received for ${w.days} days`) : L(`Nessun allenamento ricevuto, scheda mandata ${w.days} giorni fa`, `No workouts received, plan sent ${w.days} days ago`);
    }
  };
  const add = () => go(() => `/clients/${addClient("").id}`);
  return (
    <FlatList
      className="flex-1"
      data={shown}
      keyboardShouldPersistTaps="handled"
      keyExtractor={(c) => c.id}
      contentContainerStyle={[readable, pad]}
      ListHeaderComponent={
        <View>
          <ScreenTitle right={<IconButton icon="square.and.arrow.down" label={L("Importa allenamenti", "Import workouts")} onPress={() => go("/import")} />}>PT</ScreenTitle>
          {watch.length > 0 ? (
            <>
              <SectionTitle className="mb-stack mt-inset">{L("Da seguire", "To follow up")}</SectionTitle>
              <Group className="glass-hot">
                {watch.map(({ client, why }, i) => (
                  <Row
                    key={client.id}
                    left={
                      <View className="items-center justify-center rounded-full bg-primary/10" style={{ width: 36, height: 36 }}>
                        <SymbolView {...symbolProps(ICON[why.kind])} size={20} tintColor={c.primary} />
                      </View>
                    }
                    title={client.name || L("Cliente senza nome", "Unnamed client")}
                    detail={reason(why)}
                    onPress={() => go(`/clients/${client.id}`)}
                    chevron
                    last={i === watch.length - 1}
                  />
                ))}
              </Group>
            </>
          ) : null}
          {clients.length > 0 || models > 0 ? (
            <Group className={watch.length > 0 ? "mt-item" : "mt-inset"}>
              <Row title={L("Modelli di scheda", "Plan templates")} detail={models ? L(some(models, "modello", "modelli"), some(models, "template", "templates")) : L("Le schede che usi più spesso", "The plans you use most")} onPress={() => go("/plan-models")} chevron last />
            </Group>
          ) : null}
          {clients.length > 0 ? <SectionTitle className="mb-stack mt-inset">{watch.length > 0 ? L("Tutti i clienti", "All clients") : L("Clienti", "Clients")}</SectionTitle> : undefined}
          {search ? <View className="mb-item px-margin"><Input accessibilityLabel={L("Cerca un cliente", "Find a client")} value={find} onChangeText={setFind} placeholder={L("Cerca un cliente", "Find a client")} autoCorrect={false} /></View> : null}
        </View>
      }
      renderItem={({ item, index }) => {
        return (
          <View className={strip(index === 0, index === shown.length - 1)}>
          <Row
            title={item.name || L("Cliente senza nome", "Unnamed client")}
            detail={item.sessions[0] ? L(`Ultimo allenamento ${daysAgo(item.sessions[0].start, now, lang)}`, `Last workout ${daysAgo(item.sessions[0].start, now, lang)}`) : L("Ancora nessun allenamento", "No workouts yet")}
            onPress={() => go(`/clients/${item.id}`)}
            chevron
            last={index === shown.length - 1}
          />
          </View>
        );
      }}
      ListEmptyComponent={clients.length > 0 ? <View className="px-margin"><Text variant="caption">{L("Nessun cliente con questo nome.", "No client with this name.")}</Text></View> :
        <View className="mt-inset gap-item px-margin">
          <Text className="text-lg font-semibold">{L("Le persone che segui", "The people you coach")}</Text>
          <Text variant="caption">
            {L(
              "Aggiungi un cliente, preparagli una scheda e mandagliela con il link. Quando tocca «Invia al trainer» e ti manda il suo link, aprilo: i suoi allenamenti finiscono sotto il suo nome, con storico e progressi.",
              "Add a client, write them a plan and send it with the link. When they tap “Send to trainer” and send you their link, open it: their workouts are filed under their name, with history and progress.",
            )}
          </Text>
        </View>
      }
      ListFooterComponent={
        <View className="mt-inset px-margin">
          <BigButton label={L("Nuovo cliente", "New client")} onPress={add} />
        </View>
      }
    />
  );
}

export default onTabGround(PtScreen);
