import { useSyncExternalStore } from "react";
import { AppState as Phase } from "react-native";

import { circuitsOf, trainingOf, withoutEntry } from "./circuits";
import { findExercise, startOf } from "./exercises";
import { getLang, GONE, pick } from "./i18n";
import { freeName } from "./follow-up";
import { newId } from "./id";
import { sweepPhotos } from "./photos";
import { circuitSamples, sampleData } from "./sample";
import { isTimed, minutesLogged, minutesOf, repsText, tidyReps, timeText } from "./reps";
import { asksSame, kindsFor, kindsIn, markOf, onlyKinds, sameTarget, setsAs, startingSets, targetText, warmUps } from "./set-targets";
import { counts, lastDone, lastEntry, lastSets } from "./stats";
import { asksTimer } from "./rest";
import { allKeys, readText, watchText, writeText } from "./storage";
import type { AppState, Client, Exercise, Mark, Measure, Photo, Plan, PlanDay, Session, SessionEntry, SetLog, SetTarget, Settings, Slot } from "./types";

const KEY = "allenamenti:v1";
/** Copies of saved data that could not be read are kept under this, never deleted by the app. */
const BROKEN = `${KEY}:broken:`;

function fresh(): AppState {
  return {
    v: 1,
    plans: [],
    sessions: [],
    active: null,
    restUntil: null,
    measures: [],
    customExercises: [],
    clients: [],
    schedule: {},
    photos: [],
    hasSample: false,
    settings: {
      lang: "auto",
      restOn: true,
      restSec: 90,
      name: "",
      userId: newId(),
      lastSentAt: 0,
      allMeasures: false,
      ptOn: false,
      passOn: false,
      theme: "auto",
    },
  };
}

let state: AppState = fresh();
let ready = false;
/** The phone would not hand over the saved data: nothing is shown or written, so nothing is lost. */
let blocked = false;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 150);
}

/** The last write failed (no room left): what changed since is only in memory. */
let unsaved = false;
let writing: Promise<unknown> = Promise.resolve();
let next: Promise<boolean> | null = null;
/** Writes everything now, one write at a time; false when the device refused it. */
function save(): Promise<boolean> {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  // A write still waiting its turn will carry the latest changes too.
  if (next) return next;
  const job = writing.then(async () => {
    next = null;
    const ok = await writeText(KEY, JSON.stringify(state)).then(() => true, () => false);
    if (unsaved === ok) {
      unsaved = !ok;
      emit();
    }
    return ok;
  });
  next = job;
  writing = job;
  return job;
}

/** A change that can be large (an import, a restore): kept only if the device can save it, otherwise everything goes back as it was. */
export async function commit(change: (s: AppState) => AppState): Promise<boolean> {
  const before = state;
  setState(change);
  const ok = await save();
  if (!ok) setState(before);
  return ok;
}

export function getState(): AppState {
  return state;
}

export function setState(next: AppState | ((s: AppState) => AppState)) {
  state = typeof next === "function" ? next(state) : next;
  emit();
  if (ready) persist();
}

/** Sets done for a time but logged without it: the target they were done with says what their number was. */
function withMinutes(s: Session): Session {
  if (!s.entries.some((e) => e.sets.some((x) => x.m == null && minutesLogged(e.target, x.r) != null))) return s;
  return { ...s, entries: s.entries.map((e) => ({ ...e, sets: e.sets.map((x) => {
    const m = x.m == null ? minutesLogged(e.target, x.r) : undefined;
    return m == null ? x : { ...x, r: 0, m };
  }) })) };
}
/** Times written by hand ("30 sec") become times; everything else stays as written. */
function withTimes(p: Plan): Plan {
  const fix = <T extends SetTarget>(t: T): T => (typeof t.reps === "string" ? { ...t, reps: tidyReps(t.reps) } : t);
  return { ...p, days: p.days.map((d) => ({ ...d, items: d.items.map((i) => fix(i.each ? { ...i, each: i.each.map(fix) } : i)) })) };
}

