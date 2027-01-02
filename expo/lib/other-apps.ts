import { cleanEffort, effort, type Scale } from "./effort";
import { BUILTIN } from "./exercises";
import { timeText } from "./reps";
import type { AppState, Equip, Exercise, Measure, MeasureKey, MuscleId, Plan, Session, SetLog } from "./types";

// Reads the CSV files other workout apps export (Strong, Hevy, FitNotes, Fitbod, Lyfta, Liftosaur, StrongLifts, or any table with a date and an exercise).
// Those files hold what was done, not the saved routines: these are rebuilt from the workouts that come back.

export type Unit = "kg" | "lb";
export interface ReadWorkout {
  /** Same workout in the same file, same key: importing twice adds nothing. */
  key: string;
  /** Empty when the app gives workouts no name. */
  title: string;
  /** The body parts the app files its exercises under, used as a title when there is none. */
  parts: string[];
  start: number;
  end: number;
  note?: string;
  entries: { name: string; category?: string; note?: string; sets: SetLog[] }[];
}
export type ReadMeasure = { date: number } & Partial<Record<MeasureKey, number>>;
export interface OtherAppFile {
  app: string;
  workouts: ReadWorkout[];
  measures: ReadMeasure[];
  /** The file does not say whether its weights are kilos or pounds; until told, they are as written. */
  askUnit: boolean;
  /** Rows left out because their date or exercise could not be read. */
  unread: number;
}

const LB = 0.45359237;
const round = (n: number) => Math.round(n * 100) / 100;
const MAX_NAME = 120;
const MAX_NOTE = 2000;

