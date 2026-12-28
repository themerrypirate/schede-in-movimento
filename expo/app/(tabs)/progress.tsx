import { router } from "expo-router";
import { FlatList, View } from "react-native";

import { ProgressBlocks } from "@/components/app/ProgressBlocks";
import { Figure, Group, Row, ScreenTitle, SectionTitle, useTabInsets } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { fmtDate, MEASURE_NAMES, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { fmtNum, sessionMinutes, sessionSets, sessionVolume } from "@/lib/stats";
import { useStore } from "@/lib/store";
import { MEASURE_KEYS } from "@/lib/types";

export default function ProgressScreen() {
  const L = useL();
  const lang = useLang();
  const pad = useTabInsets();
  const sessions = useStore((s) => s.sessions);
  const measures = useStore((s) => s.measures);
  const done = sessions.filter((s) => s.end);
  const latest = measures[0];
  const shown = latest ? MEASURE_KEYS.filter((k) => latest[k] != null).slice(0, 3) : [];
  return (
    <FlatList
      className="flex-1 bg-background"
      data={done}
      keyExtractor={(s) => s.id}
      contentContainerStyle={[readable, pad]}
      ListHeaderComponent={
        <View>
          <View className="mb-item">
            <ScreenTitle>{L("Progressi", "Progress")}</ScreenTitle>
          </View>
          <ProgressBlocks sessions={sessions} />
          <SectionTitle className="mt-group mb-stack">{L("Misure corporee", "Body measurements")}</SectionTitle>
          <Group>
            <Row
              title={latest ? shown.map((k) => `${lang === "it" ? MEASURE_NAMES[k][0] : MEASURE_NAMES[k][1]} ${fmtNum(latest[k] ?? 0)} ${MEASURE_NAMES[k][2]}`).join(" · ") : L("Aggiungi la prima misura", "Add your first measurement")}
              detail={latest ? fmtDate(latest.date, lang) : undefined}
              onPress={() => router.push("/measures")}
              chevron
              last
            />
          </Group>
          <SectionTitle className="mt-group mb-stack">{L("Storico", "History")}</SectionTitle>
        </View>
      }
      renderItem={({ item, index }) => (
        <Row
          title={item.title || L("Allenamento libero", "Free workout")}
          detail={`${fmtDate(item.start, lang)} · ${sessionMinutes(item)} min · ${sessionSets(item)} ${L("serie", "sets")}`}
          right={<Figure value={fmtNum(sessionVolume(item))} unit="kg" size={22} />}
          onPress={() => router.push(`/history/${item.id}`)}
          last={index === done.length - 1}
        />
      )}
      ListEmptyComponent={
        <View className="px-margin">
          <Text variant="caption">{L("Gli allenamenti finiti compaiono qui.", "Finished workouts show up here.")}</Text>
        </View>
      }
    />
  );
}
