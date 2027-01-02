import { PUBLISHED_SITE } from "../config";

/** Phones get links through app/+native-intent.tsx; only the browser version reads the address bar. */
export function readIncomingHash(): string | null {
  return null;
}
export function onIncomingHash(_run: (code: string) => void): void {}
export function installHomeScreenTags(): void {}
export function isAndroidBrowser(): boolean {
  return false;
}
export function isIphoneBrowser(): boolean {
  return false;
}
export function isSafari(): boolean {
  return false;
}
export function openInApp(_url: string): void {}
/** A phone has no address of its own: links use the published browser version, which opens on any phone. */
export function currentSiteBase(): string {
  return PUBLISHED_SITE;
}
