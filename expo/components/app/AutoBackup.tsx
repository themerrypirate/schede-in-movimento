import { useEffect } from "react";
import { AppState } from "react-native";

import { runAutoBackup } from "@/lib/auto-backup";
import { foldersAvailable } from "@/lib/folder";
import { useStore } from "@/lib/store";

/** Mounted once in the root layout: looks whether an automatic backup is due when the app opens, comes back, or a workout is saved. */
export function AutoBackup() {
  const sessions = useStore((s) => s.sessions);
  const every = useStore((s) => (s.settings.autoBackup?.on ? s.settings.autoBackup.every : undefined));

  useEffect(() => {
    if (!foldersAvailable || !every) return;
    // A moment later, so it does not weigh on the screen that is opening.
    let timer = setTimeout(runAutoBackup, 1500);
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") return;
      clearTimeout(timer);
      timer = setTimeout(runAutoBackup, 1500);
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [sessions, every]);

  return null;
}
