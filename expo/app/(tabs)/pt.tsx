import { router } from "expo-router";
import { FlatList, View } from "react-native";

import { onTabGround } from "@/components/app/Backdrop";
import { BigButton, IconButton, Row, ScreenTitle, SectionTitle, strip, useTabInsets } from "@/components/app/ui";
import { useNow } from "@/components/native/useNow";
import { Text } from "@/components/ui/Text";
import { daysAgo, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { some } from "@/lib/stats";
import { addClient, useStore } from "@/lib/store";

/** The trainer's side: the people they coach. A client opens to the plans written for them and what they sent back. */
function PtScreen() {
  // Tabs stay open for days: "today" must follow the clock.
  useNow("hour");
  const L = useL();
  const lang = useLang();
  const pad = useTabInsets();
  const clients = useStore((s) => s.clients);
  const plans = useStore((s) => s.plans);
  const now = Date.now();
  const add = () => router.push(`/clients/${addClient("").id}`);
  return (
    <FlatList
      className="flex-1"
      data={clients}
      keyExtractor={(c) => c.id}
      contentContainerStyle={[readable, pad]}
      ListHeaderComponent={
        <View>
          <ScreenTitle right={<IconButton icon="square.and.arrow.down" label={L("Importa allenamenti", "Import workouts")} onPress={() => router.push("/import")} />}>PT</ScreenTitle>
          {clients.length > 0 ? <SectionTitle className="mb-stack mt-inset">{L("Clienti", "Clients")}</SectionTitle> : undefined}
        </View>
      }
      renderItem={({ item, index }) => {
        const n = plans.filter((p) => p.clientId === item.id).length;
        return (
          <View className={strip(index === 0, index === clients.length - 1)}>
          <Row
            title={item.name || L("Cliente senza nome", "Unnamed client")}
            detail={[
              n ? L(some(n, "scheda", "schede"), some(n, "plan", "plans")) : L("nessuna scheda", "no plans"),
              item.sessions[0]
                ? L(`${some(item.sessions.length, "allenamento", "allenamenti")} · ultimo ${daysAgo(item.sessions[0].start, now, lang)}`, `${some(item.sessions.length, "workout", "workouts")} · last ${daysAgo(item.sessions[0].start, now, lang)}`)
                : L("nessun allenamento ricevuto", "no workouts received"),
            ].join(" · ")}
            onPress={() => router.push(`/clients/${item.id}`)}
            chevron
            last={index === clients.length - 1}
          />
          </View>
        );
      }}
      ListEmptyComponent={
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
