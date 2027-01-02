import { router, Stack, useLocalSearchParams } from "expo-router";
import { FlatList, KeyboardAvoidingView, Platform, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BodyTrend } from "@/components/app/BodyTrend";
import { ProgressBlocks, WorkFigure } from "@/components/app/ProgressBlocks";
import { BigButton, Group, melt, Panel, Row, SectionTitle, strip } from "@/components/app/ui";
import { EmptyState, HeaderActions } from "@/components/native";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { go } from "@/lib/go";
import { daysAgo, fmtDate, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { useOnLeave } from "@/lib/leave";
import { sessionMinutes, sessionSets, some } from "@/lib/stats";
import { undoReport } from "@/lib/share/merge";
import { addPlan, getState, isBlank, keepBlank, removeClient, setState, updateClient, useStore } from "@/lib/store";
import { display, space, useThemeColors } from "@/lib/theme";
import type { Client } from "@/lib/types";

/** What "Undo the last send" takes away: workouts, measurements or both. */
function undoText({ ids, measures }: NonNullable<Client["lastReport"]>, L: (it: string, en: string) => string): string {
  const n = ids.length;
  if (!measures) return L(`Toglie ${some(n, "allenamento arrivato", "allenamenti arrivati")} con quel link`, `Removes ${some(n, "workout", "workouts")} that came with that link`);
  return n
    ? L(`Toglie ${some(n, "allenamento", "allenamenti")}, peso e misure arrivati con quel link`, `Removes ${some(n, "workout", "workouts")}, weight and measurements that came with that link`)
    : L("Toglie peso e misure arrivati con quel link", "Removes the weight and measurements that came with that link");
}

export default function ClientScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const L = useL();
  const lang = useLang();
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const client = useStore((s) => s.clients.find((x) => x.id === id));
  const all = useStore((s) => s.plans);
  const plans = all.filter((p) => p.clientId === id);
  // Opened with "New client" and left as it was: no nameless row stays in the list.
  useOnLeave(() => {
    const s = getState();
    const x = s.clients.find((y) => y.id === id);
    const untouched = isBlank(id);
    keepBlank(id);
    if (untouched && x?.local && !x.name.trim() && !x.note?.trim() && x.sessions.length === 0 && !x.measures?.length && !s.plans.some((p) => p.clientId === id)) removeClient(id);
  });
  if (!client) {
    return (
      <View className="flex-1">
        <Stack.Screen options={{ title: "" }} />
        <EmptyState title={L("Cliente non trovato", "Client not found")} action={{ label: L("Tutti i clienti", "All clients"), onPress: () => router.replace("/pt") }} />
      </View>
    );
  }
  const undoLast = () => {
    const before = getState().clients;
    setState((s) => undoReport(s, client.id));
    if (!getState().clients.some((x) => x.id === client.id)) { if (router.canGoBack()) router.back(); else router.replace("/pt"); }
    toast.show({
      message: L("Ultimo invio annullato: riapri il link per assegnarlo di nuovo", "Last send undone: open the link again to reassign it"),
      action: { label: L("Ripristina", "Restore"), onPress: () => setState((s) => ({ ...s, clients: before })) },
    });
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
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
              toast.show({ message: L("Cliente eliminato", "Client deleted"), action: { label: L("Annulla", "Undo"), onPress: () => setState((s) => ({ ...s, clients: [...s.clients, client], plans: [...plans, ...s.plans] })) } });
            },
          }],
        }]}
      />
      <FlatList
        className={melt}
        data={client.sessions}
        keyExtractor={(s) => s.id}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: insets.bottom + space.group }]}
        ListHeaderComponent={
          <View>
            <View className="mb-inset px-margin">
              <Text variant="caption" className="mb-inline">{L("Nome", "Name")}</Text>
              <TextInput
                accessibilityLabel={L("Nome del cliente", "Client name")}
                value={client.name}
                onChangeText={(name) => updateClient(client.id, { name })}
                autoFocus={!client.name}
                placeholder={L("Nome del cliente", "Client name")}
                placeholderTextColor={c.mutedForeground}
                className="mb-stack rounded-control bg-input px-4"
                style={{ fontFamily: display.bold, fontSize: 28, color: c.foreground, minHeight: 56, paddingVertical: 0 }}
              />
              <Text variant="caption">
                {client.lastReceived ? `${L("Ultimo invio", "Last sent")}: ${daysAgo(client.lastReceived, Date.now(), lang)}` : L("Non ha ancora inviato allenamenti.", "Hasn't sent any workouts yet.")}
              </Text>
            </View>

            {client.lastReport ? (
              <Group className="mb-group">
                <Row
                  title={L("Annulla ultimo invio", "Undo the last send")}
                  detail={undoText(client.lastReport, L)}
                  onPress={undoLast}
                  last
                />
              </Group>
            ) : null}

            <SectionTitle className="mb-stack">{L("Note", "Notes")}</SectionTitle>
            <View className="mb-group px-margin">
              <Input
                accessibilityLabel={L("Note sul cliente", "Notes on the client")}
                value={client.note ?? ""}
                onChangeText={(note) => updateClient(client.id, { note })}
                placeholder={L("Obiettivi, infortuni, disponibilità… Le vedi solo tu.", "Goals, injuries, availability… Only you see them.")}
                multiline
                style={{ minHeight: 96, textAlignVertical: "top" }}
              />
            </View>

            <SectionTitle className="mb-stack">{L("Schede", "Plans")}</SectionTitle>
            {plans.length > 0 ? (
              <Group className="mb-item">
                {plans.map((p, i) => {
                  const n = p.days.reduce((a, d) => a + d.items.length, 0);
                  return (
                    <Row
                      key={p.id}
                      title={p.name || L("Scheda senza nome", "Untitled plan")}
                      detail={L(`${some(p.days.length, "giorno", "giorni")} · ${some(n, "esercizio", "esercizi")} · modificata ${fmtDate(p.updatedAt, lang)}`, `${some(p.days.length, "day", "days")} · ${some(n, "exercise", "exercises")} · edited ${fmtDate(p.updatedAt, lang)}`)}
                      onPress={() => go(`/plan/${p.id}`)}
                      chevron
                      last={i === plans.length - 1}
                    />
                  );
                })}
              </Group>
            ) : (
              <View className="mb-item px-margin">
                <Text variant="caption">{L("Prepara una scheda e mandala con il link: resta qui, separata dalle tue.", "Write a plan and send it with the link: it stays here, apart from your own.")}</Text>
              </View>
            )}
            <View className="mb-group px-margin">
              <BigButton tone={plans.length > 0 ? "quiet" : "primary"} label={client.name ? L(`Nuova scheda per ${client.name}`, `New plan for ${client.name}`) : L("Nuova scheda", "New plan")} onPress={() => go(() => `/plan/${addPlan(L("Nuova scheda", "New plan"), false, client.id).id}`)} />
            </View>

            {client.sessions.length > 0 ? (
              <>
                <SectionTitle className="mb-stack">{L("Progressi", "Progress")}</SectionTitle>
                <ProgressBlocks sessions={client.sessions} client={client.id} boxed />
              </>
            ) : null}
            {client.measures?.length ? (
              <>
                <SectionTitle className={client.sessions.length > 0 ? "mt-group mb-stack" : "mb-stack"}>{L("Peso e misure", "Weight and measurements")}</SectionTitle>
                <Panel className="px-0">
                  <BodyTrend measures={client.measures} />
                </Panel>
              </>
            ) : null}
            {client.sessions.length > 0 ? <SectionTitle className="mt-group mb-stack">{L("Storico", "History")}</SectionTitle> : null}
          </View>
        }
        renderItem={({ item, index }) => (
          <View className={strip(index === 0, index === client.sessions.length - 1)}>
          <Row
            title={item.title || L("Allenamento libero", "Free workout")}
            detail={`${fmtDate(item.start, lang)} · ${sessionMinutes(item)} min · ${some(sessionSets(item), L("serie", "set"), L("serie", "sets"))}`}
            right={<WorkFigure session={item} />}
            onPress={() => go(`/history/${item.id}?client=${client.id}`)}
            last={index === client.sessions.length - 1}
          />
          </View>
        )}
      />
    </KeyboardAvoidingView>
  );
}
