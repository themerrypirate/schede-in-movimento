// A link's data waits here between the app opening and the import screen, so it never goes into a route's address.
let pending: string | null = null;
export function setPending(code: string | null) {
  pending = code;
}
export function takePending(): string | null {
  const p = pending;
  pending = null;
  return p;
}
