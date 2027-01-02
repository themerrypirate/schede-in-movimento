import { roundOf } from "./circuits";
import type { SessionEntry, Settings, Training } from "./types";

export const DEFAULT_PAUSE = 20;

/** The options a workout follows: what its plan asks for, and the person's own for the rest. */
export function trainingFor(own: Settings, asked: Training | undefined): Pick<Settings, "restSec" | "restPauseSec" | "restNextSec" | "effort"> {
  return { restSec: own.restSec, restPauseSec: asked?.rp ?? own.restPauseSec, restNextSec: asked?.next ?? own.restNextSec, effort: asked?.effort ?? own.effort };
}

/** What a link or an edit asks for, without what is empty or makes no sense; nothing when that is all. */
export function cleanTraining(x: unknown): Training | undefined {
  if (!x || typeof x !== "object") return undefined;
  const { effort, rp, next } = x as Record<string, unknown>;
  const secs = (n: unknown, max: number) => (typeof n === "number" && n >= 1 ? Math.min(max, Math.round(n)) : undefined);
  const out: Training = {};
  if (effort === "rpe" || effort === "rir") out.effort = effort;
  const a = secs(rp, 120), b = secs(next, 600);
  if (a) out.rp = a;
  if (b) out.next = b;
  return Object.keys(out).length ? out : undefined;
}

/** What a plan asks for, in a few words; empty when nothing. */
export function trainingText(t: Training | undefined, L: (it: string, en: string) => string): string {
  return [
    t?.effort ? L(`sforzo ${t.effort.toUpperCase()}`, `effort ${t.effort.toUpperCase()}`) : "",
    t?.rp ? L(`rest-pause ${t.rp} s`, `rest-pause ${t.rp} s`) : "",
    t?.next ? L(`tra gli esercizi ${t.next} s`, `between exercises ${t.next} s`) : "",
  ].filter(Boolean).join(" · ");
}

/**
 * Seconds of rest after ticking set `j` of exercise `i`; 0 is no pause.
 * A rest-pause or cluster set next has its own short rest. After the last set of an exercise (or circuit), the rest between
 * exercises, when switched on and something is left to do. Otherwise the exercise's own rest, or the one in Options.
 */
export function restAfter(entries: SessionEntry[], i: number, j: number, s: Pick<Settings, "restSec" | "restPauseSec" | "restNextSec">): number {
  const e = entries[i];
  const next = e.sets[j + 1];
  if (!e.circuit && next?.rp && !next.done) return s.restPauseSec ?? DEFAULT_PAUSE;
  const { from, to } = roundOf(entries, i);
  const left = (x: SessionEntry, n: number) => x.sets.some((y, k) => !y.done && !(n === i && k === j));
  const over = !entries.some((x, n) => n >= from && n < to && left(x, n));
  if (s.restNextSec && over && entries.some(left)) return s.restNextSec;
  return e.rest ?? s.restSec;
}
