import type { AndroidSymbol, SFSymbol } from "expo-symbols";

export interface TabDef {
  name: string;
  title: [it: string, en: string];
  sf: { default: SFSymbol; selected: SFSymbol };
  md: AndroidSymbol;
}

export const tabs: TabDef[] = [
  { name: "index", title: ["Oggi", "Today"], sf: { default: "dumbbell", selected: "dumbbell.fill" }, md: "fitness_center" },
  { name: "plans", title: ["Schede", "Plans"], sf: { default: "list.bullet.clipboard", selected: "list.bullet.clipboard.fill" }, md: "assignment" },
  { name: "muscles", title: ["Muscoli", "Muscles"], sf: { default: "figure.arms.open", selected: "figure.arms.open" }, md: "accessibility_new" },
  { name: "progress", title: ["Progressi", "Progress"], sf: { default: "chart.line.uptrend.xyaxis", selected: "chart.line.uptrend.xyaxis" }, md: "trending_up" },
];
