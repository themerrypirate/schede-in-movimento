/** How the browser version can be put on the home screen; the phone app has nothing to add. */
export type InstallWay = "none" | "prompt" | "ios" | "menu";

export function useInstall(): { way: InstallWay; install: () => void } {
  return { way: "none", install: () => {} };
}
