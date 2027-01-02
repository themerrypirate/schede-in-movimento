import { describe, expect, test } from "bun:test";

import { showTarget } from "./set-targets";
import { dayKey, dayTitle, e1rm, exerciseHistory, fieldNum, fmtDelta, fmtNum, groupShares, lastSets, muscleLoad, nextPlannedDay, parseNum, plannedFor, recordsOf, restDay, sessionReps, sessionSets, sessionVolume, setDecimalComma, setText, some, startOfDay, topExercises, trainedDays, weeklyVolume } from "./stats";
import type { Plan } from "./types";
import type { Session, SetLog } from "./types";

const zero = { chest: 0, back: 0, shoulders: 0, biceps: 0, triceps: 0, forearms: 0, abs: 0, glutes: 0, quads: 0, hamstrings: 0, calves: 0 };

test("muscle sections share the sets in proportion and add up to 1", () => {
  const rows = groupShares({ ...zero, chest: 10, biceps: 3, triceps: 2, quads: 4, glutes: 1 });
  expect(rows[0]).toEqual({ group: "chest", sets: 10, share: 0.5 });
  expect(rows.find((r) => r.group === "arms")?.share).toBe(0.25);
  expect(rows.find((r) => r.group === "legs")?.share).toBe(0.25);
  expect(rows.reduce((a, r) => a + r.share, 0)).toBeCloseTo(1);
});

test("no sets, no proportions", () => {
  expect(groupShares(zero)).toEqual([]);
});

test("a day lights up only for a finished workout", () => {
  const t = new Date(2026, 11, 20, 18).getTime();
  const s = (start: number, end?: number): Session => ({ id: String(start), title: "", start, end, entries: [] });
  const days = trainedDays([s(t, t + 1), s(t + 86_400_000)]);
  expect([...days]).toEqual([startOfDay(t)]);
});

const mk = (id: string, routine: boolean, days: string[]): Plan => ({ id, shareId: id, name: id, updatedAt: 0, ...(routine ? { routine } : {}), days: days.map((d) => ({ id: d, name: d, items: [] })) });
const NOW = new Date(2026, 11, 28, 10).getTime();

test("today shows the routine put on today in the calendar, before the plan", () => {
  const plans = [mk("scheda", false, ["A", "B"]), mk("braccia", true, ["x"])];
  const got = plannedFor(plans, { "2026-12-28": { planId: "braccia" } }, [], NOW);
  expect(got?.plan?.id).toBe("braccia");
  expect(got?.kind).toBe("routine");
});

test("with no routine on today, today shows the plan's next day", () => {
  const plans = [mk("braccia", true, ["x"]), mk("scheda", false, ["A", "B"])];
  const done: Session = { id: "s", title: "", planId: "scheda", dayId: "A", start: NOW - 86_400_000, end: NOW - 86_000_000, entries: [] };
  const got = plannedFor(plans, { "2026-12-29": { planId: "braccia" } }, [done], NOW);
  expect(got?.plan?.id).toBe("scheda");
  expect(got?.day?.id).toBe("B");
});

test("today is empty with no plan and nothing on the calendar, even when routines exist", () => {
  expect(plannedFor([mk("braccia", true, ["x"])], {}, [], NOW)).toBeUndefined();
  expect(plannedFor([mk("braccia", true, ["x"])], { "2026-12-28": { planId: "deleted" } }, [], NOW)).toBeUndefined();
});

test("a routine's next planned day skips the days already past", () => {
  expect(dayKey(NOW)).toBe("2026-12-28");
  expect(nextPlannedDay({ "2026-12-20": { planId: "a" }, "2027-01-03": { planId: "a" }, "2026-12-30": { planId: "a" }, "2026-12-28": { planId: "b" }, "2026-12-29": {} }, NOW)).toEqual({ a: "2026-12-30", b: "2026-12-28" });
});

test("a day of a plan put on today is what today shows, not the plan's next day", () => {
  const plans = [mk("scheda", false, ["A", "B"])];
  const got = plannedFor(plans, { "2026-12-28": { planId: "scheda", dayId: "B" } }, [], NOW);
  expect(got?.kind).toBe("plan");
  expect(got?.day?.id).toBe("B");
});

