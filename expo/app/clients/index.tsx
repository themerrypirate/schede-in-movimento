import { router, Stack } from "expo-router";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BigButton, Row } from "@/components/app/ui";
import { HeaderActions } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { daysAgo, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { useStore } from "@/lib/store";
import { space } from "@/lib/theme";

export default function ClientsScreen() {
  const L = useL();
  const lang = useLang();
  const insets = useSafeAreaInsets();
  const clients = useStore((s) => s.clients);
  const now = Date.now();
  return (
    <>
      <Stack.Screen options={{ title: L("Clienti", "Clients") }} />
      <HeaderActions actions={[{ icon: "square.and.arrow.down", label: L("Importa allenamenti", "Import workouts"), onPress: () => router.push("/import") }]} />
      <FlatList
        className="flex-1 bg-background"
        data={clients}
        keyExtractor={(c) => c.id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
        renderItem={({ item, index }) => (
          <Row
            title={item.name || L("Cliente senza nome", "Unnamed client")}
            detail={`${item.sessions.length} ${L("allenamenti", "workouts")}${item.sessions[0] ? ` · ${L("ultimo", "last")} ${daysAgo(item.sessions[0].start, now, lang)}` : ""}`}
            onPress={() => router.push(`/clients/${item.id}`)}
            chevron
            last={index === clients.length - 1}
          />
        )}
        ListEmptyComponent={
          <View className="gap-item px-margin">
            <Text className="text-lg font-semibold">{L("Per chi segue altre persone", "For those who coach others")}</Text>
            <Text variant="caption">
              {L(
                "Prepara una scheda e condividila con il link. Quando un cliente tocca «Invia al trainer» e ti manda il suo link, aprilo: i suoi allenamenti compaiono qui, con storico e progressi per ogni persona.",
                "Build a plan and share it with a link. When a client taps “Send to trainer” and sends you their link, open it: their workouts appear here, with history and progress for each person.",
              )}
            </Text>
            <BigButton tone="quiet" label={L("Importa da link o file", "Import from a link or file")} onPress={() => router.push("/import")} />
          </View>
        }
      />
    </>
  );
}
