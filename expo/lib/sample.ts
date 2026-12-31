import { BUILTIN, exerciseName } from "./exercises";
import { newId } from "./id";
import { timeText } from "./reps";
import { DAY, dayKey } from "./stats";
import type { AppState, Measure, Plan, Session } from "./types";

type Row = [exId: string, sets: number, reps: string, weight: number, rest: number];

const A: Row[] = [
  ["bench", 4, "6-8", 60, 120],
  ["row_bb", 4, "8", 50, 120],
  ["ohp_db", 3, "10", 16, 90],
  ["curl_db", 3, "12", 10, 60],
  ["pushdown", 3, "12", 25, 60],
];
const B: Row[] = [
  ["squat", 4, "6-8", 80, 150],
  ["rdl", 3, "10", 70, 120],
  ["leg_press", 3, "12", 140, 90],
  ["calf_stand", 3, "15", 60, 60],
  ["crunch_cable", 3, "15", 30, 60],
];

/** The examples are written once, in the language the app opens in. */
type Say = (it: string, en: string) => string;
const say = (lang: "it" | "en"): Say => (it, en) => (lang === "it" ? it : en);

/** Two routines that show circuits: one that is a single circuit, one that ends on a circuit after plain exercises. */
export function circuitSamples(now: number, lang: "it" | "en"): Plan[] {
  const L = say(lang);
  const item = (exId: string, reps: string, weight?: number, circuit?: string, sets = 3, rest?: number) => ({ id: newId(), exId, sets, reps, ...(weight ? { weight } : {}), ...(rest ? { rest } : {}), ...(circuit ? { circuit } : {}) });
  const full = newId();
  const finisher = newId();
  return [
    {
      id: newId(), shareId: newId(), name: L("Circuito total body", "Full-body circuit"), note: L("Routine di esempio con un circuito", "Example routine with a circuit"), routine: true, updatedAt: now, sample: true,
      days: [{ id: newId(), name: "A", circuits: [{ id: full, rounds: 4, rest: 90 }], items: [item("jump_squat", "15", 0, full), item("pushup", "12", 0, full), item("kb_swing", "15", 16, full), item("mountain", "20", 0, full), item("burpee", "10", 0, full)] }],
    },
    {
      id: newId(), shareId: newId(), name: L("Forza + circuito finale", "Strength + finisher"), note: L("Routine di esempio: esercizi normali e un circuito in chiusura", "Example routine: plain exercises, then a closing circuit"), routine: true, updatedAt: now, sample: true,
      days: [{ id: newId(), name: "A", circuits: [{ id: finisher, rounds: 3, rest: 60 }], items: [item("bench", "6-8", 60, undefined, 4, 120), item("row_bb", "8", 50, undefined, 4, 120), item("squat_goblet", "12", 16, finisher), item("russian", "20", 0, finisher), item("plank", timeText(40 / 60), 0, finisher)] }],
    },
  ];
}

/** Five weeks of believable workouts with an off day or two, so charts and history open with a past. */
export function sampleData(now: number, lang: "it" | "en"): Pick<AppState, "plans" | "sessions" | "measures" | "schedule"> {
  const L = say(lang);
  const split = L("Forza A/B", "Strength A/B");
  const days = [A, B].map((rows, i) => ({
    id: newId(),
    name: i === 0 ? L("A · Parte alta", "A · Upper body") : L("B · Gambe", "B · Legs"),
    items: rows.map(([exId, sets, reps, weight, rest]) => ({ id: newId(), exId, sets, reps, weight, rest })),
  }));
  const plan: Plan = { id: newId(), shareId: newId(), name: split, note: L("Scheda di esempio", "Example plan"), days, updatedAt: now, sample: true };

  const quick: Plan = {
    id: newId(), shareId: newId(), name: L("Braccia veloci", "Quick arms"), routine: true, updatedAt: now, sample: true,
    days: [{ id: newId(), name: "A", items: [["curl_db", "12", 10], ["pushdown", "12", 25], ["ohp_db", "10", 16]].map(([exId, reps, weight]) => ({ id: newId(), exId: exId as string, sets: 3, reps: reps as string, weight: weight as number, rest: 60 })) }],
  };

  const sessions: Session[] = [];
  // Days ago, alternating A and B; a missed week in the middle.
  const ago = [33, 31, 28, 26, 24, 19, 17, 12, 10, 7, 5, 2];
  ago.forEach((d, n) => {
    const which = n % 2;
    const rows = which === 0 ? A : B;
    const start = now - d * DAY - 3 * 3600_000;
    const step = Math.floor(n / 2);
    sessions.push({
      id: newId(),
      title: `${split} · ${days[which].name}`,
      planId: plan.id,
      planShareId: plan.shareId,
      dayId: days[which].id,
      start,
      end: start + (52 + (n % 3) * 6) * 60_000,
      sample: true,
      entries: rows.map(([exId, sets, reps, weight]) => {
        const inc = weight >= 50 ? 2.5 : 1;
        const w = weight + inc * step - (n === 5 ? inc : 0);
        const r = parseInt(reps, 10);
        return {
          exId,
          exName: exerciseName(BUILTIN.find((e) => e.id === exId), lang, exId),
          sets: Array.from({ length: sets }, (_, i) => ({ w, r: Math.max(1, r - (i === sets - 1 ? 1 : 0)), done: true })),
        };
      }),
    });
  });

  const measures: Measure[] = [35, 28, 21, 14, 7, 0].map((d, i) => ({
    id: newId(),
    date: now - d * DAY,
    weight: Math.round((74.8 - i * 0.3 + (i === 3 ? 0.4 : 0)) * 10) / 10,
    ...(i % 2 === 0 ? { waist: 84 - i * 0.4, chest: 100 + i * 0.2, arm: 34 + i * 0.1 } : {}),
    sample: true,
  }));

  return { schedule: { [dayKey(now + DAY)]: { planId: quick.id } }, plans: [plan, quick, ...circuitSamples(now, lang)], sessions: sessions.sort((a, b) => b.start - a.start), measures: measures.sort((a, b) => b.date - a.date) };
}
