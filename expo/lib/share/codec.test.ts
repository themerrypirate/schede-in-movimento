import { describe, expect, test } from "bun:test";

import type { AppState, Plan, Session } from "../types";
import { buildLink, decodePayload, encodePayload, extractCode } from "./codec";
import { buildReport, changedHere, importPlan, likelyClient, linkedClient, mergeReport, undoReport, planImportStatus, planToPayload } from "./merge";

const base = (userId: string, name: string): AppState => ({
  v: 1, plans: [], sessions: [], active: null, restUntil: null, measures: [], customExercises: [], clients: [], schedule: {}, hasSample: false,
  settings: { lang: "it", restOn: true, restSec: 90, name, userId, lastSentAt: 0, allMeasures: false, ptOn: false },
});

const plan: Plan = {
  id: "local1", shareId: "share1", name: "Forza A/B", updatedAt: 1000,
  days: [{ id: "d1", name: "Giorno A", items: [{ id: "i1", exId: "bench", sets: 4, reps: "6-8", weight: 60, rest: 120 }, { id: "i2", exId: "cx1", sets: 3, reps: "12" }] }],
};

const workout = (id: string, end: number): Session => ({
  id, title: "Giorno A", planShareId: "share1", start: end - 3600_000, end,
  entries: [{ exId: "bench", exName: "Panca piana", note: "ok", sets: [{ w: 60, r: 8, done: true }, { w: 62.5, r: 6, done: true }, { w: 65, r: 0, done: false }] }],
});

