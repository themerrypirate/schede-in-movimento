import { describe, expect, test } from "bun:test";

import { dissolve, trainingOf } from "./circuits";
import { setsAs, setTarget, setTimed, startingSets, targetText, unify, vary } from "./set-targets";
import { decodePayload, encodePayload, type PlanPayload } from "./share/codec";
import { importPlan, planToPayload } from "./share/merge";
import type { AppState, Plan, PlanDay, PlanItem } from "./types";

const bench: PlanItem = { id: "i1", exId: "bench", sets: 3, reps: "12", weight: 60, rest: 90 };
const pyramid = setTarget(setTarget(vary(bench, 3), 3, 1, { reps: "10", weight: 65 }), 3, 2, { reps: "8", weight: 70 });
const day: PlanDay = {
  id: "d1", name: "A", circuits: [{ id: "c1", rounds: 4, rest: 60 }],
  items: [pyramid, { id: "i2", exId: "plank", sets: 3, reps: "1 min", circuit: "c1", each: [{ reps: "1 min" }, { reps: "1.5 min" }, { reps: "2 min" }] }, { id: "i3", exId: "pushup", sets: 3, reps: "10", circuit: "c1" }],
};
const done = (w: number, r: number) => ({ w, r, done: true });

describe("a target per set", () => {
  test("each set changes on its own, the shared numbers follow the first", () => {
    expect(pyramid.each).toEqual([{ reps: "12", weight: 60 }, { reps: "10", weight: 65 }, { reps: "8", weight: 70 }]);
    expect(setTarget(pyramid, 3, 0, { reps: "15" }).reps).toBe("15");
    expect(unify(pyramid)).toMatchObject({ reps: "12", weight: 60, each: undefined });
  });

  test("fewer sets hide the last targets without losing them; more repeat the last", () => {
    const two = setTarget({ ...pyramid, sets: 2 }, 2, 0, { reps: "14" });
    expect(two.each?.map((t) => t.reps)).toEqual(["14", "10", "8"]);
    const reps = (sets: number) => trainingOf({ id: "d", name: "", items: [{ ...pyramid, sets }] })[0].each?.map((t) => t.reps);
    expect(reps(2)).toEqual(["12", "10"]);
    expect(reps(5)).toEqual(["12", "10", "8", "8", "8"]);
  });

  test("in a circuit there is a target per round, kept as sets once dissolved", () => {
    expect(trainingOf(day).map((t) => t.each?.map((x) => x.reps))).toEqual([["12", "10", "8"], ["1 min", "1.5 min", "2 min", "2 min"], undefined]);
    expect(dissolve(day, "c1").items.map((i) => i.sets)).toEqual([3, 4, 4]);
  });

  test("the target reads as one line", () => {
    expect(targetText(pyramid.each!)).toBe("60×12  65×10  70×8");
    expect(targetText([{ reps: "12" }, { reps: "8-10" }])).toBe("12 / 8-10");
    expect(targetText([{ reps: "1 min", weight: 5 }, { reps: "0.75 min" }])).toBe("5 kg · 1 min  45 s");
    expect(targetText([{ reps: "10" }, { reps: "max" }])).toBe("10 / max");
  });

  test("a workout starts from the plan, or from last time when it followed the same targets", () => {
    const last = [done(62.5, 12), done(67.5, 10), done(72.5, 7)];
    const nums = (again: boolean, sets = last) => startingSets(pyramid.each!, sets, again).map((x) => [x.w, x.r]);
    expect(nums(false)).toEqual([[60, 12], [65, 10], [70, 8]]);
    expect(nums(true)).toEqual([[62.5, 12], [67.5, 10], [72.5, 7]]);
    // A set was skipped: which one is unknown, so the plan it is.
    expect(nums(true, last.slice(0, 2))).toEqual([[60, 12], [65, 10], [70, 8]]);
    expect(startingSets([{ reps: "12" }, { reps: "1.5 min" }], [done(20, 9)], false)).toEqual([{ w: 20, r: 12, done: false }, { w: 20, r: 0, m: 1.5, done: false }]);
  });
});

test("max starts from last time's number, or empty", () => {
  const each = [{ reps: "10" }, { reps: "max" }];
  expect(startingSets(each, [], false).map((x) => x.r)).toEqual([10, 0]);
  expect(startingSets(each, [done(0, 10), done(0, 14)], false).map((x) => x.r)).toEqual([10, 14]);
  expect(startingSets([{ reps: "max min" }], [], false)).toEqual([{ w: 0, r: 0, m: 0, done: false }]);
});

test("a free exercise switched while training takes last time's numbers only if they were of that kind", () => {
  const sets = [{ w: 5, r: 10, done: false }, { w: 5, r: 10, done: false }];
  expect(setsAs(sets, true, []).map((x) => [x.w, x.r, x.m])).toEqual([[5, 0, 1], [5, 0, 1]]);
  expect(setsAs(sets, true, [{ w: 0, r: 0, m: 0.5, done: true }]).map((x) => x.m)).toEqual([0.5, 0.5]);
  expect(setsAs(setsAs(sets, true, []), false, [{ w: 0, r: 0, m: 0.5, done: true }])).toEqual(sets);
});

test("switched to time, every set is timed", () => {
  expect(setTimed(pyramid, true)).toMatchObject({ reps: "1 min", each: [{ reps: "1 min", weight: 60 }, { reps: "1 min", weight: 65 }, { reps: "1 min", weight: 70 }] });
});

describe("a target per set in share links", () => {
  const state = { plans: [], customExercises: [], settings: { userId: "t1", name: "Luca" } } as unknown as AppState;
  const plan: Plan = { id: "p1", shareId: "s1", name: "Piramide", updatedAt: 1, days: [day] };
  const trip = (p: PlanPayload) => {
    const got = decodePayload(encodePayload(p));
    if (got.t !== "p") throw new Error("wrong type");
    return importPlan({ ...state, settings: { ...state.settings, userId: "c1" } }, got).plans[0].days[0];
  };

  test("they survive the trip, circuits included", () => {
    const got = trip(planToPayload(plan, state));
    expect(trainingOf(got).map((t) => t.each)).toEqual(trainingOf(day).map((t) => t.each));
    expect(got.items.map((i) => i.circuit)).toEqual([undefined, "c1", "c1"]);
  });

  test("per side travels with or without a target per set, and hand-written times arrive as times", () => {
    const items = [{ ...pyramid, side: true }, { id: "i5", exId: "lunge", sets: 3, reps: "30 sec", side: true }, { id: "i6", exId: "curl", sets: 3, reps: "12" }];
    const got = trip(planToPayload({ ...plan, days: [{ id: "d1", name: "A", items }] }, state)).items;
    expect(got.map((i) => [i.reps, i.side, i.each?.length])).toEqual([["12", true, 3], ["0.5 min", true, undefined], ["12", undefined, undefined]]);
  });

  test("the shared numbers stay where an older app reads them, and a damaged list is dropped", () => {
    const p = planToPayload(plan, state);
    expect(p.p.d[0].i[0].slice(0, 6)).toEqual(["bench", 3, "12", 60, 90, ""]);
    p.p.d[0].i[0][7] = "x" as never;
    p.p.d[0].i[1][7] = [[5, "x"], null] as never;
    expect(trip(p).items.map((i) => i.each)).toEqual([undefined, [{ reps: "" }], undefined]);
  });
});
