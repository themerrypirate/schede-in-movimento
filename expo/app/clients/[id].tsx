import { router, Stack, useLocalSearchParams } from "expo-router";
import { FlatList, KeyboardAvoidingView, Platform, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ProgressBlocks } from "@/components/app/ProgressBlocks";
import { Figure, Row, SectionTitle } from "@/components/app/ui";
import { EmptyState, HeaderActions } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { daysAgo, fmtDate, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { fmtNum, sessionMinutes, sessionSets, sessionVolume } from "@/lib/stats";
import { removeClient, renameClient, setState, useStore } from "@/lib/store";
import { display, space, useThemeColors } from "@/lib/theme";

export default function ClientScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const L = useL();
  const lang = useLang();
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const client = useStore((s) => s.clients.find((x) => x.id === id));
  if (!client) {
    return (
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ title: "" }} />
        <EmptyState title={L("Cliente non trovato", "Client not found")} action={{ label: L("Tutti i clienti", "All clients"), onPress: () => router.replace("/clients") }} />
      </View>
    );
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ title: L("Cliente", "Client") }} />
      <HeaderActions
        actions={[{
          icon: "ellipsis.circle",
          label: L("Altro", "More"),
          menu: [{
            label: L("Elimina cliente", "Delete client"),
            icon: "trash",
            destructive: true,
            onPress: () => {
              removeClient(client.id);
              router.back();
              toast.show({ message: L("Cliente eliminato", "Client deleted"), action: { label: L("Annulla", "Undo"), onPress: () => setState((s) => ({ ...s, clients: [...s.clients, client] })) } });
            },
          }],
        }]}
      />
      <FlatList
        data={client.sessions}
        keyExtractor={(s) => s.id}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: insets.bottom + space.group }]}
        ListHeaderComponent={
          <View>
            <View className="mb-inset px-margin">
              <TextInput
                accessibilityLabel={L("Nome del cliente", "Client name")}
                value={client.name}
                onChangeText={(name) => renameClient(client.id, name)}
                placeholder={L("Nome del cliente", "Client name")}
                placeholderTextColor={c.mutedForeground}
                style={{ fontFamily: display.bold, fontSize: 40, color: c.foreground, minHeight: 52, paddingVertical: 0 }}
              />
              <Text variant="caption">{L("Ultimo invio", "Last sent")}: {daysAgo(client.lastReceived, Date.now(), lang)}</Text>
            </View>
            <ProgressBlocks sessions={client.sessions} client={client.id} />
            <SectionTitle className="mt-group mb-stack">{L("Storico", "History")}</SectionTitle>
          </View>
        }
        renderItem={({ item, index }) => (
          <Row
            title={item.title || L("Allenamento libero", "Free workout")}
            detail={`${fmtDate(item.start, lang)} · ${sessionMinutes(item)} min · ${sessionSets(item)} ${L("serie", "sets")}`}
            right={<Figure value={fmtNum(sessionVolume(item))} unit="kg" size={22} />}
            onPress={() => router.push(`/history/${item.id}?client=${client.id}`)}
            last={index === client.sessions.length - 1}
          />
        )}
      />
    </KeyboardAvoidingView>
  );
}
