import { useSyncExternalStore } from "react";

import type { InstallWay } from "./install";

interface InstallPrompt extends Event { prompt: () => Promise<unknown> }

// Browsers offer this once, soon after the page opens: it is kept until the person taps the button.
let offer: InstallPrompt | null = null;
let installed = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  offer = e as InstallPrompt;
  changed();
});
window.addEventListener("appinstalled", () => {
  installed = true;
  offer = null;
  changed();
});

function currentWay(): InstallWay {
  const alone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  if (installed || alone) return "none";
  if (offer) return "prompt";
  // An iPad calls itself a Mac, but only the iPad has a touch screen.
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return ios ? "ios" : "menu";
}

export function useInstall(): { way: InstallWay; install: () => void } {
  const way = useSyncExternalStore((f) => {
    listeners.add(f);
    return () => listeners.delete(f);
  }, currentWay, () => "none" as const);
  const install = () => {
    const now = offer;
    // An offer works only once.
    offer = null;
    now?.prompt().catch(() => {}).finally(changed);
  };
  return { way, install };
}
