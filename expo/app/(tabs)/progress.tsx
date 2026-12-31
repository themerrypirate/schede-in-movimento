import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, View } from "react-native";

import { onTabGround } from "@/components/app/Backdrop";
import { BodyMap } from "@/components/app/BodyMap";
import { LineChart } from "@/components/app/LineChart";
import { PhotoThumb } from "@/components/app/Photos";
import { Maxes, ProgressBlocks } from "@/components/app/ProgressBlocks";
import { RadarChart } from "@/components/app/RadarChart";
import { Totals } from "@/components/app/Totals";
import { cn } from "@/lib/utils";
import { BigButton, Disclosure, Figure, glassFill, Panel, Row, ScreenTitle, SectionTitle, useTabInsets } from "@/components/app/ui";
import { SegmentedControl } from "@/components/native";
import { useNow } from "@/components/native/useNow";
import { Text } from "@/components/ui/Text";
import { useExercises } from "@/lib/hooks";
import { fmtDate, GROUP_NAMES, MEASURE_NAMES, MUSCLE_NAMES, pick, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { DAY, fmtDelta, fmtNum, groupShares, type MuscleGroup, muscleLoad, sessionMinutes, sessionSets, sessionVolume, some } from "@/lib/stats";
import { useStore } from "@/lib/store";
import { MEASURE_KEYS, type MuscleId } from "@/lib/types";

const PERIODS = ["30", "90", "180", "365"] as const;
// Clockwise from the top, upper body on the upper half.
const RADAR_ORDER: MuscleGroup[] = ["chest", "shoulders", "arms", "core", "legs", "back"];

function ProgressScreen() {
  // Tabs stay open for days: "today" must follow the clock.
  const hour = useNow("hour").getTime();
  const L = useL();
  const lang = useLang();
  const pad = useTabInsets();
  const ex = useExercises();
  const sessions = useStore((s) => s.sessions);
  const measures = useStore((s) => s.measures);
  const photos = useStore((s) => s.photos);
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>("30");
  const days = Number(period);
  const [history, setHistory] = useState(false);
  const [muscle, setMuscle] = useState<MuscleId | null>(null);
  const done = sessions.filter((s) => s.end);
  const allMeasures = useStore((s) => s.settings.allMeasures);
  const latest = measures[0];
  const others = latest ? MEASURE_KEYS.filter((k) => k !== "weight" && latest[k] != null) : [];
  const weights = measures.filter((m) => m.weight != null).map((m) => ({ x: m.date, y: m.weight as number })).reverse();
  const weightDelta = weights.length > 1 ? Math.round((weights[weights.length - 1].y - weights[0].y) * 10) / 10 : 0;
  const load = useMemo(() => muscleLoad(sessions, hour - days * DAY, ex.find), [sessions, ex, days, hour]);
  const shares = groupShares(load);
  const total = Object.values(load).reduce((a, b) => a + b, 0);
  const round = (n: number) => fmtNum(Math.round(n * 10) / 10);

  return (
    <FlatList
      className="flex-1"
      data={history ? done : []}
      keyExtractor={(s) => s.id}
      contentContainerStyle={[readable, pad]}
      ListHeaderComponent={
        <View>
          <View className="mb-item">
            <ScreenTitle>{L("Progressi", "Progress")}</ScreenTitle>
          </View>
          <View className="mb-inset px-margin">
            <SegmentedControl
              options={[
                { label: L("1 mese", "1 month"), value: "30" },
                { label: L("3 mesi", "3 months"), value: "90" },
                { label: L("6 mesi", "6 months"), value: "180" },
                { label: L("1 anno", "1 year"), value: "365" },
              ]}
              value={period}
              onChange={setPeriod}
            />
          </View>
          <ProgressBlocks sessions={sessions} days={days} maxes={false} boxed />

          <SectionTitle className="mt-group mb-stack">{L("Totali", "Totals")}</SectionTitle>
          <Totals sessions={sessions} />

          <SectionTitle className="mt-group mb-stack">{L("Mappa muscolare", "Muscle map")}</SectionTitle>
          <Panel>
          <BodyMap
            flush
            heat={[L("Poco", "Little"), L("Tanto", "A lot")]}
            load={load}
            selected={muscle}
            onSelect={(m) => setMuscle(muscle === m ? null : m)}
            names={(m) => pick(MUSCLE_NAMES[m], lang)}
            frontLabel={L("Davanti", "Front")}
            backLabel={L("Dietro", "Back")}
          />
          <View className="mt-item flex-row items-center" style={{ minHeight: 44 }}>
            <Text className="flex-1 text-lg font-semibold">{muscle ? pick(MUSCLE_NAMES[muscle], lang) : L("Tutto il corpo", "Whole body")}</Text>
            <Figure value={round(muscle ? load[muscle] : total)} unit={L("serie", "sets")} size={28} />
          </View>
          </Panel>

          <SectionTitle className="mt-group mb-stack">{L("Proporzioni", "Balance")}</SectionTitle>
          {shares.length === 0 ? (
            <Panel>
              <Text variant="caption">{L("Nessun allenamento in questo periodo.", "No workouts in this period.")}</Text>
            </Panel>
          ) : (
            <Panel>
              <RadarChart
                label={L("Proporzioni tra le sezioni muscolari", "Balance between muscle sections")}
                axes={RADAR_ORDER.map((g) => {
                  const share = shares.find((s) => s.group === g)?.share ?? 0;
                  return { label: pick(GROUP_NAMES[g], lang), value: share, text: `${Math.round(share * 100)}%` };
                })}
              />
            </Panel>
          )}

          <Maxes sessions={sessions} className="mt-group" boxed />

          <Disclosure
            boxed
            className="mt-item"
            title={L("Misurazioni", "Measurements")}
            summary={weights.length ? `${fmtNum(weights[weights.length - 1].y)} kg` : undefined}
          >
            <View className="px-inset pb-inset">
              {weights.length ? (
                <>
                  <Figure value={fmtNum(weights[weights.length - 1].y)} unit="kg" size={48} />
                  <Text variant="caption">
                    {fmtDate(weights[weights.length - 1].x, lang)}
                    {weightDelta ? ` · ${fmtDelta(weightDelta)} kg ${L("dall'inizio", "since the start")}` : ""}
                  </Text>
                  {weights.length > 1 ? (
                    <View className="mt-item">
                      <LineChart data={weights} format={(y) => `${fmtNum(y)} kg`} label={L("Peso", "Weight")} height={120} />
                    </View>
                  ) : null}
                </>
              ) : (
                <Text variant="caption">{L("Ancora nessun peso registrato.", "No weight logged yet.")}</Text>
              )}
              {allMeasures && others.length ? (
                <Text variant="caption" className="mt-item">
                  {others.map((k) => `${pick(MEASURE_NAMES[k], lang)} ${fmtNum(latest?.[k] ?? 0)} ${MEASURE_NAMES[k][2]}`).join(" · ")}
                </Text>
              ) : null}
              <View className="mt-inset">
                <BigButton tone="quiet" label={weights.length ? L("Aggiungi o rivedi", "Add or review") : L("Aggiungi il peso", "Add your weight")} onPress={() => router.push("/measures")} />
              </View>
            </View>
          </Disclosure>

          <Disclosure boxed className="mt-item" title={L("Foto", "Photos")} summary={photos.length ? `${photos.length}` : undefined}>
            <View className="px-inset pb-inset">
              {photos.length ? (
                <View className="mb-inset flex-row gap-stack">
                  {photos.slice(0, 3).map((p) => (
                    <View key={p.id} className="flex-1">
                      <PhotoThumb photo={p} lang={lang} onPress={() => router.push(`/photo/${p.id}`)} />
                    </View>
                  ))}
                  {photos.length < 3 ? Array.from({ length: 3 - photos.length }, (_, i) => <View key={i} className="flex-1" />) : null}
                </View>
              ) : (
                <Text variant="caption" className="mb-inset">{L("Una foto ogni tanto mostra i cambiamenti che la bilancia non dice. Restano su questo dispositivo.", "A photo now and then shows the changes the scale doesn't. They stay on this device.")}</Text>
              )}
              <BigButton tone="quiet" label={photos.length ? L("Aggiungi o rivedi", "Add or review") : L("Aggiungi una foto", "Add a photo")} onPress={() => router.push("/photos")} />
            </View>
          </Disclosure>

          <Disclosure
            boxed
            className={history ? "mt-item rounded-b-none border-b-0" : "mt-item"}
            title={L("Storico", "History")}
            summary={done.length ? L(some(done.length, "allenamento", "allenamenti"), some(done.length, "workout", "workouts")) : undefined}
            open={history}
            onToggle={setHistory}
          />
        </View>
      }
      renderItem={({ item, index }) => (
        <View className={cn("mx-margin border-x", glassFill, index === done.length - 1 && "overflow-hidden rounded-b-card border-b")}>
        <Row
          title={item.title || L("Allenamento libero", "Free workout")}
          detail={`${fmtDate(item.start, lang)} · ${sessionMinutes(item)} min · ${sessionSets(item)} ${L("serie", "sets")}`}
          right={<Figure value={fmtNum(sessionVolume(item))} unit="kg" size={22} />}
          onPress={() => router.push(`/history/${item.id}`)}
          last={index === done.length - 1}
        />
        </View>
      )}
      ListEmptyComponent={
        !history ? undefined : (
        <View className={cn("mx-margin rounded-b-card border-x border-b px-inset pb-inset", glassFill)}>
          <Text variant="caption">{L("Gli allenamenti finiti compaiono qui.", "Finished workouts show up here.")}</Text>
        </View>
        )
      }
    />
  );
}

export default onTabGround(ProgressScreen);
