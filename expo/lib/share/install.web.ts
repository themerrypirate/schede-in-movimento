import { useSyncExternalStore } from "react";

import { isAndroidBrowser, isIphoneBrowser } from "./incoming";

/** How this browser puts Forge on the phone: with its own question, or by hand from Safari's or the browser's menu. */
export type InstallWay = "ask" | "ios" | "menu";

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** What Chrome, Edge, Samsung and the like hand over when the app can be installed. It works only once. */
let question: InstallEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((run) => run());

/** To be called before the manifest is added: the browser may answer it right away. */
export function watchInstall(done: () => void): void {
  window.addEventListener("beforeinstallprompt", (e) => {
    // Without this, some browsers also show their own banner.
    e.preventDefault();
    question = e as InstallEvent;
    installed = false;
    changed();
  });
  window.addEventListener("appinstalled", () => {
    question = null;
    installed = true;
    changed();
    done();
  });
}

const opened = () => window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as { standalone?: boolean }).standalone);

function way(): InstallWay | null {
  if (installed || opened()) return null;
  if (question) return "ask";
  if (isIphoneBrowser()) return "ios";
  return isAndroidBrowser() ? "menu" : null;
}

/** Null where there is nothing to install: opened from its icon, just installed, or a computer whose browser can't. */
export function useInstallWay(): InstallWay | null {
  return useSyncExternalStore((run) => {
    listeners.add(run);
    return () => listeners.delete(run);
  }, way);
}

/** The browser's own question; false when it has none to show. */
export async function askInstall(): Promise<boolean> {
  const q = question;
  if (!q) return false;
  question = null;
  try {
    await q.prompt();
    await q.userChoice;
    return true;
  } catch {
    return false;
  } finally {
    changed();
  }
}

/** Other iPhone browsers name themselves, except Brave, which looks like Safari but carries its own mark. */
export function isSafari(): boolean {
  const ua = navigator.userAgent;
  return /Version\/[\d.]+.*Safari\//.test(ua) && !/CriOS|FxiOS|Focus|EdgiOS|OPiOS|OPT\/|DuckDuckGo|Ddg|GSA|YaBrowser|Brave/i.test(ua) && !("brave" in navigator);
}
