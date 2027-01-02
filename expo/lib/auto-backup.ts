import { autoDue, autoName, backupName, KEEP, makeBackup, photoNames, stateMark } from "./backup";
import { deleteFile, foldersAvailable, writeInFolder } from "./folder";
import { readPhoto } from "./photos";
import { getState, updateSettings } from "./store";

/** The text of a backup of what is on the device now, pictures included. */
export async function backupText(now: number): Promise<string> {
  const state = getState();
  const photos: Record<string, string> = {};
  for (const name of photoNames(state)) {
    const data = await readPhoto(name);
    if (data) photos[name] = data;
  }
  return makeBackup(state, photos, now);
}

/** A copy the person asked for, in a folder they picked. It is theirs: never deleted by the app. */
export async function saveInFolder(folder: string): Promise<boolean> {
  const now = Date.now();
  const ok = (await writeInFolder(folder, backupName(now), await backupText(now))) !== null;
  if (ok) updateSettings({ lastBackupAt: now });
  return ok;
}

let running = false;
/** Saves the automatic copy when it is time, or at once with `force`; false only when it was tried and failed. */
export async function runAutoBackup(force = false): Promise<boolean> {
  const state = getState();
  const auto = state.settings.autoBackup;
  const now = Date.now();
  // After damaged data the app starts empty: that must not push out the good copies.
  if (!foldersAvailable || running || !auto?.on || state.rescued || (!force && !autoDue(auto, state, now))) return true;
  running = true;
  try {
    const mark = stateMark(state);
    // Nothing new: the same copy five times over would push out the older ones.
    const same = !force && !auto.failed && auto.files.length > 0 && auto.mark === mark;
    const written = same ? null : await writeInFolder(auto.folder, autoName(now), await backupText(now)).catch(() => null);
    const latest = getState().settings.autoBackup;
    if (!latest || latest.folder !== auto.folder) return true;
    if (!same && !written) {
      updateSettings({ autoBackup: { ...latest, failed: true } });
      return false;
    }
    const files = written ? [written, ...latest.files] : latest.files;
    updateSettings({ autoBackup: { ...latest, at: now, mark, failed: undefined, files: files.slice(0, KEEP) }, lastBackupAt: now });
    for (const old of files.slice(KEEP)) await deleteFile(old);
    return true;
  } finally {
    running = false;
  }
}
