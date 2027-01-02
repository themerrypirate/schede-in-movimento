import { describe, expect, test } from "bun:test";

import { aiRequest, draftPlan, readAnswer, type Wish } from "./ai-plan";
import type { Session } from "./types";

const wish: Wish = { days: 3, goal: "muscle", gear: "gym", more: "", loads: false };
const session = { id: "s", title: "", start: 1, end: 2, entries: [{ exId: "bench", exName: "Panca piana", sets: [{ w: 75, r: 8, done: true }, { w: 90, r: 1, done: false }] }] } as Session;
const state = { sessions: [session], customExercises: [] };
const items = (text: string) => {
  const r = readAnswer(text, []);
  if ("error" in r) throw new Error(r.error);
  return r.draft.days.flatMap((d) => d.items);
};
const one = (ex: object) => items(JSON.stringify({ name: "X", days: [{ name: "A", exercises: [ex] }] }))[0];

describe("request", () => {
  test("is short, and holds loads only when asked", () => {
    const plain = aiRequest(wish, state, "it");
    expect(plain.length).toBeLessThan(4000);
    expect(plain).not.toContain("75 kg");
    const full = aiRequest({ ...wish, loads: true }, state, "it");
    expect(full).toContain("Panca piana: 75 kg × 8");
  });
  test("offers only what can be done with the tools at hand", () => {
    const text = aiRequest({ ...wish, gear: "body" }, state, "it");
    expect(text).toContain("Piegamenti");
    expect(text).not.toContain("Lat machine");
  });
  test("its own example reads back", () => {
    for (const lang of ["it", "en"] as const) for (const gear of ["gym", "dumbbells", "body"] as const) expect(items(aiRequest({ ...wish, gear }, state, lang)).every((i) => i.exId)).toBe(true);
  });
});

describe("answer", () => {
  test("is found among other words, with commas too many and curly quotes", () => {
    expect(items('Ecco {la tua} scheda!\n```json\n{"name":"X","days":[{"name":"A","exercises":[{"name":"Squat","sets":4,"reps":"6-8",},]}]}\n```\nBuon [allenamento]')[0]).toMatchObject({ exId: "squat", sets: 4, reps: "6-8" });
    expect(items("{“name”:“X”,“days”:[{“name”:“A”,“exercises”:[{“name”:“Squat”}]}]}")[0]).toMatchObject({ exId: "squat", sets: 3, reps: "10" });
  });
  test("other shapes: days alone, wrapped, one workout, Italian names of the fields", () => {
    expect(items('[{"name":"A","exercises":[{"name":"Squat"}]}]')).toHaveLength(1);
    expect(items('{"plan":{"days":[{"exercises":["Squat","Crunch"]}]}}')).toHaveLength(2);
    expect(items('{"name":"A","exercises":[{"name":"Squat"}]}')).toHaveLength(1);
    expect(items('{"nome":"X","giorni":[{"nome":"A","esercizi":[{"nome":"Squat","serie":"5","ripetizioni":5,"recupero":"2 min"}]}]}')[0]).toMatchObject({ sets: 5, reps: "5", rest: 120 });
  });
  test("says when it is cut, and when there is no plan", () => {
    expect(readAnswer('{"name":"X","days":[{"name":"A","exercises":[{"name":"Squat"', [])).toEqual({ error: "cut" });
    for (const t of ["", "Certo! Ecco la scheda", "{}", '{"days":[]}', '{"days":"3"}', "[[[", '{"days":[null,{"exercises":[null,{},3]}]}']) expect(readAnswer(t, [])).toEqual({ error: "none" });
  });
  test("numbers: times, sides, kilos, and too many sets", () => {
    expect(one({ name: "Plank", sets: 3, reps: "45 sec", rest: 60 })).toMatchObject({ reps: "0.75 min", rest: 60 });
    expect(one({ name: "Affondi", sets: 300, reps: "10 per lato", kg: "12,5 kg" })).toMatchObject({ sets: 20, reps: "10", side: true, weight: 12.5 });
    expect(one({ name: "Affondi", reps: "8 – 10 reps", perSide: true, kg: 0 })).toEqual({ said: "Affondi", exId: "lunge", sets: 3, reps: "8-10", side: true });
    expect(one({ name: "Piegamenti", reps: "AMRAP" }).reps).toBe("max");
  });
  test("names: ours, the usual ones, and never a guess", () => {
    const id = (name: string) => one({ name }).exId;
    expect(id("Panca piana con bilanciere")).toBe("bench");
    expect(id("Panca piana con manubri")).toBe("bench_db");
    expect(id("Curl con bilanciere")).toBe("curl_bb");
    expect(id("Romanian Deadlift")).toBe("rdl");
    expect(id("Alzate laterali con manubri")).toBe("lat_raise");
    expect(id("Panca piana al multipower")).not.toBe("bench");
    expect(id("Salto della quaglia")).toBeUndefined();
    const mine = { id: "m", name: "Mia pressa", muscle: "quads", equip: "machine", custom: true } as const;
    const r = readAnswer('{"days":[{"exercises":["mia Pressa"]}]}', [mine]);
    expect("draft" in r && r.draft.days[0].items[0].exId).toBe("m");
  });
  test("what is not recognised stays out of the plan, with days left empty", () => {
    const r = readAnswer('{"days":[{"name":"A","exercises":["Squat","Boh"]},{"name":"B","exercises":["Boh"]}]}', []);
    if (!("draft" in r)) throw new Error();
    const p = draftPlan(r.draft, "IA");
    expect(p.name).toBe("IA");
    expect(p.days.map((d) => d.items.map((i) => i.exId))).toEqual([["squat"]]);
    expect("said" in p.days[0].items[0]).toBe(false);
  });
});

