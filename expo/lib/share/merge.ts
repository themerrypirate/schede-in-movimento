import { trainingOf } from "../circuits";
import { BUILTIN, MUSCLES } from "../exercises";
import { newId } from "../id";
import { tidyReps } from "../reps";
import type { AppState, Client, Exercise, Plan, Session } from "../types";
import type { PlanPayload, ReportPayload } from "./codec";

const builtinIds = new Set(BUILTIN.map((e) => e.id));

export function planToPayload(plan: Plan, state: Pick<AppState, "customExercises" | "settings">): PlanPayload {
  const used = new Set(plan.days.flatMap((d) => d.items.map((i) => i.exId)));
  return {
    t: "p",
    v: 1,
    // A plan passed on keeps its first author, so the client's copy still names the trainer.
    tr: plan.from ? { id: plan.from.id, n: plan.from.name } : { id: state.settings.userId, n: state.settings.name },
    p: {
      sid: plan.shareId,
      n: plan.name,
      ...(plan.note ? { no: plan.note } : {}),
      ...(plan.routine ? { r: 1 as const } : {}),
      u: plan.updatedAt,
      d: plan.days.map((d) => ({
        id: d.id,
        n: d.name,
        i: trainingOf(d).map(({ item: i, each }) => [i.exId, i.sets, i.reps, i.weight ?? 0, i.rest ?? 0, i.note ?? "", ...(each || i.side ? [i.circuit ?? "", (each ?? []).map((t) => [t.reps, t.weight ?? 0]), ...(i.side ? [1] : [])] : i.circuit ? [i.circuit] : [])] as PlanPayload["p"]["d"][number]["i"][number]),
        ...(d.circuits?.length ? { c: d.circuits.map((c): [string, number, number] => [c.id, c.rounds, c.rest ?? 0]) } : {}),
      })),
    },
    cx: state.customExercises.filter((e) => used.has(e.id)).map((e): PlanPayload["cx"][number] => (e.second?.length ? [e.id, e.name ?? "", e.muscle, e.equip, e.tools ?? [], e.second] : e.tools?.length ? [e.id, e.name ?? "", e.muscle, e.equip, e.tools] : [e.id, e.name ?? "", e.muscle, e.equip])),
  };
}

export type PlanImportStatus = "new" | "update" | "same" | "older";

/** The copy a shared plan is compared with: the person's own, else the one a trainer keeps for a client. */
export function heldPlan(state: Pick<AppState, "plans">, payload: PlanPayload): Plan | undefined {
  const copies = state.plans.filter((p) => p.shareId === payload.p.sid);
  return copies.find((p) => !p.clientId) ?? copies[0];
}

export function planImportStatus(state: Pick<AppState, "plans">, payload: PlanPayload): PlanImportStatus {
  const existing = heldPlan(state, payload);
  if (!existing) return "new";
  if (existing.updatedAt === payload.p.u) return "same";
  return existing.updatedAt > payload.p.u ? "older" : "update";
}

/** Adds the plan, or replaces the copy with the same shareId: never a duplicate. `own` leaves a client's copy alone and saves one to train with. */
export function importPlan(state: AppState, payload: PlanPayload, own = false): AppState {
  const held = heldPlan(state, payload);
  const existing = own && held?.clientId ? undefined : held;
  const mine = payload.tr.id === state.settings.userId;
  const plan: Plan = {
    id: existing?.id ?? newId(),
    shareId: payload.p.sid,
    name: payload.p.n,
    note: payload.p.no,
    updatedAt: payload.p.u,
    ...(payload.p.r ? { routine: true } : {}),
    ...(existing?.clientId ? { clientId: existing.clientId } : {}),
    from: mine ? undefined : { id: payload.tr.id, name: payload.tr.n },
    days: payload.p.d.map((d) => ({
      id: d.id,
      name: d.n,
      ...(d.c?.length ? { circuits: d.c.map(([id, rounds, rest]) => ({ id, rounds, ...(rest ? { rest } : {}) })) } : {}),
      items: d.i.map(([exId, sets, reps, weight, rest, note, circuit, each, side]) => ({
        id: newId(),
        exId,
        sets,
        reps: tidyReps(reps),
        ...(weight ? { weight } : {}),
        ...(each?.length ? { each: each.map(([r, w]) => ({ reps: tidyReps(r), ...(w ? { weight: w } : {}) })) } : {}),
        ...(side ? { side: true } : {}),
        ...(rest ? { rest } : {}),
        ...(note ? { note } : {}),
        ...(circuit ? { circuit } : {}),
      })),
    })),
  };
  const known = new Set(state.customExercises.map((e) => e.id));
  const added: Exercise[] = payload.cx
    .filter(([id]) => !builtinIds.has(id) && !known.has(id))
    .map(([id, name, muscle, equip, tools, second]) => {
      const list = Array.isArray(tools) ? tools.filter((t) => typeof t === "string" && t).slice(0, 12) : [];
      const helpers = Array.isArray(second) ? [...new Set(second)].filter((m) => MUSCLES.includes(m) && m !== muscle) : [];
      return { id, name, muscle, equip, ...(list.length ? { tools: list } : {}), ...(helpers.length ? { second: helpers } : {}), custom: true };
    });
  return {
    ...state,
    plans: existing ? state.plans.map((p) => (p.id === existing.id ? plan : p)) : [plan, ...state.plans],
    customExercises: added.length ? [...state.customExercises, ...added] : state.customExercises,
  };
}

