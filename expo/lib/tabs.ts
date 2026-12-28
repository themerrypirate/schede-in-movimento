import type { AndroidSymbol, SFSymbol } from "expo-symbols";

export interface TabDef {
  name: string;
  title: [it: string, en: string];
  sf: { default: SFSymbol; selected: SFSymbol };
  md: AndroidSymbol;
}

export const tabs: TabDef[] = [
  { name: "index", title: ["Home", "Home"], sf: { default: "house", selected: "house.fill" }, md: "home" },
  { name: "routine", title: ["Training", "Training"], sf: { default: "dumbbell", selected: "dumbbell.fill" }, md: "fitness_center" },
  { name: "progress", title: ["Progressi", "Progress"], sf: { default: "chart.line.uptrend.xyaxis", selected: "chart.line.uptrend.xyaxis" }, md: "trending_up" },
  { name: "settings", title: ["Opzioni", "Options"], sf: { default: "gearshape", selected: "gearshape.fill" }, md: "settings" },
];
