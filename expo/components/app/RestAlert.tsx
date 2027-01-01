import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";

import { useAtTime } from "@/components/native/useNow";
import { playChime } from "@/lib/chime";
import { success } from "@/lib/haptics";
import { useL } from "@/lib/i18n";
import { reminders } from "@/lib/reminders";
import { useStore } from "@/lib/store";

const TAG = "rest";
/** An end noticed later than this (the app was closed or asleep) is only shown, not sounded. */
const LATE = 3000;

/** Mounted once in the root layout: tells the person the rest is over, whatever screen they are on, and keeps the screen on meanwhile. */
export function RestAlert() {
  const L = useL();
  const until = useStore((s) => s.restUntil);
  const sound = useStore((s) => s.settings.restSound ?? false);
  const notify = useStore((s) => s.settings.restNotify ?? false);

  useAtTime(until ? new Date(until) : undefined, () => {
    if (until && Date.now() - until < LATE) {
      success();
      // Away from the app the notification makes the same beeps. Music keeps a locked phone awake, so this can run there too: only one of the two may sound.
      const rung = notify && Platform.OS !== "web" && (AppState.currentState !== "active" || Date.now() - until > 1000);
      if (sound && !rung) playChime();
    }
    deactivateKeepAwake(TAG).catch(() => {});
  });

  useEffect(() => {
    if (!until || until <= Date.now()) return;
    const hold = () => {
      if (until > Date.now()) activateKeepAwakeAsync(TAG).catch(() => {});
    };
    hold();
    // Browsers let go of the screen when the app is left.
    const sub = AppState.addEventListener("change", (s) => s === "active" && hold());
    return () => {
      sub.remove();
      deactivateKeepAwake(TAG).catch(() => {});
    };
  }, [until]);

  // The phone's own notification, when switched on in Options: for a locked screen or another app. It stays planned once its moment has come,
  // because taking it off the list right then could stop it before it shows; a skipped rest takes it off.
  const planned = useRef<number | null>(null);
  if (until) planned.current = until;
  else if (planned.current && planned.current > Date.now()) planned.current = null;
  const at = planned.current;
  reminders.useSchedule(at && notify ? [{ id: "rest", kind: sound ? "restBeeps" : "restQuiet", title: L("Recupero finito", "Rest is over"), at: new Date(at) }] : [], { scope: "rest" });
  reminders.useAction("restBeeps", () => router.navigate("/session"));
  reminders.useAction("restQuiet", () => router.navigate("/session"));

  return null;
}
