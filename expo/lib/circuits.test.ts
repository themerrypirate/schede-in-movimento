import { describe, expect, test } from "bun:test";

import { addToCircuit, blocksOf, changeSets, circuitsOf, dissolve, moveBlockUp, moveItemUp, nextSet, putBack, tidy, trainingOf, withEntry, withoutEntry } from "./circuits";
import { decodePayload, encodePayload } from "./share/codec";
import { importPlan, planToPayload } from "./share/merge";
import type { AppState, Plan, PlanDay, PlanItem, SessionEntry } from "./types";

const it = (id: string, circuit?: string): PlanItem => ({ id, exId: id, sets: 4, reps: "10", rest: 90, ...(circuit ? { circuit } : {}) });
const day: PlanDay = {
  id: "d1", name: "A",
  items: [it("bench"), it("pushup", "c1"), it("lunge", "c1"), it("plank", "c1"), it("curl")],
  circuits: [{ id: "c1", rounds: 3, rest: 75 }],
};
const ids = (d: PlanDay) => d.items.map((i) => i.id);

describe("circuits", () => {
  test("neighbouring exercises of a circuit form one block", () => {
    expect(blocksOf(day).map((b) => [b.circuit?.id ?? "", b.items.length])).toEqual([["", 1], ["c1", 3], ["", 1]]);
  });

  test("in a circuit the rounds are the sets, and only the last exercise rests", () => {
    expect(trainingOf(day).map((t) => [t.item.id, t.sets, t.rest])).toEqual([
      ["bench", 4, 90], ["pushup", 3, 0], ["lunge", 3, 0], ["plank", 3, 75], ["curl", 4, 90],
    ]);
  });

  test("an exercise added to a circuit lands after its last one; a new circuit starts at the end", () => {
    expect(ids(addToCircuit(day, "c1", it("crunch")))).toEqual(["bench", "pushup", "lunge", "plank", "crunch", "curl"]);
    const fresh = addToCircuit(day, "c2", it("squat"));
    expect(ids(fresh)[5]).toBe("squat");
    expect(fresh.circuits?.map((c) => [c.id, c.rounds])).toEqual([["c1", 3], ["c2", 3]]);
  });

  test("a circuit moves as one piece, and its exercises move only inside it", () => {
    expect(ids(moveBlockUp(day, 1))).toEqual(["pushup", "lunge", "plank", "bench", "curl"]);
    expect(ids(moveBlockUp(day, 2))).toEqual(["bench", "curl", "pushup", "lunge", "plank"]);
    expect(ids(moveItemUp(day, "lunge"))).toEqual(["bench", "lunge", "pushup", "plank", "curl"]);
    expect(ids(moveItemUp(day, "pushup"))).toEqual(ids(day));
  });

  test("a circuit with no exercises left disappears; a dissolved one leaves plain exercises", () => {
    const emptied = tidy({ ...day, items: day.items.filter((i) => !i.circuit) });
    expect(emptied.circuits).toBeUndefined();
    const plain = dissolve(day, "c1");
    expect(plain.circuits).toBeUndefined();
    expect(plain.items.every((i) => !i.circuit)).toBe(true);
    expect(ids(plain)).toEqual(ids(day));
    expect(plain.items.map((i) => i.sets)).toEqual([4, 3, 3, 3, 4]);
  });

  test("a circuit whose pause was taken away has none", () => {
    expect(trainingOf({ ...day, circuits: [{ id: "c1", rounds: 3 }] }).map((t) => t.rest)).toEqual([90, 0, 0, 0, 90]);
  });

  test("undoing a removal puts the exercise back in its place and keeps what changed since", () => {
    const without = tidy({ ...day, items: day.items.filter((i) => i.id !== "lunge") });
    const later = { ...without, items: without.items.map((i) => (i.id === "curl" ? { ...i, sets: 9 } : i)) };
    const back = putBack(later, day, day.items[2]);
    expect(ids(back)).toEqual(ids(day));
    expect(back.items[4].sets).toBe(9);
    // The only exercise of a circuit: the circuit comes back with it.
    const one: PlanDay = { ...day, items: [it("bench"), it("pushup", "c1")] };
    const gone = tidy({ ...one, items: [one.items[0]] });
    expect(gone.circuits).toBeUndefined();
    expect(putBack(gone, one, one.items[1])).toEqual(one);
  });

  test("a circuit survives the trip through a share link", () => {
    const plan: Plan = { id: "p1", shareId: "s1", name: "Circuito", updatedAt: 1, days: [day] };
    const state = { plans: [], customExercises: [], settings: { userId: "t1", name: "Luca" } } as unknown as AppState;
    const payload = decodePayload(encodePayload(planToPayload(plan, state)));
    if (payload.t !== "p") throw new Error("wrong type");
    const got = importPlan({ ...state, settings: { ...state.settings, userId: "c1" } }, payload).plans[0].days[0];
    expect(got.circuits).toEqual([{ id: "c1", rounds: 3, rest: 75 }]);
    expect(got.items.map((i) => i.circuit ?? "")).toEqual(["", "c1", "c1", "c1", ""]);
  });
});

