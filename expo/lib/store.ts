import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import { trainingOf } from "./circuits";
import { DEFAULT_SHARE_BASE_URL } from "./config";
import { findExercise, isTimed, startOf } from "./exercises";
import { newId } from "./id";
import { sweepPhotos } from "./photos";
import { circuitSamples, sampleData } from "./sample";
import { lastSets } from "./stats";
import type { AppState, Client, Exercise, Measure, Photo, Plan, PlanDay, Session, SessionEntry, Settings, Slot } from "./types";

const KEY = "allenamenti:v1";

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
      baseUrl: DEFAULT_SHARE_BASE_URL,
      remindOn: false,
      remindDays: 7,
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
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, 150);
}

export function getState(): AppState {
  return state;
}

export function setState(next: AppState | ((s: AppState) => AppState)) {
  state = typeof next === "function" ? next(state) : next;
  emit();
  if (ready) persist();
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
  return { ...base, ...saved, schedule, settings: { ...base.settings, ...saved.settings, ptOn } };
}

/** Replaces everything on this device with a backup's data; returns what was there, for Undo. */
export function restoreBackup(saved: AppState): AppState {
  const before = state;
  const next = adopt(saved);
  // The examples are not added again on top of a backup.
  setState({ ...next, restUntil: null, seeded: [...new Set([...(next.seeded ?? []), "circuits"])] });
  // Written at once: closing the app right after a restore must not lose it.
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  return before;
}

export async function hydrate(): Promise<void> {
  if (ready) return;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      state = adopt(JSON.parse(raw) as AppState);
      // Circuits arrived after this device was set up: add their two examples once, cleared with the others.
      if (!state.seeded?.includes("circuits")) {
        state = { ...state, plans: [...state.plans, ...circuitSamples(Date.now())], hasSample: true, seeded: [...(state.seeded ?? []), "circuits"] };
      }
    } else {
      // First launch: examples, so every screen has something to show. One tap clears them.
      state = { ...state, ...sampleData(Date.now()), hasSample: true, seeded: ["circuits"] };
    }
  } catch {
    // Unreadable storage: start clean rather than crash.
  }
  ready = true;
  emit();
  persist();
  // Pictures whose photo or pass was removed (and not brought back with Undo) go now.
  sweepPhotos([...state.photos.map((p) => p.file), ...(state.pass ? [state.pass] : [])]).catch(() => {});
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
/** The plans and routines the person trains with: those written for a client are left out. Same array until the plans change. */
export function myPlans(s: AppState): Plan[] {
  if (s.plans !== ownFrom) {
    ownFrom = s.plans;
    own = s.plans.some((p) => p.clientId) ? s.plans.filter((p) => !p.clientId) : s.plans;
  }
  return own;
}
export function useReady(): boolean {
  return useSyncExternalStore(subscribe, () => ready, () => ready);
}

// ---- settings
export function updateSettings(patch: Partial<Settings>) {
  setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
}

export function clearSample() {
  setState((s) => ({
    ...s,
    plans: s.plans.filter((p) => !p.sample),
    sessions: s.sessions.filter((x) => !x.sample),
    measures: s.measures.filter((m) => !m.sample),
    hasSample: false,
  }));
}

// ---- plans
export function addPlan(name: string, routine = false, clientId?: string): Plan {
  const plan: Plan = { id: newId(), shareId: newId(), name, days: [{ id: newId(), name: "A", items: [] }], updatedAt: Date.now(), ...(routine ? { routine: true } : {}), ...(clientId ? { clientId } : {}) };
  setState((s) => ({ ...s, plans: [plan, ...s.plans] }));
  return plan;
}
export function updatePlan(id: string, fn: (p: Plan) => Plan) {
  setState((s) => ({ ...s, plans: s.plans.map((p) => (p.id === id ? { ...fn(p), updatedAt: Date.now(), sample: undefined } : p)) }));
}
export function updateDay(planId: string, dayId: string, fn: (d: PlanDay) => PlanDay) {
  updatePlan(planId, (p) => ({ ...p, days: p.days.map((d) => (d.id === dayId ? fn(d) : d)) }));
}
export function removePlan(id: string) {
  setState((s) => ({ ...s, plans: s.plans.filter((p) => p.id !== id) }));
}
export function restorePlan(plan: Plan) {
  setState((s) => ({ ...s, plans: [plan, ...s.plans.filter((p) => p.id !== plan.id)] }));
}