// ---- the table
/** Fields may be quoted, and then hold separators, line breaks and doubled quotes. */
export function parseCsv(text: string): string[][] {
  const s = text.replace(/^\uFEFF/, "");
  const head = s.slice(0, (s.search(/[\r\n]/) + 1 || s.length + 1) - 1).replace(/"[^"]*"/g, "");
  const count = (c: string) => head.split(c).length;
  const sep = [",", ";", "\t"].reduce((a, b) => (count(b) > count(a) ? b : a));
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  const endRow = () => {
    row.push(field);
    field = "";
    if (row.some((x) => x.trim())) rows.push(row);
    row = [];
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (s[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === sep) { row.push(field); field = ""; }
    else if (c === "\n") endRow();
    else if (c !== "\r") field += c;
  }
  endRow();
  return rows;
}

const COLUMNS = {
  exercise: ["exercise", "exercise name", "exercise title"],
  date: ["date", "workout date", "start time", "workout datetime"],
  end: ["end time"],
  number: ["workout no"],
  title: ["workout name", "title", "day name", "workout"],
  category: ["category", "body part", "muscle group"],
  kg: ["weight kg", "weight kgs"],
  lb: ["weight lbs", "weight lb"],
  weight: ["weight", "completed weight value"],
  unit: ["weight unit", "completed weight unit"],
  reps: ["reps", "repetitions", "completed reps"],
  order: ["set order"],
  km: ["distance km"],
  meters: ["distance meters", "distance m"],
  miles: ["distance miles"],
  distance: ["distance"],
  distanceUnit: ["distance unit"],
  seconds: ["seconds", "duration seconds", "duration s"],
  time: ["time"],
  length: ["duration", "duration sec"],
  note: ["exercise note", "notes", "note", "comment", "exercise notes"],
  workoutNote: ["workout notes", "description"],
  kind: ["set type"],
  warm: ["iswarmup", "is warmup set"],
  rpe: ["rpe", "completed rpe"],
  rir: ["rir"],
  either: ["rir rpe"],
  measure: ["measurement type"],
  value: ["value"],
  valueUnit: ["unit"],
} as const;
type Column = keyof typeof COLUMNS;

const heading = (h: string) => h.toLowerCase().replace(/#/g, " no ").replace(/[^a-z0-9]+/g, " ").trim();

/** "62.5", "62,5" and "1,250.5"; 0 when there is no number. */
function num(text: string): number {
  const t = text.trim();
  const n = parseFloat(t.includes(".") ? t.replace(/,/g, "") : t.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 1_000_000) : 0;
}

/** A length in seconds from "5400", "1h 30m", "45:10" or "1:30:00". */
function seconds(text: string): number {
  const t = text.trim();
  if (t.includes(":")) return t.split(":").reduce((a, x) => a * 60 + num(x), 0);
  const parts = [...t.matchAll(/(\d+)\s*(h|m|s)/gi)];
  if (parts.length) return parts.reduce((a, [, n, u]) => a + Number(n) * { h: 3600, m: 60, s: 1 }[u.toLowerCase() as "h" | "m" | "s"], 0);
  return num(t);
}

const MONTHS = ["jan|gen", "feb", "mar", "apr", "may|mag", "jun|giu", "jul|lug", "aug|ago", "sep|set", "oct|ott", "nov", "dec|dic"].map((m) => new RegExp(`^(${m})`, "i"));
type DayFirst = boolean | null;

/** Local time from "2026-03-23 13:54:00", "23 Mar 2026, 13:54", "Mar 23, 2026" or, once the order is known, "23/03/2026". A day alone counts from noon. */
function when(text: string, dayFirst: DayFirst): number | null {
  const t = text.trim();
  let y = 0, m = 0, d = 0, rest = "";
  let x = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(.*)$/.exec(t);
  if (x) [y, m, d, rest] = [+x[1], +x[2], +x[3], x[4]];
  else if ((x = /^(\d{1,2})\s+([a-z]{3,})\.?,?\s+(\d{4})(.*)$/i.exec(t))) [y, m, d, rest] = [+x[3], MONTHS.findIndex((r) => r.test(x![2])) + 1, +x[1], x[4]];
  else if ((x = /^([a-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})(.*)$/i.exec(t))) [y, m, d, rest] = [+x[3], MONTHS.findIndex((r) => r.test(x![1])) + 1, +x[2], x[4]];
  else if (dayFirst !== null && (x = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(.*)$/.exec(t))) [y, m, d, rest] = [+x[3], dayFirst ? +x[2] : +x[1], dayFirst ? +x[1] : +x[2], x[4]];
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const c = /(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]m)?/i.exec(rest);
  const hour = !c ? 12 : c[4] ? (+c[1] % 12) + (/p/i.test(c[4]) ? 12 : 0) : +c[1];
  // "…Z" or "… +0000": the time is told for a place, and becomes this phone's own.
  const zone = c && /\d\s*(?:Z|([+-])(\d{2}):?(\d{2}))$/i.exec(rest);
  if (zone) {
    const off = zone[1] ? (+zone[2] * 60 + +zone[3]) * (zone[1] === "-" ? -1 : 1) : 0;
    return Date.UTC(y, m - 1, d, hour, +c[2] - off, c[3] ? +c[3] : 0);
  }
  const date = new Date(y, m - 1, d, hour, c ? +c[2] : 0, c?.[3] ? +c[3] : 0);
  return date.getMonth() === m - 1 ? date.getTime() : null;
}

/** Whether "03/04/2026" starts with the day: some date in the file must prove it, a guess would misplace workouts. */
function orderOf(dates: string[]): DayFirst {
  for (const t of dates) {
    const x = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-]\d{4}/.exec(t);
    if (x && +x[1] > 12) return true;
    if (x && +x[2] > 12) return false;
  }
  return null;
}

/** The body part columns of Hevy's measurements file, and the names Strong gives them; an arm or thigh keeps the first side given. */
const HEVY_MEASURES: [string, MeasureKey][] = [
  ["weight", "weight"], ["fat percent", "fat"], ["chest", "chest"], ["waist", "waist"], ["hips", "hips"],
  ["right bicep", "arm"], ["left bicep", "arm"], ["right thigh", "thigh"], ["left thigh", "thigh"],
];
const STRONG_MEASURES: Record<string, MeasureKey> = {
  weight: "weight", "body fat percentage": "fat", chest: "chest", waist: "waist", hips: "hips",
  "right bicep": "arm", "left bicep": "arm", "right thigh": "thigh", "left thigh": "thigh",
};
const inMetric = (n: number, unit: string) => round(/^lb/i.test(unit) ? n * LB : /^in/i.test(unit) ? n * 2.54 : n);