describe("the set to do now", () => {
  const e = (done: string, circuit?: string): SessionEntry => ({ exId: "x", exName: "x", sets: [...done].map((d) => ({ w: 0, r: 1, done: d === "x" })), ...(circuit ? { circuit } : {}) });

  test("the next of the exercise begun, else the first one not begun", () => {
    expect(nextSet([e("---"), e("---")])).toEqual({ entry: 0, set: 0 });
    expect(nextSet([e("xx-"), e("---")])).toEqual({ entry: 0, set: 2 });
    expect(nextSet([e("xxx"), e("---")])).toEqual({ entry: 1, set: 0 });
    expect(nextSet([e("---"), e("x--")])).toEqual({ entry: 1, set: 1 });
  });

  test("a circuit goes round by round", () => {
    expect(nextSet([e("x--", "c"), e("---", "c")])).toEqual({ entry: 1, set: 0 });
    expect(nextSet([e("x--", "c"), e("x--", "c")])).toEqual({ entry: 0, set: 1 });
  });

  test("nothing when all is done, or there is nothing", () => {
    expect(nextSet([e("xx"), e("")])).toBeUndefined();
    expect(nextSet([])).toBeUndefined();
  });
});

const entry = (exId: string, circuit?: string, rest?: number, n = 3) => ({ exId, exName: exId, ...(circuit ? { circuit } : {}), ...(rest !== undefined ? { rest } : {}), sets: Array.from({ length: n }, () => ({ w: 10, r: 5, done: true })) });

test("a round more or less changes every exercise of the circuit, and no other", () => {
  const e = [entry("a"), entry("b", "z", 0), entry("c", "z", 60), entry("d")];
  const more = changeSets(e, 1, true);
  expect(more.map((x) => x.sets.length)).toEqual([3, 4, 4, 3]);
  expect(more[2].sets[3]).toEqual({ w: 10, r: 5, done: false });
  expect(changeSets(more, 2, false).map((x) => x.sets.length)).toEqual([3, 3, 3, 3]);
  expect(changeSets(e, 0, true).map((x) => x.sets.length)).toEqual([4, 3, 3, 3]);
  expect(changeSets([entry("a", undefined, 0, 1)], 0, false)[0].sets.length).toBe(1);
});

test("without the exercise that closed the round, the pause passes to the one before it", () => {
  const e = [entry("a", undefined, 90), entry("b", "z", 0), entry("c", "z", 60), entry("d", undefined, 30)];
  expect(withoutEntry(e, 2).map((x) => x.rest)).toEqual([90, 60, 30]);
  expect(withoutEntry(e, 1).map((x) => x.rest)).toEqual([90, 60, 30]);
  expect(withoutEntry(e, 3).map((x) => x.rest)).toEqual([90, 0, 60]);
  expect(withoutEntry([entry("b", "z", 0), entry("c", "z", 60)], 0).map((x) => x.rest)).toEqual([60]);
});

test("a workout done as a circuit gives the circuit back, with the rounds done", () => {
  const done = (n: number) => Array.from({ length: 3 }, (_, i) => ({ w: 0, r: 10, done: i < n }));
  const e = (exId: string, n: number, circuit?: string, rest?: number) => ({ exId, exName: exId, sets: done(n), circuit, rest });
  expect(circuitsOf([e("a", 3), e("b", 2, "c1", 0), e("c", 3, "c1", 75), e("d", 1, "c2", 60)])).toEqual({
    circuits: [{ id: "c1", rounds: 3, rest: 75 }],
    marks: [undefined, "c1", "c1", undefined],
  });
});

test("undoing a removal in a workout keeps the sets ticked since, and the pause where it was", () => {
  const e = [entry("a", undefined, 90), entry("b", "z", 0), entry("c", "z", 60)];
  const ticked = withoutEntry(e, 2).map((x) => (x.exId === "a" ? { ...x, sets: [] } : x));
  const back = withEntry(ticked, e, 2);
  expect(back.map((x) => [x.exId, x.rest])).toEqual([["a", 90], ["b", 0], ["c", 60]]);
  expect(back[0].sets).toEqual([]);
});
