import { mock, expect, test, beforeEach } from "bun:test";

const kv = new Map<string, string>();
mock.module("react-native", () => ({ AppState: { addEventListener: () => ({ remove() {} }) } }));
mock.module("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async (k: string) => kv.get(k) ?? null, setItem: async (k: string, v: string) => void kv.set(k, v), getAllKeys: async () => [...kv.keys()], multiRemove: async () => {} },
}));
mock.module("./photos", () => ({ sweepPhotos: async () => {} }));

const { addEntryToSession, addPlan, copyPlan, finishActive, getState, markSent, myPlans, restoreBackup, saveAsRoutine, setPlanWeeks, setState, startSession, updateActive, updateCustomExercise, updatePlan, withoutSample } = await import("./store");
import type { Plan, PlanDay, PlanItem, Session, SetLog } from "./types";

// Warm-ups and rest-pause switched on in Options; the tests at the end switch them off.
const empty = { ...getState(), settings: { ...getState().settings, warmOn: true, rpOn: true } };
beforeEach(() => setState({ ...empty }));

const planOf = (items: PlanItem[], day: Partial<PlanDay> = {}): Plan => ({ id: "p", shareId: "p", name: "P", updatedAt: 1, days: [{ id: "d", name: "A", items, ...day }] });
const bench = (patch: Partial<PlanItem> = {}): PlanItem => ({ id: "i", exId: "bench", sets: 3, reps: "8", weight: 60, ...patch });
const tickAll = (patch: Partial<SetLog> = {}) => updateActive((a) => ({ ...a, entries: a.entries.map((e) => ({ ...e, sets: e.sets.map((x) => ({ ...x, ...patch, done: true })) })) }));
/** Trains a plan's day, every set done with these numbers, some days ago. */
function train(plan: Plan, patch: Partial<SetLog> = {}, daysAgo = 1) {
  startSession("it", plan, plan.days[0]);
  tickAll(patch);
  const done = finishActive()!;
  const move = (s: Session) => ({ ...s, start: s.start - daysAgo * 86_400_000, end: (s.end ?? s.start) - daysAgo * 86_400_000 });
  setState((s) => ({ ...s, sessions: s.sessions.map((x) => (x.id === done.id ? move(x) : x)) }));
}
const starts = (plan: Plan) => {
  startSession("it", plan, plan.days[0]);
  return getState().active!.entries[0];
};
const first = (plan: Plan) => {
  const { w, r, m } = starts(plan).sets[0];
  return m == null ? [w, r] : [w, r, m];
};

test("a workout starts from last time's numbers while the plan asks the same", () => {
  train(planOf([bench()]), { w: 65, r: 9 });
  expect(first(planOf([bench()]))).toEqual([65, 9]);
  // One set more is still the same work.
  expect(first(planOf([bench({ sets: 5 })]))).toEqual([65, 9]);
});

test("kilos and repetitions changed in the plan show at the next workout", () => {
  train(planOf([bench()]));
  const plan = planOf([bench({ weight: 72.5, reps: "5" })]);
  expect(starts(plan).target).toBe("3 × 5 · 72.5 kg");
  expect(first(plan)).toEqual([72.5, 5]);
});

test("the same exercise on a heavy and on a light day keeps the numbers of each", () => {
  const heavy = planOf([bench({ reps: "5", weight: 100 })]);
  const light = planOf([bench({ reps: "12", weight: 70 })]);
  train(heavy, { w: 105 }, 6);
  train(light, { w: 72 }, 3);
  expect(first(heavy)).toEqual([105, 5]);
  expect(first(light)).toEqual([72, 12]);
});

test("what the changed plan leaves open comes from last time", () => {
  train(planOf([bench()]), { w: 65, r: 9 });
  expect(first(planOf([bench({ weight: undefined, reps: "max" })]))).toEqual([65, 9]);
});

test("workouts without a target, or saved before it held the kilos, still count as last time", () => {
  train(planOf([bench()]), { w: 80, r: 8 });
  for (const target of ["3 × 8", undefined]) {
    setState((s) => ({ ...s, sessions: s.sessions.map((x) => ({ ...x, entries: x.entries.map((e) => ({ ...e, target })) })) }));
    expect(first(planOf([bench()]))).toEqual([80, 8]);
  }
});

test("an exercise added to a finished workout is counted as it was last time", () => {
  train(planOf([{ id: "i", exId: "plank", sets: 2, reps: "1.5 min" }]));
  const id = getState().sessions[0].id;
  addEntryToSession(id, "plank", "it");
  const added = getState().sessions[0].entries[1];
  expect(added.sets.every((x) => x.done && x.m === 1.5 && x.r === 0)).toBe(true);
});

