import { expect, test } from "bun:test";

import { BUILTIN } from "./exercises";
import { searchExercises } from "./find-exercise";
import type { Exercise } from "./types";

const first = (q: string, lang: "it" | "en" = "it", n = 1) => searchExercises(BUILTIN, q, lang).slice(0, n).map((e) => e.id);

test("the name on screen comes first, whatever the order of the words", () => {
  expect(first("panca manubri")).toEqual(["bench_db"]);
  expect(first("manubri panca")).toEqual(["bench_db"]);
  expect(first("squat")).toEqual(["squat"]);
  expect(first("stacco")).toEqual(["deadlift"]);
});
test("English names are found in Italian, and the other way round", () => {
  expect(first("bench press")).toEqual(["bench"]);
  expect(first("push up")).toEqual(["pushup"]);
  expect(first("pullup")).toEqual(["pullup"]);
  expect(first("pull-up")).toEqual(["pullup"]);
  expect(first("trazioni", "en")).toEqual(["pullup"]);
});
test("another ending, a muscle, a tool or a gym name finds it too", () => {
  expect(first("squat bulgaro")).toEqual(["bulgarian"]);
  expect(searchExercises(BUILTIN, "curl bicipiti", "it").length).toBeGreaterThan(5);
  expect(searchExercises(BUILTIN, "addominali", "it").every((e) => e.muscle === "abs" || /addominal/i.test(e.it ?? ""))).toBe(true);
  expect(first("rdl")).toEqual(["rdl"]);
  expect(first("spinte manubri", "it", 9)).toContain("bench_db");
});
test("nothing typed keeps the list, nonsense finds nothing", () => {
  expect(searchExercises(BUILTIN, "  ", "it")).toBe(BUILTIN);
  expect(searchExercises(BUILTIN, "qwzx", "it")).toEqual([]);
});
test("an exercise of one's own is found by its name and its own tool", () => {
  const own: Exercise = { id: "c_1", name: "Ponte strano", muscle: "glutes", equip: "other", tools: ["Fitball"], custom: true };
  expect(searchExercises([own], "ponte", "en")).toEqual([own]);
  expect(searchExercises([own], "fitball", "it")).toEqual([own]);
});
