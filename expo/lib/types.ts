export type MuscleId =
  | "chest" | "back" | "shoulders" | "biceps" | "triceps" | "forearms"
  | "abs" | "glutes" | "quads" | "hamstrings" | "calves";

export type Equip = "barbell" | "dumbbell" | "machine" | "cable" | "band" | "kettlebell" | "body" | "other";

export type ExerciseKind = "cardio" | "stretch";

export interface Exercise {
  id: string;
  /** Built-in exercises carry both names; a custom one only `name`. */
  it?: string;
  en?: string;
  name?: string;
  muscle: MuscleId;
  second?: MuscleId[];
  equip: Equip;
  /** Everything a custom exercise needs: `Equip` keys or the person's own words ("Fitball"). `equip` stays the first known one. */
  tools?: string[];
  /** The numbers a custom exercise starts with when it is added to a workout; each is optional. */
  sets?: number;
  reps?: number;
  /** Set instead of `reps` on an exercise done for a time: minutes per set. */
  minutes?: number;
  weight?: number;
  custom?: boolean;
  /** Cardio and stretching of the built-in catalog; strength has none. */
  kind?: ExerciseKind;
}

/** What one set asks for: "12", "8-10", "max" or a time (see `lib/reps`), with its kilos. */
export interface SetTarget { reps: string; weight?: number; /** Never in a circuit. */ mark?: Mark }
/** The kinds of set that are not plain: a warm-up, or a rest-pause or cluster set. */
export type Mark = "warm" | "rp";

export interface PlanItem {
  id: string;
  exId: string;
  sets: number;
  reps: string;
  weight?: number;
  /** One target per set (or round), when they differ; read only through `lib/set-targets`. `reps` and `weight` then repeat the first. */
  each?: SetTarget[];
  /** The numbers are for each side (arm or leg). Only said, never counted twice. */
  side?: boolean;
  rest?: number;
  note?: string;
  /** The circuit this exercise belongs to, by id; its sets and rest then come from the circuit. */
  circuit?: string;
}
/** Exercises done one after the other without pause, repeated for `rounds`; `rest` is the pause between rounds, in seconds. */
export interface Circuit { id: string; rounds: number; rest?: number }
export interface PlanDay { id: string; name: string; items: PlanItem[]; circuits?: Circuit[] }
/** What the trainer asks for in every workout of a plan: it wins over the person's Options, which stay as they are. What is missing is left to them. */
export interface Training { effort?: "rpe" | "rir"; /** Seconds before a rest-pause or cluster set. */ rp?: number; /** Seconds between exercises. */ next?: number; /** The plan came from a trainer with rests in it: the timer runs even when it is off in Options. Set on sending, so older plans and links do not have it. */ timer?: boolean }
export interface Plan {
  id: string;
  /** Stable across devices: the same shared plan keeps this id on every phone. */
  shareId: string;
  name: string;
  note?: string;
  days: PlanDay[];
  updatedAt: number;
  /** The version (`updatedAt` on the sender's phone) this copy was received with: later own changes do not move it. */
  received?: number;
  /** When it first arrived from someone else or from an AI, on this phone's clock: Home offers it until another plan is trained. */
  receivedAt?: number;
  /** Set on a plan received from a trainer. */
  from?: { id: string; name: string };
  /** A routine: one saved workout, kept as a plan with a single day. */
  routine?: boolean;
  /** A plan the trainer writes for this client: kept out of the trainer's own Training, Home and calendar. */
  clientId?: string;
  /** A trainer's template: nobody trains with it, clients get copies. Kept out of the trainer's own screens too. */
  model?: boolean;
  training?: Training;
  /** On a client's plan, the version (`updatedAt`) last sent to them; 0 when never sent, missing on plans made before this was kept. */
  sent?: number;
  /** When it was first sent. */
  begun?: number;
  /** How many weeks it is meant to last; only the trainer sees it. */
  weeks?: number;
  sample?: boolean;
}

/** `m` is set instead of `r` on an exercise done for a time: the minutes of that set. `warm` marks a warm-up: kept and shown, never counted (`counts` in `lib/stats`). `rp` marks a rest-pause or cluster set: a short rest goes before it (`lib/rest`). `effort` is how hard it was, "RPE 8" or "RIR 2" (`lib/effort`). */
export interface SetLog { w: number; r: number; m?: number; warm?: boolean; rp?: boolean; effort?: string; done: boolean }
export interface SessionEntry {
  exId: string;
  exName: string;
  note?: string;
  target?: string;
  /** What the plan says about this exercise, shown while training; `note` is what the person writes. */
  planNote?: string;
  /** Added while training, not from a plan: the person chooses repetitions or time here. */
  free?: boolean;
  /** The target is for each side. */
  side?: boolean;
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
  /** The plan's exercises left undone when it was finished: only the trainer is told. */
  skipped?: Pick<SessionEntry, "exId" | "exName" | "target" | "side">[];
  /** What the plan asked for when it was started (`trainingFor` in `lib/rest`). */
  training?: Training;
  /** The rest timer of this workout alone, when its plan asks for it; missing: the one in Options. */
  timer?: boolean;
  /** The kinds of set its plan uses: offered in this workout even when they are off in Options. */
  kinds?: Mark[];
  entries: SessionEntry[];
  /** While training: when the last set was ticked, epoch ms. */
  lastSetAt?: number;
  /** When a finished workout was last corrected, epoch ms: a newer one replaces the trainer's copy. */
  editedAt?: number;
  sample?: boolean;
}