describe("share links", () => {
  test("the trainer gets a client's warm-ups, rest-pause sets and effort as they were written", () => {
    const sets = [{ w: 40, r: 10, warm: true, done: true }, { w: 60, r: 8, effort: "RPE 8.5", done: true }, { w: 60, r: 3, rp: true, effort: "RIR 0", done: true }];
    const timed = [{ w: 0, r: 0, m: 1, warm: true, done: true }, { w: 0, r: 0, m: 2, done: true }];
    const s: Session = { id: "w", title: "", start: 1, end: 5000, entries: [{ exId: "bench", exName: "Panca", sets }, { exId: "plank", exName: "Plank", sets: timed }] };
    const payload = decodePayload(encodePayload(buildReport({ ...base("c1", ""), sessions: [s] }, 0, 6000)));
    if (payload.t !== "r") throw new Error("wrong type");
    expect(mergeReport(base("t1", "Luca"), payload).state.clients[0].sessions[0].entries.map((e) => e.sets)).toEqual([sets, timed]);
  });

  test("the trainer reads what the plan asked, also for what was left out; workouts without it are as before", () => {
    const entries = [
      { exId: "bench", exName: "Panca", target: "3 × 8 · 60 kg", sets: [{ w: 60, r: 8, done: true }] },
      { exId: "bulgarian", exName: "Affondi", target: "3 × 12", side: true, sets: [{ w: 0, r: 12, done: false }] },
      { exId: "plank", exName: "Plank", sets: [{ w: 0, r: 0, m: 1, done: true }] },
      { exId: "squat", exName: "Squat", sets: [{ w: 0, r: 0, done: false }] },
    ];
    const payload = decodePayload(encodePayload(buildReport({ ...base("c1", ""), sessions: [{ id: "w", title: "", start: 1, end: 5000, entries, skipped: [{ exId: "row_bb", exName: "Rematore", target: "3 × 8" }, { exId: "bench", exName: "Panca", target: "3 × 8" }] }] }, 0, 6000)));
    if (payload.t !== "r") throw new Error("wrong type");
    const got = mergeReport(base("t1", "Luca"), payload).state.clients[0].sessions[0].entries;
    expect(got.map((e) => [e.exId, e.target, e.side, e.sets.length])).toEqual([["bench", "3 × 8 · 60 kg", undefined, 1], ["bulgarian", "3 × 12", true, 0], ["plank", undefined, undefined, 1], ["row_bb", "3 × 8", undefined, 0]]);
  });

  test("what the trainer asks for travels with the plan, and a link without it is as before", () => {
    const send = (p: typeof plan) => encodePayload(planToPayload(p, base("t1", "Luca")));
    const asked = { ...plan, training: { effort: "rir" as const, next: 120 } };
    const got = (code: string) => { const x = decodePayload(code); if (x.t !== "p") throw new Error("wrong type"); return importPlan(base("c1", ""), x).plans[0]; };
    expect(got(send(asked)).training).toEqual({ effort: "rir", next: 120 });
    expect("training" in got(send(plan))).toBe(false);
    expect(send(asked).length - send(plan).length).toBeLessThan(60);
  });

  test("a trainer's plan with rests asks for the timer; anyone else's, one without rests and older links do not", () => {
    const pt = { ...base("t1", "Luca"), settings: { ...base("t1", "Luca").settings, ptOn: true } };
    const day = (rest?: number) => ({ ...plan, days: [{ id: "d", name: "A", items: [{ id: "i", exId: "bench", sets: 3, reps: "8", ...(rest ? { rest } : {}) }] }] });
    const got = (p: Plan, from: typeof pt) => { const x = decodePayload(encodePayload(planToPayload(p, from))); if (x.t !== "p") throw new Error("wrong type"); return importPlan(base("c1", ""), x).plans[0]; };
    expect([got(day(90), pt).training, got(day(), pt).training, got(day(90), base("t1", "Luca")).training]).toEqual([{ timer: true }, undefined, undefined]);
    // Passed on by a client, it goes as it came.
    expect(got(got(day(90), pt), base("c1", "")).training).toEqual({ timer: true });
  });

  test("warm-ups and rest-pause sets marked in a plan travel with it", () => {
    const each = [{ reps: "10", weight: 40, mark: "warm" as const }, { reps: "8", weight: 60 }, { reps: "3", weight: 60, mark: "rp" as const }];
    const item = { id: "i", exId: "bench", sets: 3, reps: "10", weight: 40, each };
    const got = (side?: true) => { const x = decodePayload(encodePayload(planToPayload({ ...plan, days: [{ id: "d", name: "A", items: [{ ...item, ...(side ? { side } : {}) }] }] }, base("t1", "Luca")))); if (x.t !== "p") throw new Error("wrong type"); return importPlan(base("c1", ""), x).plans[0].days[0].items[0]; };
    expect([got().each, got().side, got(true).each, got(true).side]).toEqual([each, undefined, each, true]);
  });

  test("a plan survives the trip through a link", () => {
    const trainer = { ...base("t1", "Luca"), plans: [plan], customExercises: [{ id: "cx1", name: "Tirate elastico", muscle: "back" as const, equip: "band" as const, tools: ["band", "Fitball"], second: ["biceps" as const, "shoulders" as const], custom: true }] };
    const link = buildLink("https://x.github.io/app/", encodePayload(planToPayload(plan, trainer)));
    expect(link.startsWith("https://x.github.io/app/#d=")).toBe(true);
    const payload = decodePayload(link);
    if (payload.t !== "p") throw new Error("wrong type");
    const client = importPlan(base("c1", "Merry"), payload);
    expect(client.plans).toHaveLength(1);
    expect(client.plans[0].name).toBe("Forza A/B");
    expect(client.plans[0].from).toEqual({ id: "t1", name: "Luca" });
    expect(client.plans[0].days[0].items[0]).toMatchObject({ exId: "bench", sets: 4, reps: "6-8", weight: 60, rest: 120 });
    expect(client.customExercises.map((e) => e.id)).toEqual(["cx1"]);
    expect(client.customExercises[0]).toMatchObject({ equip: "band", tools: ["band", "Fitball"], second: ["biceps", "shoulders"] });
  });

  test("a routine stays a routine on the phone that receives it", () => {
    const routine: Plan = { ...plan, shareId: "share2", routine: true };
    const client = importPlan(base("c1", "Merry"), decodePayload(encodePayload(planToPayload(routine, base("t1", "Luca")))) as never);
    expect(client.plans[0].routine).toBe(true);
    expect(importPlan(base("c1", "Merry"), planToPayload(plan, base("t1", "Luca"))).plans[0].routine).toBeUndefined();
  });

  test("an updated plan replaces the old copy instead of duplicating it", () => {
    const trainer = base("t1", "Luca");
    let client = importPlan(base("c1", "Merry"), planToPayload(plan, trainer));
    const localId = client.plans[0].id;
    const edited: Plan = { ...plan, name: "Forza A/B v2", updatedAt: 2000 };
    const payload = planToPayload(edited, trainer);
    expect(planImportStatus(client, payload)).toBe("update");
    client = importPlan(client, payload);
    expect(client.plans).toHaveLength(1);
    expect(client.plans[0].name).toBe("Forza A/B v2");
    expect(client.plans[0].id).toBe(localId);
    expect(planImportStatus(client, payload)).toBe("same");
    expect(planImportStatus(client, planToPayload(plan, trainer))).toBe("older");
  });

  test("the person's own changes do not hide the trainer's new version, whatever their clocks say", () => {
    const trainer = base("t1", "Luca");
    const got = importPlan(base("c1", "Merry"), planToPayload(plan, trainer), 7000);
    expect(got.plans[0].receivedAt).toBe(7000);
    const touched = { ...got, plans: got.plans.map((p) => ({ ...p, updatedAt: 9000 })) };
    expect(planImportStatus(touched, planToPayload(plan, trainer))).toBe("older");
    const newer = planToPayload({ ...plan, updatedAt: 2000 }, trainer);
    expect(planImportStatus(touched, newer)).toBe("update");
    expect(changedHere(touched, newer)).toBe(true);
    expect(changedHere(got, newer)).toBe(false);
    // An update is not a new plan: Home keeps following the calendar of use.
    expect(importPlan(touched, newer, 8000).plans[0]).toMatchObject({ updatedAt: 2000, received: 2000, receivedAt: 7000 });
  });

  test("an exercise the trainer corrected is corrected here too, and an older link changes nothing back", () => {
    const ex = (name: string) => ({ id: "cx1", name, muscle: "back" as const, equip: "band" as const, custom: true });
    const first = planToPayload(plan, { ...base("t1", "Luca"), customExercises: [ex("Tirate")] });
    const second = planToPayload({ ...plan, updatedAt: 2000 }, { ...base("t1", "Luca"), customExercises: [ex("Tirate al petto")] });
    let client = importPlan(base("c1", "Merry"), first);
    client = { ...client, customExercises: client.customExercises.map((e) => ({ ...e, sets: 5 })) };
    client = importPlan(client, second);
    expect(client.customExercises).toHaveLength(1);
    expect(client.customExercises[0]).toMatchObject({ name: "Tirate al petto", sets: 5 });
    expect(importPlan(client, first).customExercises[0].name).toBe("Tirate al petto");
  });

  test("a file that says how to open it is still read", () => {
    const code = encodePayload(planToPayload(plan, base("t1", "Luca")));
    expect(extractCode(`Questa è una scheda.\n\n${buildLink("https://x.github.io/app/", code)}\n`)).toBe(code);
  });

  test("workouts filed under the wrong client move when the link is given to another, and come back with the undo", () => {
    const row = (id: string, name: string) => ({ id, name, sessions: [], lastReceived: 0, local: true });
    const trainer = { ...base("t1", "Luca"), clients: [row("a", "Anna"), row("m", "Mario")] };
    const report = buildReport({ ...base("c1", ""), sessions: [workout("s1", 5000)] }, 0, 6000);
    const wrong = mergeReport(trainer, report, "a").state;
    const right = mergeReport(wrong, report, "m").state;
    expect(right.clients.map((c) => [c.name, c.sessions.length, c.senderId])).toEqual([["Anna", 0, undefined], ["Mario", 1, "c1"]]);
    expect(undoReport(right, "a")).toEqual(right);
    expect(undoReport(right, "m").clients.map((c) => [c.name, c.sessions.length, c.senderId])).toEqual([["Anna", 1, "c1"], ["Mario", 0, undefined]]);
    expect(mergeReport(wrong, report, null, "Zoe").state.clients.map((c) => c.sessions.length)).toEqual([0, 0, 1]);
  });

  test("the report holds only workouts finished after the last send, done sets only", () => {
    const client = { ...base("c1", "Merry"), sessions: [workout("s1", 5000), workout("s2", 9000), { ...workout("s3", 9500), sample: true }] };
    const report = buildReport(client, 6000, 10000);
    expect(report.s.map((s) => s.id)).toEqual(["s2"]);
    expect(report.s[0].e[0][3]).toEqual([60, 8, 62.5, 6]);
  });

  test("the same period sent twice adds nothing the second time", () => {
    const client = { ...base("c1", "Merry"), sessions: [workout("s1", 5000), workout("s2", 9000)] };
    const code = encodePayload(buildReport(client, 0, 10000));
    const payload = decodePayload(code);
    if (payload.t !== "r") throw new Error("wrong type");
    const first = mergeReport(base("t1", "Luca"), payload);
    expect(first.added).toBe(2);
    expect(first.state.clients[0]).toMatchObject({ senderId: "c1", name: "" });
    const second = mergeReport(first.state, payload);
    expect(second.added).toBe(0);
    expect(second.duplicates).toBe(2);
    expect(second.state.clients).toHaveLength(1);
    expect(second.state.clients[0].sessions).toHaveLength(2);
    expect(second.state.clients[0].sessions[0].entries[0].sets).toEqual([{ w: 60, r: 8, done: true }, { w: 62.5, r: 6, done: true }]);
  });

  test("a timed exercise reaches the trainer with its minutes", () => {
    const timed: Session = { ...workout("s1", 5000), entries: [{ exId: "plank", exName: "Plank", target: "2 × 1 min", sets: [{ w: 0, r: 0, m: 1, done: true }, { w: 5, r: 0, m: 1.5, done: true }] }] };
    const payload = decodePayload(encodePayload(buildReport({ ...base("c1", "Merry"), sessions: [timed] }, 0, 6000)));
    if (payload.t !== "r") throw new Error("wrong type");
    expect(mergeReport(base("t1", "Luca"), payload).state.clients[0].sessions[0].entries[0].sets).toEqual([{ w: 0, r: 0, m: 1, done: true }, { w: 5, r: 0, m: 1.5, done: true }]);
  });

  /** As links made before 2027 carry it: with the sender's name. */
  const named = (r: ReturnType<typeof buildReport>, n: string) => ({ ...r, c: { ...r.c, n } });

  test("a workout corrected after it was sent goes again and replaces the trainer's copy", () => {
    const first = mergeReport(base("t1", "Luca"), buildReport({ ...base("c1", "Merry"), sessions: [workout("s1", 5000), workout("s2", 5500)] }, 0, 6000)).state;
    const fixed: Session = { ...workout("s1", 5000), editedAt: 7000, entries: [{ exId: "bench", exName: "Panca piana", sets: [{ w: 70, r: 8, done: true }] }] };
    const report = decodePayload(encodePayload(buildReport({ ...base("c1", "Merry"), sessions: [fixed, workout("s2", 5500)] }, 6000, 8000)));
    if (report.t !== "r") throw new Error("wrong type");
    expect(report.s.map((s) => s.id)).toEqual(["s1"]);
    const second = mergeReport(first, report);
    expect([second.added, second.updated, second.duplicates]).toEqual([0, 1, 0]);
    expect(second.state.clients[0].sessions).toHaveLength(2);
    expect(second.state.clients[0].sessions.find((s) => s.id === "s1")?.entries[0].sets[0].w).toBe(70);
    // The same correction again, or the old version, changes nothing.
    expect(mergeReport(second.state, report).updated).toBe(0);
    expect(mergeReport(second.state, buildReport({ ...base("c1", "Merry"), sessions: [workout("s1", 5000)] }, 0, 9000)).updated).toBe(0);
  });

  test("workouts from two clients stay apart", () => {
    const a = buildReport({ ...base("c1", "Merry"), sessions: [workout("s1", 5000)] }, 0, 6000);
    const b = buildReport({ ...base("c2", "Pippin"), sessions: [workout("s9", 5000)] }, 0, 6000);
    const t = mergeReport(mergeReport(base("t1", "Luca"), a, null, "Merry").state, named(b, "Pippin")).state;
    expect(t.clients.map((c) => [c.name, c.sessions.length])).toEqual([["Merry", 1], ["Pippin", 1]]);
  });

  test("workouts land on the client the trainer added by name, proposed by the plan written for them and chosen once", () => {
    const trainer: AppState = {
      ...base("t1", "Luca"),
      plans: [{ ...plan, clientId: "local-mario" }],
      clients: [
        { id: "local-mario", name: "Mario", sessions: [], lastReceived: 0, local: true },
        { id: "local-anna", name: "Anna", sessions: [], lastReceived: 0, local: true },
      ],
    };
    const report = buildReport({ ...base("c7", "Super Mario"), sessions: [workout("s1", 5000)] }, 0, 6000);
    // Only proposed: with no choice the sender is a new client.
    expect(likelyClient(trainer, report)?.id).toBe("local-mario");
    expect(mergeReport(trainer, report).state.clients).toHaveLength(3);
    const first = mergeReport(trainer, report, "local-mario");
    expect(first.clientId).toBe("local-mario");
    expect(first.state.clients).toHaveLength(2);
    expect(first.state.clients[0]).toMatchObject({ id: "local-mario", name: "Mario", senderId: "c7" });
    // Later reports, even without that plan, keep going to Mario.
    const later = buildReport({ ...base("c7", "Super Mario"), sessions: [{ ...workout("s2", 8000), planShareId: undefined }] }, 6000, 9000);
    const second = mergeReport(first.state, later);
    expect(second.state.clients).toHaveLength(2);
    expect(second.state.clients[0].sessions).toHaveLength(2);
  });

  test("a client added by name is proposed by name; an unknown sender becomes a new client", () => {
    const trainer: AppState = { ...base("t1", "Luca"), clients: [{ id: "local-mario", name: "Mario", sessions: [], lastReceived: 0, local: true }] };
    const mario = named(buildReport({ ...base("c7", "mario "), sessions: [workout("s1", 5000)] }, 0, 6000), "mario ");
    const pippin = named(buildReport({ ...base("c8", "Pippin"), sessions: [workout("s9", 5000)] }, 0, 6000), "Pippin");
    const first = mergeReport(trainer, mario, likelyClient(trainer, mario)?.id).state;
    expect(likelyClient(first, pippin)).toBeUndefined();
    const t = mergeReport(first, pippin).state;
    expect(t.clients.map((c) => [c.senderId, c.name, c.sessions.length])).toEqual([["c7", "Mario", 1], ["c8", "Pippin", 1]]);
  });

  test("workouts from other apps go only when asked for", () => {
    const client = { ...base("c1", "Merry"), sessions: [workout("s1", 5000), workout("i_abc", 5200)] };
    expect(buildReport(client, 0, 6000).s.map((s) => s.id)).toEqual(["s1"]);
    expect(buildReport(client, 0, 6000, true).s.map((s) => s.id)).toEqual(["s1", "i_abc"]);
  });

  test("undoing the last report takes back its workouts, its corrections and the link it made", () => {
    const anna = { id: "anna", name: "Anna", sessions: [], lastReceived: 0, local: true };
    const trainer: AppState = { ...base("t1", "Luca"), clients: [anna] };
    const one = buildReport({ ...base("c7", ""), sessions: [workout("s1", 5000)] }, 0, 6000);
    const wrong = mergeReport(trainer, one, "anna").state;
    const undone = undoReport(wrong, "anna");
    expect(undone.clients[0].sessions).toEqual([]);
    expect(undone.clients[0].senderId).toBeUndefined();
    expect(undone.clients[0].lastReceived).toBe(0);
    // A new client made by it goes too.
    const made = mergeReport(trainer, one, null);
    expect(undoReport(made.state, made.clientId).clients).toEqual([anna]);
    // A later report: only that one is undone, the older copy returns, the link stays.
    const fixed: Session = { ...workout("s1", 5000), title: "Corretto", editedAt: 7000 };
    const two = mergeReport(wrong, buildReport({ ...base("c7", ""), sessions: [fixed, workout("s2", 8000)] }, 6000, 9000)).state;
    expect(two.clients[0].sessions).toHaveLength(2);
    const back = undoReport(two, "anna").clients[0];
    expect(back.sessions).toEqual(wrong.clients[0].sessions);
    expect(back.senderId).toBe("c7");
    expect(back.lastReceived).toBe(6000);
  });

  test("a client who installs the app again can be filed under the same client, old and new history together", () => {
    const first = mergeReport(base("t1", "Luca"), buildReport({ ...base("c1", ""), sessions: [workout("s1", 5000)] }, 0, 6000), null, "Merry");
    const again = buildReport({ ...base("c1-new", ""), sessions: [workout("s2", 8000)] }, 0, 9000);
    expect(linkedClient(first.state, again)).toBeUndefined();
    const t = mergeReport(first.state, again, first.clientId).state;
    expect(t.clients.map((c) => [c.name, c.senderId, c.sessions.length])).toEqual([["Merry", "c1-new", 2]]);
    expect(linkedClient(t, again)?.id).toBe(first.clientId);
    expect(undoReport(t, first.clientId).clients[0]).toMatchObject({ senderId: "c1", sessions: first.state.clients[0].sessions });
  });

  test("a sender moved to another client stays with that one, and undo returns them", () => {
    const trainer: AppState = { ...base("t1", "Luca"), clients: [{ id: "a", name: "A", sessions: [], lastReceived: 0, senderId: "c7" }, { id: "b", name: "B", sessions: [], lastReceived: 0 }] };
    const moved = mergeReport(trainer, buildReport({ ...base("c7", ""), sessions: [workout("s1", 5000)] }, 0, 6000), "b").state;
    expect(moved.clients.map((c) => c.senderId)).toEqual([undefined, "c7"]);
    expect(undoReport(moved, "b").clients.map((c) => c.senderId)).toEqual(["c7", undefined]);
    // A client once created with the sender's own id gives way to the trainer's choice.
    const old: AppState = { ...trainer, clients: [{ id: "c7", name: "Vecchio", sessions: [], lastReceived: 0 }, trainer.clients[1]] };
    const next = mergeReport(old, buildReport({ ...base("c7", ""), sessions: [workout("s1", 5000)] }, 0, 6000), "b").state;
    expect(mergeReport(next, buildReport({ ...base("c7", ""), sessions: [workout("s2", 7000)] }, 6000, 8000)).clientId).toBe("b");
  });

  test("a link gives the trainer who wrote it a plan of their own, like anyone else, and leaves the client's copy alone", () => {
    const trainer: AppState = { ...base("t1", "Luca"), plans: [{ ...plan, clientId: "local-mario" }] };
    expect(planImportStatus(trainer, planToPayload(plan, trainer))).toBe("new");
    const both = importPlan(trainer, planToPayload(plan, trainer));
    expect(both.plans.map((p) => p.clientId)).toEqual([undefined, "local-mario"]);
    const newer = planToPayload({ ...plan, name: "Forza C", updatedAt: 2000 }, trainer);
    expect(planImportStatus(both, newer)).toBe("update");
    expect(importPlan(both, newer).plans.map((p) => p.name)).toEqual(["Forza C", "Forza A/B"]);
  });

  test("a damaged plan or report is refused or cleaned before it can be imported", () => {
    const good = planToPayload(plan, base("t1", "Luca"));
    const send = (x: unknown) => decodePayload(encodePayload(x as never));
    expect(() => send({ ...good, p: { ...good.p, d: [{ id: "d1", n: "A" }] } })).toThrow();
    expect(() => send({ ...good, p: { ...good.p, d: [null] } })).toThrow();
    expect(() => send({ t: "r", v: 1, c: { id: "c1", n: "x" }, at: 1, s: [{ id: "s1" }] })).toThrow();
    const odd = send({ ...good, p: { ...good.p, d: [{ id: "d1", n: "A", i: [["bench", 1e9, 8, null, null, ""]] }] }, cx: [["cx1", "X", "ali", "barbell"], ["cx2", "Y", "back", "razzo"]] });
    if (odd.t !== "p") throw new Error("wrong type");
    expect(odd.p.d[0].i[0]).toEqual(["bench", 99, "", 0, 0, ""]);
    expect(odd.cx).toEqual([["cx2", "Y", "back", "other"]]);
    expect(send(good)).toEqual(good);
  });

  test("garbage is refused, a bare code and a ?d= link are accepted", () => {
    expect(() => decodePayload("ciao")).toThrow();
    expect(() => decodePayload("https://x/#d=AAAAAAAAAAAA")).toThrow();
    const code = encodePayload(planToPayload(plan, base("t1", "Luca")));
    expect(extractCode(`app://import?d=${code}`)).toBe(code);
    expect(decodePayload(code).t).toBe("p");
  });
});
