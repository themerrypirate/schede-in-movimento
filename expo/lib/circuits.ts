import { targetsOf } from "./set-targets";
import type { Circuit, PlanDay, PlanItem, SetTarget } from "./types";

/** A stretch of a day: one exercise on its own, or the exercises of a circuit, done one after the other for `rounds`. */
export interface Block { circuit?: Circuit; items: PlanItem[] }

export const DEFAULT_ROUNDS = 3;
export const DEFAULT_ROUND_REST = 60;

/** The day as blocks: neighbouring exercises that share a circuit form one block. */
export function blocksOf(day: PlanDay): Block[] {
  const out: Block[] = [];
  for (const item of day.items) {
    const circuit = item.circuit ? day.circuits?.find((c) => c.id === item.circuit) : undefined;
    const last = out[out.length - 1];
    if (circuit && last?.circuit?.id === circuit.id) last.items.push(item);
    else out.push({ circuit, items: [item] });
  }
  return out;
}

/** Drops circuits left without exercises and circuit marks that point nowhere. */
export function tidy(day: PlanDay): PlanDay {
  const known = new Set(day.circuits?.map((c) => c.id));
  const items = day.items.map((i) => (i.circuit && !known.has(i.circuit) ? { ...i, circuit: undefined } : i));
  const used = new Set(items.map((i) => i.circuit));
  const circuits = (day.circuits ?? []).filter((c) => used.has(c.id));
  return { ...day, items, circuits: circuits.length ? circuits : undefined };
}

/** Adds an exercise to a circuit, right after its last one; a circuit not there yet starts at the end of the day. */
export function addToCircuit(day: PlanDay, circuitId: string, item: PlanItem): PlanDay {
  const placed = { ...item, circuit: circuitId };
  const circuits = day.circuits?.some((c) => c.id === circuitId)
    ? day.circuits
    : [...(day.circuits ?? []), { id: circuitId, rounds: DEFAULT_ROUNDS, rest: DEFAULT_ROUND_REST }];
  let at = -1;
  day.items.forEach((i, n) => { if (i.circuit === circuitId) at = n; });
  const items = at < 0 ? [...day.items, placed] : [...day.items.slice(0, at + 1), placed, ...day.items.slice(at + 1)];
  return { ...day, items, circuits };
}

/** Moves a whole block (an exercise or a circuit) above the one before it. */
export function moveBlockUp(day: PlanDay, index: number): PlanDay {
  const blocks = blocksOf(day);
  if (index <= 0 || index >= blocks.length) return day;
  [blocks[index - 1], blocks[index]] = [blocks[index], blocks[index - 1]];
  return { ...day, items: blocks.flatMap((b) => b.items) };
}

/** Moves an exercise one place up inside its own block. */
export function moveItemUp(day: PlanDay, itemId: string): PlanDay {
  const n = day.items.findIndex((i) => i.id === itemId);
  if (n <= 0 || day.items[n - 1].circuit !== day.items[n].circuit) return day;
  const items = [...day.items];
  [items[n - 1], items[n]] = [items[n], items[n - 1]];
  return { ...day, items };
}

/** Turns a circuit back into plain exercises; one with a target per round keeps them all, as sets. */
export function dissolve(day: PlanDay, circuitId: string): PlanDay {
  const rounds = day.circuits?.find((c) => c.id === circuitId)?.rounds;
  return tidy({ ...day, items: day.items.map((i) => (i.circuit === circuitId ? { ...i, circuit: undefined, ...(i.each && rounds ? { sets: rounds } : {}) } : i)) });
}

/**
 * How each exercise of the day is trained: in a circuit the rounds are its sets, and only the last exercise
 * of the round carries a rest (the pause between rounds); the others carry 0, which means no pause.
 * `each` holds one target per set, when they differ.
 */
export function trainingOf(day: PlanDay): { item: PlanItem; sets: number; rest?: number; circuit?: string; each?: SetTarget[] }[] {
  return blocksOf(day).flatMap((b) =>
    b.items.map((item, n) => {
      const sets = b.circuit ? Math.max(1, b.circuit.rounds) : item.sets;
      const each = targetsOf(item, sets);
      return b.circuit
        ? { item, sets, rest: n === b.items.length - 1 ? b.circuit.rest ?? DEFAULT_ROUND_REST : 0, circuit: b.circuit.id, each }
        : { item, sets, rest: item.rest, each };
    }),
  );
}