/** Saved data, from this device or a backup file, brought up to today's shape. */
function adopt(saved: AppState): AppState {
  const base = fresh();
  // Before plans and free workouts could go on the calendar, a day held just a routine's id.
  const schedule = Object.fromEntries(
    Object.entries((saved.schedule ?? {}) as Record<string, Slot | string>).map(([k, v]) => [k, typeof v === "string" ? { planId: v } : v]),
  );
  // Saved before the PT section existed: whoever already has clients keeps seeing them.
  const ptOn = saved.settings?.ptOn ?? (saved.clients?.length ?? 0) > 0;
  // Links once started with an address typed in Options; a wrong one broke them, and now nobody could see it.
  const { baseUrl: _, ...settings } = (saved.settings ?? {}) as Partial<Settings> & { baseUrl?: string };
  const sessions = (saved.sessions ?? []).map(withMinutes);
  const plans = saved.plans.map(withTimes);
  const active = saved.active ? withMinutes(saved.active) : null;
  return { ...base, ...saved, plans, sessions, active, schedule, settings: { ...base.settings, ...settings, ptOn } };
}

/** Replaces everything on this device with a backup's data; returns what was there, for Undo, or null when there is no room for it. */
export async function restoreBackup(saved: AppState): Promise<AppState | null> {
  const before = state;
  const next = adopt(saved);
  // The folder belongs to this phone, not to the one the file comes from.
  next.settings.autoBackup = before.settings.autoBackup;
  // The examples are not added again on top of a backup.
  const ok = await commit(() => ({ ...next, restUntil: null, rescued: undefined, seeded: [...new Set([...(next.seeded ?? []), "circuits"])] }));
  return ok ? before : null;
}

export async function hydrate(): Promise<void> {
  if (ready) return;
  let raw: string | null;
  try {
    // A refusal can be a passing one: ask again before giving up.
    raw = await readText(KEY).catch(() => new Promise<void>((r) => setTimeout(r, 400)).then(() => readText(KEY)));
  } catch {
    blocked = true;
    emit();
    return;
  }
  blocked = false;
  try {
    if (raw) {
      const saved = JSON.parse(raw) as AppState;
      if (!Array.isArray(saved?.plans) || !Array.isArray(saved.sessions)) throw new Error("not our data");
      state = adopt(saved);
      // Circuits arrived after this device was set up: add their two examples once, cleared with the others.
      if (!state.seeded?.includes("circuits")) {
        state = { ...state, plans: [...state.plans, ...circuitSamples(Date.now(), getLang())], hasSample: true, seeded: [...(state.seeded ?? []), "circuits"] };
      }
    } else {
      // First launch: examples, so every screen has something to show. One tap clears them.
      state = { ...state, ...sampleData(Date.now(), getLang()), hasSample: true, seeded: ["circuits"] };
    }
  } catch {
    // Damaged data: set a copy aside before starting clean. Without the copy, do not start at all.
    const copy = `${BROKEN}${Date.now()}`;
    try {
      await writeText(copy, raw ?? "");
    } catch {
      blocked = true;
      emit();
      return;
    }
    state = { ...fresh(), seeded: ["circuits"], rescued: copy };
  }
  ready = true;
  emit();
  persist();
  watch();
  // Pictures whose photo or pass was removed (and not brought back with Undo) go now.
  // Not while a damaged copy exists: its pictures are the ones nothing points to.
  allKeys()
    .then((keys) => (keys.some((k) => k.startsWith(BROKEN)) ? undefined : sweepPhotos([...state.photos.map((p) => p.file), ...(state.pass ? [state.pass] : [])])))
    .catch(() => {});
}

