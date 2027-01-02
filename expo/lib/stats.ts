import { cleanEffort } from "./effort";
import { fmtTime } from "./reps";
import type { Exercise, MuscleId, Plan, PlanDay, Session, SessionEntry, SetLog, Slot } from "./types";

export const DAY = 86_400_000;

/** A set that counts in totals, records and charts: done, and not a warm-up. */
export const counts = (x: SetLog): boolean => x.done && !x.warm;

export function sessionVolume(s: Session): number {
  let v = 0;
  for (const e of s.entries) for (const x of e.sets) if (counts(x)) v += x.w * x.r;
  return Math.round(v);
}
export function sessionSets(s: Session): number {
  let n = 0;
  for (const e of s.entries) for (const x of e.sets) if (counts(x)) n++;
  return n;
}
/** Repetitions done, timed sets aside: what a workout without weights adds up to. */
export function sessionReps(s: Session): number {
  let n = 0;
  for (const e of s.entries) for (const x of e.sets) if (counts(x) && x.m == null) n += x.r;
  return n;
}
export function sessionMinutes(s: Session): number {
  return Math.max(1, Math.round(((s.end ?? s.start) - s.start) / 60000));
}

/** Estimated one-rep max (Epley); a set with no repetitions says nothing about it. */
export function e1rm(w: number, r: number): number {
  return r <= 0 ? 0 : r === 1 ? w : w * (1 + r / 30);
}

/** "RPE 8,5", or nothing when it was not written. */
export function effortText(x: SetLog): string {
  return cleanEffort(x.effort)?.replace(/[\d.]+/, (n) => fmtNum(Number(n))) ?? "";
}

/** One set as short text: "60×8", "12 rip" with no weight, or "1 min" and "10 kg · 1 min" when it was done for a time; "RP" goes before a rest-pause set, and its effort after, when written. */
export function setText(x: SetLog): string {
  const effort = effortText(x);
  return `${x.rp ? "RP " : ""}${workText(x)}${effort ? ` ${effort}` : ""}`;
}
function workText(x: SetLog): string {
  if (x.m == null) return x.w ? `${fmtNum(x.w)}×${x.r}` : `${x.r} ${repsUnit(x.r)}`;
  return `${x.w ? `${fmtNum(x.w)} kg · ` : ""}${fmtTime(x.m)}`;
}

/** `minutes` is the longest timed set, 0 when the exercise counts repetitions; `reps` the most in one set; `e1rm` is 0 when no max can be estimated. */
export interface ExercisePoint { date: number; top: number; e1rm: number; volume: number; minutes: number; reps: number }

/** One point per workout that included the exercise, oldest first. */
export function exerciseHistory(sessions: Session[], exId: string): ExercisePoint[] {
  const out: ExercisePoint[] = [];
  for (const s of sessions) {
    if (!s.end) continue;
    let top = 0, best = 0, volume = 0, minutes = 0, reps = 0, any = false;
    for (const e of s.entries) {
      if (e.exId !== exId) continue;
      for (const x of e.sets) {
        if (!counts(x)) continue;
        any = true;
        top = Math.max(top, x.w);
        if (x.m != null) {
          minutes = Math.max(minutes, x.m);
          continue;
        }
        best = Math.max(best, e1rm(x.w, x.r));
        reps = Math.max(reps, x.r);
        volume += x.w * x.r;
      }
    }
    if (any) out.push({ date: s.start, top, e1rm: Math.round(best * 10) / 10, volume, minutes, reps });
  }
  return out.sort((a, b) => a.date - b.date);
}

