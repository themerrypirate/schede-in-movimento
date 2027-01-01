import { useMemo } from "react";

import { BUILTIN, exerciseName, findExercise } from "./exercises";
import { GONE, pick, useLang } from "./i18n";
import { useStore } from "./store";

export function useExercises() {
  const custom = useStore((s) => s.customExercises);
  const lang = useLang();
  return useMemo(
    () => ({
      all: [...custom, ...BUILTIN],
      find: (id: string) => findExercise(id, custom),
      name: (id: string, fallback?: string) => exerciseName(findExercise(id, custom), lang, fallback ?? pick(GONE, lang)),
    }),
    [custom, lang],
  );
}
