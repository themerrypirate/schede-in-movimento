import { MEASURE_KEYS, type AppState, type Client, type Measure, type MeasureKey } from "./types";

/** One day's values in a link: the day, counted from 1970, then weight, fat… in the order of `MEASURE_KEYS`; 0 is a value not taken, and zeros at the end are left out. */
export type SentDay = number[];

/** Days sent at most, the latest ones: the trainer keeps the earlier ones received before. */
const MAX_DAYS = 366;
/** No weight in kilos, girth in centimetres or percentage is above this. */
const MAX_VALUE = 1000;
const DAY_MS = 86_400_000;

// Only the day travels, not the hour; it is the same day on a phone in another time zone.
const dayOf = (t: number) => { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS); };
const noonOf = (day: number) => { const d = new Date(day * DAY_MS); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12).getTime(); };

/** The measurements that were taken at least once, in their usual order. */
export const keysIn = (list: Measure[]): MeasureKey[] => MEASURE_KEYS.filter((k) => list.some((m) => m[k]));

/** The line of one measurement, oldest first. */
export const seriesOf = (list: Measure[], key: MeasureKey) => list.filter((m) => m[key]).map((m) => ({ x: m.date, y: m[key] as number })).sort((a, b) => a.x - b.x);

/** What the person would share: their own, never the examples, and only the weight while the others are off. */
export function ownMeasures(state: Pick<AppState, "measures" | "settings">): Measure[] {
  const keys: readonly MeasureKey[] = state.settings.allMeasures ? MEASURE_KEYS : ["weight"];
  return state.measures.flatMap((m) => {
    const kept = keys.filter((k) => m[k]);
    return m.sample || !kept.length ? [] : [{ id: m.id, date: m.date, ...Object.fromEntries(kept.map((k) => [k, m[k]])) }];
  });
}

/** One row per day, newest first; of two values taken on the same day the later one counts. */
export function packMeasures(list: Measure[]): SentDay[] {
  const days = new Map<number, number[]>();
  for (const m of [...list].sort((a, b) => a.date - b.date)) {
    const day = dayOf(m.date);
    const row = days.get(day) ?? MEASURE_KEYS.map(() => 0);
    MEASURE_KEYS.forEach((k, i) => { if (m[k]) row[i] = Math.round((m[k] as number) * 100) / 100; });
    days.set(day, row);
  }
  return [...days].sort((a, b) => b[0] - a[0]).slice(0, MAX_DAYS).map(([day, row]) => {
    let n = row.length;
    while (n && !row[n - 1]) n--;
    return [day, ...row.slice(0, n)];
  });
}

/** Checks what came in a link; what makes no sense is dropped, never the whole link. */
export function cleanDays(x: unknown): SentDay[] {
  if (!Array.isArray(x)) return [];
  const ok = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v > 0 && v <= MAX_VALUE;
  return x
    .slice(0, MAX_DAYS)
    .filter((r): r is unknown[] => Array.isArray(r) && Number.isInteger(r[0]) && (r[0] as number) > 0 && (r[0] as number) < 100_000)
    .map((r) => [r[0] as number, ...MEASURE_KEYS.map((_, i) => (ok(r[i + 1]) ? (r[i + 1] as number) : 0))])
    .filter((r) => r.slice(1).some(Boolean));
}

/**
 * The trainer's list after a send, or null when it changes nothing. Each send holds all the client has, so from its
 * first day on it replaces what was there: a value the client corrected or deleted is right here too. Earlier days stay,
 * and so do the kinds of measurement this send does not hold.
 */
export function mergeMeasures(client: Pick<Client, "measures" | "measuresAt"> | undefined, sent: SentDay[] | undefined, at: number): Measure[] | null {
  // An older link opened again must not bring old values back.
  if (!sent?.length || at <= (client?.measuresAt ?? 0)) return null;
  const held = client?.measures ?? [];
  const days = new Map<number, Partial<Record<MeasureKey, number>>>();
  const first = Math.min(...sent.map((r) => r[0]));
  const kinds = new Set(MEASURE_KEYS.filter((_, i) => sent.some((r) => r[i + 1])));
  for (const m of held) {
    const day = dayOf(m.date);
    const kept = MEASURE_KEYS.filter((k) => m[k] && (day < first || !kinds.has(k)));
    if (kept.length) days.set(day, Object.fromEntries(kept.map((k) => [k, m[k]])));
  }
  for (const r of sent) days.set(r[0], { ...days.get(r[0]), ...Object.fromEntries(MEASURE_KEYS.flatMap((k, i) => (r[i + 1] ? [[k, r[i + 1]]] : []))) });
  const next = [...days].sort((a, b) => b[0] - a[0]).map(([day, values]): Measure => ({ id: `d${day}`, date: noonOf(day), ...values }));
  return JSON.stringify(packAll(next)) === JSON.stringify(packAll(held)) ? null : next;
}
const packAll = (list: Measure[]) => list.map((m) => [dayOf(m.date), ...MEASURE_KEYS.map((k) => m[k] ?? 0)]);

/** A client's list without what a link brought: it was filed under the wrong person. */
export function withoutDays(list: Measure[] | undefined, sent: SentDay[]): Measure[] | undefined {
  const gone = new Set(cleanDays(sent).map((r) => r.join()));
  const left = list?.filter((m) => !gone.has([dayOf(m.date), ...MEASURE_KEYS.map((k) => m[k] ?? 0)].join()));
  return left?.length ? left : undefined;
}
