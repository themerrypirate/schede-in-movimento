import { DAY, startOfDay } from "./stats";
import type { AppState, AutoBackup } from "./types";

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

/** Automatic copies kept in the folder; older ones are deleted. */
export const KEEP = 5;
/** Days without a backup before Home says so. */
export const REMIND_DAYS = 14;

/** Automatic copies can be several in a day, so the name holds the time too. */
export function autoName(at: number): string {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, "0");
  return `forge-auto-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.json`;
}

/** A workout being corrected changes at every key: its copy waits until it has been left alone for this long. */
const SETTLED = 10 * 60_000;
/** Whether an automatic copy should be saved now. After a failure every occasion is good to try again. */
export function autoDue(auto: AutoBackup, state: Pick<AppState, "sessions">, now: number): boolean {
  if (!auto.on) return false;
  if (auto.failed || !auto.at) return true;
  if (auto.every === "day") return startOfDay(now) !== startOfDay(auto.at);
  if (auto.every === "week") return now - auto.at >= 7 * DAY;
  return state.sessions.some((s) => (s.end ?? 0) > auto.at || ((s.editedAt ?? 0) > auto.at && now - (s.editedAt ?? 0) >= SETTLED));
}

/** A short print of the person's data, to tell whether anything changed since the last copy. */
export function stateMark(state: AppState): string {
  const { lastBackupAt: _, autoBackup: __, ...settings } = state.settings;
  const text = JSON.stringify({ ...state, settings, restUntil: null });
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) | 0;
  return `${text.length}.${h >>> 0}`;
}

/** Whether Home should say that a backup is missing: asked for in Options, with something of one's own to lose. */
export function backupLate(state: AppState, now: number): boolean {
  const { backupRemind, autoBackup, lastBackupAt } = state.settings;
  if (!backupRemind || autoBackup?.on || (state.hasSample && !lastBackupAt)) return false;
  return now - (lastBackupAt ?? 0) >= REMIND_DAYS * DAY;
}

/** A folder's name out of the address Android gives ("…/tree/primary%3ADocuments%2FForge"); empty when it holds none. */
export function folderName(uri: string): string {
  try {
    const tree = decodeURIComponent(/\/tree\/([^/]+)/.exec(uri)?.[1] ?? "");
    const last = tree.split(/[:/]/).filter(Boolean).pop() ?? "";
    // Some clouds give only a code.
    return !tree.includes(":") || /^\d+$/.test(last) || last === "primary" || last.length > 40 ? "" : last;
  } catch {
    return "";
  }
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
    (s.clients === undefined || (rows(s.clients) && (s.clients as unknown as Record<string, unknown>[]).every((c) => sessionsOk(c.sessions) && old(c.measures))))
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