test("a free workout put on today shows as free, with no plan", () => {
  expect(plannedFor([mk("scheda", false, ["A"])], { "2026-12-28": {} }, [], NOW)).toEqual({ kind: "free" });
});

test("a secondary muscle counts half of each done set, whatever the weight", () => {
  const band = { id: "c1", name: "Tirate elastico", muscle: "back" as const, second: ["biceps" as const, "shoulders" as const], equip: "band" as const, custom: true };
  const session: Session = { id: "s", title: "", start: 10, end: 20, entries: [{ exId: "c1", exName: "", sets: [{ w: 0, r: 15, done: true }, { w: 0, r: 15, done: true }, { w: 0, r: 15, done: false }] }] };
  const load = muscleLoad([session], 0, (id) => (id === "c1" ? band : undefined));
  expect(load).toEqual({ ...zero, back: 2, biceps: 1, shoulders: 1 });
});

test("a day off is a day left empty in a week that is on the calendar", () => {
  const plans = [mk("scheda", false, ["A", "B"])];
  const slot = { planId: "scheda", dayId: "B" };
  expect(restDay(plans, { "2026-12-30": slot }, NOW)).toEqual({ key: "2026-12-30", slot, next: { kind: "plan", plan: plans[0], day: plans[0].days[1] } });
  expect(restDay(plans, { "2026-12-28": slot, "2026-12-30": slot }, NOW)).toBeUndefined();
  expect(restDay(plans, { "2027-01-20": slot }, NOW)).toBeUndefined();
  expect(restDay(plans, { "2026-12-29": { planId: "deleted" } }, NOW)).toBeUndefined();
  expect(restDay(plans, {}, NOW)).toBeUndefined();
});

test("numbers follow the language, and fields keep quarter kilos", () => {
  setDecimalComma(true);
  expect([fmtNum(61.25), fmtNum(14588), fmtNum(1105), fmtNum(-1.5), fieldNum(14588.5), fmtDelta(-1.5), fmtDelta(2), fmtDelta(0)]).toEqual(["61,25", "14.588", "1105", "-1,5", "14588,5", "−1,5", "+2", "0"]);
  expect(parseNum(fieldNum(61.25))).toBe(61.25);
  expect(showTarget("62.5×12  65×10")).toBe("62,5×12  65×10");
  setDecimalComma(false);
  expect([fmtNum(61.25), fmtNum(14588), fmtNum(1234567)]).toEqual(["61.25", "14,588", "1,234,567"]);
  expect([some(1, "giorno", "giorni"), some(0, "giorno", "giorni")]).toEqual(["1 giorno", "0 giorni"]);
});

test("every week of the volume line starts on a Monday, also across a clock change", () => {
  const weeks = weeklyVolume([], 30, new Date(2026, 4, 6).getTime());
  expect(weeks).toHaveLength(30);
  expect(weeks.every((w) => new Date(w.x).getDay() === 1 && new Date(w.x).getHours() === 0)).toBe(true);
});

test("a day done for a time, or with no repetitions, does not bring the estimated max to zero", () => {
  const set = (w: number, r: number, m?: number) => ({ w, r, done: true, ...(m != null ? { m } : {}) });
  const s = (id: string, start: number, ...sets: ReturnType<typeof set>[][]): Session => ({ id, title: "", start, end: start + 1, entries: sets.map((x) => ({ exId: "farmer", exName: "Farmer", sets: x })) });
  expect(e1rm(100, 0)).toBe(0);
  expect(e1rm(100, 1)).toBe(100);
  const rows = topExercises([s("a", 1, [set(30, 10)]), s("b", 2, [set(30, 15)], [set(30, 10)]), s("c", 3, [set(40, 0, 1)])], 5);
  expect(rows).toEqual([{ exId: "farmer", name: "Farmer", count: 2, first: 40, last: 45 }]);
  // No weight, no max to estimate.
  expect(topExercises([s("a", 1, [set(0, 10)])], 5)).toEqual([]);
});

