import { expect, test } from "bun:test";

import { groupShares, startOfDay, trainedDays } from "./stats";
import type { Session } from "./types";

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
