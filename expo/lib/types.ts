export type MuscleId =
  | "chest" | "back" | "shoulders" | "biceps" | "triceps" | "forearms"
  | "abs" | "glutes" | "quads" | "hamstrings" | "calves";

export type Equip = "barbell" | "dumbbell" | "machine" | "cable" | "body" | "other";

export interface Exercise {
  id: string;
  /** Built-in exercises carry both names; a custom one only `name`. */
  it?: string;
  en?: string;
  name?: string;
  muscle: MuscleId;
  second?: MuscleId[];
  equip: Equip;
  custom?: boolean;
}

export interface PlanItem {
  id: string;
  exId: string;
  sets: number;
  reps: string;
  weight?: number;
  rest?: number;
  note?: string;
  /** The circuit this exercise belongs to, by id; its sets and rest then come from the circuit. */
  circuit?: string;
}
/** Exercises done one after the other without pause, repeated for `rounds`; `rest` is the pause between rounds, in seconds. */
export interface Circuit { id: string; rounds: number; rest?: number }
export interface PlanDay { id: string; name: string; items: PlanItem[]; circuits?: Circuit[] }
export interface Plan {
  id: string;
  /** Stable across devices: the same shared plan keeps this id on every phone. */
  shareId: string;
  name: string;
  note?: string;
  days: PlanDay[];
  updatedAt: number;
  /** Set on a plan received from a trainer. */
  from?: { id: string; name: string };
  /** A routine: one saved workout, kept as a plan with a single day. */
  routine?: boolean;
  /** A plan the trainer writes for this client: kept out of the trainer's own Training, Home and calendar. */
  clientId?: string;
  sample?: boolean;
}

export interface SetLog { w: number; r: number; done: boolean }
export interface SessionEntry {
  exId: string;
  exName: string;
  note?: string;
  target?: string;
  /** Seconds; 0 means no pause after a set (inside a circuit round). */
  rest?: number;
  /** Set on the exercises that are done as one circuit. */
  circuit?: string;
  sets: SetLog[];
}
export interface Session {
  id: string;
  title: string;
  planId?: string;
  planShareId?: string;
  dayId?: string;
  start: number;
  end?: number;
  note?: string;
  entries: SessionEntry[];
  sample?: boolean;
}

export const MEASURE_KEYS = ["weight", "fat", "chest", "waist", "hips", "arm", "thigh"] as const;
export type MeasureKey = (typeof MEASURE_KEYS)[number];
export type Measure = { id: string; date: number; sample?: boolean } & Partial<Record<MeasureKey, number>>;

/** A workout put on a day: a routine (`planId`), a day of a plan (`planId` + `dayId`), or a free workout (neither). */
export interface Slot { planId?: string; dayId?: string }

export interface Client {
  id: string;
  name: string;
  sessions: Session[];
  /** 0 until the first workouts arrive. */
  lastReceived: number;
  /** The trainer's own notes on this person; they never leave this device. */
  note?: string;
  /** Added by the trainer by name, before anything arrived from that person. */
  local?: boolean;
  /** The sender's own id, once their first workouts were filed under a client added by name. */
  senderId?: string;
}

export interface Settings {
  lang: "auto" | "it" | "en";
  restOn: boolean;
  restSec: number;
  name: string;
  userId: string;
  baseUrl: string;
  remindOn: boolean;
  remindDays: number;
  lastSentAt: number;
  /** Off: only body weight is tracked. On: body fat and girths too. */
  allMeasures: boolean;
  /** Shows the PT section: clients, their plans and the workouts they send back. */
  ptOn: boolean;
}

export interface AppState {
  v: 1;
  plans: Plan[];
  sessions: Session[];
  active: Session | null;
  /** Rest timer end, epoch ms; null when not resting. */
  restUntil: number | null;
  measures: Measure[];
  customExercises: Exercise[];
  clients: Client[];
  /** The workout put on each day in the calendar, by local date key ("2026-12-31"). */
  schedule: Record<string, Slot>;
  settings: Settings;
  hasSample: boolean;
  /** Example sets already added to this device, so each arrives once. */
  seeded?: string[];
}
