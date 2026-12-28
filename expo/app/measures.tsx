import { Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LineChart } from "@/components/app/LineChart";
import { NumField } from "@/components/app/NumField";
import { BigButton, Chip, Figure, SectionTitle } from "@/components/app/ui";
import { DateField } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { fmtDate, MEASURE_NAMES, pick, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { fmtNum } from "@/lib/stats";
import { removeMeasure, saveMeasure, useStore } from "@/lib/store";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { MEASURE_KEYS, type MeasureKey } from "@/lib/types";

export default function MeasuresScreen() {
  const L = useL();
  const lang = useLang();
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const measures = useStore((s) => s.measures);
  const [key, setKey] = useState<MeasureKey>("weight");
  const [date, setDate] = useState(() => new Date());
  const [draft, setDraft] = useState<Partial<Record<MeasureKey, number>>>({});
  const [formKey, setFormKey] = useState(0);

  const series = measures.filter((m) => m[key] != null).map((m) => ({ x: m.date, y: m[key] as number })).reverse();
  const latest = series[series.length - 1];
  const delta = series.length > 1 ? Math.round((latest.y - series[0].y) * 10) / 10 : 0;
  const filled = Object.values(draft).some((v) => v);

  const save = () => {
    const values = Object.fromEntries(Object.entries(draft).filter(([, v]) => v)) as Partial<Record<MeasureKey, number>>;
    saveMeasure({ date: date.getTime(), ...values });
    setDraft({});
    setFormKey((k) => k + 1);
    toast.show({ message: L("Misura salvata", "Measurement saved") });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ title: L("Misure corporee", "Body measurements") }} />
      <FlatList
        data={measures}
        keyExtractor={(m) => m.id}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
        ListHeaderComponent={
          <View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerClassName="gap-stack px-margin">
              {MEASURE_KEYS.map((k) => (
                <Chip key={k} label={pick(MEASURE_NAMES[k], lang)} selected={key === k} onPress={() => setKey(k)} />
              ))}
            </ScrollView>
            <View className="mt-inset px-margin">
              {latest ? (
                <>
                  <Figure value={fmtNum(latest.y)} unit={MEASURE_NAMES[key][2]} size={56} />
                  <Text variant="caption">
                    {fmtDate(latest.x, lang)}
                    {delta ? ` · ${delta > 0 ? "+" : ""}${fmtNum(delta)} ${MEASURE_NAMES[key][2]} ${L("dall'inizio", "since the start")}` : ""}
                  </Text>
                  {series.length > 1 ? (
                    <View className="mt-item">
                      <LineChart data={series} format={(y) => `${fmtNum(y)} ${MEASURE_NAMES[key][2]}`} label={pick(MEASURE_NAMES[key], lang)} />
                    </View>
                  ) : null}
                </>
              ) : (
                <Text variant="caption">{L("Ancora nessun valore per questa misura.", "No value for this measurement yet.")}</Text>
              )}
            </View>
            <SectionTitle className="mt-group mb-stack">{L("Nuova misura", "New measurement")}</SectionTitle>
            <View className="px-margin">
              <DateField label={L("Data", "Date")} value={date} onChange={setDate} />
            </View>
            <View key={formKey} className="mt-item flex-row flex-wrap gap-item px-margin">
              {MEASURE_KEYS.map((k) => (
                <View key={k}>
                  <Text variant="caption">{pick(MEASURE_NAMES[k], lang)} ({MEASURE_NAMES[k][2]})</Text>
                  <NumField value={draft[k] ?? 0} onChange={(n) => setDraft((d) => ({ ...d, [k]: n }))} label={pick(MEASURE_NAMES[k], lang)} width={96} />
                </View>
              ))}
            </View>
            <View className="mt-inset px-margin">
              <BigButton label={L("Salva misura", "Save measurement")} disabled={!filled} onPress={save} />
            </View>
            <SectionTitle className="mt-group mb-stack">{L("Tutte le misure", "All measurements")}</SectionTitle>
          </View>
        }
        renderItem={({ item }) => (
          <View className="flex-row items-center px-margin" style={{ minHeight: 52 }}>
            <View className="flex-1">
              <Text className="font-medium">{fmtDate(item.date, lang)}</Text>
              <Text variant="caption">
                {MEASURE_KEYS.filter((k) => item[k] != null).map((k) => `${pick(MEASURE_NAMES[k], lang)} ${fmtNum(item[k] ?? 0)} ${MEASURE_NAMES[k][2]}`).join(" · ")}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={L("Elimina misura", "Delete measurement")}
              onPress={() => {
                removeMeasure(item.id);
                toast.show({ message: L("Misura eliminata", "Measurement deleted"), action: { label: L("Annulla", "Undo"), onPress: () => saveMeasure(item) } });
              }}
              className="items-center justify-center rounded-full active:bg-secondary"
              style={{ width: 44, height: 44 }}
            >
              <SymbolView {...symbolProps("trash")} size={20} tintColor={c.mutedForeground} />
            </Pressable>
          </View>
        )}
        ListEmptyComponent={
          <View className="px-margin">
            <Text variant="caption">{L("Le misure salvate compaiono qui.", "Saved measurements show up here.")}</Text>
          </View>
        }
      />
    </KeyboardAvoidingView>
  );
}
