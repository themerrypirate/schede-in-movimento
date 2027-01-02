import { BUILTIN, exerciseName } from "./exercises";
import { searchExercises } from "./find-exercise";
import { newId } from "./id";
import { matchExercise, nameKey } from "./other-apps";
import { MAX, minutesOf, tidyReps } from "./reps";
import { lastDone } from "./stats";
import type { Equip, Exercise, Plan, PlanItem, Session, SetTarget } from "./types";

// "Crea con l'IA": there is no AI in the app. We write a request that also says how to answer, the person takes it
// to any AI they like, and the answer they paste back is read here, whatever else the AI wrote around it.

export type Goal = "muscle" | "strength" | "fitness";
export type Gear = "gym" | "dumbbells" | "body";
export interface Wish { days: number; goal: Goal; gear: Gear; more: string; /** Adds the kilos lifted last, by exercise. */ loads: boolean }

const GEAR: Record<Gear, Equip[] | null> = { gym: null, dumbbells: ["dumbbell", "body"], body: ["body"] };
/** The exercises Forge names by itself, before the wider catalog: short enough for any AI, and the names are ours to hand out. */
const COMMON = BUILTIN.slice(0, BUILTIN.findIndex((e) => e.id === "calf_press") + 1);
const MAX_LOADS = 30;

/** The exercises done last, each with its heaviest set of that time. */
function loadsOf(sessions: Session[], custom: Exercise[], lang: "it" | "en"): string[] {
  const seen = new Map<string, string>();
  for (const s of [...sessions].filter((x) => !x.sample).sort((a, b) => b.start - a.start)) {
    for (const e of s.entries) {
      if (seen.has(e.exId) || seen.size >= MAX_LOADS) continue;
      const top = lastDone([s], e.exId).filter((x) => x.w > 0 && x.r > 0).sort((a, b) => b.w - a.w || b.r - a.r)[0];
      if (!top) continue;
      const ex = BUILTIN.find((x) => x.id === e.exId) ?? custom.find((x) => x.id === e.exId);
      seen.set(e.exId, `${exerciseName(ex, lang, e.exName)}: ${Math.round(top.w * 100) / 100} kg × ${top.r}`);
    }
  }
  return [...seen.values()];
}
export const hasLoads = (sessions: Session[]): boolean => loadsOf(sessions, [], "en").length > 0;

export function aiRequest(wish: Wish, state: { sessions: Session[]; customExercises: Exercise[] }, lang: "it" | "en"): string {
  const L = (it: string, en: string) => (lang === "it" ? it : en);
  const tools = GEAR[wish.gear];
  const names = COMMON.filter((e) => !tools || tools.includes(e.equip)).map((e) => exerciseName(e, lang));
  const loads = wish.loads ? loadsOf(state.sessions, state.customExercises, lang) : [];
  const goal = { muscle: L("aumentare la massa muscolare", "build muscle"), strength: L("aumentare la forza", "get stronger"), fitness: L("rimettersi in forma", "get fit") }[wish.goal];
  const gear = { gym: L("palestra completa", "a full gym"), dumbbells: L("solo manubri e corpo libero", "dumbbells and bodyweight only"), body: L("solo corpo libero", "bodyweight only") }[wish.gear];
  const example = {
    name: L("Nome della scheda", "Plan name"),
    days: [{
      name: L("Giorno A", "Day A"),
      exercises: [
        { name: names[0], sets: 4, reps: "8-10", ...(loads.length ? { kg: 40 } : {}), rest: 90, note: "" },
        { name: "Plank", sets: 3, reps: "45 sec", rest: 60, note: "" },
      ],
    }],
  };
  return [
    L("Preparami una scheda di allenamento.", "Write me a workout plan."),
    [
      L(`- Giorni a settimana: ${wish.days}`, `- Days a week: ${wish.days}`),
      L(`- Obiettivo: ${goal}`, `- Goal: ${goal}`),
      L(`- Attrezzatura: ${gear}`, `- Equipment: ${gear}`),
      ...(wish.more.trim() ? [L(`- Altro: ${wish.more.trim()}`, `- Also: ${wish.more.trim()}`)] : []),
    ].join("\n"),
    ...(loads.length ? [`${L("I miei ultimi carichi:", "My latest loads:")}\n${loads.map((x) => `- ${x}`).join("\n")}`] : []),
    `${L("Usa se puoi questi esercizi, con il nome scritto identico:", "Use these exercises when you can, with the name written exactly like this:")}\n${names.join("; ")}.\n${L("Se ne serve un altro, usa il suo nome più comune.", "If another one is needed, use its most common name.")}`,
    `${L("Rispondi solo con un blocco di codice JSON fatto così, con tutti i giorni:", "Answer only with a JSON code block like this one, with every day:")}\n\`\`\`json\n${JSON.stringify(example, null, 1)}\n\`\`\``,
    [
      L('- "reps": ripetizioni ("10", "8-10", "max") o un tempo ("45 sec").', '- "reps": repetitions ("10", "8-10", "max") or a time ("45 sec").'),
      L('- "rest": secondi di recupero.', '- "rest": seconds of rest.'),
      loads.length ? L('- "kg": il peso da usare; toglilo se non lo sai.', '- "kg": the weight to use; leave it out if you are not sure.') : L("- Non indicare i pesi.", "- Don't give any weights."),
      L('- "perSide": true se le ripetizioni sono per lato.', '- "perSide": true when the repetitions are for each side.'),
      L('- "note": un consiglio breve, o vuoto.', '- "note": a short tip, or empty.'),
    ].join("\n"),
  ].join("\n\n");
}