let watching = false;
function watch() {
  if (watching) return;
  watching = true;
  // Closed right after a change: it is written at once, not a moment later.
  Phase.addEventListener("change", (phase) => {
    if (phase !== "active" && saveTimer) save();
  });
  watchText(KEY, (raw) => {
    try {
      const saved = JSON.parse(raw) as AppState;
      if (!Array.isArray(saved?.plans) || !Array.isArray(saved.sessions)) return;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = null;
      state = adopt(saved);
      emit();
    } catch {}
  });
}

/** The text of the damaged data set aside at launch. */
export async function rescuedText(): Promise<string | null> {
  return state.rescued ? readText(state.rescued).catch(() => null) : null;
}
/** Hides the notice; the copy stays on the device. */
export function closeRescued() {
  setState((s) => ({ ...s, rescued: undefined }));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useStore<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
}
let ownFrom: Plan[] | null = null;
let own: Plan[] = [];
/** The plans and routines the person trains with: those written for a client and the templates are left out. Same array until the plans change. */
export function myPlans(s: AppState): Plan[] {
  if (s.plans !== ownFrom) {
    ownFrom = s.plans;
    own = s.plans.some((p) => p.clientId || p.model) ? s.plans.filter((p) => !p.clientId && !p.model) : s.plans;
  }
  return own;
}
export function useUnsaved(): boolean {
  return useSyncExternalStore(subscribe, () => unsaved, () => unsaved);
}
export function useBlocked(): boolean {
  return useSyncExternalStore(subscribe, () => blocked, () => blocked);
}
export function useReady(): boolean {
  return useSyncExternalStore(subscribe, () => ready, () => ready);
}

// ---- settings
export function updateSettings(patch: Partial<Settings>) {
  setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
}

/** The same data without the examples and the calendar days that held them. */
export function withoutSample(s: AppState): AppState {
  const gone = new Set(s.plans.filter((p) => p.sample).map((p) => p.id));
  return {
    ...s,
    plans: s.plans.filter((p) => !p.sample),
    sessions: s.sessions.filter((x) => !x.sample),
    measures: s.measures.filter((m) => !m.sample),
    schedule: Object.fromEntries(Object.entries(s.schedule).filter(([, x]) => !x.planId || !gone.has(x.planId))),
    hasSample: false,
  };
}
export function clearSample() {
  setState(withoutSample);
}

// ---- plans
/** Plans and clients made with "New" whose first screen is still open, and nothing was written there yet. */
const blank = new Set<string>();
export const isBlank = (id: string): boolean => blank.has(id);
/** They were saved, or their screen was closed: from now on they stay. */
export const keepBlank = (id: string): boolean => blank.delete(id);