export const MEASURE_KEYS = ["weight", "fat", "chest", "waist", "hips", "arm", "thigh"] as const;
export type MeasureKey = (typeof MEASURE_KEYS)[number];
export type Measure = { id: string; date: number; sample?: boolean } & Partial<Record<MeasureKey, number>>;

/** A progress photo; the picture itself is kept by `lib/photos`, under `file`. */
export interface Photo { id: string; date: number; file: string }

/** A workout put on a day: a routine (`planId`), a day of a plan (`planId` + `dayId`), or a free workout (neither). */
export interface Slot { planId?: string; dayId?: string }

export type HeldMeasures = Pick<Client, "measures" | "measuresAt">;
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
  /** Weight and measurements the client chose to send, one row a day, newest first; written only through `lib/measures`. */
  measures?: Measure[];
  /** When the send they came with was made, on the client's clock: an older link does not bring old values back. */
  measuresAt?: number;
  /** What the last report changed here, to take it back in one go. */
  lastReport?: {
    ids: string[];
    /** The older copies of the workouts it corrected. */
    replaced: Session[];
    /** `lastReceived` before it. */
    received: number;
    /** It made this client. */
    created?: boolean;
    /** It linked the sender to this client; then `senderId` is the sender linked before, `from` the client they were linked to. */
    linked?: boolean;
    senderId?: string;
    from?: string;
    /** The workouts of this report that were filed under `from` by mistake, and came here. */
    taken?: Session[];
    /** It brought weight or measurements: what was here before, and what `from` had. */
    measures?: HeldMeasures;
    takenMeasures?: HeldMeasures;
  };
}

export interface Settings {
  lang: "auto" | "it" | "en";
  restOn: boolean;
  restSec: number;
  /** Warm-up sets (R) and rest-pause or cluster sets (RP) can be marked while training. Off unless switched on; read through `kindsFor` in `lib/set-targets`. */
  warmOn?: boolean;
  rpOn?: boolean;
  /** Seconds before a rest-pause or cluster set; missing means the default of `lib/rest`. */
  restPauseSec?: number;
  /** Seconds between one exercise and the next; 0 or missing: the same rest as between sets. */
  restNextSec?: number;
  /** The scale each done set's effort is written on; missing means it is not asked. */
  effort?: "rpe" | "rir";
  /** Beeps when a rest ends. Off unless switched on, like the notification. */
  restSound?: boolean;
  /** Notifies the end of a rest outside the app; phones only. */
  restNotify?: boolean;
  name: string;
  userId: string;
  lastSentAt: number;
  /** The mark before the last send: what was sent then can be sent again, if the link got lost. */
  prevSentAt?: number;
  /** Off: only body weight is tracked. On: body fat and girths too. */
  allMeasures: boolean;
  /** Weight and measurements go to the trainer with the workouts. Off unless switched on while sending. */
  sendMeasures?: boolean;
  /** Shows the PT section: clients, their plans and the workouts they send back. */
  ptOn: boolean;
  /** Shows the gym pass on Home. */
  passOn: boolean;
  /** Appearance: follow the phone, or stay light or dark. Missing in older data means "auto". */
  theme?: "auto" | "light" | "dark";
  /** Plans and routines show each exercise on one line, opened with a tap. */
  compactPlans?: boolean;
  /** When the last backup file was saved, epoch ms. */
  lastBackupAt?: number;
  /** Home says when no backup was saved for a while. */
  backupRemind?: boolean;
  /** Copies saved by the app in a folder of this phone; Android only, and never taken from a backup file. */
  autoBackup?: AutoBackup;
}

export interface AutoBackup {
  on: boolean;
  every: "workout" | "day" | "week";
  /** The address Android gave for the picked folder. */
  folder: string;
  /** When the last copy was checked or saved, epoch ms; 0 before the first. */
  at: number;
  /** What the last copy held, to skip one that would be the same. */
  mark?: string;
  /** The last try did not work: the folder is gone, or full. */
  failed?: boolean;
  /** The copies this device wrote, newest first: only these are ever deleted. */
  files: string[];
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
  /** Progress photos, newest first. */
  photos: Photo[];
  /** The picture of the gym pass, as `lib/photos` keeps it. */
  pass?: string;
  settings: Settings;
  hasSample: boolean;
  /** Set when the saved data could not be read: the storage key that holds its copy, until the person closes the notice. */
  rescued?: string;
  /** Example sets already added to this device, so each arrives once. */
  seeded?: string[];
}