/** StrongLifts puts all the sets of an exercise on one line ("Set 1 (Reps)", "Set 1 (KG)", "Set 2 (Reps)"…): one line each, like the others. */
function unfold(names: string[], rows: string[][]): { names: string[]; rows: string[][] } {
  const sets = names.flatMap((h, i) => {
    const n = /^set (\d+) reps$/.exec(h)?.[1];
    const w = n ? names.findIndex((x) => x === `set ${n} kg` || x === `set ${n} lb`) : -1;
    return w < 0 ? [] : [[i, w]];
  });
  const date = names.indexOf("date yyyy mm dd");
  if (!sets.length || date < 0) return { names, rows };
  const col = (r: string[], ...keys: string[]) => r[keys.map((k) => names.indexOf(k)).find((i) => i >= 0) ?? -1] ?? "";
  const lb = names[sets[0][1]].endsWith("lb");
  return {
    names: ["date", "end time", "workout name", "exercise", "workout notes", "reps", lb ? "weight lb" : "weight kg"],
    rows: rows.flatMap((r) => {
      const at = (time: string) => (time ? `${r[date]} ${time}` : "");
      return sets
        .filter(([n]) => (r[n] ?? "").trim())
        .map(([n, w]) => [at(col(r, "start time h mm")) || (r[date] ?? ""), at(col(r, "end time h mm")), col(r, "workout name", "workout"), col(r, "exercise"), col(r, "notes"), r[n], r[w] ?? ""]);
    }),
  };
}

/** How hard the set was, when the file says it; a number with no scale is repetitions left up to 5, RPE above. */
function effortIn(rpe: string, rir: string, either: string): string | undefined {
  const read = (scale: Scale, text: string) => (/^\d/.test(text.trim()) ? cleanEffort(effort(scale, Math.round(parseFloat(text.replace(",", ".")) * 2) / 2)) : undefined);
  // An RPE of 0 is an empty field.
  return (num(rpe) ? read("rpe", rpe) : undefined) ?? read("rir", rir) ?? read(num(either) > 5 ? "rpe" : "rir", either);
}