// ---- the answer

export interface DraftItem { /** What the AI called it. */ said: string; /** Ours; missing when we don't know which one it is. */ exId?: string; sets: number; reps: string; weight?: number; rest?: number; side?: boolean; note?: string }
export interface Draft { name: string; days: { name: string; items: DraftItem[] }[] }
/** "cut": it holds a plan that stops halfway, so the rest must be copied too. */
export type Answer = { draft: Draft } | { error: "none" | "cut" };

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x);
const MAX_DAYS = 14, MAX_ITEMS = 40, MAX_SETS = 20;

/** The first of these fields that is there, however it is written: "perSide", "per_side", "Per side". */
function field(o: Obj, ...names: string[]): unknown {
  const plain = (k: string) => k.toLowerCase().replace(/[^a-z]/g, "");
  for (const n of names) for (const k of Object.keys(o)) if (plain(k) === n && o[k] != null) return o[k];
  return undefined;
}
const text = (x: unknown, max: number): string => (typeof x === "string" || typeof x === "number" ? String(x).replace(/\s+/g, " ").trim().slice(0, max) : "");
function number(x: unknown): number | undefined {
  const n = typeof x === "number" ? x : typeof x === "string" ? parseFloat(x.replace(",", ".").replace(/^[^\d-]+/, "")) : NaN;
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/** Every balanced {...} or [...] in the text, from the outermost; `open` when the last one never closes. A bracket left open in a sentence is not one. */
function blocks(t: string): { found: string[]; open: boolean } {
  const found: string[] = [];
  let open = false;
  for (let i = 0; i < t.length; i++) {
    if (t[i] !== "{" && t[i] !== "[") continue;
    let depth = 0, quoted = false, end = -1;
    for (let j = i; j < t.length; j++) {
      const c = t[j];
      if (quoted) { if (c === "\\") j++; else if (c === '"') quoted = false; }
      else if (c === '"') quoted = true;
      else if (c === "{" || c === "[") depth++;
      else if ((c === "}" || c === "]") && --depth === 0) { end = j; break; }
    }
    if (end < 0) {
      if (!/^[{[]\s*["{[]/.test(t.slice(i, i + 200))) continue;
      open = true;
      break;
    }
    found.push(t.slice(i, end + 1));
    i = end;
  }
  return { found, open };
}

/** What AIs and phones get wrong most: comments, a comma too many, a line broken inside a text. Only tried when the text is not valid as it is. */
function parse(t: string): unknown {
  // Texts are matched first, so what looks like a comment inside one stays.
  const mended = () => t
    .replace(/"(?:\\[^]|[^"\\])*"|\/\/.*|\/\*[^]*?\*\//g, (x) => (x[0] === '"' ? x.replace(/[\u0000-\u001f]+/g, " ") : ""))
    .replace(/"(?:\\.|[^"\\])*"|,(?=\s*[}\]])/g, (x) => (x === "," ? "" : x));
  for (const s of [() => t, mended]) {
    try { return JSON.parse(s()); } catch { /* the next one */ }
  }
  return undefined;
}

const SMALL = new Set("con a al allo alla ai agli alle da dal dalla di del della dei su sul sulla in per il lo la le i gli un una the with on a an of".split(" "));
const TOOLS_IT: [RegExp, Equip][] = [[/\bbilanciere\b/, "barbell"], [/\bmanubri(o)?\b/, "dumbbell"], [/\bcav[io]\b/, "cable"], [/\bmacchin(a|e)\b/, "machine"], [/\bcorpo libero\b/, "body"]];
const loose = (name: string) => nameKey(name.toLowerCase().replace(/[()]/g, " ").split(/[\s'’]+/).filter((w) => !SMALL.has(w)).join(" "));
let byLoose: Map<string, Exercise> | null = null;

/** Only when it is sure: a wrong exercise is worse than asking. */
function findByName(name: string, custom: Exercise[]): Exercise | undefined {
  const key = nameKey(name);
  const exact = key ? custom.find((e) => nameKey(e.name ?? "") === key) ?? matchExercise(name) : undefined;
  if (exact) return exact;
  if (!byLoose) {
    byLoose = new Map();
    for (const e of BUILTIN) for (const n of [e.it, e.en]) if (n && !byLoose.has(loose(n))) byLoose.set(loose(n), e);
  }
  const all = byLoose;
  const same = all.get(loose(name));
  if (same) return same;
  // "Panca piana con bilanciere" is our "Panca piana", because ours is done with a barbell.
  const low = name.toLowerCase();
  const tool = TOOLS_IT.find(([r]) => r.test(low));
  const bare = tool ? all.get(loose(low.replace(tool[0], " "))) : undefined;
  return bare && bare.equip === tool?.[1] ? bare : undefined;
}

/** What to look for when the name is not ours: as many of its first words as find something. */
export function searchFor(said: string, all: Exercise[], lang: "it" | "en"): string {
  const words = said.replace(/[()]/g, " ").split(/\s+/).filter((w) => w && !SMALL.has(w.toLowerCase()));
  for (let n = words.length; n > 0; n--) {
    const q = words.slice(0, n).join(" ");
    if (searchExercises(all, q, lang).length) return q;
  }
  return "";
}

/** "12/10/8": a number for each set. */
const STEPS = /^\d+(?:\s*\/\s*\d+)+$/;
const FAILURE = /cedimento|failure|amrap|esaurimento/i;
const SIDE = /\s*(?:\(?\s*(?:per|each|\/)\s*(?:lato|gamba|braccio|side|leg|arm|lato)\s*\)?)/i;

function readItem(x: unknown, custom: Exercise[]): DraftItem | undefined {
  const o: Obj = typeof x === "string" ? { name: x } : isObj(x) ? x : {};
  const said = text(field(o, "name", "exercise", "esercizio", "nome"), 80);
  if (!said) return undefined;
  const wanted = field(o, "reps", "repetitions", "ripetizioni", "rep", "time", "duration", "tempo", "durata");
  const asked = text(Array.isArray(wanted) ? wanted.join("/") : wanted, 60);
  const plain = asked.replace(SIDE, "").replace(/\s*(?:reps?|ripetizioni|rip\.?)$/i, "").replace(/(\d)\s*(?:[-–—]|to|a)\s*(\d)/, "$1-$2").trim();
  const range = FAILURE.test(plain) && !/\d/.test(plain) ? MAX : plain;
  const ex = findByName(said, custom);
  const rest = field(o, "rest", "restseconds", "restsec", "recupero", "pausa");
  const time = typeof rest === "string" ? minutesOf(rest) : undefined;
  const pause = time !== undefined ? time * 60 : number(rest);
  const weight = number(field(o, "kg", "weight", "weightkg", "peso"));
  const side = field(o, "perside", "side", "perlato");
  const note = text(field(o, "note", "notes", "tip"), 300);
  const sets = number(field(o, "sets", "serie", "set"));
  return {
    said,
    ...(ex ? { exId: ex.id } : {}),
    sets: Math.min(MAX_SETS, Math.max(1, Math.round(sets ?? (STEPS.test(range) ? range.split("/").length : ex?.sets ?? 3)))),
    reps: range ? tidyReps(range) : ex?.minutes ? tidyReps(`${ex.minutes} min`) : "10",
    ...(weight ? { weight: Math.min(999, Math.round(weight * 100) / 100) } : {}),
    ...(pause ? { rest: Math.min(900, Math.round(pause)) } : {}),
    ...(side === true || side === "true" || SIDE.test(asked) ? { side: true } : {}),
    ...(note ? { note } : {}),
  };
}

const listOf = (o: Obj, ...names: string[]): unknown[] | undefined => {
  const x = field(o, ...names);
  return Array.isArray(x) ? x : undefined;
};
/** A circuit or a superset written as one more list gives its exercises, with its rounds as their sets. */
const exercisesOf = (o: Obj): unknown[] | undefined =>
  listOf(o, "exercises", "esercizi", "items")?.flatMap((x) => {
    const inner = isObj(x) ? listOf(x, "exercises", "esercizi", "items") : undefined;
    const rounds = inner && field(x as Obj, "rounds", "giri", "sets", "serie");
    return inner ? inner.map((y) => (isObj(y) && rounds != null && field(y, "sets", "serie", "set") == null ? { ...y, sets: rounds } : y)) : [x];
  });

function readDraft(data: unknown, custom: Exercise[]): Draft | undefined {
  let top = isObj(data) ? data : {};
  // Some wrap it all in one more field: {"plan": {...}}.
  const inner = field(top, "plan", "scheda", "workoutplan", "program");
  if (isObj(inner)) top = inner;
  const days = Array.isArray(data) ? data : listOf(top, "days", "giorni", "workouts") ?? (exercisesOf(top) ? [top] : []);
  const read = days.slice(0, MAX_DAYS).filter(isObj).map((d, i) => ({
    name: text(field(d, "name", "day", "nome", "giorno", "title"), 60) || String.fromCharCode(65 + i),
    items: (exercisesOf(d) ?? []).slice(0, MAX_ITEMS).flatMap((x) => readItem(x, custom) ?? []),
  })).filter((d) => d.items.length);
  return read.length ? { name: days[0] === top ? read[0].name : text(field(top, "name", "nome", "title"), 60), days: read } : undefined;
}

export function readAnswer(answer: string, custom: Exercise[]): Answer {
  // Copied from a page, the quotes around names may have become curly.
  const straight = answer.replace(/[\u201c\u201d\u201e]/g, '"').replace(/\u00a0/g, " ");
  let cut = false;
  for (const t of answer === straight ? [answer] : [answer, straight]) {
    const { found, open } = blocks(t);
    const drafts = found.flatMap((b) => readDraft(parse(b), custom) ?? []);
    const [first] = drafts;
    // One block per day, instead of one with all of them; two whole plans are a choice, and the first one is taken.
    const split = drafts.length > 1 && drafts.every((d) => d.days.length === 1) && new Set(drafts.map((d) => d.days[0].name)).size === drafts.length;
    if (first) return { draft: split ? { ...first, days: drafts.flatMap((d) => d.days).slice(0, MAX_DAYS) } : first };
    if (open && /"(?:days|giorni|exercises|esercizi)"/i.test(t)) cut = true;
  }
  return { error: cut ? "cut" : "none" };
}

/** One target per set when the repetitions go "12/10/8" and there are as many sets. */
function stepped(item: Omit<DraftItem, "said" | "exId">): Omit<DraftItem, "said" | "exId"> & { each?: SetTarget[] } {
  const steps = STEPS.test(item.reps) ? item.reps.split("/").map((x) => x.trim()) : [];
  if (steps.length !== item.sets) return item;
  return { ...item, reps: steps[0], each: steps.map((reps) => ({ reps, ...(item.weight ? { weight: item.weight } : {}) })) };
}

/** The plan to save: exercises nobody recognised are left out, and so are days left empty by that. */
export function draftPlan(draft: Draft, fallback: string, now = Date.now()): Plan {
  return {
    id: newId(),
    shareId: newId(),
    name: draft.name || fallback,
    updatedAt: now,
    receivedAt: now,
    days: draft.days.map((d) => ({
      id: newId(),
      name: d.name,
      items: d.items.flatMap(({ said: _, exId, ...rest }): PlanItem[] => (exId ? [{ id: newId(), exId, ...stepped(rest) }] : [])),
    })).filter((d) => d.items.length),
  };
}