test("a circuit saved as a routine keeps its pause when the last exercise was skipped", () => {
  const items = ["bench", "squat", "plank"].map((exId): PlanItem => ({ id: exId, exId, sets: 3, reps: "10", circuit: "c" }));
  startSession("it", planOf(items, { circuits: [{ id: "c", rounds: 3, rest: 90 }] }), { id: "d", name: "A", items, circuits: [{ id: "c", rounds: 3, rest: 90 }] });
  updateActive((a) => ({ ...a, entries: a.entries.map((e, i) => ({ ...e, sets: e.sets.map((x) => ({ ...x, done: i < 2 })) })) }));
  const done = finishActive()!;
  expect(done.entries.map((e) => [e.exId, e.rest])).toEqual([["bench", 0], ["squat", 90]]);
  expect(saveAsRoutine(done, "R").days[0].circuits).toEqual([{ id: "c", rounds: 3, rest: 90 }]);
});

test("a restored backup keeps the person's id, so their trainer's app still knows them", async () => {
  const saved = { ...empty, settings: { ...empty.settings, userId: "u-old" } };
  expect(empty.settings.userId).not.toBe("u-old");
  expect(await restoreBackup(saved)).not.toBeNull();
  expect(getState().settings.userId).toBe("u-old");
});

test("a restored backup keeps this phone's own folder for automatic copies", async () => {
  const auto = (folder: string) => ({ on: true, every: "day" as const, folder, at: 1, files: [] });
  setState({ ...empty, settings: { ...empty.settings, autoBackup: auto("here") } });
  await restoreBackup({ ...empty, settings: { ...empty.settings, autoBackup: auto("there") } });
  expect(getState().settings.autoBackup?.folder).toBe("here");
});

test("the examples go with their days on the calendar, and nothing else does", () => {
  const mine = planOf([bench()]);
  const s = withoutSample({ ...empty, hasSample: true, plans: [{ ...mine, id: "ex", sample: true }, mine], schedule: { "2027-01-02": { planId: "ex" }, "2027-01-03": { planId: "p", dayId: "d" }, "2027-01-04": {} } });
  expect(s.plans.map((p) => p.id)).toEqual(["p"]);
  expect(Object.keys(s.schedule)).toEqual(["2027-01-03", "2027-01-04"]);
});

test("an exercise renamed by the trainer makes the plans that hold it newer, its starting numbers do not", () => {
  const plan = planOf([bench({ exId: "c1" })]);
  const ex = { id: "c1", name: "Tirate", muscle: "back" as const, equip: "band" as const, custom: true };
  setState((s) => ({ ...s, customExercises: [ex], plans: [plan, { ...plan, id: "got", from: { id: "t", name: "" } }] }));
  updateCustomExercise("c1", { ...ex, sets: 4 });
  expect(getState().plans.map((p) => p.updatedAt)).toEqual([1, 1]);
  updateCustomExercise("c1", { ...ex, name: "Tirate al petto" });
  expect(getState().plans[0].updatedAt).toBeGreaterThan(1);
  expect(getState().plans[1].updatedAt).toBe(1);
});

test("an address typed in Options by an older version does not come back with a backup", async () => {
  await restoreBackup({ ...empty, settings: { ...empty.settings, baseUrl: "htp://wrong" } as never });
  expect("baseUrl" in getState().settings).toBe(false);
});

/** Trains the day with these sets, all done: "R40x10" is a warm-up. */
function trainSets(plan: Plan, sets: string[], daysAgo = 1) {
  train(plan, {}, daysAgo);
  const logged = sets.map((t): SetLog => { const [w, r] = t.replace("R", "").split("x").map(Number); return { w, r, ...(t.startsWith("R") ? { warm: true } : {}), done: true }; });
  setState((s) => ({ ...s, sessions: s.sessions.map((x, n) => (n ? x : { ...x, entries: x.entries.map((e) => ({ ...e, sets: logged })) })) }));
}
const shown = (plan: Plan) => starts(plan).sets.map((x) => `${x.warm ? "R" : ""}${x.w}x${x.r}`);