/** Null when the text is not a table of workouts or body measurements. */
export function readOtherApp(text: string): OtherAppFile | null {
  const [head, ...lines] = parseCsv(text);
  if (!head || lines.length === 0) return null;
  const written = head.map(heading);
  const { names, rows } = unfold(written, lines);
  const at = {} as Record<Column, number>;
  for (const key of Object.keys(COLUMNS) as Column[]) {
    at[key] = -1;
    for (const alias of COLUMNS[key]) if (at[key] < 0) at[key] = names.indexOf(alias);
  }
  if (at.date < 0) return null;
  const get = (r: string[], key: Column) => (at[key] < 0 ? "" : (r[at[key]] ?? "").trim());
  const dayFirst = orderOf(rows.map((r) => get(r, "date")));
  let unread = 0;

  if (at.exercise < 0) {
    const byDay = new Map<number, ReadMeasure>();
    const put = (date: number, key: MeasureKey, value: number) => {
      const day = new Date(date).setHours(12, 0, 0, 0);
      const m = byDay.get(day) ?? { date: day };
      if (value > 0 && m[key] == null) m[key] = value;
      if (value > 0) byDay.set(day, m);
    };
    const strong = at.measure >= 0 && at.value >= 0;
    const wide = HEVY_MEASURES.flatMap(([name, key]) =>
      names.flatMap((h, i) => {
        const unit = h === name ? "" : h.startsWith(`${name} `) ? h.slice(name.length + 1) : null;
        return unit === null || !/^(|kgs?|lbs?|cm|in)$/.test(unit) || (key === "weight" && !unit) ? [] : [{ i, key, unit }];
      }),
    );
    for (const r of rows) {
      const date = when(get(r, "date"), dayFirst);
      if (date == null) unread++;
      else if (strong) {
        const key = STRONG_MEASURES[get(r, "measure").toLowerCase()];
        if (key) put(date, key, inMetric(num(get(r, "value")), get(r, "valueUnit")));
      } else for (const c of wide) put(date, c.key, inMetric(num(r[c.i] ?? ""), c.unit));
    }
    if (byDay.size === 0) return null;
    return { app: strong ? "Strong" : names.includes("fat percent") ? "Hevy" : "CSV", workouts: [], measures: [...byDay.values()], askUnit: false, unread };
  }

  const app = names.includes("exercise title") ? "Hevy" : at.order >= 0 ? "Strong" : at.category >= 0 ? "FitNotes" : names !== written ? "StrongLifts" : at.either >= 0 ? "Lyfta" : names.includes("workout datetime") ? "Liftosaur" : names.includes("iswarmup") ? "Fitbod" : "CSV";
  // These were once read as any other file: the same key keeps a second import from doubling them.
  const source = ["Hevy", "Strong", "FitNotes"].includes(app) ? app : "CSV";
  const found = new Map<string, ReadWorkout>();
  let askUnit = false;
  for (const r of rows) {
    // Strong writes pauses and notes as rows of their own, among the sets.
    const order = get(r, "order").toLowerCase();
    if (order === "rest timer") continue;
    const start = when(get(r, "date"), dayFirst);
    const name = get(r, "exercise").replace(/\s+/g, " ").slice(0, MAX_NAME);
    if (start == null || !name) { unread++; continue; }

    const title = get(r, "title").slice(0, MAX_NAME);
    const key = [source, start, get(r, "number"), title].join("|");
    let w = found.get(key);
    if (!w) {
      const end = when(get(r, "end"), dayFirst) ?? start + seconds(get(r, "length")) * 1000;
      const note = get(r, "workoutNote").slice(0, MAX_NOTE);
      // A forgotten workout left open for days is not a workout of days.
      w = { key, title, parts: [], start, end: end >= start && end - start <= 86_400_000 ? end : start, ...(note ? { note } : {}), entries: [] };
      found.set(key, w);
    }
    const category = get(r, "category").slice(0, MAX_NAME);
    if (category && !w.parts.includes(category)) w.parts.push(category);
    let e = w.entries.find((x) => x.name === name);
    if (!e) w.entries.push((e = { name, ...(category ? { category } : {}), sets: [] }));
    const addNote = (t: string) => {
      if (t && !e.note?.split("\n").includes(t)) e.note = (e.note ? `${e.note}\n${t}` : t).slice(0, MAX_NOTE);
    };
    addNote(get(r, "note"));
    if (order === "note") continue;

    const kg = num(get(r, "kg")), lb = num(get(r, "lb")), plain = num(get(r, "weight"));
    const unit = get(r, "unit");
    if (plain && !kg && !lb && !unit) askUnit = true;
    const weight = round(kg || (lb ? lb * LB : inMetric(plain, unit)));
    const reps = Math.round(num(get(r, "reps")));
    const secs = seconds(get(r, "seconds")) || seconds(get(r, "time"));
    // Distances have no field here: they stay readable in the exercise's note.
    const far = get(r, "km") ? [get(r, "km"), "km"] : get(r, "meters") ? [get(r, "meters"), "m"] : get(r, "miles") ? [get(r, "miles"), "mi"] : [get(r, "distance"), get(r, "distanceUnit")];
    if (num(far[0])) addNote(far.join(" ").trim());
    const warm = /warm/i.test(get(r, "kind")) || /^(1|true|yes)$/i.test(get(r, "warm")) || order === "w";
    const hard = effortIn(get(r, "rpe"), get(r, "rir"), get(r, "either"));
    const more = { ...(warm ? { warm } : {}), ...(hard ? { effort: hard } : {}), done: true };
    if (reps) e.sets.push({ w: weight, r: reps, ...more });
    else if (secs) e.sets.push({ w: weight, r: 0, m: Math.max(0.01, round(secs / 60)), ...more });
    else if (weight || num(far[0])) e.sets.push({ w: weight, r: 0, ...more });
  }
  const workouts = [...found.values()]
    .map((w) => ({ ...w, entries: w.entries.filter((e) => e.sets.length > 0) }))
    .filter((w) => w.entries.length > 0)
    .sort((a, b) => b.start - a.start);
  return workouts.length ? { app, workouts, measures: [], askUnit, unread } : null;
}

