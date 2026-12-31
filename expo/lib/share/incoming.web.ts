import { extractCode } from "./codec";

/** Takes the shared data from the part after `#` and removes it from the address bar. */
export function readIncomingHash(): string | null {
  const hash = window.location.hash;
  if (!hash || !hash.includes("d=")) return null;
  const code = extractCode(hash);
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  return code;
}

/** A shared link opened in a tab where the app is already open changes only the part after `#`. */
export function onIncomingHash(run: (code: string) => void): void {
  window.addEventListener("hashchange", () => {
    const code = readIncomingHash();
    if (code) run(code);
  });
}

/** What iPhone's "Add to Home Screen" reads: the icon, the name and full-screen mode. */
export function installHomeScreenTags(): void {
  const base = (process.env.EXPO_BASE_URL ?? "").replace(/\/$/, "");
  const add = (tag: string, attrs: Record<string, string>) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    document.head.appendChild(el);
  };
  if (document.querySelector('link[rel="manifest"]')) return;
  add("link", { rel: "manifest", href: `${base}/manifest.json` });
  add("link", { rel: "apple-touch-icon", href: `${base}/apple-touch-icon.png` });
  add("meta", { name: "apple-mobile-web-app-capable", content: "yes" });
  add("meta", { name: "mobile-web-app-capable", content: "yes" });
  add("meta", { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" });
  add("meta", { name: "apple-mobile-web-app-title", content: "Schede" });
  add("meta", { name: "theme-color", content: "#121416" });
}

export function isAndroidBrowser(): boolean {
  return /Android/i.test(navigator.userAgent);
}

/** An iPhone or iPad browser tab, not the app opened from the home screen. */
export function isIphoneBrowser(): boolean {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return ios && !window.matchMedia("(display-mode: standalone)").matches && !(navigator as { standalone?: boolean }).standalone;
}

export function openInApp(url: string): void {
  window.location.href = url;
}

/** Where this browser version is served from, used for links until an address is set. */
export function currentSiteBase(): string | null {
  const base = (process.env.EXPO_BASE_URL ?? "").replace(/\/$/, "");
  return `${window.location.origin}${base}/`;
}