export function addPlan(name: string, routine = false, clientId?: string, model = false): Plan {
  const plan: Plan = { id: newId(), shareId: newId(), name, days: [{ id: newId(), name: "A", items: [] }], updatedAt: Date.now(), ...(routine ? { routine: true } : {}), ...(clientId ? { clientId, sent: 0 } : {}), ...(model ? { model } : {}) };
  blank.add(plan.id);
  setState((s) => ({ ...s, plans: [plan, ...s.plans] }));
  return plan;
}
export function updatePlan(id: string, fn: (p: Plan) => Plan) {
  setState((s) => ({ ...s, plans: s.plans.map((p) => (p.id === id ? { ...fn(p), updatedAt: Date.now(), sample: undefined } : p)) }));
}
export function updateDay(planId: string, dayId: string, fn: (d: PlanDay) => PlanDay) {
  updatePlan(planId, (p) => ({ ...p, days: p.days.map((d) => (d.id === dayId ? fn(d) : d)) }));
}
/** Its length is the trainer's own note: it does not travel, so the plan does not count as changed. */
export function setPlanWeeks(id: string, weeks: number) {
  setState((s) => ({ ...s, plans: s.plans.map((p) => (p.id === id ? { ...p, weeks: weeks || undefined } : p)) }));
}
/** The client now has this version of the plan. */
export function markSent(id: string, version: number, now = Date.now()) {
  setState((s) => ({ ...s, plans: s.plans.map((p) => (p.id === id && p.clientId ? { ...p, sent: version, begun: p.begun ?? now } : p)) }));
}
/** The plans a new one can start from: every client's and the person's own, not the examples nor empty ones. */
export function plansToCopy(plans: Plan[]): Plan[] {
  return plans.filter((p) => !p.sample && !p.routine && p.days.some((d) => d.items.length > 0));
}
/** A new plan with the same content, for a client or, without one, as a template; on the client's phone it is a plan of its own. */
export function copyPlan(from: Plan, clientId?: string): Plan {
  const plan: Plan = {
    id: newId(),
    shareId: newId(),
    name: freeName(from.name, state.plans.filter((p) => (clientId ? p.clientId === clientId : p.model)).map((p) => p.name)),
    ...(from.note ? { note: from.note } : {}),
    ...(from.training ? { training: from.training } : {}),
    ...(from.weeks ? { weeks: from.weeks } : {}),
    days: from.days.map((d) => ({ ...d, id: newId(), items: d.items.map((i) => ({ ...i, id: newId() })) })),
    updatedAt: Date.now(),
    ...(clientId ? { clientId, sent: 0 } : { model: true }),
  };
  setState((s) => ({ ...s, plans: [plan, ...s.plans] }));
  return plan;
}
export function removePlan(id: string) {
  setState((s) => ({ ...s, plans: s.plans.filter((p) => p.id !== id) }));
}
export function restorePlan(plan: Plan) {
  setState((s) => ({ ...s, plans: [plan, ...s.plans.filter((p) => p.id !== plan.id)] }));
}

/** Saves a finished workout as a routine: the same exercises, with the sets, reps and weight it was done with. */
export function saveAsRoutine(session: Session, name: string): Plan {
  const { circuits, marks } = circuitsOf(session.entries);
  const plan: Plan = {
    id: newId(),
    shareId: newId(),
    name,
    routine: true,
    updatedAt: Date.now(),
    days: [{
      id: newId(),
      name: "A",
      ...(circuits.length ? { circuits } : {}),
      items: session.entries.map((e, n) => {
        // Warm-ups and rest-pause sets keep their mark, so the routine has them whatever Options say; not in a circuit, whose rounds are all plain.
        const done = marks[n] ? e.sets.filter(counts) : e.sets.filter((x) => x.done);
        const kept = done.length ? done : e.sets;
        const first = kept[0];
        const each = kept.map((x): SetTarget => {
          const { warm, rp } = marks[n] ? {} : markOf(x);
          return { reps: x.m != null ? timeText(x.m) : String(x.r || 10), ...(x.w ? { weight: x.w } : {}), ...(warm ? { mark: "warm" } : rp ? { mark: "rp" } : {}) };
        });
        const differ = each.some((t) => t.mark || t.reps !== each[0].reps || t.weight !== each[0].weight);
        return { id: newId(), exId: e.exId, sets: Math.max(1, kept.length), reps: first?.m != null ? timeText(first.m) : String(first?.r || 10), ...(first?.w ? { weight: first.w } : {}), ...(differ ? { each } : {}), ...(e.side ? { side: true } : {}), ...(e.rest && !marks[n] ? { rest: e.rest } : {}), ...(marks[n] ? { circuit: marks[n] } : {}), ...(e.planNote ? { note: e.planNote } : {}) };
      }),
    }],
  };
  setState((s) => ({ ...s, plans: [plan, ...s.plans] }));
  return plan;
}

// ---- calendar
/** Puts a workout on a day, or clears the day with `null`. A day holds one workout. */
export function setSchedule(key: string, slot: Slot | null) {
  setState((s) => {
    const schedule = { ...s.schedule };
    if (slot) schedule[key] = slot;
    else delete schedule[key];
    return { ...s, schedule };
  });
}

