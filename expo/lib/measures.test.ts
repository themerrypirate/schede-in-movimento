import { describe, expect, test } from "bun:test";

import { parseBackup, makeBackup } from "./backup";
import { cleanDays, mergeMeasures, ownMeasures, packMeasures } from "./measures";
import { decodePayload, encodePayload, type ReportPayload } from "./share/codec";
import { buildReport, mergeReport, undoReport } from "./share/merge";
import type { AppState, Measure } from "./types";

const at = (d: number, h = 9) => new Date(2026, 11, d, h).getTime();
const base = (userId: string): AppState => ({
  v: 1, plans: [], sessions: [], active: null, restUntil: null, measures: [], customExercises: [], clients: [], schedule: {}, photos: [], hasSample: false,
  settings: { lang: "it", restOn: true, restSec: 90, name: "", userId, lastSentAt: 0, allMeasures: true, ptOn: false, passOn: false },
});
const list: Measure[] = [{ id: "b", date: at(20), weight: 71.5, waist: 80 }, { id: "a", date: at(10), weight: 73 }];
const workout = (id: string, end: number) => ({ id, title: "A", start: end - 1000, end, entries: [{ exId: "bench", exName: "Panca", sets: [{ w: 60, r: 8, done: true }] }] });
const sent = (measures: Measure[], now: number, s: Partial<AppState> = {}): ReportPayload => {
  const p = decodePayload(encodePayload(buildReport({ ...base("c1"), ...s, measures }, 0, now, false, true)));
  if (p.t !== "r") throw new Error("wrong type");
  return p;
};
const values = (m?: Measure[]) => m?.map(({ id: _, date, ...v }) => [new Date(date).getDate(), v]);

describe("weight and measurements for the trainer", () => {
  test("they go only when asked for, never the examples, and only the weight while the others are off", () => {
    const s = { ...base("c1"), measures: [...list, { id: "x", date: at(1), weight: 90, sample: true }] };
    expect("m" in buildReport(s, 0, at(21))).toBe(false);
    expect(buildReport(s, 0, at(21), false, true).m?.map((r) => r.slice(1))).toEqual([[71.5, 0, 0, 80], [73]]);
    expect(ownMeasures({ ...s, settings: { ...s.settings, allMeasures: false } }).map((m) => [m.weight, m.waist])).toEqual([[71.5, undefined], [73, undefined]]);
  });

  test("the trainer gets them by day, and the same link twice changes nothing", () => {
    const one = mergeReport(base("t1"), sent(list, at(21)), null, "Merry");
    expect(one.measured).toBe(true);
    expect(values(one.state.clients[0].measures)).toEqual([[20, { weight: 71.5, waist: 80 }], [10, { weight: 73 }]]);
    expect(mergeReport(one.state, sent(list, at(21))).measured).toBe(false);
    expect(mergeReport(one.state, sent(list, at(22))).measured).toBe(false);
  });

  test("a later send corrects and deletes; an older link brings nothing back; days and kinds it does not hold stay", () => {
    const first = mergeReport(base("t1"), sent(list, at(21)), null, "Merry").state;
    const fixed = mergeReport(first, sent([{ id: "b", date: at(20), weight: 71 }, { id: "c", date: at(15), weight: 72 }], at(22))).state;
    expect(values(fixed.clients[0].measures)).toEqual([[20, { waist: 80, weight: 71 }], [15, { weight: 72 }], [10, { weight: 73 }]]);
    expect(mergeReport(fixed, sent(list, at(21))).measured).toBe(false);
    const gone = mergeReport(fixed, sent([{ id: "a", date: at(10), weight: 73 }], at(23))).state;
    expect(values(gone.clients[0].measures)).toEqual([[20, { waist: 80 }], [10, { weight: 73 }]]);
  });

  test("two values on one day: the later one counts", () => {
    expect(packMeasures([{ id: "2", date: at(5, 20), weight: 70 }, { id: "1", date: at(5, 8), weight: 71, arm: 35 }]).map((r) => r.slice(1))).toEqual([[70, 0, 0, 0, 0, 35]]);
  });

  test("undoing a send puts back what was there, with or without workouts", () => {
    const first = mergeReport(base("t1"), sent([list[1]], at(11), { sessions: [workout("w1", at(10))] }), null, "Merry").state;
    const second = mergeReport(first, sent(list, at(21)));
    expect([second.measured, second.added]).toEqual([true, 0]);
    const back = undoReport(second.state, second.clientId);
    expect(values(back.clients[0].measures)).toEqual([[10, { weight: 73 }]]);
    // The same link can be opened again after the undo.
    expect(mergeReport(back, sent(list, at(21))).measured).toBe(true);
    const made = mergeReport(base("t1"), sent(list, at(21)), null, "Merry");
    expect(undoReport(made.state, made.clientId).clients).toEqual([]);
  });

  test("filed under the wrong client, they move with the workouts, and back with the undo", () => {
    const report = sent(list, at(21), { sessions: [workout("w1", at(20))] });
    const wrong = mergeReport(base("t1"), report, null, "Pippin").state;
    const right = mergeReport(wrong, report, null, "Merry");
    const by = (s: AppState, n: string) => s.clients.find((c) => c.name === n);
    expect(by(right.state, "Pippin")?.measures).toBeUndefined();
    expect(by(right.state, "Merry")?.measures?.length).toBe(2);
    // And it can go back there, though the link is not newer.
    expect(mergeReport(right.state, report, by(right.state, "Pippin")?.id).measured).toBe(true);
    const back = undoReport(right.state, right.clientId);
    expect(by(back, "Pippin")?.measures?.length).toBe(2);
    expect(by(back, "Merry")).toBeUndefined();
  });

  test("an older link has none, and damaged rows are dropped without losing the workouts", () => {
    const old = decodePayload(encodePayload({ t: "r", v: 1, c: { id: "c1", n: "" }, at: 1, s: [] }));
    expect("m" in old).toBe(false);
    expect(mergeReport(base("t1"), old as ReportPayload).state.clients[0].measures).toBeUndefined();
    expect(cleanDays([[20000, "x", -3], [20001, 70, 1e9], null, ["a", 70], [20002.5, 70], "no"])).toEqual([[20001, 70, 0, 0, 0, 0, 0, 0]]);
    expect(cleanDays("no")).toEqual([]);
  });

  test("two years of daily weights still fit in a link", () => {
    const many = Array.from({ length: 730 }, (_, i): Measure => ({ id: `${i}`, date: at(1) - i * 86_400_000, weight: 70 + ((i * 37) % 30) / 10 }));
    const report = buildReport({ ...base("c1"), measures: many }, 0, at(2), false, true);
    expect(report.m?.length).toBe(366);
    expect(encodePayload(report).length).toBeLessThan(3000);
  });

  test("a backup brings a client's measurements back, and a damaged list is refused", () => {
    const state = mergeReport(base("t1"), sent(list, at(21)), null, "Merry").state;
    expect(parseBackup(makeBackup(state, {}, 1))?.state.clients[0].measures).toEqual(state.clients[0].measures);
    const bad = { ...state, clients: [{ ...state.clients[0], measures: "no" as unknown as Measure[] }] };
    expect(parseBackup(makeBackup(bad, {}, 1))).toBeNull();
  });

  test("with nothing sent there is nothing to merge", () => expect(mergeMeasures(undefined, undefined, 5)).toBeNull());
});
