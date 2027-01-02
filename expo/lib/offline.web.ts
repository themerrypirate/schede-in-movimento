import { useSyncExternalStore } from "react";

import type { UpdateState } from "./offline";

export type { UpdateState };

const base = (process.env.EXPO_BASE_URL ?? "").replace(/\/$/, "");

let state: UpdateState = null;
let reg: ServiceWorkerRegistration | null = null;
const listeners = new Set<() => void>();

function set(next: UpdateState) {
  // Once a newer version is on the device, only opening it again changes that.
  if (state === next || state === "ready") return;
  state = next;
  for (const tell of listeners) tell();
}

/** Keeps the app on the device, so it opens without internet, and looks for newer versions. `sw.js` exists only in the published site. */
export function installOffline(): void {
  if (__DEV__ || reg || !("serviceWorker" in navigator)) return;
  const sw = navigator.serviceWorker;
  // The first visit also gets a controller, but it is this same version.
  let updating = !!sw.controller;
  sw.addEventListener("controllerchange", () => {
    if (updating) set("ready");
    else set("latest");
    updating = true;
  });
  sw.register(`${base}/sw.js`, { updateViaCache: "none" })
    .then((r) => {
      reg = r;
      r.addEventListener("updatefound", () => follow(r.installing));
      // Safari does not always look by itself, and never while the app is only brought back to the front.
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") checkUpdate();
      });
      checkUpdate();
      if (updating) lookAtPage();
    })
    .catch(() => {});
}

function follow(worker: ServiceWorker | null) {
  if (!worker) return;
  if (navigator.serviceWorker.controller) set("downloading");
  worker.addEventListener("statechange", () => {
    if (worker.state === "redundant") set("failed");
  });
}

/** The newer version may have arrived between this page's opening and our first look: the page kept on the device then names other files. */
async function lookAtPage() {
  const kept = await fetch(`${base}/index.html`).then((r) => (r.ok ? r.text() : null)).catch(() => null);
  const own = [...document.querySelectorAll<HTMLScriptElement>("body script[src]")].map((s) => new URL(s.src).pathname);
  if (kept && own.some((src) => !kept.includes(src))) set("ready");
}

export function checkUpdate(): void {
  if (!reg || state === "ready" || state === "checking" || state === "downloading") return;
  const r = reg;
  set("checking");
  r.update().then(
    () => {
      if (r.installing) follow(r.installing);
      else if (state === "checking") set("latest");
    },
    () => {
      if (state === "checking") set("failed");
    },
  );
}

/** Opens the newer version. What was just typed is saved a moment later, so it waits for that. */
export function applyUpdate(): void {
  setTimeout(() => window.location.reload(), 500);
}

export function useUpdate(): UpdateState {
  return useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => state,
    () => null,
  );
}

/** When the version on screen was published, written in the page by `scripts/offline.mjs`. */
export function builtAt(): number | null {
  const t = Date.parse(document.querySelector('meta[name="built"]')?.getAttribute("content") ?? "");
  return Number.isNaN(t) ? null : t;
}
