/** Only the browser version can be put on the phone as an app; this one already is. */
export type InstallWay = "ask" | "ios" | "menu";

export function watchInstall(_done: () => void): void {}
export function useInstallWay(): InstallWay | null {
  return null;
}
export async function askInstall(): Promise<boolean> {
  return false;
}
export function isSafari(): boolean {
  return false;
}