// ---- exercises
export function addCustomExercise(e: Omit<Exercise, "id" | "custom">): Exercise {
  const ex: Exercise = { ...e, id: `c_${newId()}`, custom: true };
  setState((s) => ({ ...s, customExercises: [...s.customExercises, ex] }));
  return ex;
}
export function updateCustomExercise(id: string, patch: Pick<Exercise, "name" | "muscle" | "second" | "equip" | "tools" | "sets" | "reps" | "minutes" | "weight">) {
  setState((s) => {
    const was = s.customExercises.find((e) => e.id === id);
    const told = (e: Pick<Exercise, "name" | "muscle" | "second" | "equip" | "tools">) => JSON.stringify([e.name, e.muscle, e.second ?? [], e.equip, e.tools ?? []]);
    // What a link tells about it changed: the plans written here with it count as changed too, or whoever has them would be told nothing is new.
    const touched = was && told(was) !== told({ ...was, ...patch });
    return {
      ...s,
      customExercises: s.customExercises.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      plans: touched ? s.plans.map((p) => (!p.from && p.days.some((d) => d.items.some((i) => i.exId === id)) ? { ...p, updatedAt: Date.now() } : p)) : s.plans,
    };
  });
}
export function removeCustomExercise(id: string) {
  setState((s) => ({ ...s, customExercises: s.customExercises.filter((e) => e.id !== id) }));
}

export function restoreCustomExercise(ex: Exercise) {
  setState((s) => ({ ...s, customExercises: [...s.customExercises.filter((e) => e.id !== ex.id), ex] }));
}

// ---- session
function nameOf(exId: string, lang: "it" | "en"): string {
  const e = findExercise(exId, state.customExercises);
  return e?.name ?? (lang === "it" ? e?.it : e?.en) ?? pick(GONE, lang);
}

/** `target` is what a plan asks, when the exercise comes from one. Only these `kinds` of set come back from the last time: none in the rounds of a circuit. */
function entryFor(exId: string, lang: "it" | "en", count: number, weight?: number, reps?: string, target?: string, kinds: Mark[] = kindsFor(state.settings)): SessionEntry {
  // Start from last time's numbers, so most sets need one tap.
  const latest = lastEntry(state.sessions, exId);
  let last = latest;
  // Last time the plan asked something else (the trainer changed it, or another day trains it differently):
  // the last time it asked this, else the plan's own numbers.
  if (target && last?.target && !asksSame(last.target, target)) last = lastEntry(state.sessions, exId, (e) => e.target !== undefined && asksSame(e.target, target));
  const { lead, sets: prev, tail } = warmUps(onlyKinds(last?.sets ?? [], kinds), count);
  // What the plan leaves open ("max", no kilos) still comes from the last time.
  const before = latest?.sets.filter(counts) ?? [];
  // A timed set ("5 min") has no repetitions to count.
  const minutes = isTimed(reps) ? minutesOf(reps) ?? 0 : undefined;
  const targetReps = parseInt(reps ?? "", 10) || 0;
  const sets = Array.from({ length: Math.max(1, count) }, (_, i): SetLog => {
    const p = prev[Math.min(i, prev.length - 1)];
    const old = before[Math.min(i, before.length - 1)];
    const w = p?.w ?? weight ?? old?.w ?? 0;
    const mark = i < prev.length ? markOf(p) : {};
    if (minutes != null) return { w, r: 0, m: p?.m ?? (minutes || old?.m || 0), ...mark, done: false };
    return { w, r: p && p.m == null ? p.r : targetReps || (old?.r ?? 0), ...mark, done: false };
  });
  return { exId, exName: nameOf(exId, lang), ...(target ? { target } : {}), sets: [...lead, ...sets, ...tail].filter((x) => (x.m != null) === (minutes != null)) };
}

