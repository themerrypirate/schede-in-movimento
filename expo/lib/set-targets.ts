import { isTimed, minutesOf, repsText, switchKind } from "./reps";
import { fmtNum, warmSign } from "./stats";
import type { Mark, PlanDay, PlanItem, SetLog, SetTarget, Settings } from "./types";

// An exercise asks the same of every set (`reps`, `weight`), or has one target per set in `each`.
// The number of sets lives elsewhere (`sets`, or the rounds of its circuit), so `each` is always read through `targetsOf`.

/** As many as a share link carries: a slip on the number of sets must not fill the screen with rows. */
const MAX_SETS = 99;

/** The target of each of the `count` sets: missing ones repeat the last. Undefined when every set is the same. */
export function targetsOf(item: PlanItem, count: number): SetTarget[] | undefined {
  const each = item.each;
  if (!each?.length) return undefined;
  return Array.from({ length: Math.min(MAX_SETS, Math.max(1, count)) }, (_, i) => {
    if (i < each.length) return each[i];
    // A set added later is like the last one, but a plain one.
    const { mark: _m, ...last } = each[each.length - 1];
    return last;
  });
}

/** The kinds of set a day of a plan uses. */
export function kindsIn(day: PlanDay): Mark[] {
  const used = day.items.flatMap((i) => (i.circuit ? [] : (targetsOf(i, i.sets) ?? []).map((t) => t.mark)));
  return (["warm", "rp"] as const).filter((k) => used.includes(k));
}
/** The kinds of set on offer: those switched on in Options, and those the plan (or the workout) uses anyway. */
export function kindsFor(own: Pick<Settings, "warmOn" | "rpOn">, used: (Mark | undefined)[] = []): Mark[] {
  return (["warm", "rp"] as const).filter((k) => (k === "warm" ? own.warmOn : own.rpOn) || used.includes(k));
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

/** One line for all the sets: "12 / 10 / 8", or "60×12  65×10  70×8" as finished sets are written; "R " goes before a warm-up, "RP " before a rest-pause set. */
export function targetText(each: SetTarget[]): string {
  const sign = (t: SetTarget) => (t.mark === "warm" ? "R " : t.mark === "rp" ? "RP " : "");
  if (!each.some((t) => t.weight)) return each.map((t) => sign(t) + (repsText(t.reps) || "–")).join(" / ");
  return each.map((t) => sign(t) + (isTimed(t.reps) ? `${t.weight ? `${plain(t.weight)} kg · ` : ""}${repsText(t.reps)}` : `${plain(t.weight ?? 0)}×${t.reps || "–"}`)).join("  ");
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

/** A saved target as it is read: "62,5×12" in Italian, and a warm-up's letter in the language. */
export function showTarget(target: string): string {
  return target.replace(/\d+\.\d+/g, (t) => fmtNum(Number(t))).replace(/(^| )R /g, `$1${warmSign()} `);
}

/**
 * The sets a workout starts with when each has its own target. What the plan asks comes first, so a change made by
 * the trainer shows at once; `last` fills what the plan leaves open. `again`: last time followed these same targets,
 * set by set, so its numbers win. When the plan marks some sets, its marks are the ones that count,
 * and what it leaves open comes from sets of the same kind: a warm-up must not start from the working weight.
 */
export function startingSets(each: SetTarget[], last: SetLog[], again: boolean): SetLog[] {
  const repeat = again && last.length === each.length;
  const marked = each.some((t) => t.mark);
  return each.map((t, i) => {
    const like = repeat || !marked ? last : last.filter((x) => Boolean(x.warm) === (t.mark === "warm"));
    const at = repeat || !marked ? i : each.slice(0, i).filter((x) => (x.mark === "warm") === (t.mark === "warm")).length;
    const p = like[Math.min(at, like.length - 1)];
    const w = (repeat ? p?.w : t.weight ?? p?.w) ?? 0;
    const mark = marked ? (t.mark === "warm" ? { warm: true } : t.mark === "rp" ? { rp: true } : {}) : repeat ? markOf(p) : {};
    if (isTimed(t.reps)) return { w, r: 0, m: (repeat ? p?.m : undefined) ?? minutesOf(t.reps) ?? p?.m ?? 0, ...mark, done: false };
    const r = parseInt(t.reps, 10) || 0;
    return { w, r: (repeat && p?.m == null ? p?.r : undefined) ?? (r || (p?.r ?? 0)), ...mark, done: false };
  });
}

/** Finished sets as they come back when only these kinds are in use: other warm-ups are left out, and other rest-pause sets are plain ones. */
export function onlyKinds(sets: SetLog[], kinds: Mark[]): SetLog[] {
  return sets.filter((x) => x.done && (!x.warm || kinds.includes("warm"))).map((x) => (x.rp && !kinds.includes("rp") ? { ...x, rp: undefined } : x));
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
