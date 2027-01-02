import { isTimed, minutesOf, repsText, switchKind } from "./reps";
import { fmtNum } from "./stats";
import type { PlanItem, SetLog, SetTarget } from "./types";

// An exercise asks the same of every set (`reps`, `weight`), or has one target per set in `each`.
// The number of sets lives elsewhere (`sets`, or the rounds of its circuit), so `each` is always read through `targetsOf`.

/** As many as a share link carries: a slip on the number of sets must not fill the screen with rows. */
const MAX_SETS = 99;

/** The target of each of the `count` sets: missing ones repeat the last. Undefined when every set is the same. */
export function targetsOf(item: PlanItem, count: number): SetTarget[] | undefined {
  const each = item.each;
  if (!each?.length) return undefined;
  return Array.from({ length: Math.min(MAX_SETS, Math.max(1, count)) }, (_, i) => each[Math.min(i, each.length - 1)]);
}

/** `reps` and `weight` follow the first set: what an older copy of the app, which ignores `each`, will show. */
function withEach(item: PlanItem, each: SetTarget[]): PlanItem {
  return { ...item, each, reps: each[0].reps, weight: each[0].weight };
}

/** Gives each set its own target, all starting from the shared one. */
export function vary(item: PlanItem, count: number): PlanItem {
  return withEach(item, Array.from({ length: Math.min(MAX_SETS, Math.max(1, count)) }, () => ({ reps: item.reps, ...(item.weight ? { weight: item.weight } : {}) })));
}

/** Back to one target for every set: the first one's. */
export function unify(item: PlanItem): PlanItem {
  return { ...item, each: undefined };
}

/** Counts the whole exercise in time, or in repetitions. */
export function setTimed(item: PlanItem, timed: boolean): PlanItem {
  const each = item.each?.map((t) => ({ ...t, reps: switchKind(t.reps, timed) }));
  return { ...item, reps: switchKind(item.reps, timed), ...(each ? { each } : {}) };
}

/** Changes one set. Targets past `count` are kept, so lowering the sets by mistake loses nothing. */
export function setTarget(item: PlanItem, count: number, index: number, patch: Partial<SetTarget>): PlanItem {
  const now = targetsOf(item, count);
  if (!now) return item;
  return withEach(item, [...now.map((t, i) => (i === index ? { ...t, ...patch } : t)), ...(item.each ?? []).slice(count)]);
}

/** Kept in saved workouts and compared with them, so it is the same in every language; `showTarget` is for reading. */
const plain = (n: number) => String(Math.round(n * 100) / 100);

/** One line for all the sets: "12 / 10 / 8", or "60×12  65×10  70×8" as finished sets are written. */
export function targetText(each: SetTarget[]): string {
  if (!each.some((t) => t.weight)) return each.map((t) => repsText(t.reps) || "–").join(" / ");
  return each.map((t) => (isTimed(t.reps) ? `${t.weight ? `${plain(t.weight)} kg · ` : ""}${repsText(t.reps)}` : `${plain(t.weight ?? 0)}×${t.reps || "–"}`)).join("  ");
}

/** The target of a workout's exercise whose sets are all the same: "3 × 8 · 60 kg". */
export function sameTarget(sets: number, item: SetTarget): string {
  return `${sets} × ${repsText(item.reps) || "–"}${item.weight ? ` · ${plain(item.weight)} kg` : ""}`;
}

/** Whether two targets ask the same of a set, however many sets there are. Workouts saved before the kilos were part of it are given the benefit of the doubt. */
export function asksSame(before: string, now: string): boolean {
  const set = (t: string) => t.replace(/^\d+ × /, "");
  return set(before) === set(now) || set(before) === set(now).replace(/ · [\d.]+ kg$/, "");
}

/** A saved target as it is read: "62,5×12" in Italian. */
export function showTarget(target: string): string {
  return target.replace(/\d+\.\d+/g, (t) => fmtNum(Number(t)));
}

/**
 * The sets a workout starts with when each has its own target. What the plan asks comes first, so a change made by
 * the trainer shows at once; `last` fills what the plan leaves open. `again`: last time followed these same targets,
 * set by set, so its numbers win.
 */
export function startingSets(each: SetTarget[], last: SetLog[], again: boolean): SetLog[] {
  const repeat = again && last.length === each.length;
  return each.map((t, i) => {
    const p = last[Math.min(i, last.length - 1)];
    const w = (repeat ? p?.w : t.weight ?? p?.w) ?? 0;
    const mark = repeat ? markOf(p) : {};
    if (isTimed(t.reps)) return { w, r: 0, m: (repeat ? p?.m : undefined) ?? minutesOf(t.reps) ?? p?.m ?? 0, ...mark, done: false };
    const r = parseInt(t.reps, 10) || 0;
    return { w, r: (repeat && p?.m == null ? p?.r : undefined) ?? (r || (p?.r ?? 0)), ...mark, done: false };
  });
}

/** What a set is marked as: a warm-up, or a rest-pause or cluster set. */
export function markOf(x: SetLog | undefined): Pick<SetLog, "warm" | "rp"> {
  return x?.warm ? { warm: true } : x?.rp ? { rp: true } : {};
}

/**
 * Last time's warm-ups, to begin with them again. Done on top of the `count` sets asked for, they go before them (`lead`);
 * done within them, they keep their place in `sets`. Rest-pause and cluster sets done past the last one asked for come back after it (`tail`).
 */
export function warmUps(last: SetLog[], count: number): { lead: SetLog[]; sets: SetLog[]; tail: SetLog[] } {
  const extra = last.length > count && last.some((x) => x.warm);
  const again = ({ effort: _, ...x }: SetLog): SetLog => ({ ...x, done: false });
  const lead = extra ? last.filter((x) => x.warm) : [];
  const own = extra ? last.filter((x) => !x.warm) : last;
  const tail = own.filter((x, i) => i >= count && x.rp);
  return { lead: lead.map(again), sets: tail.length ? own.filter((x) => !tail.includes(x)) : own, tail: tail.map(again) };
}

/** Sets not done yet, counted in time or in repetitions instead: last time's numbers when they were of that kind. */
export function setsAs(sets: SetLog[], timed: boolean, last: SetLog[]): SetLog[] {
  return sets.map((x, i) => {
    const { w, done } = x;
    const p = last[Math.min(i, last.length - 1)];
    const same = p !== undefined && (p.m != null) === timed;
    return { w, ...(timed ? { r: 0, m: same ? p.m : 1 } : { r: same ? p.r : 10 }), ...markOf(x), done };
  });
}
