import type { AppState } from "./types";

// A backup is one file the person keeps wherever they like: everything this device holds, pictures included.
const MARK = "allenamenti-backup";

export interface Backup {
  /** When it was made, epoch ms. */
  at: number;
  state: AppState;
  /** Picture name → its bytes in base64. */
  photos: Record<string, string>;
}

/** The names of the pictures the saved data points to. */
export function photoNames(state: AppState): string[] {
  return [...state.photos.map((p) => p.file), ...(state.pass ? [state.pass] : [])];
}

export function backupName(at: number): string {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, "0");
  return `backup-allenamenti-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`;
}

/** The text of the backup file. A running rest timer is not worth keeping. */
export function makeBackup(state: AppState, photos: Record<string, string>, at: number): string {
  return JSON.stringify({ app: MARK, v: 1, at, state: { ...state, restUntil: null }, photos });
}

const rows = (x: unknown): x is Record<string, unknown>[] => Array.isArray(x) && x.every((r) => r !== null && typeof r === "object");
const sessionsOk = (x: unknown) => rows(x) && x.every((s) => rows(s.entries) && s.entries.every((e) => rows(e.sets)));
/** The lists inside are really lists: restoring a damaged file would break the screens. A list an older version did not have is fine. */
function shapeOk(s: Partial<AppState>): boolean {
  const old = (x: unknown) => x === undefined || rows(x);
  return (
    rows(s.plans) && (s.plans as unknown as Record<string, unknown>[]).every((p) => rows(p.days) && p.days.every((d) => rows(d.items) && d.items.every((i) => old(i.each) && (i.each as { reps?: unknown }[] | undefined ?? []).every((t) => typeof t.reps === "string")))) &&
    sessionsOk(s.sessions) && (!s.active || sessionsOk([s.active])) &&
    old(s.measures) && old(s.customExercises) && old(s.photos) &&
    (s.clients === undefined || (rows(s.clients) && (s.clients as unknown as Record<string, unknown>[]).every((c) => sessionsOk(c.sessions))))
  );
}

/** Reads a backup file; null when the text is not one of ours. */
export function parseBackup(text: string): Backup | null {
  try {
    const f = JSON.parse(text) as { app?: unknown; v?: unknown; at?: unknown; state?: Partial<AppState>; photos?: unknown };
    const s = f.state;
    if (f.app !== MARK || f.v !== 1 || !s || typeof s !== "object") return null;
    if (!shapeOk(s) || !s.settings || typeof s.settings !== "object") return null;
    const photos: Record<string, string> = {};
    if (f.photos && typeof f.photos === "object") {
      for (const [k, v] of Object.entries(f.photos as Record<string, unknown>)) if (typeof v === "string" && !/[\\/]/.test(k)) photos[k] = v;
    }
    return { at: typeof f.at === "number" ? f.at : 0, state: s as AppState, photos };
  } catch {
    return null;
  }
}
