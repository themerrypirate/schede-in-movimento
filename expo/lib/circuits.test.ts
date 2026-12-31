import { describe, expect, test } from "bun:test";

import { addToCircuit, blocksOf, dissolve, moveBlockUp, moveItemUp, nextSet, tidy, trainingOf } from "./circuits";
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