// ---- exercise names
const JOINS: [RegExp, string][] = [
  [/\b(push|pull|chin|sit|step|muscle|press) up/g, "$1up"], [/\b(push|pull) down/g, "$1down"], [/\bdead lift/g, "deadlift"], [/\bkick back/g, "kickback"],
  [/\bskull crusher/g, "skullcrusher"], [/\bsmith machine/g, "smith"], [/\b(one|single) arm/g, "onearm"], [/\b(one|single) leg/g, "oneleg"], [/\bbent over/g, "bentover"],
  [/\bez bar/g, "ez"], [/\bflyes|\bflies|\bflys/g, "fly"], [/\bdb\b/g, "dumbbell"], [/\bbb\b/g, "barbell"], [/\bkb\b/g, "kettlebell"], [/\bbanded\b/g, "band"],
  [/\bbicep(s)? curl/g, "curl"], [/\bflat\b/g, ""], [/\bbody weight\b/g, "bodyweight"], [/\bplate loaded\b|\bmachine plates\b/g, "machine"],
];
/** The words of a name in a fixed order, so "Curl (Dumbbell)" and "Dumbbell curl" are the same. */
export function nameKey(name: string): string {
  let s = ` ${name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").replace(/[^a-z0-9]+/g, " ")} `.replace(/([a-rt-z])s\b/g, (all, c: string) => (c === "u" ? all : c));
  for (const [from, to] of JOINS) s = s.replace(from, to);
  return [...new Set(s.split(" ").filter(Boolean))].sort().join(" ");
}

/** Usual names in other apps that differ from ours, by our id. Only sure ones: a wrong match would mix two histories. */
const ALIASES: Record<string, string[]> = {
  squat: ["Squat", "Barbell squat", "Full squat (Barbell)"],
  bench_inc_db: ["Incline bench press (Dumbbell)"],
  ohp: ["Standing military press (Barbell)", "Military press", "Shoulder press (Barbell)"],
  ohp_db: ["Overhead press (Dumbbell)"],
  fly_db: ["Chest fly (Dumbbell)"],
  fly_cable: ["Cable fly", "Chest fly (Cable)", "Cable fly crossovers"],
  pec_deck: ["Butterfly (Pec Deck)", "Chest fly (Machine)", "Pec deck (Machine)"],
  dips: ["Chest dip", "Triceps dip", "Parallel bar triceps dip"],
  lat_pull: ["Lat pulldown (Machine)"],
  row_bb: ["Bent over row (Barbell)"],
  row_db: ["Bent over row (Dumbbell)"],
  row_cable: ["Seated row (Cable)", "Seated cable row V grip"],
  row_tbar: ["T bar row"],
  rear_fly: ["Reverse fly (Dumbbell)", "Rear delt reverse fly (Dumbbell)"],
  skull: ["Skullcrusher (Barbell)", "Lying triceps extension (Barbell)"],
  pushdown: ["Triceps pushdown (Cable)", "Triceps pushdown (Cable straight bar)"],
  pushdown_rope: ["Triceps rope pushdown"],
  tri_oh: ["Overhead triceps extension (Dumbbell)", "Triceps extension (Dumbbell)"],
  bench_close: ["Bench press close grip (Barbell)"],
  leg_ext: ["Leg extension (Machine)", "Leg extension machine"],
  abductor: ["Hip abductor (Machine)"],
  hyper: ["Back extension (Hyperextension)", "Hyperextension"],
  ab_wheel: ["Ab wheel"],
  "bodyweight-squat": ["Squat (Bodyweight)"],
  "rowing-machine": ["Rowing", "Rowing (Machine)"],
  running: ["Running (Outdoor)"],
  "treadmill-running": ["Treadmill", "Running (Treadmill)", "Treadmill (Machine)"],
  "jump-rope": ["Skipping", "Skipping rope"],
};

/** The tool words of a name, and the kind of tool they stand for here. */
const TOOLS: [string, Equip][] = [
  ["smith", "machine"], ["barbell", "barbell"], ["ez", "barbell"], ["dumbbell", "dumbbell"], ["cable", "cable"], ["kettlebell", "kettlebell"],
  ["band", "band"], ["machine", "machine"], ["bodyweight", "body"],
];