/** What an exercise is measured by: its kilos; without any, its time or its repetitions. */
function best(sets: SetLog[]): { kind: "kg" | "time" | "reps"; n: number } | undefined {
  const done = sets.filter(counts);
  const most = (of: (x: SetLog) => number) => done.reduce((a, x) => Math.max(a, of(x)), 0);
  const kg = most((x) => x.w), time = most((x) => x.m ?? 0), reps = most((x) => (x.m == null ? x.r : 0));
  return kg ? { kind: "kg", n: kg } : time ? { kind: "time", n: time } : reps ? { kind: "reps", n: reps } : undefined;
}
/** The exercises of a workout that beat every earlier one: a heavier set or, when they have always been done without weight, more repetitions or a longer time. */
export function recordsOf(session: Session, all: Session[]): SessionEntry[] {
  const earlier = all.filter((s) => s.end && s.start < session.start);
  const seen = new Set<string>();
  return session.entries.filter((e) => {
    if (seen.has(e.exId)) return false;
    seen.add(e.exId);
    const now = best(session.entries.filter((x) => x.exId === e.exId).flatMap((x) => x.sets));
    const before = best(earlier.flatMap((s) => s.entries.filter((x) => x.exId === e.exId).flatMap((x) => x.sets)));
    return Boolean(now && before && now.kind === before.kind && now.n > before.n);
  });
}

/** The latest entry of an exercise that was really done, among those `fits` accepts. */
export function lastEntry(sessions: Session[], exId: string, fits: (e: SessionEntry) => boolean = () => true): SessionEntry | undefined {
  let start = -Infinity;
  let found: SessionEntry | undefined;
  for (const s of sessions) {
    if (!s.end || s.start < start) continue;
    const e = s.entries.find((x) => x.exId === exId && x.sets.some(counts) && fits(x));
    if (e) [found, start] = [e, s.start];
  }
  return found;
}

/** The sets that counted the last time this exercise was done; with `target`, those of the entry that followed it, if any. */
export function lastSets(sessions: Session[], exId: string, target?: string): SetLog[] {
  return lastDone(sessions, exId, target).filter(counts);
}
/** The same with its warm-ups. */
export function lastDone(sessions: Session[], exId: string, target?: string): SetLog[] {
  let latest: Session | undefined;
  for (const s of sessions) {
    if (!s.end || (latest && s.start < latest.start)) continue;
    if (s.entries.some((e) => e.exId === exId && e.sets.some(counts))) latest = s;
  }
  return latest?.entries.find((e) => e.exId === exId && (target === undefined || e.target === target))?.sets.filter((x) => x.done) ?? [];
}

/** Done sets per muscle since `since`: a primary muscle counts 1, a secondary 0.5. */
export function muscleLoad(
  sessions: Session[],
  since: number,
  find: (id: string) => Exercise | undefined,
): Record<MuscleId, number> {
  const load = { chest: 0, back: 0, shoulders: 0, biceps: 0, triceps: 0, forearms: 0, abs: 0, glutes: 0, quads: 0, hamstrings: 0, calves: 0 };
  for (const s of sessions) {
    if (!s.end || s.start < since) continue;
    for (const e of s.entries) {
      const ex = find(e.exId);
      if (!ex) continue;
      const n = e.sets.filter(counts).length;
      load[ex.muscle] += n;
      for (const m of ex.second ?? []) load[m] += n / 2;
    }
  }
  return load;
}

/** The day after the one trained last on this plan; the first day when it was never used. */
export function nextDay(plan: Plan, sessions: Session[]): PlanDay | undefined {
  if (plan.days.length === 0) return undefined;
  let latest: Session | undefined;
  for (const s of sessions) if (s.planId === plan.id && s.end && (!latest || s.start > latest.start)) latest = s;
  const i = latest ? plan.days.findIndex((d) => d.id === latest!.dayId) : -1;
  return plan.days[(i + 1) % plan.days.length];
}