const said = (answer: string) => {
  const r = readAnswer(answer, []);
  return "draft" in r ? r.draft.days.map((d) => d.items.map((i) => `${i.exId} ${i.sets}×${i.reps} ${i.rest ?? "-"}`)) : r.error;
};
const day = (items: string, name = "A") => `{"name":"X","days":[{"name":"${name}","exercises":[${items}]}]}`;
const bench = (more: string) => `{"name":"Panca piana","sets":4,${more}}`;
test("comments at the end of a line, broken lines and loose brackets do not hide the plan", () => {
  expect(said(`Ecco:\n{"days":[ // tre giorni\n{"name":"A","exercises":[${bench('"reps":"6–8 ripetizioni","rest":90,"note":"vedi https://x.it, ]"')},/* fine */]}]}`)).toEqual([["bench 4×6-8 90"]]);
  expect(said(day(bench('"reps":"8","note":"riga\nnuova"')))).toEqual([["bench 4×8 -"]]);
  expect(said(`Usa [carichi leggeri\n${day(bench('"reps":"8"'))}`)).toEqual([["bench 4×8 -"]]);
  expect(said(`${day(bench('"reps":"8"')).slice(0, -2)},{"name":"B","exerc`)).toBe("cut");
});
test("a rest in minutes, repetitions set by set, a block per day and a circuit are read for what they say", () => {
  expect(said(day(bench('"reps":"fino a cedimento","rest":"2-3 min"')))).toEqual([["bench 4×max 120"]]);
  expect(said(`${day(bench('"reps":"8"'))}\n${day(bench('"reps":"5"'), "B")}`)).toEqual([["bench 4×8 -"], ["bench 4×5 -"]]);
  expect(said(day('{"name":"Circuito","rounds":3,"exercises":[{"name":"Burpee","reps":"10"},{"name":"Plank","reps":"30 sec"}]}'))).toEqual([["burpee 3×10 -", "plank 3×0.5 min -"]]);
  const r = readAnswer(day(bench('"reps":[12,10,8,6],"kg":50')), []);
  const item = "draft" in r ? draftPlan(r.draft, "").days[0].items[0] : undefined;
  expect([item?.reps, item?.each?.map((t) => `${t.reps}@${t.weight}`)]).toEqual(["12", ["12@50", "10@50", "8@50", "6@50"]]);
});
