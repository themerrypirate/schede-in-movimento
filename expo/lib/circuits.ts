import { targetsOf } from "./set-targets";
import type { Circuit, PlanDay, PlanItem, SessionEntry, SetTarget } from "./types";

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

/** Undoes the removal of an exercise: it goes back after the one it followed, with its circuit if that went away too; changes made since stay. */
export function putBack(day: PlanDay, before: PlanDay, item: PlanItem): PlanDay {
  if (day.items.some((i) => i.id === item.id)) return day;
  const was = before.items.findIndex((i) => i.id === item.id);
  const prev = before.items.slice(0, was).reverse().find((x) => day.items.some((i) => i.id === x.id));
  const at = prev ? day.items.findIndex((i) => i.id === prev.id) + 1 : 0;
  const circuit = before.circuits?.find((c) => c.id === item.circuit);
  const circuits = circuit && !day.circuits?.some((c) => c.id === circuit.id) ? [...(day.circuits ?? []), circuit] : day.circuits;
  return { ...day, items: [...day.items.slice(0, at), item, ...day.items.slice(at)], circuits };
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

/** Turns a circuit back into plain exercises: its rounds become their sets. */
export function dissolve(day: PlanDay, circuitId: string): PlanDay {
  const rounds = day.circuits?.find((c) => c.id === circuitId)?.rounds;
  return tidy({ ...day, items: day.items.map((i) => (i.circuit === circuitId ? { ...i, circuit: undefined, ...(rounds ? { sets: rounds } : {}) } : i)) });
}

/**
 * How each exercise of the day is trained: in a circuit the rounds are its sets, and only the last exercise
 * of the round carries a rest (the pause between rounds); the others carry 0, which means no pause.
 * A new circuit starts with a pause, so one without it had it taken away: its rounds follow one another.
 * `each` holds one target per set, when they differ.
 */
export function trainingOf(day: PlanDay): { item: PlanItem; sets: number; rest?: number; circuit?: string; each?: SetTarget[] }[] {
  return blocksOf(day).flatMap((b) =>
    b.items.map((item, n) => {
      const sets = b.circuit ? Math.max(1, b.circuit.rounds) : item.sets;
      const own = targetsOf(item, sets);
      // The rounds of a circuit are all plain: a mark left from before it was one says nothing.
      const each = b.circuit ? own?.map(({ mark: _, ...t }) => t) : own;
      return b.circuit
        ? { item, sets, rest: n === b.items.length - 1 ? b.circuit.rest ?? 0 : 0, circuit: b.circuit.id, each }
        : { item, sets, rest: item.rest, each };
    }),
  );
}

/** The circuits a workout was done with, and which one each exercise belongs to: the way back from `trainingOf`. */
export function circuitsOf(entries: SessionEntry[]): { circuits: Circuit[]; marks: (string | undefined)[] } {
  const circuits: Circuit[] = [];
  const marks: (string | undefined)[] = entries.map(() => undefined);
  for (let from = 0; from < entries.length; ) {
    const id = entries[from].circuit;
    let to = from + 1;
    while (id && to < entries.length && entries[to].circuit === id) to++;
    // Left with one exercise, it is no longer a round.
    if (id && to - from > 1 && !circuits.some((c) => c.id === id)) {
      const group = entries.slice(from, to);
      const rest = group[group.length - 1].rest;
      circuits.push({ id, rounds: Math.max(1, ...group.map((e) => e.sets.filter((x) => x.done).length)), ...(rest ? { rest } : {}) });
      marks.fill(id, from, to);
    }
    from = to;
  }
  return { circuits, marks };
}

/**
 * The set to do now in a running workout: the next one of the exercise (or circuit) already begun, the furthest on
 * when several are; else the first of one not begun. A circuit goes round by round. Nothing when all are done.
 */
export function nextSet(entries: SessionEntry[]): { entry: number; set: number } | undefined {
  let begun: { entry: number; set: number } | undefined;
  let fresh: { entry: number; set: number } | undefined;
  for (let from = 0; from < entries.length; ) {
    let to = from + 1;
    while (entries[from].circuit && entries[to]?.circuit === entries[from].circuit) to++;
    const block = entries.slice(from, to);
    const order = Array.from({ length: Math.max(...block.map((e) => e.sets.length)) }, (_, set) =>
      block.flatMap((e, n) => (e.sets[set] ? [{ entry: from + n, set, done: e.sets[set].done }] : [])),
    ).flat();
    const open = order.find((x) => !x.done);
    if (open) {
      const at = { entry: open.entry, set: open.set };
      if (order.some((x) => x.done)) begun = at;
      else fresh ??= at;
    }
    from = to;
  }
  return begun ?? fresh;
}

/** Where the circuit an exercise of a running workout belongs to starts and ends (`to` excluded); just itself outside a circuit. */
export function roundOf(entries: SessionEntry[], at: number): { from: number; to: number } {
  const id = entries[at].circuit;
  let from = at, to = at + 1;
  while (id && entries[from - 1]?.circuit === id) from--;
  while (id && entries[to]?.circuit === id) to++;
  return { from, to };
}
/** One set more, like the last one, or one less; in a circuit it is a round, so every exercise of it changes. */
export function changeSets(entries: SessionEntry[], at: number, more: boolean): SessionEntry[] {
  const { from, to } = roundOf(entries, at);
  const count = Math.max(1, entries[at].sets.length + (more ? 1 : -1));
  return entries.map((e, n) => {
    if (n < from || n >= to) return e;
    const last = e.sets[e.sets.length - 1] ?? { w: 0, r: 0, done: false };
    return { ...e, sets: Array.from({ length: count }, (_, i) => e.sets[i] ?? { ...last, warm: undefined, effort: undefined, done: false }) };
  });
}
/** Takes an exercise out; when it closed the round, the pause between rounds passes to the one that closes it now. */
export function withoutEntry(entries: SessionEntry[], at: number): SessionEntry[] {
  const { from, to } = roundOf(entries, at);
  const rest = entries[at].rest;
  return entries.map((e, n) => (n === at - 1 && at === to - 1 && at > from ? { ...e, rest } : e)).filter((_, n) => n !== at);
}
/** Undoes `withoutEntry`: the exercise goes back to its place, and everything else stays as it is now. */
export function withEntry(entries: SessionEntry[], before: SessionEntry[], at: number): SessionEntry[] {
  const back = [...entries.slice(0, at), before[at], ...entries.slice(at)];
  // The pause between rounds that had passed to the one before goes back too.
  return back.map((e, n) => (n === at - 1 && e.exId === before[n]?.exId && e.circuit && e.circuit === before[at].circuit ? { ...e, rest: before[n].rest } : e));
}