/** The client's finished workouts since `since`, and the ones corrected since then; examples are never sent. */
export function buildReport(state: Pick<AppState, "sessions" | "settings">, since: number, now: number): ReportPayload {
  return {
    t: "r",
    v: 1,
    c: { id: state.settings.userId, n: state.settings.name },
    at: now,
    s: state.sessions
      .filter((s) => s.end && (s.end > since || (s.editedAt ?? 0) > since) && !s.sample)
      .map((s) => ({
        id: s.id,
        t: s.title,
        ...(s.planShareId ? { ps: s.planShareId } : {}),
        st: s.start,
        en: s.end ?? s.start,
        ...(s.editedAt ? { ed: s.editedAt } : {}),
        ...(s.note ? { no: s.note } : {}),
        e: s.entries
          .map((e): ReportPayload["s"][number]["e"][number] => {
            const done = e.sets.filter((x) => x.done);
            const flat = done.flatMap((x) => [x.w, x.r]);
            const note = e.note ?? "";
            return done.some((x) => x.m != null) ? [e.exId, e.exName, note, flat, done.map((x) => x.m ?? 0)] : [e.exId, e.exName, note, flat];
          })
          .filter((e) => e[3].length > 0 || e[2]),
      })),
  };
}

export interface ReportResult { state: AppState; clientId: string; added: number; updated: number; duplicates: number }

/**
 * The client a report belongs to: the one who sent before, else a client the trainer added by name
 * who has not sent yet and either got one of the plans trained here or carries the sender's name.
 */
export function clientFor(state: Pick<AppState, "clients" | "plans">, payload: ReportPayload): Client | undefined {
  const known = state.clients.find((c) => c.id === payload.c.id || c.senderId === payload.c.id);
  if (known) return known;
  const waiting = state.clients.filter((c) => c.local && !c.senderId);
  const trained = new Set(payload.s.map((s) => s.ps).filter(Boolean));
  const byPlan = waiting.filter((c) => state.plans.some((p) => p.clientId === c.id && trained.has(p.shareId)));
  if (byPlan.length === 1) return byPlan[0];
  const name = payload.c.n.trim().toLowerCase();
  const byName = name ? waiting.filter((c) => c.name.trim().toLowerCase() === name) : [];
  return byName.length === 1 ? byName[0] : undefined;
}

/** Whether a workout in a report is new for this client, a correction of the copy held, or that same copy. */
export function reportStatus(client: Client | undefined, s: ReportPayload["s"][number]): "new" | "update" | "same" {
  const held = client?.sessions.find((x) => x.id === s.id);
  return !held ? "new" : (s.ed ?? 0) > (held.editedAt ?? 0) ? "update" : "same";
}

/** Files the workouts under the client who sent them; one already there is skipped, or replaced when it was corrected since. */
export function mergeReport(state: AppState, payload: ReportPayload): ReportResult {
  const existing = clientFor(state, payload);
  const seen = new Set<string>();
  const fresh: Session[] = [];
  let duplicates = 0;
  let updated = 0;
  for (const s of payload.s) {
    const status = reportStatus(existing, s);
    if (status === "same" || seen.has(s.id)) {
      duplicates++;
      continue;
    }
    seen.add(s.id);
    if (status === "update") updated++;
    fresh.push({
      id: s.id,
      title: s.t,
      planShareId: s.ps,
      start: s.st,
      end: s.en,
      ...(s.ed ? { editedAt: s.ed } : {}),
      note: s.no,
      entries: s.e.map(([exId, exName, note, flat, minutes]) => {
        const sets = [];
        for (let i = 0; i + 1 < flat.length; i += 2) {
          const m = Array.isArray(minutes) ? minutes[i / 2] : undefined;
          sets.push({ w: flat[i], r: flat[i + 1], ...(m ? { m } : {}), done: true });
        }
        return { exId, exName, ...(note ? { note } : {}), sets };
      }),
    });
  }
  const client: Client = {
    ...existing,
    id: existing?.id ?? payload.c.id,
    ...(existing && existing.id !== payload.c.id ? { senderId: payload.c.id } : {}),
    // The name the trainer gave stays; the sender's fills an empty one.
    name: existing?.name || payload.c.n || "",
    sessions: [...(existing?.sessions ?? []).filter((s) => !seen.has(s.id)), ...fresh].sort((a, b) => b.start - a.start),
    lastReceived: Math.max(existing?.lastReceived ?? 0, payload.at),
  };
  return {
    state: {
      ...state,
      clients: existing ? state.clients.map((c) => (c.id === client.id ? client : c)) : [...state.clients, client],
    },
    clientId: client.id,
    added: fresh.length - updated,
    updated,
    duplicates,
  };
}