const byName = new Map<string, Exercise>();
for (const e of BUILTIN) for (const n of [e.en, e.it]) if (n && !byName.has(nameKey(n))) byName.set(nameKey(n), e);
for (const [id, names] of Object.entries(ALIASES)) {
  const e = BUILTIN.find((x) => x.id === id);
  if (e) for (const n of names) if (!byName.has(nameKey(n))) byName.set(nameKey(n), e);
}

/** The built-in exercise a name stands for; nothing when it is not sure. */
export function matchExercise(name: string): Exercise | undefined {
  const key = nameKey(name);
  const exact = byName.get(key);
  if (exact) return exact;
  const words = key.split(" ");
  // "Bench Press (Barbell)" is our "Bench press", because ours is done with a barbell; "(Smith Machine)" is another exercise.
  const tool = TOOLS.find(([w]) => words.includes(w));
  if (!tool || tool[0] === "smith" || tool[0] === "ez") return undefined;
  const bare = byName.get(words.filter((w) => w !== tool[0]).join(" "));
  return bare?.equip === tool[1] ? bare : undefined;
}

const MUSCLE_WORDS: [RegExp, MuscleId][] = [
  [/calf|calves|polpacc/, "calves"], [/forearm|wrist|grip|avambracc/, "forearms"], [/hamstring|leg curl|romanian|stiff|good morning|femoral/, "hamstrings"],
  [/glute|hip|abduct|adduct|glute[io]/, "glutes"], [/tricep|pushdown|skull|tricip|dip\b/, "triceps"], [/leg|squat|lunge|quad|step|gamb|affond/, "quads"],
  [/bicep|curl|bicip/, "biceps"], [/shoulder|delt|lateral raise|front raise|overhead|military|arnold|spall/, "shoulders"],
  [/chest|bench|fly|pec|push ?up|pett|panca/, "chest"], [/back|row\b|lat\b|pull|chin|deadlift|shrug|trap|schien|dors|remator|stacc/, "back"],
  [/\babs?\b|core|crunch|sit ?up|plank|oblique|addom/, "abs"], [/cardio|run|bike|cycl|walk|treadmill|elliptical/, "quads"], [/arm|bracc/, "biceps"], [/press/, "chest"],
];
/** A best guess the person can correct: from the name first, then from the app's own category. */
function guessMuscle(name: string, category?: string): MuscleId {
  for (const text of [name, category ?? ""]) {
    const hit = MUSCLE_WORDS.find(([r]) => r.test(text.toLowerCase().replace(/-/g, " ")));
    if (hit) return hit[1];
  }
  return "abs";
}

// ---- into the app
function hash(text: string): string {
  let a = 0x811c9dc5, b = 5381;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 16777619);
    b = (Math.imul(b, 33) + text.charCodeAt(i)) | 0;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

/** Names an app gives on its own ("Evening Workout"): not a routine the person made. */
const AUTOMATIC = /^((early |late )?(morning|midday|noon|lunch|afternoon|evening|night) )?workout\b|^(quick|empty|new) workout/i;
const MAX_ROUTINES = 12;
/** How the id of a workout that came from another app starts. */
export const IMPORTED = "i_";

export interface OtherAppResult {
  state: AppState;
  /** Workouts and measurement days added, and those already there. */
  added: number;
  measures: number;
  already: number;
  /** Exercises that are not in the catalog, added to the person's own. */
  exercises: string[];
  routines: string[];
}
export interface OtherAppOptions { unit: Unit; routines: boolean; untitled: string; lang: "it" | "en" }

