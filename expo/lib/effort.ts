import type { SetLog } from "./types";

// How hard a set was, kept as one text with its scale ("RPE 8.5", "RIR 2"), so history and the trainer read what the person wrote.
export type Scale = "rpe" | "rir";

/** What can be picked: below RPE 6 nobody tells one from the next. */
export const EFFORTS: Record<Scale, number[]> = { rpe: [6, 7, 7.5, 8, 8.5, 9, 9.5, 10], rir: [0, 1, 2, 3, 4, 5] };

export const effort = (scale: Scale, n: number): string => `${scale.toUpperCase()} ${n}`;

/** The text when it is one of ours; anything else, from a link or a file, is nothing. */
export function cleanEffort(x: unknown): string | undefined {
  const m = typeof x === "string" ? /^(?:RPE|RIR) (\d{1,2}(?:\.5)?)$/.exec(x) : null;
  return m && Number(m[1]) <= 10 ? (x as string) : undefined;
}

/** The number on the other scale too: with 2 repetitions left, RPE is 8. */
export function effortOn(scale: Scale, set: SetLog): number | undefined {
  const text = cleanEffort(set.effort);
  if (!text) return undefined;
  const n = Number(text.slice(4));
  return text.startsWith(scale.toUpperCase()) ? n : 10 - n;
}
