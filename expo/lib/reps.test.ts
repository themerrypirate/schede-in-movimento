import { describe, expect, test } from "bun:test";

import { fmtTime, isTimed, minutesLogged, minutesOf, repsText, switchKind, tidyReps, timeText } from "./reps";

describe("repetitions and times", () => {
  test("a time is understood however it is written", () => {
    for (const [t, s] of [["1 min", 60], ["1min", 60], ["2 minuti", 120], ["1,5 min", 90], ["1:30", 90], ["1:30 min", 90], ["1'30", 90], ["1 min 30 sec", 90], ["30 sec", 30], ["45s", 45], ["20 secondi", 20], ['30"', 30]] as const) {
      expect([t, Math.round((minutesOf(t) ?? 0) * 60)]).toEqual([t, s]);
      expect(isTimed(tidyReps(t))).toBe(true);
    }
  });

  test("anything else stays as written", () => {
    for (const t of ["12", "6-8", "8+", "2x8", "", "12 per lato", "30 m", "5-10 min", "30-45 sec"]) expect(tidyReps(t)).toBe(t);
    expect([minutesOf("12"), minutesOf("8+"), minutesOf("30 m")]).toEqual([undefined, undefined, undefined]);
    expect([minutesOf("5-10 min"), minutesOf("30-45 sec")]).toEqual([5, 0.5]);
    expect(["A cedimento", "MAX", "amrap"].map(tidyReps)).toEqual(["max", "max", "max"]);
  });

  test("seconds survive being kept as minutes, and read well", () => {
    for (let s = 1; s < 200; s++) expect(Math.round((minutesOf(timeText(s / 60)) ?? 0) * 60)).toBe(s);
    expect([45 / 60, 1, 1.5, 0, 90].map(fmtTime)).toEqual(["45 s", "1 min", "1:30 min", "0 min", "90 min"]);
    expect(["0.75 min", "max min", "6-8"].map(repsText)).toEqual(["45 s", "max", "6-8"]);
  });

  test("switching between repetitions and time keeps max", () => {
    expect([switchKind("8", true), switchKind("max", true), switchKind("0.5 min", false), switchKind("max min", false), switchKind("8", false)]).toEqual(["1 min", "max min", "10", "max", "8"]);
  });

  test("a time once logged as repetitions is put right only when its meaning is sure", () => {
    expect(minutesLogged("3 × 30 sec", 30)).toBe(0.5);
    expect(minutesLogged("3 × 30 sec", 45)).toBe(0.75);
    expect(minutesLogged("3 × 1min", 1)).toBe(1);
    expect(minutesLogged("3 × 1 min", 0)).toBe(1);
    expect(minutesLogged("3 × 1'30", 1)).toBe(1.5);
    expect(minutesLogged("3 × 1'30", 80)).toBeUndefined();
    expect(minutesLogged("3 × 8-10", 9)).toBeUndefined();
    expect(minutesLogged("12 / 1 min", 12)).toBeUndefined();
  });
});
