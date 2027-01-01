import { type Href, router } from "expo-router";

/** Two taps closer than this are one: nobody has seen the new screen yet. */
const SAME = 600;
let last = 0;

/**
 * Opens a screen from a tap. A quick second tap is ignored, or the same screen would open twice and "back" would seem stuck.
 * What must happen only once, such as creating the plan to open, goes in the function form.
 */
export function go(to: Href | (() => Href)) {
  const now = Date.now();
  if (now - last < SAME && now >= last) return;
  last = now;
  router.push(typeof to === "function" ? to() : to);
}
