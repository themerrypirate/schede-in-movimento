/** Where the browser version stands with its updates; null where it does not update itself. */
export type UpdateState = "latest" | "checking" | "downloading" | "ready" | "failed" | null;

/** Only the browser version keeps itself on the device and up to date; the installed app does neither. */
export function installOffline(): void {}
export function checkUpdate(): void {}
export function applyUpdate(): void {}
export const useUpdate = (): UpdateState => null;
export const builtAt = (): number | null => null;
