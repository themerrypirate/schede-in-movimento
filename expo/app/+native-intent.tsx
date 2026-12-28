/**
 * Every link that carries shared data opens the import screen, whatever its address:
 * the app's own scheme, or the browser version's address once Android verifies it.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  const m = /[#?&]d=([A-Za-z0-9_-]+)/.exec(path);
  return m ? `/import?d=${m[1]}` : path;
}
