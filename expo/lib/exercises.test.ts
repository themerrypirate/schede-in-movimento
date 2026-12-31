import { describe, expect, test } from "bun:test";

import { startLabel, startOf } from "./exercises";
import { isTimed, minutesOf } from "./reps";
import type { Exercise } from "./types";

const base: Exercise = { id: "c1", name: "Rotazioni", muscle: "shoulders", equip: "dumbbell", custom: true };

describe("custom exercise numbers", () => {
  test("an exercise with its own sets, reps and kilos starts a workout with them", () => {
    expect(startOf({ ...base, sets: 2, reps: 15, weight: 4 })).toEqual({ sets: 2, reps: "15", weight: 4 });
    expect(startLabel({ ...base, sets: 2, reps: 15, weight: 4 }, String)).toBe("2 × 15 · 4 kg");
  });
  test("an exercise done for a time starts with minutes instead of repetitions", () => {
    expect(startOf({ ...base, sets: 1, minutes: 5 })).toEqual({ sets: 1, reps: "5 min" });
    expect(startLabel({ ...base, minutes: 5 }, String)).toBe("3 × 5 min");
    expect(isTimed("5 min")).toBe(true);
    expect(isTimed("8-10")).toBe(false);
  });
  test("the minutes are read out of a target, sets aside", () => {
    expect(minutesOf("3 × 1 min")).toBe(1);
    expect(minutesOf("2 × 1,5 min")).toBe(1.5);
    expect(minutesOf("10 min")).toBe(10);
    expect(minutesOf("4 × 8-10")).toBeUndefined();
    expect(minutesOf(undefined)).toBeUndefined();
  });
  test("without its own numbers it starts at 3 × 10 with no weight", () => {
    expect(startOf(base)).toEqual({ sets: 3, reps: "10" });
    expect(startLabel(base, String)).toBe("");
  });
});
