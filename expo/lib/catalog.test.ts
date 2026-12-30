import { describe, expect, test } from "bun:test";

import catalog from "./catalog.json";
import images from "./exercise-images.json";
import { BUILTIN, MUSCLES, startOf } from "./exercises";

const EQUIPS = ["barbell", "dumbbell", "machine", "cable", "band", "kettlebell", "body", "other"];

describe("exercise catalog", () => {
  test("ids and names are unique, muscles and tools exist", () => {
    for (const key of ["id", "it", "en"] as const) expect(new Set(BUILTIN.map((e) => e[key]?.toLowerCase())).size).toBe(BUILTIN.length);
    for (const e of BUILTIN) {
      expect(EQUIPS).toContain(e.equip);
      for (const m of [e.muscle, ...(e.second ?? [])]) expect(MUSCLES).toContain(m);
      expect(e.second ?? []).not.toContain(e.muscle);
    }
  });
  test("a picture belongs to one exercise only", () => {
    const listed: Record<string, string | undefined> = images.exercises;
    const inCatalog = new Set(Object.values(catalog).flat().map((r) => r[0] as string));
    const slugs = BUILTIN.map((e) => listed[e.id] ?? (inCatalog.has(e.id) ? e.id : undefined)).filter(Boolean);
    expect(slugs.length).toBe(706);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
  test("cardio and holds start with minutes, the rest with repetitions", () => {
    const start = (id: string) => startOf(BUILTIN.find((e) => e.id === id));
    expect(start("rowing-machine")).toEqual({ sets: 1, reps: "10 min" });
    expect(start("side-plank")).toEqual({ sets: 3, reps: "1 min" });
    expect(start("cat-cow")).toEqual({ sets: 2, reps: "1 min" });
    expect(start("push-press")).toEqual({ sets: 3, reps: "10" });
  });
});