/** What the app holds after the import. Nothing already there is changed or removed. */
export function addOtherApp(state: AppState, file: OtherAppFile, o: OtherAppOptions): OtherAppResult {
  const factor = file.askUnit && o.unit === "lb" ? LB : 1;
  const own = new Map(state.customExercises.map((e) => [nameKey(e.name ?? ""), e]));
  const created: Exercise[] = [];
  const resolve = (name: string, category?: string): Exercise => {
    const key = nameKey(name) || name;
    const known = own.get(key) ?? matchExercise(name);
    if (known) return known;
    const words = key.split(" ");
    const ex: Exercise = { id: `c_i${hash(key)}`, name, muscle: guessMuscle(name, category), equip: TOOLS.find(([w]) => words.includes(w))?.[1] ?? "other", custom: true };
    own.set(key, ex);
    created.push(ex);
    return ex;
  };

  const held = new Set(state.sessions.map((s) => s.id));
  const fresh: Session[] = [];
  const all = file.workouts.map((w): Session => {
    const id = `${IMPORTED}${hash(w.key)}${w.start.toString(36)}`;
    // Not resolved when already there: a second import must not bring back exercises the person deleted.
    if (held.has(id)) return { id, title: w.title, start: w.start, entries: [] };
    const entries: Session["entries"] = [];
    for (const e of w.entries) {
      const ex = resolve(e.name, e.category);
      const sets = factor === 1 ? e.sets : e.sets.map((x) => ({ ...x, w: round(x.w * factor) }));
      const same = entries.find((x) => x.exId === ex.id);
      if (same) {
        same.sets = [...same.sets, ...sets];
        if (e.note) same.note = same.note ? `${same.note}\n${e.note}` : e.note;
      } else entries.push({ exId: ex.id, exName: ex.name ?? (o.lang === "it" ? ex.it : ex.en) ?? e.name, ...(e.note ? { note: e.note } : {}), sets });
    }
    const s: Session = { id, title: w.title || w.parts.slice(0, 3).join(" · ") || o.untitled, start: w.start, end: w.end, ...(w.note ? { note: w.note } : {}), entries };
    held.add(id);
    fresh.push(s);
    return s;
  });

  // A named workout done at least twice is a routine: it takes the numbers of its last time.
  const routines: Plan[] = [];
  if (o.routines) {
    const taken = new Set(state.plans.map((p) => p.name.trim().toLowerCase()));
    // Rebuilt by an earlier import and renamed since: it is still that routine.
    const rebuilt = new Set(state.plans.map((p) => p.id));
    const times = new Map<string, number>();
    for (const w of file.workouts) times.set(w.title.toLowerCase(), (times.get(w.title.toLowerCase()) ?? 0) + 1);
    file.workouts.forEach((w, i) => {
      const name = w.title.toLowerCase();
      if (!name || AUTOMATIC.test(w.title) || taken.has(name) || (times.get(name) ?? 0) < 2 || routines.length >= MAX_ROUTINES || all[i].entries.length === 0) return;
      taken.add(name);
      const id = `i_r${hash(`${file.app}|${name}`)}`;
      if (rebuilt.has(id)) return;
      routines.push({
        id, shareId: id, name: w.title, routine: true, updatedAt: w.start,
        days: [{
          id: `${id}d`, name: "A",
          items: all[i].entries.map((e, n) => {
            const real = e.sets.some((x) => !x.warm) ? e.sets.filter((x) => !x.warm) : e.sets;
            // The heaviest set, since not every app marks warm-ups.
            const top = real.reduce((a, b) => (b.w > a.w ? b : a));
            return { id: `${id}i${n}`, exId: e.exId, sets: real.length, reps: top.m != null ? timeText(top.m) : String(top.r || 10), ...(top.w ? { weight: top.w } : {}) };
          }),
        }],
      });
    });
  }

  const dayOf = (t: number) => new Date(t).setHours(12, 0, 0, 0);
  const measured = new Set(state.measures.filter((m) => !m.sample).map((m) => dayOf(m.date)));
  const measures = file.measures.filter((m) => !measured.has(m.date)).map((m): Measure => ({ ...m, id: `i_m${m.date.toString(36)}` }));
  const wider = measures.some((m) => Object.keys(m).some((k) => k !== "id" && k !== "date" && k !== "weight"));

  return {
    state: {
      ...state,
      sessions: [...fresh, ...state.sessions].sort((a, b) => b.start - a.start),
      customExercises: created.length ? [...state.customExercises, ...created] : state.customExercises,
      plans: routines.length ? [...routines, ...state.plans] : state.plans,
      measures: measures.length ? [...measures, ...state.measures].sort((a, b) => b.date - a.date) : state.measures,
      settings: wider ? { ...state.settings, allMeasures: true } : state.settings,
    },
    added: fresh.length,
    measures: measures.length,
    already: file.workouts.length - fresh.length + file.measures.length - measures.length,
    exercises: created.map((e) => e.name ?? ""),
    routines: routines.map((p) => p.name),
  };
}
