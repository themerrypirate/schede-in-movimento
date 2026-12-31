// What a set asks for is one short text, in plans and in links: "12", "6-8", "max", or a time.
// A time is kept in minutes ("1 min", "0.75 min"), which every version of the app can read, and shown as "45 s" or "1:30 min".

/** To failure: as many as possible, or as long as possible. */
export const MAX = "max";
export const MAX_TIME = "max min";

const MIN = "(?:min(?:s|ut[oi]|utes?)?\\.?|['′’])";
const SEC = "(?:sec(?:s|ond[oi]|onds?)?\\.?|s|\"|''|″|”)";
const N = "(\\d+(?:[.,]\\d+)?)";
const CLOCK = new RegExp(`^(\\d+):([0-5]\\d)\\s*${MIN}?$`, "i");
const BOTH = new RegExp(`^(\\d+)\\s*${MIN}\\s*(\\d{1,2})\\s*${SEC}?$`, "i");
const ONE = new RegExp(`^${N}\\s*(?:(${MIN})|${SEC})$`, "i");
const RANGE = new RegExp(`^${N}\\s*[-–]\\s*${N}\\s*(?:(${MIN})|${SEC})$`, "i");
const FAILURE = /^(max|massimo|(a )?cedimento|(to )?failure|amrap)$/i;

const num = (t: string) => parseFloat(t.replace(",", "."));

/** The minutes in a text that is exactly one time ("1 min", "30 sec", "1:30"). */
export function timeOf(text: string): number | undefined {
  const t = text.trim();
  const two = CLOCK.exec(t) ?? BOTH.exec(t);
  if (two) return Number(two[1]) + Number(two[2]) / 60;
  const one = ONE.exec(t);
  return one ? num(one[1]) / (one[2] ? 1 : 60) : undefined;
}

/** The minutes in a target such as "3 × 1,5 min"; the shorter end of a range; undefined when it counts repetitions. */
export function minutesOf(target: string | undefined): number | undefined {
  const t = (target ?? "").replace(/^\d+ × /, "").trim();
  const exact = timeOf(t);
  if (exact !== undefined) return exact;
  const range = RANGE.exec(t);
  if (range) return num(range[1]) / (range[3] ? 1 : 60);
  const loose = /\bmin\b/i.test(t) ? /\d+(?:[.,]\d+)?/.exec(t) : null;
  return loose ? num(loose[0]) : undefined;
}

export const isMax = (reps: string) => reps === MAX || reps === MAX_TIME;
/** True when a target counts time, not repetitions. */
export const isTimed = (reps: string | undefined) => reps === MAX_TIME || minutesOf(reps) !== undefined;

/** A time as it is kept. */
export const timeText = (minutes: number) => `${Number(minutes.toFixed(4))} min`;

/** Text typed by hand brought to the way it is kept; what is not understood stays as written. */
export function tidyReps(text: string): string {
  const m = timeOf(text);
  if (m !== undefined) return timeText(m);
  return FAILURE.test(text.trim()) ? MAX : text;
}

/** A time to read: ["45", "s"], ["2", "min"], ["1:30", "min"]. */
export function clock(minutes: number): [value: string, unit: "s" | "min"] {
  const s = Math.round(minutes * 60);
  if (s > 0 && s < 60) return [String(s), "s"];
  return [s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : String(s / 60), "min"];
}
export const fmtTime = (minutes: number) => clock(minutes).join(" ");

/** A target to read. */
export function repsText(reps: string): string {
  const m = timeOf(reps);
  return m !== undefined ? fmtTime(m) : isMax(reps) ? MAX : reps;
}

/** From repetitions to time and back: the old numbers mean nothing there, so it starts from a common one; "max" stays. */
export function switchKind(reps: string, timed: boolean): string {
  if (isTimed(reps) === timed) return reps;
  return isMax(reps) ? (timed ? MAX_TIME : MAX) : timed ? timeText(1) : "10";
}

/**
 * A set logged as repetitions whose target was a time the app could not read yet: "30 sec" was logged as 30 repetitions.
 * Undefined when what the number meant is not sure.
 */
export function minutesLogged(target: string | undefined, r: number): number | undefined {
  // Only targets such as "3 × 1 min": one with a target per set came later, and is always read right.
  if (!/^\d+ × /.test(target ?? "")) return undefined;
  const t = (target ?? "").replace(/^\d+ × /, "").trim();
  // These were read as times already, but the minutes were not kept in the set.
  if (/\bmin\b/i.test(t)) return minutesOf(t);
  const m = timeOf(t);
  if (m === undefined) return undefined;
  if (r === parseInt(t, 10)) return m;
  const one = ONE.exec(t);
  return one ? r / (one[2] ? 1 : 60) : undefined;
}
