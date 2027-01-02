import { describe, expect, test } from "bun:test";

import { cleanEffort, effortOn } from "./effort";
import { cleanTraining, restAfter, trainingFor } from "./rest";
import { markOf, warmUps } from "./set-targets";
import { setDecimalComma, setText } from "./stats";
import type { SessionEntry, SetLog, Settings } from "./types";

const set = (x: Partial<SetLog> = {}): SetLog => ({ w: 60, r: 8, done: false, ...x });
const entry = (sets: SetLog[], x: Partial<SessionEntry> = {}): SessionEntry => ({ exId: "bench", exName: "Panca", sets, ...x });
const s = { restSec: 90, restNextSec: 180 };

describe("rest after a set", () => {
  test("the exercise's own, else the one in Options", () => {
    expect(restAfter([entry([set(), set()])], 0, 0, s)).toBe(90);
    expect(restAfter([entry([set(), set()], { rest: 120 })], 0, 0, s)).toBe(120);
  });
  test("short before a rest-pause set, whatever the plan says", () => {
    const e = [entry([set(), set({ rp: true }), set()], { rest: 120 })];
    expect([restAfter(e, 0, 0, s), restAfter(e, 0, 0, { ...s, restPauseSec: 10 }), restAfter(e, 0, 1, s)]).toEqual([20, 10, 120]);
  });
  test("between exercises only after the last set, with more to do, and when switched on", () => {
    const e = [entry([set({ done: true }), set()], { rest: 120 }), entry([set()])];
    expect([restAfter(e, 0, 1, s), restAfter(e, 0, 1, { restSec: 90 }), restAfter(e, 0, 1, { restSec: 90, restNextSec: 0 })]).toEqual([180, 120, 120]);
    expect(restAfter([e[0]], 0, 1, s)).toBe(120);
    expect(restAfter([entry([set(), set()]), entry([set()])], 0, 1, s)).toBe(90);
  });
  test("a circuit is one exercise: no pause inside a round, the other rest when it is over", () => {
    const c = { circuit: "c" }, done = set({ done: true });
    const e = [entry([done, set()], { ...c, rest: 0 }), entry([done, set()], { ...c, rest: 60 }), entry([set()])];
    expect(restAfter(e, 0, 1, s)).toBe(0);
    expect(restAfter([entry([done, done], { ...c, rest: 0 }), ...e.slice(1)], 1, 1, s)).toBe(180);
  });
});

test("effort is read on both scales, and anything else is dropped", () => {
  setDecimalComma(true);
  expect([effortOn("rpe", set({ effort: "RIR 2" })), effortOn("rir", set({ effort: "RIR 2" })), effortOn("rir", set({ effort: "RPE 8.5" }))]).toEqual([8, 2, 1.5]);
  expect([cleanEffort("RPE 11"), cleanEffort("<b>"), cleanEffort(8), cleanEffort("RIR 0")]).toEqual([undefined, undefined, undefined, "RIR 0"]);
  expect(setText(set({ effort: "RPE 8.5" }))).toBe("60×8 RPE 8,5");
  expect(setText(set({ rp: true, effort: "RIR 0" }))).toBe("RP 60×8 RIR 0");
});

test("rest-pause sets added past the plan come back after its sets, without their effort", () => {
  const plain = set({ done: true }), rp = set({ r: 3, rp: true, effort: "RPE 10", done: true });
  expect(warmUps([plain, plain, rp, rp], 2)).toEqual({ lead: [], sets: [plain, plain], tail: [set({ r: 3, rp: true }), set({ r: 3, rp: true })] });
  expect(markOf(rp)).toEqual({ rp: true });
});

test("what a plan asks for wins over Options, and only where it asks", () => {
  const own = { restSec: 90, restNextSec: 30 } as Settings;
  expect(trainingFor(own, undefined)).toEqual({ restSec: 90, restNextSec: 30 });
  expect(trainingFor(own, { effort: "rir", next: 120 })).toEqual({ restSec: 90, restNextSec: 120, effort: "rir" });
  expect([cleanTraining({ effort: "x", rp: -1, next: 1e9 }), cleanTraining({ effort: undefined, rp: 0 }), cleanTraining("a")]).toEqual([{ next: 600 }, undefined, undefined]);
});