test("warm-ups come back the next time, without adding up", () => {
  const plan = planOf([bench()]);
  // Done on top of the three sets of the plan: they go before them, again and again.
  trainSets(plan, ["R40x10", "70x8", "70x8", "70x7"]);
  expect(shown(plan)).toEqual(["R40x10", "70x8", "70x8", "70x7"]);
  tickAll();
  finishActive();
  expect(shown(plan)).toEqual(["R40x10", "70x8", "70x8", "70x7"]);
});
test("a warm-up that took one of the plan's sets keeps its place", () => {
  const plan = planOf([bench()]);
  trainSets(plan, ["R40x10", "70x8", "70x8"]);
  expect(shown(plan)).toEqual(["R40x10", "70x8", "70x8"]);
});
test("warm-ups with sets that differ, and in a circuit", () => {
  const each = [{ reps: "12", weight: 60 }, { reps: "10", weight: 65 }, { reps: "8", weight: 70 }];
  const varied = planOf([bench({ each, reps: "12" })]);
  trainSets(varied, ["R30x10", "62x12", "66x10", "71x8"]);
  expect(shown(varied)).toEqual(["R30x10", "62x12", "66x10", "71x8"]);
  setState({ ...empty });
  trainSets(varied, ["R30x12", "66x10", "71x8"]);
  expect(shown(varied)).toEqual(["R30x12", "66x10", "71x8"]);
  setState({ ...empty });
  trainSets(planOf([bench()]), ["R40x10", "70x8", "70x8", "70x8"]);
  const c = { circuits: [{ id: "c", rounds: 3, rest: 60 }] };
  expect(shown(planOf([bench({ circuit: "c" })], c))).toEqual(["70x8", "70x8", "70x8"]);
});
test("a day of warm-ups only is not the last time, and a routine keeps the warm-ups as such", () => {
  const plan = planOf([bench()]);
  trainSets(plan, ["R40x10", "70x8", "70x8", "70x8"], 2);
  trainSets(plan, ["R20x10"], 1);
  expect(shown(plan)[1]).toBe("70x8");
  const kept = saveAsRoutine(getState().sessions.find((s) => s.entries[0].sets.length === 4)!, "X").days[0].items[0];
  const work = { reps: "8", weight: 70 };
  expect([kept.sets, kept.weight, kept.each]).toEqual([4, 40, [{ reps: "10", weight: 40, mark: "warm" }, work, work, work]]);
});

test("a workout from a marked plan, saved as a routine, asks for the same sets even with the kinds switched off", () => {
  off();
  const each = [{ reps: "10", weight: 20, mark: "warm" as const }, { reps: "8", weight: 70 }, { reps: "3", weight: 70, mark: "rp" as const }];
  startSession("it", planOf([bench({ each })]), planOf([bench({ each })]).days[0]);
  tickAll();
  const routine = saveAsRoutine(finishActive()!, "X");
  const s = starts(routine);
  expect(s.sets.map((x) => [x.w, x.r, x.warm ?? false, x.rp ?? false])).toEqual([[20, 10, true, false], [70, 8, false, false], [70, 3, false, true]]);
  expect(getState().active!.kinds).toEqual(["warm", "rp"]);
  // Without marks or differences there is still one target for all.
  trainSets(planOf([bench()]), ["70x8", "70x8", "70x8"]);
  expect(saveAsRoutine(getState().sessions[0], "Y").days[0].items[0].each).toBeUndefined();
});

test("rest-pause sets come back the next time, not in a circuit, and effort never does", () => {
  const plan = planOf([bench()]);
  const mark = (plan: Plan) => starts(plan).sets.map((x) => `${x.rp ? "RP" : ""}${x.r}${x.effort ?? ""}`);
  trainSets(plan, ["70x8", "70x8", "70x8", "70x3", "70x2"]);
  setState((s) => ({ ...s, sessions: s.sessions.map((x) => ({ ...x, entries: x.entries.map((e) => ({ ...e, sets: e.sets.map((y, n) => ({ ...y, effort: "RPE 9", ...(n > 2 ? { rp: true } : {}) })) })) })) }));
  expect(mark(plan)).toEqual(["8", "8", "8", "RP3", "RP2"]);
  expect(mark(planOf([bench({ circuit: "c" })], { circuits: [{ id: "c", rounds: 3, rest: 60 }] }))).toEqual(["8", "8", "8"]);
});

