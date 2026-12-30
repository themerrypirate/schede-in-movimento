import { expect, test } from "bun:test";

import { backupName, makeBackup, parseBackup, photoNames } from "./backup";
import type { AppState } from "./types";

const state = {
  v: 1,
  plans: [{ id: "p1", name: "Forza", days: [] }],
  sessions: [{ id: "s1", start: 1, end: 2, entries: [] }],
  active: null,
  restUntil: 123,
  measures: [{ id: "m1", date: 1, weight: 73.3 }],
  customExercises: [],
  clients: [{ id: "c1", name: "Mario", note: "ginocchio", sessions: [] }],
  schedule: { "2026-12-31": { planId: "p1" } },
  photos: [{ id: "f1", file: "a.jpg", date: 1 }],
  pass: "pass.jpg",
  settings: { name: "Merry", userId: "u1" },
  hasSample: false,
} as unknown as AppState;

test("a backup gives back everything that was on the device, pictures included", () => {
  const back = parseBackup(makeBackup(state, { "a.jpg": "QUJD", "pass.jpg": "REVG" }, 1_800_000_000_000));
  expect(back?.at).toBe(1_800_000_000_000);
  expect(back?.state).toEqual({ ...state, restUntil: null });
  expect(back?.photos).toEqual({ "a.jpg": "QUJD", "pass.jpg": "REVG" });
});

test("the pictures to save are the progress photos and the gym pass", () => {
  expect(photoNames(state)).toEqual(["a.jpg", "pass.jpg"]);
});

test("a file that is not a backup is refused", () => {
  expect(parseBackup("ciao")).toBeNull();
  expect(parseBackup("{}")).toBeNull();
  expect(parseBackup(JSON.stringify({ app: "allenamenti-backup", v: 1, state: { plans: [] } }))).toBeNull();
  expect(parseBackup(makeBackup({ ...state, sessions: [{ id: "s1" }] } as unknown as AppState, {}, 1))).toBeNull();
  expect(parseBackup("https://example.com/#d=abc")).toBeNull();
});

test("a picture name cannot point outside the pictures folder", () => {
  const text = JSON.stringify({ app: "allenamenti-backup", v: 1, at: 1, state, photos: { "../x.jpg": "QUJD", "ok.jpg": "QUJD" } });
  expect(Object.keys(parseBackup(text)?.photos ?? {})).toEqual(["ok.jpg"]);
});

test("the file is named after its day", () => {
  expect(backupName(new Date(2026, 11, 29, 21).getTime())).toBe("backup-allenamenti-2026-12-29.json");
});
