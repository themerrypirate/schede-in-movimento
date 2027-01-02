import { describe, expect, test } from "bun:test";

import { followUp, freeName, planWeek } from "./follow-up";
import type { Plan, Session } from "./types";

const DAY = 86_400_000;
const now = new Date(2027, 0, 20, 12).getTime();
const ago = (d: number) => now - d * DAY;
const plan = (x: Partial<Plan> = {}): Plan => ({ id: "p", shareId: "sp", name: "Forza", clientId: "c", updatedAt: 5, sent: 5, begun: ago(10), days: [{ id: "d", name: "A", items: [{ id: "i", exId: "squat", sets: 3, reps: "8" }] }], ...x });
const done = (d: number, x: Partial<Session> = {}): Session => ({ id: `s${d}`, title: "A", planShareId: "sp", start: ago(d), end: ago(d) + 1, entries: [], ...x });
const why = (plans: Plan[], sessions: Session[] = [done(2)]) => followUp({ id: "c", sessions }, plans, now);

describe("who the trainer should follow up", () => {
  test("no plan, an empty one, or one of somebody else", () => {
    expect([why([]), why([plan({ days: [] })]), why([plan({ clientId: "x" })])]).toEqual([{ kind: "none" }, { kind: "none" }, { kind: "none" }]);
  });
  test("never sent, changed since, sent as it is, or from before this was kept", () => {
    expect([why([plan({ sent: 0 })]), why([plan({ updatedAt: 9 })]), why([plan()]), why([plan({ sent: undefined, updatedAt: 9 })])]).toEqual([{ kind: "send" }, { kind: "resend" }, undefined, undefined]);
  });
  test("a plan runs out from its first workout, and only the latest counts", () => {
    expect(why([plan({ weeks: 4, begun: ago(20) })])).toBeUndefined();
    expect(why([plan({ weeks: 4, begun: ago(21) })])).toEqual({ kind: "ending", days: 7 });
    expect(why([plan({ weeks: 4, begun: undefined })], [done(25), done(2)])).toEqual({ kind: "ending", days: 3 });
    expect(why([plan({ weeks: 4, begun: ago(28) })])).toEqual({ kind: "over" });
    expect(why([plan({ id: "n", shareId: "n", begun: ago(1) }), plan({ weeks: 4, begun: ago(60) })])).toBeUndefined();
    expect(planWeek(plan({ weeks: 6, begun: ago(28) }), { sessions: [] }, now)).toEqual({ week: 5, left: 14 });
  });
  test("still after more than 20 days, unless a plan was just sent", () => {
    expect([why([plan({ begun: ago(40) })], [done(20)]), why([plan({ begun: ago(40) })], [done(21)])]).toEqual([undefined, { kind: "still", days: 21, ever: true }]);
    expect(why([plan({ begun: ago(3) })], [done(30)])).toBeUndefined();
    expect(why([plan({ begun: ago(25) })], [])).toEqual({ kind: "still", days: 25, ever: false });
    expect(why([plan({ sent: undefined, begun: undefined })], [])).toBeUndefined();
  });
});

test("a copy gets a name that is free", () => {
  expect([freeName("Forza", []), freeName("Forza", ["forza "]), freeName("Forza 2", ["Forza", "Forza 2"]), freeName("", [""])]).toEqual(["Forza", "Forza 2", "Forza 3", ""]);
});
