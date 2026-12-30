import data from "./exercise-images.json";

// Empty when the pictures were not downloaded (scripts/fetch-exercise-images.mjs): the app then simply shows none.
const files = require.context("../assets/exercises", false, /\.webp$/);
const known = new Set(files.keys());
const slugs: Record<string, string | undefined> = data.exercises;

const file = (name: string): number | undefined => (known.has(`./${name}.webp`) ? files(`./${name}.webp`) : undefined);

/** The one or two poses of a built-in exercise, first to last; empty when it has no picture. */
export function exercisePoses(id: string): number[] {
  // In the wider catalog (catalog.json) the exercise id is the picture's name, unless the list above says otherwise.
  const slug = slugs[id] ?? id;
  const start = file(`${slug}-start`);
  const peak = file(`${slug}-peak`);
  if (start && peak) return [start, peak];
  const main = file(`${slug}-main`);
  return main ? [main] : [];
}
