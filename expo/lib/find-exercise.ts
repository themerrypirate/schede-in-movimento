import type { Equip, Exercise, MuscleId } from "./types";

// What people type is not always the name on screen: "bench press" in Italian, "squat bulgaro" for "Affondi bulgari", "curl bicipiti".

const MUSCLE_WORDS: Record<MuscleId, string> = {
  chest: "petto pettorali chest pecs",
  back: "schiena dorso dorsali trapezio back lats traps",
  shoulders: "spalle deltoidi shoulders delts",
  biceps: "bicipiti braccia biceps arms",
  triceps: "tricipiti braccia triceps arms",
  forearms: "avambracci polsi forearms",
  abs: "addominali addome pancia abs core",
  glutes: "glutei glutes",
  quads: "quadricipiti cosce gambe quads legs",
  hamstrings: "femorali cosce gambe hamstrings legs",
  calves: "polpacci gambe calves legs",
};
const EQUIP_WORDS: Record<Equip, string> = {
  barbell: "bilanciere barbell",
  dumbbell: "manubri dumbbell",
  machine: "macchina machine",
  cable: "cavi cable",
  band: "elastico band",
  kettlebell: "kettlebell ghiria",
  body: "corpo libero bodyweight",
  other: "",
};
/** Common gym names that are in neither of ours; matched against the two names of an exercise. */
const ALSO: [name: RegExp, words: string][] = [
  [/romanian deadlift/, "rdl"],
  [/overhead press|shoulder press/, "ohp lento avanti spinte distensioni"],
  [/bench press|dumbbell press|chest press/, "spinte distensioni"],
  [/push up/, "flessioni"],
  [/smith/, "multipower"],
  [/treadmill/, "tapis roulant"],
  [/bike|cycling/, "cyclette bici"],
  [/skull crusher/, "estensioni bilanciere"],
  [/pulldown/, "trazioni lat"],
  [/split squat/, "squat"],
];

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
/** "bulgaro" also finds "bulgari", "squats" finds "squat": the ending of a longer word is not what is being looked for. */
const stem = (w: string) => (w.length > 4 ? w.replace(/(?:[aeiou]|s)$/, "") : w);
/** With the words also run together, so "pullup" and "pull up" are the same. */
const both = (name: string) => `${name} ${name.replace(/ /g, "")}`;

/** One or two letters ("up") only where a word begins: inside others they are everywhere. */
const has = (text: string, w: string) => (w.length > 2 ? text.includes(w) : ` ${text}`.includes(` ${w}`));

interface Texts { it: string; en: string; also: string }
const cache = new WeakMap<Exercise, Texts>();
function textsOf(e: Exercise): Texts {
  let t = cache.get(e);
  if (!t) {
    const it = plain(e.name ?? e.it ?? "");
    const en = plain(e.name ?? e.en ?? "");
    const own = (e.tools ?? []).map((x) => (x in EQUIP_WORDS ? EQUIP_WORDS[x as Equip] : plain(x)));
    const also = [MUSCLE_WORDS[e.muscle], EQUIP_WORDS[e.equip], ...own, ...ALSO.filter(([name]) => name.test(en)).map(([, words]) => words)].join(" ");
    t = { it: both(it), en: both(en), also };
    cache.set(e, t);
  }
  return t;
}

/**
 * Every typed word must be found, in any order. First the exercises whose name on screen holds them all, then those found
 * by their name in the other language, last those found through their muscle, their tool or another common name.
 */
export function searchExercises(all: Exercise[], q: string, lang: "it" | "en"): Exercise[] {
  const words = plain(q).split(" ").filter(Boolean);
  if (!words.length) return all;
  const stems = words.map(stem);
  const found: Exercise[][] = [[], [], [], []];
  for (const e of all) {
    const t = textsOf(e);
    const shown = lang === "it" ? t.it : t.en;
    const names = `${t.it} ${t.en}`;
    const rest = `${names} ${t.also}`;
    const rank = words.every((w) => has(shown, w)) ? 0 : stems.every((w) => has(shown, w)) ? 1 : stems.every((w) => has(names, w)) ? 2 : stems.every((w) => has(rest, w)) ? 3 : -1;
    if (rank >= 0) found[rank].push(e);
  }
  return found.flat();
}
