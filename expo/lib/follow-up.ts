import { DAY, startOfDay } from "./stats";
import type { Client, Plan } from "./types";

/** Days without a workout received before the trainer is told. */
export const STILL_DAYS = 20;
/** Days before a plan's end when it starts to be said. */
export const ENDING_DAYS = 7;

/** Why a client needs the trainer. `days`: to the plan's end, or since the last workout. `ever` false: none was ever received. */
export type FollowUp =
  | { kind: "none" }
  | { kind: "send" }
  | { kind: "resend" }
  | { kind: "ending"; days: number }
  | { kind: "over" }
  | { kind: "still"; days: number; ever: boolean };

const daysBetween = (a: number, b: number) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);
const hasWork = (p: Plan) => p.days.some((d) => d.items.length > 0);

/** What to do with a client's plan; undefined on one made before this was kept, or already sent as it is. */
export function toSend(plan: Plan): "send" | "resend" | undefined {
  if (plan.sent === undefined || plan.sent === plan.updatedAt) return undefined;
  return plan.sent ? "resend" : "send";
}

/** When the client started a plan: its first workout received, or the first time it was sent. */
export function planStart(plan: Plan, client: Pick<Client, "sessions">): number | undefined {
  const all = client.sessions.filter((s) => s.planShareId === plan.shareId).map((s) => s.start);
  if (plan.begun) all.push(plan.begun);
  return all.length ? Math.min(...all) : undefined;
}

/** The week a plan is in, from 1, and the days left; nothing without a length or a start. */
export function planWeek(plan: Plan, client: Pick<Client, "sessions">, now: number): { week: number; left: number } | undefined {
  const start = planStart(plan, client);
  if (!plan.weeks || start === undefined) return undefined;
  const gone = Math.max(0, daysBetween(start, now));
  return { week: Math.floor(gone / 7) + 1, left: plan.weeks * 7 - gone };
}

/** The one thing to do for a client, the most pressing first; undefined when all is well. */
export function followUp(client: Pick<Client, "id" | "sessions">, all: Plan[], now: number): FollowUp | undefined {
  const plans = all.filter((p) => p.clientId === client.id && hasWork(p));
  if (plans.length === 0) return { kind: "none" };
  const waiting = plans.map(toSend);
  if (waiting.includes("resend")) return { kind: "resend" };
  if (waiting.includes("send")) return { kind: "send" };
  // Only the plan started last can run out: the ones before it are done with.
  const started = plans.map((plan) => ({ plan, at: planStart(plan, client) })).filter((x): x is { plan: Plan; at: number } => x.at !== undefined).sort((a, b) => b.at - a.at);
  const w = started[0] && planWeek(started[0].plan, client, now);
  if (w && w.left <= 0) return { kind: "over" };
  if (w && w.left <= ENDING_DAYS) return { kind: "ending", days: w.left };
  // A plan just sent gives the client time to begin.
  const last = client.sessions.length ? Math.max(...client.sessions.map((s) => s.start)) : undefined;
  const sent = Math.max(0, ...plans.map((p) => p.begun ?? 0));
  const since = Math.max(last ?? 0, sent);
  if (since && daysBetween(since, now) > STILL_DAYS) return { kind: "still", days: daysBetween(last ?? sent, now), ever: last !== undefined };
  return undefined;
}

/** A name not taken yet: "Forza", then "Forza 2", "Forza 3"… */
export function freeName(name: string, taken: string[]): string {
  const used = new Set(taken.map((t) => t.trim().toLowerCase()));
  if (!name.trim() || !used.has(name.trim().toLowerCase())) return name;
  const base = name.trim().replace(/ \d+$/, "");
  for (let n = 2; ; n++) if (!used.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`;
}
