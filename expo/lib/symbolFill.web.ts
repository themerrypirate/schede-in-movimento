import type { MaterialWeight } from "./symbolFill";

// The browser version draws outlines (expo-symbols.web.tsx), not a font: the weight only tells filled icons apart.
export const regularWeight: MaterialWeight | undefined = undefined;
export const filledWeight = { name: "filled", font: 0 } as MaterialWeight;
