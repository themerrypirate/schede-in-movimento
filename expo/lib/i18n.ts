import { useCallback } from "react";

import { setDecimalComma } from "./stats";
import { getState, useStore } from "./store";
import type { Equip, MeasureKey, MuscleId } from "./types";

export type Lang = "it" | "en";

function deviceLang(): Lang {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase().startsWith("it") ? "it" : "en";
  } catch {
    return "it";
  }
}
function resolve(setting: "auto" | Lang): Lang {
  const lang = setting === "auto" ? deviceLang() : setting;
  // Every screen asks for its language before it writes a number.
  setDecimalComma(lang === "it");
  return lang;
}

export function getLang(): Lang {
  return resolve(getState().settings.lang);
}
export function useLang(): Lang {
  return resolve(useStore((s) => s.settings.lang));
}
/** Both wordings sit at the call site: `L("Schede", "Plans")`. */
export function useL(): (it: string, en: string) => string {
  const lang = useLang();
  return useCallback((it: string, en: string) => (lang === "it" ? it : en), [lang]);
}

export const MUSCLE_NAMES: Record<MuscleId, [string, string]> = {
  chest: ["Petto", "Chest"],
  back: ["Schiena", "Back"],
  shoulders: ["Spalle", "Shoulders"],
  biceps: ["Bicipiti", "Biceps"],
  triceps: ["Tricipiti", "Triceps"],
  forearms: ["Avambracci", "Forearms"],
  abs: ["Addominali", "Abs"],
  glutes: ["Glutei", "Glutes"],
  quads: ["Quadricipiti", "Quads"],
  hamstrings: ["Femorali", "Hamstrings"],
  calves: ["Polpacci", "Calves"],
};
export const GROUP_NAMES: Record<"chest" | "back" | "shoulders" | "arms" | "core" | "legs", [string, string]> = {
  chest: ["Petto", "Chest"],
  back: ["Schiena", "Back"],
  shoulders: ["Spalle", "Shoulders"],
  arms: ["Braccia", "Arms"],
  core: ["Addome", "Core"],
  legs: ["Gambe", "Legs"],
};

/** Shown where a plan still holds an exercise the person has deleted. */
export const GONE: [string, string] = ["Esercizio eliminato", "Deleted exercise"];

export const EQUIP_NAMES: Record<Equip, [string, string]> = {
  barbell: ["Bilanciere", "Barbell"],
  dumbbell: ["Manubri", "Dumbbells"],
  machine: ["Macchina", "Machine"],
  cable: ["Cavi", "Cable"],
  band: ["Elastico", "Resistance band"],
  kettlebell: ["Kettlebell", "Kettlebell"],
  body: ["Corpo libero", "Bodyweight"],
  other: ["Altro", "Other"],
};
/** One tool by name: a known one in the current language, the person's own as they wrote it. */
export function toolName(tool: string, lang: "it" | "en"): string {
  const known = EQUIP_NAMES[tool as Equip];
  return known ? pick(known, lang) : tool;
}
/** The tools of an exercise, as one line. */
export function equipLabel(e: { equip: Equip; tools?: string[] }, lang: "it" | "en"): string {
  return (e.tools?.length ? e.tools : [e.equip]).map((t) => toolName(t, lang)).join(", ");
}
export const MEASURE_NAMES: Record<MeasureKey, [string, string, string]> = {
  weight: ["Peso", "Weight", "kg"],
  fat: ["Massa grassa", "Body fat", "%"],
  chest: ["Petto", "Chest", "cm"],
  waist: ["Vita", "Waist", "cm"],
  hips: ["Fianchi", "Hips", "cm"],
  arm: ["Braccio", "Arm", "cm"],
  thigh: ["Coscia", "Thigh", "cm"],
};
export function pick(pair: readonly [string, string, ...string[]], lang: Lang): string {
  return lang === "it" ? pair[0] : pair[1];
}

const locale = (lang: Lang) => (lang === "it" ? "it-IT" : "en-GB");
/** The year is said only for a day of another year that is far enough to be mistaken for one of this year. */
export function fmtDate(t: number, lang: Lang, long = false): string {
  const d = new Date(t);
  const now = Date.now();
  const year = d.getFullYear() !== new Date(now).getFullYear() && Math.abs(now - t) > 180 * 86_400_000 ? { year: "numeric" as const } : {};
  return d.toLocaleDateString(locale(lang), long ? { weekday: "long", day: "numeric", month: "long", ...year } : { day: "numeric", month: "short", ...year });
}
/** "Giovedì 31 dicembre": only the first letter is a capital, as Italian wants. */
export function fmtDayTitle(t: number, lang: Lang): string {
  const s = fmtDate(t, lang, true);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export function fmtDayShort(t: number, lang: Lang): string {
  return new Date(t).toLocaleDateString(locale(lang), { weekday: "short" }).replace(".", "").slice(0, 3);
}
/** "oggi", "ieri", "3 giorni fa". */
export function daysAgo(t: number, now: number, lang: Lang): string {
  const a = new Date(t); a.setHours(0, 0, 0, 0);
  const b = new Date(now); b.setHours(0, 0, 0, 0);
  const d = Math.round((b.getTime() - a.getTime()) / 86_400_000);
  if (d <= 0) return lang === "it" ? "oggi" : "today";
  if (d === 1) return lang === "it" ? "ieri" : "yesterday";
  return lang === "it" ? `${d} giorni fa` : `${d} days ago`;
}
