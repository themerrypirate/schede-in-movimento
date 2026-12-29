import { describe, expect, test } from "bun:test";

import { startLabel, startOf } from "./exercises";
import type { Exercise } from "./types";

const base: Exercise = { id: "c1", name: "Rotazioni", muscle: "shoulders", equip: "dumbbell", custom: true };

describe("custom exercise numbers", () => {
  test("an exercise with its own sets, reps and kilos starts a workout with them", () => {
    expect(startOf({ ...base, sets: 2, reps: 15, weight: 4 })).toEqual({ sets: 2, reps: "15", weight: 4 });
    expect(startLabel({ ...base, sets: 2, reps: 15, weight: 4 }, String)).toBe("2 × 15 · 4 kg");
  });
  test("without its own numbers it starts at 3 × 10 with no weight", () => {
    expect(startOf(base)).toEqual({ sets: 3, reps: "10" });
    expect(startLabel(base, String)).toBe("");
  });
});
