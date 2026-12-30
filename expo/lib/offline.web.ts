/** Keeps the app on the device, so it opens without internet. `sw.js` exists only in the published site. */
export function installOffline(): void {
  if (__DEV__ || !("serviceWorker" in navigator)) return;
  const base = (process.env.EXPO_BASE_URL ?? "").replace(/\/$/, "");
  navigator.serviceWorker.register(`${base}/sw.js`).catch(() => {});
}