test("a plan just received comes before the one trained last, until another is trained", () => {
  const done: Session = { id: "s", title: "", planId: "vecchia", dayId: "A", start: NOW - 86_400_000, end: NOW - 86_000_000, entries: [] };
  const plans = [mk("vecchia", false, ["A", "B"]), { ...mk("nuova", false, ["A"]), receivedAt: NOW - 1000 }];
  expect(plannedFor(plans, {}, [done], NOW)?.plan?.id).toBe("nuova");
  expect(plannedFor(plans, {}, [{ ...done, start: NOW }, done], NOW)?.plan?.id).toBe("vecchia");
});

describe("workouts without weights", () => {
  const w = (id: string, start: number, exId: string, sets: SetLog[]): Session => ({ id, title: "", start, end: start + 1, entries: [{ exId, exName: exId, sets }] });
  const reps = (n: number, kg = 0): SetLog => ({ w: kg, r: n, done: true });
  test("a set says its repetitions, not zero kilos", () => {
    setDecimalComma(true);
    expect([setText(reps(12)), setText(reps(8, 62.5)), setText({ w: 0, r: 0, m: 1, done: true })]).toEqual(["12 rip", "62,5×8", "1 min"]);
    setDecimalComma(false);
    expect([setText(reps(1)), setText(reps(12))]).toEqual(["1 rep", "12 reps"]);
    expect(sessionReps(w("a", 0, "pullup", [reps(8), reps(7), { ...reps(9), done: false }]))).toBe(15);
  });
  test("a record is more kilos, or more repetitions or time where there are none", () => {
    const old = [w("a", 1, "pullup", [reps(8)]), w("b", 2, "bench", [reps(8, 60)]), w("c", 3, "plank", [{ w: 0, r: 0, m: 1, done: true }])];
    const ids = (s: Session) => recordsOf(s, [...old, s]).map((e) => e.exId);
    expect(ids(w("n", 9, "pullup", [reps(9)]))).toEqual(["pullup"]);
    expect(ids(w("n", 9, "pullup", [reps(8)]))).toEqual([]);
    expect(ids(w("n", 9, "bench", [reps(20, 60)]))).toEqual([]);
    expect(ids(w("n", 9, "bench", [reps(3, 62.5)]))).toEqual(["bench"]);
    expect(ids(w("n", 9, "bench", [reps(30)]))).toEqual([]);
    expect(ids(w("n", 9, "plank", [{ w: 0, r: 0, m: 1.5, done: true }]))).toEqual(["plank"]);
    expect(ids(w("n", 9, "squat", [reps(3, 80)]))).toEqual([]);
  });
  test("an exercise's history carries its best set", () => {
    expect(exerciseHistory([w("a", 1, "pullup", [reps(8), reps(10), reps(6)])], "pullup")[0]).toMatchObject({ reps: 10, top: 0, e1rm: 0 });
  });
});

test("a plan with one day goes by its own name", () => {
  const day = { id: "d", name: "A", items: [] };
  const plan: Plan = { id: "p", shareId: "s", name: "Corpo libero", days: [day], updatedAt: 0 };
  expect(dayTitle(plan, day)).toBe("Corpo libero");
  expect(dayTitle({ ...plan, days: [day, { ...day, id: "e", name: "B" }] }, day)).toBe("A");
});

test("warm-ups are left out of totals, records, charts and the muscle map", () => {
  const day = (id: string, start: number, sets: SetLog[]): Session => ({ id, title: "", start, end: start + 1, entries: [{ exId: "bench", exName: "Panca", sets }] });
  const warm = { w: 100, r: 10, warm: true, done: true }, set = { w: 60, r: 8, done: true };
  const a = day("a", 1000, [set]), b = day("b", 2000, [warm, set]);
  expect([sessionVolume(b), sessionSets(b), sessionReps(b)]).toEqual([480, 1, 8]);
  expect(recordsOf(b, [a, b])).toEqual([]);
  expect(exerciseHistory([b], "bench")[0]).toMatchObject({ top: 60, volume: 480, reps: 8 });
  expect(muscleLoad([b], 0, () => ({ id: "bench", muscle: "chest", equip: "barbell" })).chest).toBe(1);
  expect(lastSets([a, b], "bench")).toEqual([set]);
  expect(exerciseHistory([day("c", 3000, [warm])], "bench")).toEqual([]);
});
