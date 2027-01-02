import { go } from "./go";

/** Who is waiting for an exercise picked in the picker, when it is not for something already saved. */
let waiting: ((exId: string) => void) | null = null;

/** Opens the picker and hands back the exercise tapped there; nothing when the person just goes back. */
export function askExercise(q: string, then: (exId: string) => void) {
  waiting = then;
  go(`/exercise-picker?mode=ask&q=${encodeURIComponent(q)}`);
}
export function answerExercise(exId: string) {
  waiting?.(exId);
  waiting = null;
}