/** Saves a finished workout as a routine: the same exercises, with the sets, reps and weight it was done with. */
export function saveAsRoutine(session: Session, name: string): Plan {
  const plan: Plan = {
    id: newId(),
    shareId: newId(),
    name,
    routine: true,
    updatedAt: Date.now(),
    days: [{
      id: newId(),
      name: "A",
      items: session.entries.map((e) => {
        const done = e.sets.filter((x) => x.done);
        const first = done[0] ?? e.sets[0];
        return { id: newId(), exId: e.exId, sets: Math.max(1, done.length || e.sets.length), reps: String(first?.r || 10), ...(first?.w ? { weight: first.w } : {}), ...(e.rest ? { rest: e.rest } : {}) };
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
  setState((s) => ({ ...s, customExercises: s.customExercises.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
}
export function removeCustomExercise(id: string) {
  setState((s) => ({ ...s, customExercises: s.customExercises.filter((e) => e.id !== id) }));
}

// ---- session
function nameOf(exId: string, lang: "it" | "en"): string {
  const e = findExercise(exId, state.customExercises);
  return e?.name ?? (lang === "it" ? e?.it : e?.en) ?? exId;
}

function entryFor(exId: string, lang: "it" | "en", count: number, weight?: number, reps?: string): SessionEntry {
  // Start from last time's numbers, so most sets need one tap.
  const prev = lastSets(state.sessions, exId);
  // A timed set ("5 min") has no repetitions to count.
  const targetReps = isTimed(reps) ? 0 : parseInt(reps ?? "", 10) || 0;
  const sets = Array.from({ length: Math.max(1, count) }, (_, i) => {
    const p = prev[Math.min(i, prev.length - 1)];
    return { w: p?.w ?? weight ?? 0, r: p?.r ?? targetReps, done: false };
  });
  return { exId, exName: nameOf(exId, lang), sets };
}

export function startSession(lang: "it" | "en", plan?: Plan, day?: PlanDay, title?: string) {
  const session: Session = {
    id: newId(),
    title: day ? (plan && plan.days.length > 1 ? `${plan.name} · ${day.name}` : plan?.name ?? day.name) : title ?? "",
    planId: plan?.id,
    planShareId: plan?.shareId,
    dayId: day?.id,
    start: Date.now(),
    entries: (day ? trainingOf(day) : []).map(({ item: i, sets, rest, circuit }) => ({
      ...entryFor(i.exId, lang, sets, i.weight, i.reps),
      target: `${sets} × ${i.reps}`,
      rest,
      ...(circuit ? { circuit } : {}),
      note: undefined,
    })),
  };
  setState((s) => ({ ...s, active: session, restUntil: null }));
}

export function updateActive(fn: (a: Session) => Session) {
  setState((s) => (s.active ? { ...s, active: fn(s.active) } : s));
}
export function addEntryToActive(exId: string, lang: "it" | "en") {
  updateActive((a) => ({ ...a, entries: [...a.entries, (() => {
    const e = findExercise(exId, state.customExercises);
    const s = startOf(e);
    const own = e && (e.sets || e.reps || e.minutes);
    return { ...entryFor(exId, lang, s.sets, s.weight, s.reps), ...(own ? { target: `${s.sets} × ${s.reps}` } : {}) };
  })()] }));
}
export function setRest(until: number | null) {
  setState((s) => ({ ...s, restUntil: until }));
}
export function discardActive() {
  setState((s) => ({ ...s, active: null, restUntil: null }));
}
/** Saves the workout and returns it; exercises with no done set are dropped. */
export function finishActive(): Session | null {
  const a = state.active;
  if (!a) return null;
  const done: Session = {
    ...a,
    end: Date.now(),
    entries: a.entries.filter((e) => e.sets.some((x) => x.done)).map((e) => ({ ...e, sets: e.sets.filter((x) => x.done) })),
  };
  setState((s) => ({ ...s, active: null, restUntil: null, sessions: [done, ...s.sessions] }));
  return done;
}
export function removeSession(id: string) {
  setState((s) => ({ ...s, sessions: s.sessions.filter((x) => x.id !== id) }));
}
export function restoreSession(session: Session) {
  setState((s) => ({ ...s, sessions: [session, ...s.sessions].sort((a, b) => b.start - a.start) }));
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