const off = () => setState((s) => ({ ...s, settings: { ...s.settings, warmOn: false, rpOn: false } }));
test("with the kinds switched off a marked workout stays as it is, and the next one starts plain", () => {
  trainSets(planOf([bench()]), ["R40x10", "70x8", "70x8", "70x8"]);
  const before = JSON.stringify(getState().sessions);
  off();
  expect(shown(planOf([bench()]))).toEqual(["70x8", "70x8", "70x8"]);
  expect(JSON.stringify(getState().sessions)).toBe(before);
  expect(getState().active!.kinds).toBeUndefined();
});
test("the plan's marks count even when switched off, with its numbers and then the last ones", () => {
  off();
  const each = [{ reps: "10", mark: "warm" as const }, { reps: "8", weight: 70 }, { reps: "8", weight: 70 }, { reps: "3", weight: 70, mark: "rp" as const }];
  const plan = planOf([bench({ sets: 4, each, reps: "10", weight: undefined })]);
  trainSets(planOf([bench()]), ["80x8", "80x8", "80x8"], 2);
  const e = starts(plan);
  // The warm-up's open weight does not become the working one.
  expect(e.sets.map((x) => [x.w, x.r, x.warm ?? false, x.rp ?? false])).toEqual([[0, 10, true, false], [70, 8, false, false], [70, 8, false, false], [70, 3, false, true]]);
  expect(e.target).toBe("R 0×10  70×8  70×8  RP 70×3");
  expect(getState().active!.kinds).toEqual(["warm", "rp"]);
  setState((s) => ({ ...s, active: { ...s.active!, entries: s.active!.entries.map((x) => ({ ...x, sets: x.sets.map((y, n) => ({ ...y, w: n ? 75 : 40, done: true })) })) } }));
  finishActive();
  expect(starts(plan).sets.map((x) => [x.w, x.warm ?? false, x.rp ?? false])).toEqual([[40, true, false], [75, false, false], [75, false, false], [75, false, true]]);
  // In a circuit marks say nothing.
  const c = planOf([bench({ each, circuit: "c" })], { circuits: [{ id: "c", rounds: 4, rest: 60 }] });
  expect(starts(c).sets.some((x) => x.warm || x.rp)).toBe(false);
  expect(getState().active!.kinds).toBeUndefined();
});

test("a copied plan is a new one: the first keeps its own, and its links do not touch the other", () => {
  const from: Plan = { ...planOf([bench({ circuit: "x", note: "lento" })], { circuits: [{ id: "x", rounds: 3 }] }), clientId: "a", sent: 1, begun: 1, weeks: 6, from: { id: "t", name: "T" }, received: 1 };
  setState((s) => ({ ...s, plans: [from] }));
  const [b, again] = [copyPlan(from, "b"), copyPlan(from, "a")];
  expect([b.name, again.name, b.sent, b.begun, b.weeks, b.from, b.received, b.clientId]).toEqual(["P", "P 2", 0, undefined, 6, undefined, undefined, "b"]);
  expect(new Set([from, b, again].flatMap((p) => [p.id, p.shareId, p.days[0].id, p.days[0].items[0].id])).size).toBe(3 * 4 - 1);
  expect(b.days[0].items[0]).toMatchObject({ exId: "bench", circuit: "x", note: "lento" });
  expect(getState().plans.find((p) => p.id === "p")).toEqual(from);
  // As a template it is nobody's, and never one of the trainer's own plans.
  const model = copyPlan(from);
  expect([model.model, model.clientId, model.sent, model.name, myPlans(getState()).length]).toEqual([true, undefined, undefined, "P", 0]);
});

test("a client's plan remembers the version sent and when it first was; its length is no change", () => {
  const at = () => getState().plans[0];
  const p = addPlan("P", false, "a");
  expect(at().sent).toBe(0);
  markSent(p.id, p.updatedAt, 100);
  setPlanWeeks(p.id, 6);
  expect([at().sent === at().updatedAt, at().weeks, at().begun]).toEqual([true, 6, 100]);
  updatePlan(p.id, (x) => ({ ...x, updatedAt: 0, name: "Q" }));
  markSent(p.id, 7, 200);
  expect([at().sent, at().begun]).toEqual([7, 100]);
});

test("an exercise of the plan left undone is remembered for the trainer, not in the workout", () => {
  const plan = planOf([bench(), bench({ id: "j", exId: "squat", side: true })]);
  startSession("it", plan, plan.days[0]);
  updateActive((a) => ({ ...a, entries: a.entries.map((e, i) => (i ? e : { ...e, sets: e.sets.map((x) => ({ ...x, done: true })) })) }));
  const done = finishActive()!;
  expect([done.entries.map((e) => e.exId), done.skipped?.map((e) => [e.exId, e.target, e.side])]).toEqual([["bench"], [["squat", "3 × 8 · 60 kg", true]]]);
});

test("an exercise the person added and left undone is not one the plan asked for", () => {
  const plan = planOf([bench(), bench({ id: "i2", exId: "squat" })]);
  startSession("it", plan, plan.days[0]);
  updateActive((a) => ({ ...a, entries: [...a.entries.map((e, n) => (n ? e : { ...e, sets: e.sets.map((x) => ({ ...x, done: true })) })), { ...a.entries[1], exId: "plank", free: true }] }));
  expect(finishActive()!.skipped?.map((e) => e.exId)).toEqual(["squat"]);
});
