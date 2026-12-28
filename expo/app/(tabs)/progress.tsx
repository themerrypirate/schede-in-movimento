import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, View } from "react-native";

import { BodyMap } from "@/components/app/BodyMap";
import { ProgressBlocks } from "@/components/app/ProgressBlocks";
import { Chip, Figure, Group, Row, ScreenTitle, SectionTitle, useTabInsets } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { useExercises } from "@/lib/hooks";
import { fmtDate, GROUP_NAMES, MEASURE_NAMES, MUSCLE_NAMES, pick, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { DAY, fmtNum, groupShares, muscleLoad, sessionMinutes, sessionSets, sessionVolume } from "@/lib/stats";
import { useStore } from "@/lib/store";
import { MEASURE_KEYS, type MuscleId } from "@/lib/types";

const PERIODS = [7, 30, 90];

export default function ProgressScreen() {
  const L = useL();
  const lang = useLang();
  const pad = useTabInsets();
  const ex = useExercises();
  const sessions = useStore((s) => s.sessions);
  const measures = useStore((s) => s.measures);
  const [days, setDays] = useState(30);
  const [muscle, setMuscle] = useState<MuscleId | null>(null);
  const done = sessions.filter((s) => s.end);
  const latest = measures[0];
  const shown = latest ? MEASURE_KEYS.filter((k) => latest[k] != null).slice(0, 3) : [];
  const load = useMemo(() => muscleLoad(sessions, Date.now() - days * DAY, ex.find), [sessions, ex, days]);
  const shares = groupShares(load);
  const total = Object.values(load).reduce((a, b) => a + b, 0);
  const round = (n: number) => fmtNum(Math.round(n * 10) / 10);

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

          <SectionTitle className="mt-group mb-stack">{L("Mappa muscolare", "Muscle map")}</SectionTitle>
          <View className="mb-item flex-row gap-stack px-margin">
            {PERIODS.map((d) => (
              <Chip key={d} label={L(`${d} giorni`, `${d} days`)} selected={days === d} onPress={() => setDays(d)} />
            ))}
          </View>
          <BodyMap
            load={load}
            selected={muscle}
            onSelect={(m) => setMuscle(muscle === m ? null : m)}
            names={(m) => pick(MUSCLE_NAMES[m], lang)}
            frontLabel={L("Davanti", "Front")}
            backLabel={L("Dietro", "Back")}
          />
          <View className="mt-item flex-row items-center px-margin" style={{ minHeight: 44 }}>
            <Text className="flex-1 text-lg font-semibold">{muscle ? pick(MUSCLE_NAMES[muscle], lang) : L("Tutto il corpo", "Whole body")}</Text>
            <Figure value={round(muscle ? load[muscle] : total)} unit={L("serie", "sets")} size={28} />
          </View>

          <SectionTitle className="mt-group mb-stack">{L("Proporzioni", "Balance")}</SectionTitle>
          {shares.length === 0 ? (
            <View className="px-margin">
              <Text variant="caption">{L("Nessun allenamento in questo periodo.", "No workouts in this period.")}</Text>
            </View>
          ) : (
            <View className="gap-item px-margin">
              {shares.map((s) => {
                const pct = Math.round(s.share * 100);
                return (
                  <View key={s.group} accessible accessibilityLabel={`${pick(GROUP_NAMES[s.group], lang)} ${pct}%`}>
                    <View className="flex-row items-baseline justify-between">
                      <Text className="font-medium">{pick(GROUP_NAMES[s.group], lang)}</Text>
                      <Figure value={String(pct)} unit="%" size={22} />
                    </View>
                    <View className="overflow-hidden rounded-full bg-secondary" style={{ height: 10 }}>
                      <View className="rounded-full bg-primary" style={{ height: 10, width: `${Math.max(pct, s.sets > 0 ? 2 : 0)}%` }} />
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          <SectionTitle className="mt-group mb-stack">{L("Misurazioni", "Measurements")}</SectionTitle>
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
