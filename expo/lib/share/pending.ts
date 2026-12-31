// A link's data waits here between the app opening and the import screen, so it never goes into a route's address.
let pending: string | null = null;
export function setPending(code: string | null) {
  pending = code;
}
/** Read, not taken: a link opened while the app is already open can make the browser build the screen twice, and the second must find it too. */
export function readPending(): string | null {
  return pending;
}
/** The screen that showed it was closed: opened by hand, the next one starts empty. */
export function dropPending(code: string | null) {
  if (pending === code) pending = null;
}
