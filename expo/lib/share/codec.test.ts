import { describe, expect, test } from "bun:test";

import type { AppState, Plan, Session } from "../types";
import { buildLink, decodePayload, encodePayload, extractCode } from "./codec";
import { buildReport, importPlan, mergeReport, planImportStatus, planToPayload } from "./merge";

const base = (userId: string, name: string): AppState => ({
  v: 1, plans: [], sessions: [], active: null, restUntil: null, measures: [], customExercises: [], clients: [], schedule: {}, hasSample: false,
  settings: { lang: "it", restOn: true, restSec: 90, name, userId, baseUrl: "", remindOn: false, remindDays: 7, lastSentAt: 0, allMeasures: false, ptOn: false },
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
    expect(first.state.clients[0]).toMatchObject({ id: "c1", name: "Merry" });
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
    const t = mergeReport(mergeReport(base("t1", "Luca"), a).state, b).state;
    expect(t.clients.map((c) => [c.name, c.sessions.length])).toEqual([["Merry", 1], ["Pippin", 1]]);
  });

  test("workouts land on the client the trainer added by name, matched by the plan written for them", () => {
    const trainer: AppState = {
      ...base("t1", "Luca"),
      plans: [{ ...plan, clientId: "local-mario" }],
      clients: [
        { id: "local-mario", name: "Mario", sessions: [], lastReceived: 0, local: true },
        { id: "local-anna", name: "Anna", sessions: [], lastReceived: 0, local: true },
      ],
    };
    const report = buildReport({ ...base("c7", "Super Mario"), sessions: [workout("s1", 5000)] }, 0, 6000);
    const first = mergeReport(trainer, report);
    expect(first.clientId).toBe("local-mario");
    expect(first.state.clients).toHaveLength(2);
    expect(first.state.clients[0]).toMatchObject({ id: "local-mario", name: "Mario", senderId: "c7" });
    // Later reports, even without that plan, keep going to Mario.
    const later = buildReport({ ...base("c7", "Super Mario"), sessions: [{ ...workout("s2", 8000), planShareId: undefined }] }, 6000, 9000);
    const second = mergeReport(first.state, later);
    expect(second.state.clients).toHaveLength(2);
    expect(second.state.clients[0].sessions).toHaveLength(2);
  });

  test("a client added by name is matched by name; an unknown sender becomes a new client", () => {
    const trainer: AppState = { ...base("t1", "Luca"), clients: [{ id: "local-mario", name: "Mario", sessions: [], lastReceived: 0, local: true }] };
    const mario = buildReport({ ...base("c7", "mario "), sessions: [workout("s1", 5000)] }, 0, 6000);
    const pippin = buildReport({ ...base("c8", "Pippin"), sessions: [workout("s9", 5000)] }, 0, 6000);
    const t = mergeReport(mergeReport(trainer, mario).state, pippin).state;
    expect(t.clients.map((c) => [c.id, c.name, c.sessions.length])).toEqual([["local-mario", "Mario", 1], ["c8", "Pippin", 1]]);
  });

  test("the trainer's copy of a client's plan stays that client's when its own link is opened again", () => {
    const trainer: AppState = { ...base("t1", "Luca"), plans: [{ ...plan, clientId: "local-mario" }] };
    const back = importPlan(trainer, planToPayload({ ...plan, updatedAt: 2000 }, trainer));
    expect(back.plans).toHaveLength(1);
    expect(back.plans[0].clientId).toBe("local-mario");
  });

  test("a plan held only for a client can also be saved as one's own, and later links update that one", () => {
    const trainer: AppState = { ...base("t1", "Luca"), plans: [{ ...plan, clientId: "local-mario" }] };
    const both = importPlan(trainer, planToPayload(plan, trainer), true);
    expect(both.plans.map((p) => p.clientId)).toEqual([undefined, "local-mario"]);
    const newer = planToPayload({ ...plan, name: "Forza C", updatedAt: 2000 }, trainer);
    expect(planImportStatus(both, newer)).toBe("update");
    expect(importPlan(both, newer, true).plans.map((p) => p.name)).toEqual(["Forza C", "Forza A/B"]);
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