/** An exercise whose sets differ from one another. */
function variedEntry(exId: string, lang: "it" | "en", each: SetTarget[], kinds: Mark[]): SessionEntry {
  const target = targetText(each);
  const done = onlyKinds(lastDone(state.sessions, exId, target), kinds);
  // The plan says which sets are warm-ups and rest-pause: those of the last time are not added on top.
  const { lead, sets: same, tail } = each.some((t) => t.mark) ? { lead: [], sets: done, tail: [] } : warmUps(done, each.length);
  const before = same.length ? same : onlyKinds(lastDone(state.sessions, exId), each.some((t) => t.mark) ? kinds : []);
  return { exId, exName: nameOf(exId, lang), target, sets: [...lead, ...startingSets(each, before, same.length > 0), ...tail] };
}

export function startSession(lang: "it" | "en", plan?: Plan, day?: PlanDay, title?: string) {
  const asked = day ? kindsIn(day) : [];
  const kinds = kindsFor(state.settings, asked);
  const session: Session = {
    id: newId(),
    title: day ? (plan && plan.days.length > 1 ? `${plan.name} · ${day.name}` : plan?.name ?? day.name) : title ?? "",
    planId: plan?.id,
    planShareId: plan?.shareId,
    dayId: day?.id,
    ...(plan?.training ? { training: plan.training } : {}),
    ...(asksTimer(plan?.training) ? { timer: true } : {}),
    ...(asked.length ? { kinds: asked } : {}),
    start: Date.now(),
    entries: (day ? trainingOf(day) : []).map(({ item: i, sets, rest, circuit, each }) => ({
      ...(each ? variedEntry(i.exId, lang, each, circuit ? [] : kinds) : entryFor(i.exId, lang, sets, i.weight, i.reps, sameTarget(sets, i), circuit ? [] : kinds)),
      ...(i.side ? { side: true } : {}),
      rest,
      ...(circuit ? { circuit } : {}),
      ...(i.note?.trim() ? { planNote: i.note.trim() } : {}),
      note: undefined,
    })),
  };
  setState((s) => ({ ...s, active: session, restUntil: null }));
}

