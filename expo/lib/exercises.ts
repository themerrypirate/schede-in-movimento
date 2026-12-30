import catalog from "./catalog.json";
import type { Equip, Exercise, ExerciseKind, MuscleId } from "./types";

export const MUSCLES: MuscleId[] = [
  "chest", "back", "shoulders", "biceps", "triceps", "forearms", "abs", "glutes", "quads", "hamstrings", "calves",
];

type Row = [id: string, it: string, en: string, muscle: MuscleId, equip: Equip, second?: MuscleId[]];

const rows: Row[] = [
  ["bench", "Panca piana", "Bench press", "chest", "barbell", ["triceps", "shoulders"]],
  ["bench_inc", "Panca inclinata", "Incline bench press", "chest", "barbell", ["shoulders", "triceps"]],
  ["bench_db", "Panca piana manubri", "Dumbbell bench press", "chest", "dumbbell", ["triceps", "shoulders"]],
  ["bench_inc_db", "Panca inclinata manubri", "Incline dumbbell press", "chest", "dumbbell", ["shoulders", "triceps"]],
  ["fly_db", "Croci manubri", "Dumbbell fly", "chest", "dumbbell"],
  ["fly_cable", "Croci ai cavi", "Cable crossover", "chest", "cable"],
  ["chest_press", "Chest press", "Chest press machine", "chest", "machine", ["triceps"]],
  ["pec_deck", "Pectoral machine", "Pec deck", "chest", "machine"],
  ["pushup", "Piegamenti", "Push-up", "chest", "body", ["triceps", "shoulders"]],
  ["dips", "Dip alle parallele", "Dips", "chest", "body", ["triceps", "shoulders"]],
  ["pullup", "Trazioni alla sbarra", "Pull-up", "back", "body", ["biceps"]],
  ["chinup", "Trazioni presa supina", "Chin-up", "back", "body", ["biceps"]],
  ["lat_pull", "Lat machine", "Lat pulldown", "back", "cable", ["biceps"]],
  ["row_bb", "Rematore bilanciere", "Barbell row", "back", "barbell", ["biceps"]],
  ["row_db", "Rematore manubrio", "Dumbbell row", "back", "dumbbell", ["biceps"]],
  ["row_cable", "Pulley basso", "Seated cable row", "back", "cable", ["biceps"]],
  ["row_tbar", "T-bar row", "T-bar row", "back", "barbell", ["biceps"]],
  ["deadlift", "Stacco da terra", "Deadlift", "back", "barbell", ["glutes", "hamstrings"]],
  ["pullover", "Pullover ai cavi", "Cable pullover", "back", "cable"],
  ["hyper", "Iperestensioni", "Back extension", "back", "body", ["glutes", "hamstrings"]],
  ["shrug", "Scrollate", "Shrug", "back", "dumbbell"],
  ["ohp", "Military press", "Overhead press", "shoulders", "barbell", ["triceps"]],
  ["ohp_db", "Lento avanti manubri", "Dumbbell shoulder press", "shoulders", "dumbbell", ["triceps"]],
  ["arnold", "Arnold press", "Arnold press", "shoulders", "dumbbell", ["triceps"]],
  ["lat_raise", "Alzate laterali", "Lateral raise", "shoulders", "dumbbell"],
  ["lat_raise_cable", "Alzate laterali ai cavi", "Cable lateral raise", "shoulders", "cable"],
  ["front_raise", "Alzate frontali", "Front raise", "shoulders", "dumbbell"],
  ["rear_fly", "Alzate posteriori", "Rear delt fly", "shoulders", "dumbbell", ["back"]],
  ["face_pull", "Face pull", "Face pull", "shoulders", "cable", ["back"]],
  ["upright_row", "Tirate al mento", "Upright row", "shoulders", "barbell"],
  ["curl_bb", "Curl bilanciere", "Barbell curl", "biceps", "barbell", ["forearms"]],
  ["curl_db", "Curl manubri", "Dumbbell curl", "biceps", "dumbbell", ["forearms"]],
  ["curl_hammer", "Curl a martello", "Hammer curl", "biceps", "dumbbell", ["forearms"]],
  ["curl_incline", "Curl su panca inclinata", "Incline dumbbell curl", "biceps", "dumbbell"],
  ["curl_preacher", "Curl alla panca Scott", "Preacher curl", "biceps", "barbell"],
  ["curl_cable", "Curl ai cavi", "Cable curl", "biceps", "cable"],
  ["curl_conc", "Curl di concentrazione", "Concentration curl", "biceps", "dumbbell"],
  ["pushdown", "Push down ai cavi", "Triceps pushdown", "triceps", "cable"],
  ["pushdown_rope", "Push down con corda", "Rope pushdown", "triceps", "cable"],
  ["skull", "French press", "Skull crusher", "triceps", "barbell"],
  ["tri_oh", "Estensioni sopra la testa", "Overhead triceps extension", "triceps", "dumbbell"],
  ["bench_close", "Panca presa stretta", "Close-grip bench press", "triceps", "barbell", ["chest"]],
  ["kickback", "Kickback", "Triceps kickback", "triceps", "dumbbell"],
  ["dips_bench", "Dip su panca", "Bench dips", "triceps", "body"],
  ["wrist_curl", "Curl polsi", "Wrist curl", "forearms", "barbell"],
  ["wrist_ext", "Estensioni polsi", "Reverse wrist curl", "forearms", "barbell"],
  ["farmer", "Farmer walk", "Farmer's walk", "forearms", "dumbbell"],
  ["crunch", "Crunch", "Crunch", "abs", "body"],
  ["crunch_cable", "Crunch ai cavi", "Cable crunch", "abs", "cable"],
  ["leg_raise", "Sollevamento gambe", "Hanging leg raise", "abs", "body"],
  ["plank", "Plank", "Plank", "abs", "body"],
  ["russian", "Russian twist", "Russian twist", "abs", "body"],
  ["ab_wheel", "Ab wheel", "Ab wheel rollout", "abs", "other"],
  ["squat", "Squat", "Back squat", "quads", "barbell", ["glutes", "hamstrings"]],
  ["squat_front", "Front squat", "Front squat", "quads", "barbell", ["glutes"]],
  ["squat_goblet", "Goblet squat", "Goblet squat", "quads", "dumbbell", ["glutes"]],
  ["leg_press", "Leg press", "Leg press", "quads", "machine", ["glutes"]],
  ["hack", "Hack squat", "Hack squat", "quads", "machine", ["glutes"]],
  ["leg_ext", "Leg extension", "Leg extension", "quads", "machine"],
  ["lunge", "Affondi", "Lunge", "quads", "dumbbell", ["glutes", "hamstrings"]],
  ["bulgarian", "Affondi bulgari", "Bulgarian split squat", "quads", "dumbbell", ["glutes"]],
  ["rdl", "Stacco rumeno", "Romanian deadlift", "hamstrings", "barbell", ["glutes", "back"]],
  ["leg_curl", "Leg curl sdraiato", "Lying leg curl", "hamstrings", "machine"],
  ["leg_curl_seat", "Leg curl seduto", "Seated leg curl", "hamstrings", "machine"],
  ["good_morning", "Good morning", "Good morning", "hamstrings", "barbell", ["glutes", "back"]],
  ["hip_thrust", "Hip thrust", "Hip thrust", "glutes", "barbell", ["hamstrings"]],
  ["glute_bridge", "Ponte glutei", "Glute bridge", "glutes", "body", ["hamstrings"]],
  ["glute_kick", "Slanci ai cavi", "Cable kickback", "glutes", "cable"],
  ["abductor", "Abductor machine", "Hip abduction", "glutes", "machine"],
  ["jump_squat", "Squat con salto", "Jump squat", "quads", "body", ["glutes", "calves"]],
  ["burpee", "Burpee", "Burpee", "quads", "body", ["chest", "shoulders"]],
  ["mountain", "Mountain climber", "Mountain climber", "abs", "body", ["shoulders"]],
  ["kb_swing", "Kettlebell swing", "Kettlebell swing", "glutes", "kettlebell", ["hamstrings", "back"]],
  ["calf_stand", "Calf in piedi", "Standing calf raise", "calves", "machine"],
  ["calf_seat", "Calf seduto", "Seated calf raise", "calves", "machine"],
  ["calf_press", "Calf alla pressa", "Leg press calf raise", "calves", "machine"],
];

