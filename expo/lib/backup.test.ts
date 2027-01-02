import { expect, test } from "bun:test";

import { autoDue, autoName, backupLate, backupName, folderName, makeBackup, parseBackup, photoNames, stateMark } from "./backup";
import type { AppState, AutoBackup } from "./types";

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

const noon = new Date(2027, 0, 2, 12).getTime();
const HOUR = 3_600_000;
const auto = (x: Partial<AutoBackup>): AutoBackup => ({ on: true, every: "workout", folder: "f", at: noon, files: [], ...x });
const ended = (end: number, editedAt?: number) => ({ sessions: [{ id: "s", start: end - 1, end, editedAt, entries: [] }] }) as unknown as AppState;

test("an automatic copy is due after a workout, a day or a week, and again after a failure", () => {
  expect(autoDue(auto({}), ended(noon - 1), noon + HOUR)).toBe(false);
  expect(autoDue(auto({}), ended(noon + 1), noon + HOUR)).toBe(true);
  expect(autoDue(auto({}), ended(noon - 1, noon + 1), noon + HOUR)).toBe(true);
  // Still being corrected: a copy at every key would push out the older ones.
  expect(autoDue(auto({}), ended(noon - 1, noon + HOUR - 5000), noon + HOUR)).toBe(false);
  expect(autoDue(auto({ every: "day" }), ended(noon + 1), noon + 11 * HOUR)).toBe(false);
  expect(autoDue(auto({ every: "day" }), ended(1), noon + 13 * HOUR)).toBe(true);
  expect(autoDue(auto({ every: "week" }), ended(1), noon + 167 * HOUR)).toBe(false);
  expect(autoDue(auto({ every: "week" }), ended(1), noon + 168 * HOUR)).toBe(true);
  expect(autoDue(auto({ failed: true }), ended(1), noon)).toBe(true);
  expect(autoDue(auto({ failed: true, on: false }), ended(1), noon)).toBe(false);
});

test("a copy's own date is not a change, a new workout is", () => {
  const later = { ...state, settings: { ...state.settings, lastBackupAt: 5, autoBackup: auto({}) } };
  expect(stateMark(later)).toBe(stateMark(state));
  expect(stateMark({ ...state, sessions: [] })).not.toBe(stateMark(state));
});

test("Home speaks of a missing backup only when asked to", () => {
  const late = (settings: object, more: object = {}) => backupLate({ ...state, ...more, settings: { ...state.settings, ...settings } } as AppState, noon);
  expect(late({})).toBe(false);
  expect(late({ backupRemind: true })).toBe(true);
  expect(late({ backupRemind: true }, { hasSample: true })).toBe(false);
  expect(late({ backupRemind: true, lastBackupAt: noon - 13 * 24 * HOUR })).toBe(false);
  expect(late({ backupRemind: true, lastBackupAt: noon - 14 * 24 * HOUR })).toBe(true);
  expect(late({ backupRemind: true, autoBackup: auto({}) })).toBe(false);
});

test("the folder is called by its name, when the phone gives one", () => {
  expect(folderName("content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FForge/")).toBe("Forge");
  expect(folderName("content://com.android.externalstorage.documents/tree/primary%3A")).toBe("");
  expect(folderName("content://com.android.providers.downloads.documents/tree/msd%3A1234")).toBe("");
  expect(folderName("content://cloud/tree/acc%3D1%3Bdoc%3Dencoded")).toBe("");
});

test("automatic copies of the same day have different names", () => {
  expect(autoName(noon)).toBe("forge-auto-2027-01-02-1200.json");
});
