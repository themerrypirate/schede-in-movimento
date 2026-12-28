import { router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text as RNText, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NumField } from "@/components/app/NumField";
import { BigButton, Chip } from "@/components/app/ui";
import { EmptyState, HeaderActions } from "@/components/native";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { useExercises } from "@/lib/hooks";
import { useL, useLang } from "@/lib/i18n";
import { newId } from "@/lib/id";
import { readable } from "@/lib/layout";
import { sharePlan } from "@/lib/share/actions";
import { removePlan, restorePlan, startSession, updateDay, updatePlan, useStore } from "@/lib/store";
import { symbolProps } from "@/lib/symbols";
import { display, space, useThemeColors } from "@/lib/theme";
import type { PlanItem } from "@/lib/types";

export default function PlanScreen() {
  const { id, day: dayParam } = useLocalSearchParams<{ id: string; day?: string }>();
  const L = useL();
  const lang = useLang();
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const ex = useExercises();
  const plan = useStore((s) => s.plans.find((p) => p.id === id));
  const owner = useStore((s) => (plan?.clientId ? s.clients.find((x) => x.id === plan.clientId) : undefined));
  const [dayId, setDayId] = useState<string | null>(dayParam ?? null);

  if (!plan) {
    return (
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ title: "" }} />
        <EmptyState title={L("Scheda non trovata", "Plan not found")} action={{ label: L("Tutte le schede", "All plans"), onPress: () => router.replace("/routine") }} />
      </View>
    );
  }
  const day = plan.days.find((d) => d.id === dayId) ?? plan.days[0];
  // A routine is one workout: no days to switch between.
  const routine = Boolean(plan.routine);

  const share = async () => {
    const r = await sharePlan(plan, L);
    if (r.outcome === "no-address") {
      toast.show({ message: L("Imposta prima l'indirizzo dei link", "Set the link address first") });
      router.push("/settings");
    } else if (r.outcome === "copied") toast.show({ message: L("Link copiato: incollalo nella chat", "Link copied: paste it in the chat") });
    else if (r.outcome === "unavailable") toast.show({ message: L("Condivisione non disponibile in questa versione", "Sharing isn't available in this version") });
  };
  const remove = () => {
    removePlan(plan.id);
    router.back();
    toast.show({ message: routine ? L("Routine eliminata", "Routine deleted") : L("Scheda eliminata", "Plan deleted"), action: { label: L("Annulla", "Undo"), onPress: () => restorePlan(plan) } });
  };
  const setItem = (itemId: string, patch: Partial<PlanItem>) =>
    updateDay(plan.id, day.id, (d) => ({ ...d, items: d.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) }));
  const move = (index: number, by: number) =>
    updateDay(plan.id, day.id, (d) => {
      const items = [...d.items];
      const [x] = items.splice(index, 1);
      items.splice(index + by, 0, x);
      return { ...d, items };
    });
  const addDay = () => {
    const nd = { id: newId(), name: String.fromCharCode(65 + (plan.days.length % 26)), items: [] };
    updatePlan(plan.id, (p) => ({ ...p, days: [...p.days, nd] }));
    setDayId(nd.id);
  };
  const removeDay = () => {
    const saved = plan.days;
    updatePlan(plan.id, (p) => ({ ...p, days: p.days.filter((d) => d.id !== day.id) }));
    setDayId(null);
    toast.show({ message: L("Giorno eliminato", "Day deleted"), action: { label: L("Annulla", "Undo"), onPress: () => updatePlan(plan.id, (p) => ({ ...p, days: saved })) } });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ title: routine ? "Routine" : owner ? L(`Scheda per ${owner.name || "il cliente"}`, `Plan for ${owner.name || "the client"}`) : L("Scheda", "Plan") }} />
      <HeaderActions
        actions={[
          { icon: "square.and.arrow.up", label: L("Condividi", "Share"), onPress: share },
          { icon: "ellipsis.circle", label: L("Altro", "More"), menu: [{ label: routine ? L("Elimina routine", "Delete routine") : L("Elimina scheda", "Delete plan"), icon: "trash", destructive: true, onPress: remove }] },
        ]}
      />
      <FlatList
        data={day?.items ?? []}
        keyExtractor={(i) => i.id}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group }]}
        ListHeaderComponent={
          <View>
            <View className="px-margin">
              <TextInput
                accessibilityLabel={routine ? L("Nome della routine", "Routine name") : L("Nome della scheda", "Plan name")}
                value={plan.name}
                onChangeText={(name) => updatePlan(plan.id, (p) => ({ ...p, name }))}
                placeholder={routine ? L("Nome della routine", "Routine name") : L("Nome della scheda", "Plan name")}
                placeholderTextColor={c.mutedForeground}
                style={{ fontFamily: display.bold, fontSize: 34, color: c.foreground, minHeight: 48, paddingVertical: 0 }}
              />
              {plan.from ? <Text variant="caption" className="mb-stack">{L(`Dal trainer ${plan.from.name || "—"}`, `From trainer ${plan.from.name || "—"}`)}</Text> : null}
              <Input value={plan.note ?? ""} onChangeText={(note) => updatePlan(plan.id, (p) => ({ ...p, note }))} placeholder={routine ? L("Note", "Notes") : L("Note della scheda", "Plan notes")} multiline />
            </View>
            {routine ? <View className="pt-inset" /> : (
            <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerClassName="gap-stack px-margin pt-inset pb-item">
              {plan.days.map((d) => (
                <Chip key={d.id} label={d.name || "—"} selected={d.id === day?.id} onPress={() => setDayId(d.id)} />
              ))}
              <Chip label={L("+ Giorno", "+ Day")} onPress={addDay} />
            </ScrollView>
            {day ? (
              <View className="mb-inset flex-row items-center gap-stack px-margin">
                <Input className="flex-1" accessibilityLabel={L("Nome del giorno", "Day name")} value={day.name} onChangeText={(name) => updateDay(plan.id, day.id, (d) => ({ ...d, name }))} placeholder={L("Nome del giorno", "Day name")} />
                {plan.days.length > 1 ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={L("Elimina giorno", "Delete day")} onPress={removeDay} className="items-center justify-center rounded-full active:bg-secondary" style={{ width: 44, height: 44 }}>
                    <SymbolView {...symbolProps("trash")} size={20} tintColor={c.mutedForeground} />
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            </>
            )}
          </View>
        }
        ListEmptyComponent={
          <View className="px-margin">
            <Text variant="caption">{routine ? L("Nessun esercizio in questa routine.", "No exercises in this routine yet.") : L("Nessun esercizio in questo giorno.", "No exercises in this day yet.")}</Text>
          </View>
        }
        renderItem={({ item, index }) => (
          <View className="mb-inset px-margin">
            <View className="flex-row items-center">
              <RNText className="flex-1 text-foreground" style={{ fontFamily: display.bold, fontSize: 24, lineHeight: 29 }} numberOfLines={2}>
                {ex.name(item.exId)}
              </RNText>
              {index > 0 ? (
                <Pressable accessibilityRole="button" accessibilityLabel={L("Sposta su", "Move up")} onPress={() => move(index, -1)} className="items-center justify-center rounded-full active:bg-secondary" style={{ width: 44, height: 44 }}>
                  <SymbolView {...symbolProps("chevron.up")} size={20} tintColor={c.mutedForeground} />
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={L(`Rimuovi ${ex.name(item.exId)}`, `Remove ${ex.name(item.exId)}`)}
                onPress={() => {
                  const saved = day.items;
                  updateDay(plan.id, day.id, (d) => ({ ...d, items: d.items.filter((i) => i.id !== item.id) }));
                  toast.show({ message: L("Esercizio rimosso", "Exercise removed"), action: { label: L("Annulla", "Undo"), onPress: () => updateDay(plan.id, day.id, (d) => ({ ...d, items: saved })) } });
                }}
                className="items-center justify-center rounded-full active:bg-secondary"
                style={{ width: 44, height: 44 }}
              >
                <SymbolView {...symbolProps("xmark")} size={20} tintColor={c.mutedForeground} />
              </Pressable>
            </View>
            <View className="flex-row flex-wrap items-end gap-stack">
              <View>
                <Text variant="caption">{L("Serie", "Sets")}</Text>
                <NumField value={item.sets} onChange={(n) => setItem(item.id, { sets: Math.max(1, Math.round(n)) })} label={L("Serie", "Sets")} width={60} />
              </View>
              <View>
                <Text variant="caption">{L("Ripetizioni", "Reps")}</Text>
                <TextInput
                  accessibilityLabel={L("Ripetizioni", "Reps")}
                  value={item.reps}
                  onChangeText={(reps) => setItem(item.id, { reps })}
                  placeholder="8-10"
                  placeholderTextColor={c.mutedForeground}
                  className="rounded-control bg-input text-center"
                  style={{ width: 88, minHeight: 44, paddingVertical: 4, fontFamily: display.bold, fontSize: 24, color: c.foreground }}
                />
              </View>
              <View>
                <Text variant="caption">kg</Text>
                <NumField value={item.weight ?? 0} onChange={(n) => setItem(item.id, { weight: n || undefined })} label={L("Peso", "Weight")} width={76} />
              </View>
              <View>
                <Text variant="caption">{L("Recupero s", "Rest s")}</Text>
                <NumField value={item.rest ?? 0} onChange={(n) => setItem(item.id, { rest: Math.round(n) || undefined })} label={L("Recupero in secondi", "Rest in seconds")} width={76} />
              </View>
            </View>
            <Input className="mt-stack" value={item.note ?? ""} onChangeText={(note) => setItem(item.id, { note: note || undefined })} placeholder={L("Nota per questo esercizio", "Note for this exercise")} />
          </View>
        )}
        ListFooterComponent={
          day ? (
            <View className="px-margin pt-stack">
              <BigButton tone="quiet" label={L("+ Esercizio", "+ Exercise")} onPress={() => router.push(`/exercise-picker?mode=plan&planId=${plan.id}&dayId=${day.id}`)} />
            </View>
          ) : undefined
        }
      />
      <View className="border-t-hairline border-border bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + space.item }}>
        <View style={readable} className="flex-row gap-item">
          {plan.clientId ? (
            <View className="flex-1">
              <BigButton label={owner?.name ? L(`Condividi con ${owner.name}`, `Share with ${owner.name}`) : L("Condividi", "Share")} onPress={share} />
            </View>
          ) : (
          <>
          <View className="flex-1">
            {routine ? (
              <BigButton tone="quiet" label={L("Calendario", "Calendar")} onPress={() => router.push(`/calendar?routine=${plan.id}`)} />
            ) : (
              <BigButton tone="quiet" label={L("Condividi", "Share")} onPress={share} />
            )}
          </View>
          <View className="flex-1">
            <BigButton label={L("Inizia", "Start")} disabled={!day || day.items.length === 0} onPress={() => { startSession(lang, plan, day); router.push("/session"); }} />
          </View>
          </>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