export function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Monday 00:00 of the week `t` falls in. */
export function startOfWeek(t: number): number {
  const d = new Date(startOfDay(t));
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

// Italian writes "62,5" and "14.588", English "62.5" and "14,588". `lib/i18n` sets it whenever it works out the language.
let comma = false;
export function setDecimalComma(on: boolean) {
  comma = on;
}
/** The letter of a warm-up. */
export function warmSign(): string {
  return comma ? "R" : "W";
}
/** The unit of a set without weight; `lib/i18n` has just said which language it is. */
export function repsUnit(n: number): string {
  return comma ? "rip" : n === 1 ? "rep" : "reps";
}
/** A number without thousands marks: for fields, where it is typed. Two decimals, as plates of 1.25 kg need. */
export function fieldNum(n: number): string {
  const t = String(Math.round(n * 100) / 100);
  return comma ? t.replace(".", ",") : t;
}
/** A number to read; long ones get a thousands mark. */
export function fmtNum(n: number): string {
  const [whole, dec] = String(Math.round(n * 100) / 100).split(".");
  const long = whole.replace("-", "").length > 4 ? whole.replace(/\B(?=(\d{3})+$)/g, comma ? "." : ",") : whole;
  return dec ? `${long}${comma ? "," : "."}${dec}` : long;
}
/** A change with its sign: "+2,5", "−1,5". */
export function fmtDelta(n: number): string {
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmtNum(Math.abs(n))}`;
}
/** A count with its noun: "1 esercizio", "5 esercizi". */
export function some(n: number, one: string, many: string): string {
  return `${fmtNum(n)} ${n === 1 ? one : many}`;
}

/** Takes "62,5" or "62.5 kg" as typed. */
export function parseNum(text: string): number {
  const n = parseFloat(text.replace(",", ".").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/** Total kg lifted per week for the last `weeks` weeks, oldest first; a week off is zero. */
export function weeklyVolume(sessions: Session[], weeks: number, now: number): { x: number; y: number }[] {
  // By calendar days: a clock change in between makes a week an hour longer or shorter.
  const out = Array.from({ length: weeks }, (_, i) => {
    const d = new Date(startOfWeek(now));
    d.setDate(d.getDate() - (weeks - 1 - i) * 7);
    return { x: d.getTime(), y: 0 };
  });
  const first = out[0].x;
  for (const s of sessions) {
    if (!s.end || s.start < first) continue;
    const i = Math.min(weeks - 1, Math.floor((startOfWeek(s.start) - first) / (7 * DAY) + 0.5));
    if (i >= 0) out[i].y += sessionVolume(s);
  }
  return out;
}

/** The exercises done most often, with where the estimated max started and where it is now; those without one (timed, no weight) are left out. */
export function topExercises(sessions: Session[], n: number): { exId: string; name: string; count: number; first: number; last: number }[] {
  const count = new Map<string, { name: string; count: number }>();
  for (const s of sessions) {
    if (!s.end) continue;
    // Once per workout, even when it comes up twice there.
    const seen = new Set<string>();
    for (const e of s.entries) {
      if (seen.has(e.exId) || !e.sets.some((x) => counts(x) && x.m == null && e1rm(x.w, x.r) > 0)) continue;
      seen.add(e.exId);
      const row = count.get(e.exId) ?? { name: e.exName, count: 0 };
      row.count++;
      count.set(e.exId, row);
    }
  }
  return [...count.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, n)
    .map(([exId, row]) => {
      // A day it was done for a time has no max: it must not read as a fall to zero.
      const h = exerciseHistory(sessions, exId).filter((p) => p.e1rm > 0);
      return { exId, name: row.name, count: row.count, first: h[0]?.e1rm ?? 0, last: h[h.length - 1]?.e1rm ?? 0 };
    });
}

export type MuscleGroup = "chest" | "back" | "shoulders" | "arms" | "core" | "legs";
export const MUSCLE_GROUPS: Record<MuscleGroup, MuscleId[]> = {
  chest: ["chest"],
  back: ["back"],
  shoulders: ["shoulders"],
  arms: ["biceps", "triceps", "forearms"],
  core: ["abs"],
  legs: ["quads", "hamstrings", "glutes", "calves"],
};

/** Each body section's share of the sets, 0–1, largest first; empty when nothing was trained. */
export function groupShares(load: Record<MuscleId, number>): { group: MuscleGroup; sets: number; share: number }[] {
  const rows = (Object.keys(MUSCLE_GROUPS) as MuscleGroup[]).map((group) => ({ group, sets: MUSCLE_GROUPS[group].reduce((a, m) => a + load[m], 0) }));
  const total = rows.reduce((a, r) => a + r.sets, 0);
  if (total === 0) return [];
  return rows.map((r) => ({ ...r, share: r.sets / total })).sort((a, b) => b.share - a.share);
}

/** Start-of-day stamps of every day with a finished workout. */
export function trainedDays(sessions: Session[]): Set<number> {
  return new Set(sessions.filter((s) => s.end).map((s) => startOfDay(s.start)));
}

/** Local date key of the day `t` falls in: "2026-12-31". */
export function dayKey(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
/** Midnight of a date key, in local time. */
export function keyToTime(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
}

export interface Planned { kind: "routine" | "plan" | "free"; plan?: Plan; day?: PlanDay }

/** What a calendar slot points at; nothing when its routine, plan or day was deleted since. */
export function resolveSlot(slot: Slot | undefined, plans: Plan[]): Planned | undefined {
  if (!slot) return undefined;
  if (!slot.planId) return { kind: "free" };
  const plan = plans.find((p) => p.id === slot.planId);
  const day = plan?.routine ? plan.days[0] : plan?.days.find((d) => d.id === slot.dayId);
  return plan && day ? { kind: plan.routine ? "routine" : "plan", plan, day } : undefined;
}

/** What to call a day of a plan: a plan with a single day goes by its own name, for "A" says nothing. */
export function dayTitle(plan: Plan, day: PlanDay): string {
  return (plan.days.length > 1 ? day.name.trim() : plan.name.trim()) || "—";
}

export function sameSlot(a: Slot | undefined, b: Slot | undefined): boolean {
  return Boolean(a && b) && a?.planId === b?.planId && (a?.dayId ?? "") === (b?.dayId ?? "");
}

/**
 * What today holds: the workout put on today in the calendar (a routine, a day of a plan or a free workout);
 * otherwise the next day of the plan used last, or of one received since then. Nothing when there is neither.
 */
export function plannedFor(plans: Plan[], schedule: Record<string, Slot>, sessions: Session[], now: number): Planned | undefined {
  const set = resolveSlot(schedule[dayKey(now)], plans);
  if (set) return set;
  const programs = plans.filter((p) => !p.routine);
  const last = sessions.find((s) => s.planId && programs.some((p) => p.id === s.planId));
  // The trainer's new plan is the one to start now, not the one it follows.
  const arrived = programs.filter((p) => p.receivedAt && p.receivedAt > (last?.start ?? 0)).sort((a, b) => (b.receivedAt ?? 0) - (a.receivedAt ?? 0))[0];
  const plan = arrived ?? programs.find((p) => p.id === last?.planId) ?? programs[0];
  const day = plan ? nextDay(plan, sessions) : undefined;
  return plan && day ? { kind: "plan", plan, day } : undefined;
}

/** The week ahead, when it is on the calendar but today is not: the next workout and its day. Whoever does not use the calendar has no such days. */
export function restDay(plans: Plan[], schedule: Record<string, Slot>, now: number): { key: string; slot: Slot; next: Planned } | undefined {
  if (resolveSlot(schedule[dayKey(now)], plans)) return undefined;
  const d = new Date(now);
  for (let i = 0; i < 7; i++) {
    d.setDate(d.getDate() + 1);
    const key = dayKey(d.getTime());
    const next = resolveSlot(schedule[key], plans);
    if (next) return { key, slot: schedule[key], next };
  }
  return undefined;
}

/** The first day from today on that each routine or plan is on the calendar, by plan id. */
export function nextPlannedDay(schedule: Record<string, Slot>, now: number): Record<string, string> {
  const today = dayKey(now);
  const out: Record<string, string> = {};
  for (const key of Object.keys(schedule).sort()) {
    const id = schedule[key].planId;
    if (key >= today && id && !out[id]) out[id] = key;
  }
  return out;
}

/** All-time totals of the finished workouts. */
export function totals(sessions: Session[]): { sessions: number; sets: number; minutes: number; volume: number } {
  const done = sessions.filter((s) => s.end);
  return {
    sessions: done.length,
    sets: done.reduce((a, s) => a + sessionSets(s), 0),
    minutes: done.reduce((a, s) => a + sessionMinutes(s), 0),
    volume: done.reduce((a, s) => a + sessionVolume(s), 0),
  };
}