type CatalogRow = [id: string, it: string, en: string, muscle: MuscleId, equip: Equip, second?: MuscleId[], timed?: boolean];

/** A timed exercise starts with minutes: one 10 minute set of cardio, a minute per set for holds and stretches. */
function fromCatalog(list: unknown, kind?: ExerciseKind): Exercise[] {
  return (list as CatalogRow[]).map(([id, it, en, muscle, equip, second, timed]) => ({
    id, it, en, muscle, equip, second,
    ...(kind ? { kind, sets: kind === "cardio" ? 1 : 2 } : {}),
    ...(timed ? { minutes: kind === "cardio" ? 10 : 1 } : {}),
  }));
}

/** The common exercises come first in every list, then the wider catalog: strength, cardio, stretching. */
export const BUILTIN: Exercise[] = [
  ...rows.map(([id, it, en, muscle, equip, second]): Exercise => ({ id, it, en, muscle, equip, second })),
  ...fromCatalog(catalog.strength),
  ...fromCatalog(catalog.cardio, "cardio"),
  ...fromCatalog(catalog.stretch, "stretch"),
];
const byId = new Map(BUILTIN.map((e) => [e.id, e]));

export function findExercise(id: string, custom: Exercise[]): Exercise | undefined {
  return byId.get(id) ?? custom.find((e) => e.id === id);
}

/** The sets, reps and kilos an exercise starts with when added to a workout: its own, else 3 × 10 with no weight. */
export function startOf(e: Exercise | undefined): { sets: number; reps: string; weight?: number } {
  return { sets: e?.sets || 3, reps: e?.minutes ? `${e.minutes} min` : String(e?.reps || 10), ...(e?.weight ? { weight: e.weight } : {}) };
}
/** The same numbers as one line ("3 × 12 · 4 kg"); empty when the exercise has none of its own. */
export function startLabel(e: Exercise | undefined, num: (n: number) => string): string {
  if (!e || !(e.sets || e.reps || e.minutes || e.weight)) return "";
  const s = startOf(e);
  return [e.sets || e.reps || e.minutes ? `${s.sets} × ${s.reps}` : "", s.weight ? `${num(s.weight)} kg` : ""].filter(Boolean).join(" · ");
}

/** True when a target such as "3 × 5 min" counts time, not repetitions. */
export function isTimed(reps: string | undefined): boolean {
  return /\bmin\b/i.test(reps ?? "");
}

/** The minutes in a target such as "3 × 1,5 min"; undefined when it counts repetitions. */
export function minutesOf(target: string | undefined): number | undefined {
  const m = isTimed(target) ? /(\d+(?:[.,]\d+)?)[^×]*$/.exec(target ?? "") : null;
  return m ? parseFloat(m[1].replace(",", ".")) : undefined;
}

export function exerciseName(e: Exercise | undefined, lang: "it" | "en", fallback = "?"): string {
  if (!e) return fallback;
  return e.name ?? (lang === "it" ? e.it : e.en) ?? fallback;
}
