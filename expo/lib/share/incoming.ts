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
export function openInApp(_url: string): void {}
/** The browser version's own address; phones have none. */
export function currentSiteBase(): string | null {
  return null;
}