export function updateActive(fn: (a: Session) => Session) {
  setState((s) => (s.active ? { ...s, active: fn(s.active) } : s));
}
export function addEntryToActive(exId: string, lang: "it" | "en") {
  updateActive((a) => ({ ...a, entries: [...a.entries, { ...chosenEntry(exId, lang), free: true }] }));
}
/** An exercise picked by hand: last time's numbers, or those it starts from. */
function chosenEntry(exId: string, lang: "it" | "en"): SessionEntry {
  const e = findExercise(exId, state.customExercises);
  const s = startOf(e);
  const entry = entryFor(exId, lang, s.sets, s.weight, s.reps);
  // Done the other way last time (a plank for a time): it starts that way again.
  const last = lastSets(state.sessions, exId);
  if (last.length && (last[0].m != null) !== isTimed(s.reps)) return { ...entry, sets: setsAs(entry.sets, last[0].m != null, last) };
  return { ...entry, ...(e && (e.sets || e.reps || e.minutes) ? { target: `${s.sets} × ${repsText(s.reps)}` } : {}) };
}
export function setRest(until: number | null) {
  setState((s) => ({ ...s, restUntil: until }));
}
export function discardActive() {
  setState((s) => ({ ...s, active: null, restUntil: null }));
}
/** A workout with no set ticked for this long was left open. */
const FORGOTTEN = 2 * 3600_000;
/** Saves the workout and returns it; exercises with no done set are dropped. */
export function finishActive(): Session | null {
  const a = state.active;
  if (!a) return null;
  const now = Date.now();
  // Left open and closed much later: it ended with its last set, not hours after.
  const { lastSetAt, ...rest } = a;
  const forgotten = lastSetAt !== undefined && now - lastSetAt > FORGOTTEN;
  const skipped = a.entries.filter((e) => e.target && !e.free && !e.sets.some((x) => x.done)).map(({ exId, exName, target, side }) => ({ exId, exName, target, ...(side ? { side } : {}) }));
  const done: Session = {
    ...rest,
    end: forgotten ? Math.max(a.start, lastSetAt) : now,
    // Its end may come before the last send: marked as changed now, the next one still carries it.
    ...(forgotten ? { editedAt: now } : {}),
    ...(skipped.length ? { skipped } : {}),
    // From the last one back: a skipped exercise that closed a circuit's round leaves its pause to the one before.
    entries: a.entries.reduceRight((list, e, i) => (e.sets.some((x) => x.done) ? list : withoutEntry(list, i)), a.entries).map((e) => ({ ...e, sets: e.sets.filter((x) => x.done) })),
  };
  setState((s) => ({ ...s, active: null, restUntil: null, sessions: [done, ...s.sessions] }));
  return done;
}
/** Takes a workout just finished back to where it was. */
export function resumeActive(active: Session, finishedId?: string) {
  setState((s) => ({ ...s, active, sessions: s.sessions.filter((x) => x.id !== finishedId) }));
}
/** Corrects a finished workout; the trainer gets the corrected copy with the next send. */
export function updateSession(id: string, fn: (s: Session) => Session) {
  setState((s) => ({ ...s, sessions: s.sessions.map((x) => (x.id === id ? { ...fn(x), editedAt: Date.now() } : x)).sort((a, b) => b.start - a.start) }));
}
/** Adds a forgotten exercise to a finished workout, with last time's numbers to correct. */
export function addEntryToSession(id: string, exId: string, lang: "it" | "en") {
  const { target: _, ...entry } = chosenEntry(exId, lang);
  updateSession(id, (x) => ({ ...x, entries: [...x.entries, { ...entry, sets: entry.sets.map((y) => ({ ...y, done: true })) }] }));
}
export function removeSession(id: string) {
  setState((s) => ({ ...s, sessions: s.sessions.filter((x) => x.id !== id) }));
}
export function restoreSession(session: Session) {
  setState((s) => ({ ...s, sessions: [session, ...s.sessions.filter((x) => x.id !== session.id)].sort((a, b) => b.start - a.start) }));
}

// ---- measures
export function saveMeasure(m: Omit<Measure, "id"> & { id?: string }) {
  const row: Measure = { ...m, id: m.id ?? newId() };
  setState((s) => ({
    ...s,
    measures: [row, ...s.measures.filter((x) => x.id !== row.id)].sort((a, b) => b.date - a.date),
  }));
}
export function removeMeasure(id: string) {
  setState((s) => ({ ...s, measures: s.measures.filter((m) => m.id !== id) }));
}

// ---- photos and gym pass
export function addPhoto(file: string): Photo {
  const photo: Photo = { id: newId(), date: Date.now(), file };
  setState((s) => ({ ...s, photos: [photo, ...s.photos] }));
  return photo;
}
export function removePhoto(id: string) {
  setState((s) => ({ ...s, photos: s.photos.filter((p) => p.id !== id) }));
}
export function restorePhoto(photo: Photo) {
  setState((s) => ({ ...s, photos: [photo, ...s.photos.filter((p) => p.id !== photo.id)].sort((a, b) => b.date - a.date) }));
}
export function setPass(file: string | undefined) {
  setState((s) => ({ ...s, pass: file }));
}

// ---- clients
export function addClient(name: string): Client {
  const client: Client = { id: newId(), name, sessions: [], lastReceived: 0, local: true };
  blank.add(client.id);
  setState((s) => ({ ...s, clients: [...s.clients, client] }));
  return client;
}
/** Removes the client and the plans written for them. */
export function removeClient(id: string) {
  setState((s) => ({ ...s, clients: s.clients.filter((c) => c.id !== id), plans: s.plans.filter((p) => p.clientId !== id) }));
}
export function updateClient(id: string, patch: Partial<Pick<Client, "name" | "note">>) {
  setState((s) => ({ ...s, clients: s.clients.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
}
