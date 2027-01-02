import { trainingOf } from "../circuits";
import { BUILTIN, MUSCLES } from "../exercises";
import { newId } from "../id";
import { mergeMeasures, ownMeasures, packMeasures, withoutDays } from "../measures";
import { IMPORTED } from "../other-apps";
import { tidyReps } from "../reps";
import { trainingToSend } from "../rest";
import type { AppState, Client, Exercise, Plan, Session, SessionEntry } from "../types";
import { extras, type PlanPayload, type ReportPayload } from "./codec";

const builtinIds = new Set(BUILTIN.map((e) => e.id));

export function planToPayload(plan: Plan, state: Pick<AppState, "customExercises" | "settings">): PlanPayload {
  const asked = trainingToSend(plan, state.settings.ptOn);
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
      ...(asked ? { w: asked } : {}),
      u: plan.updatedAt,
      d: plan.days.map((d) => ({
        id: d.id,
        n: d.name,
        i: trainingOf(d).map(({ item: i, each }) => [i.exId, i.sets, i.reps, i.weight ?? 0, i.rest ?? 0, i.note ?? "", ...(each || i.side ? [i.circuit ?? "", (each ?? []).map((t) => [t.reps, t.weight ?? 0]), ...(each?.some((t) => t.mark) ? [i.side ? 1 : 0, each.map((t) => (t.mark === "warm" ? "w" : t.mark === "rp" ? "r" : ".")).join("")] : i.side ? [1] : [])] : i.circuit ? [i.circuit] : [])] as PlanPayload["p"]["d"][number]["i"][number]),
        ...(d.circuits?.length ? { c: d.circuits.map((c): [string, number, number] => [c.id, c.rounds, c.rest ?? 0]) } : {}),
      })),
    },
    cx: state.customExercises.filter((e) => used.has(e.id)).map((e): PlanPayload["cx"][number] => (e.second?.length ? [e.id, e.name ?? "", e.muscle, e.equip, e.tools ?? [], e.second] : e.tools?.length ? [e.id, e.name ?? "", e.muscle, e.equip, e.tools] : [e.id, e.name ?? "", e.muscle, e.equip])),
  };
}

export type PlanImportStatus = "new" | "update" | "same" | "older";

/** The person's own copy of a shared plan. One kept for a client, or a template, does not count: whoever opens a link is receiving a plan to train with, a trainer trying it included. */
export function ownCopy(state: Pick<AppState, "plans">, shareId: string): Plan | undefined {
  return state.plans.find((p) => p.shareId === shareId && !p.clientId && !p.model);
}

export function planImportStatus(state: Pick<AppState, "plans">, payload: PlanPayload): PlanImportStatus {
  const existing = ownCopy(state, payload.p.sid);
  if (!existing) return "new";
  if (existing.updatedAt === payload.p.u) return "same";
  // Judged by the version it arrived with: one's own later changes, on another clock, must not make the trainer's new version look old.
  const held = existing.received ?? existing.updatedAt;
  return payload.p.u > held ? "update" : "older";
}

/** Whether the person changed their copy since it arrived: saving a new version takes those changes away. */
export function changedHere(state: Pick<AppState, "plans">, payload: PlanPayload): boolean {
  const p = ownCopy(state, payload.p.sid);
  return p?.received !== undefined && p.updatedAt !== p.received;
}

/** Adds the plan, or replaces the copy with the same shareId: never a duplicate. */
export function importPlan(state: AppState, payload: PlanPayload, now = Date.now()): AppState {
  const existing = ownCopy(state, payload.p.sid);
  const mine = payload.tr.id === state.settings.userId;
  const plan: Plan = {
    id: existing?.id ?? newId(),
    shareId: payload.p.sid,
    name: payload.p.n,
    note: payload.p.no,
    updatedAt: payload.p.u,
    received: payload.p.u,
    ...(existing ? (existing.receivedAt ? { receivedAt: existing.receivedAt } : {}) : mine ? {} : { receivedAt: now }),
    ...(payload.p.r ? { routine: true } : {}),
    ...(payload.p.w ? { training: payload.p.w } : {}),
    from: mine ? undefined : { id: payload.tr.id, name: payload.tr.n },
    days: payload.p.d.map((d) => ({
      id: d.id,
      name: d.n,
      ...(d.c?.length ? { circuits: d.c.map(([id, rounds, rest]) => ({ id, rounds, ...(rest ? { rest } : {}) })) } : {}),
      items: d.i.map(([exId, sets, reps, weight, rest, note, circuit, each, side, marks]) => ({
        id: newId(),
        exId,
        sets,
        reps: tidyReps(reps),
        ...(weight ? { weight } : {}),
        ...(each?.length ? { each: each.map(([r, w], n) => ({ reps: tidyReps(r), ...(w ? { weight: w } : {}), ...(marks?.[n] === "w" ? { mark: "warm" as const } : marks?.[n] === "r" ? { mark: "rp" as const } : {}) })) } : {}),
        ...(side ? { side: true } : {}),
        ...(rest ? { rest } : {}),
        ...(note ? { note } : {}),
        ...(circuit ? { circuit } : {}),
      })),
    })),
  };
  const sent: Exercise[] = payload.cx
    .filter(([id]) => !builtinIds.has(id))
    .map(([id, name, muscle, equip, tools, second]) => {
      const list = Array.isArray(tools) ? tools.filter((t) => typeof t === "string" && t).slice(0, 12) : [];
      const helpers = Array.isArray(second) ? [...new Set(second)].filter((m) => MUSCLES.includes(m) && m !== muscle) : [];
      return { id, name, muscle, equip, ...(list.length ? { tools: list } : {}), ...(helpers.length ? { second: helpers } : {}), custom: true };
    });
  const known = new Set(state.customExercises.map((e) => e.id));
  const added = sent.filter((e) => !known.has(e.id));
  // The trainer corrected an exercise of theirs (a clearer name, another muscle): the copy here follows, its starting numbers stay. An older link corrects nothing.
  const corrected = new Map(mine || planImportStatus(state, payload) === "older" ? [] : sent.map((e) => [e.id, e] as const));
  const exercises = state.customExercises.map((e) => {
    const c = corrected.get(e.id);
    return c?.name ? { ...e, name: c.name, muscle: c.muscle, equip: c.equip, tools: c.tools, second: c.second } : e;
  });
  return {
    ...state,
    plans: existing ? state.plans.map((p) => (p.id === existing.id ? plan : p)) : [plan, ...state.plans],
    customExercises: [...exercises, ...added],
  };
}

/** The client's finished workouts since `since`, and the ones corrected since then; examples are never sent, workouts from other apps, and weight and measurements, only when asked for. */
export function buildReport(state: Pick<AppState, "sessions" | "settings" | "measures">, since: number, now: number, imported = false, measures = false): ReportPayload {
  const m = measures ? packMeasures(ownMeasures(state)) : [];
  return {
    t: "r",
    v: 1,
    // No name: the trainer knows who sent it from the chat it came in. Links made before still carry one.
    c: { id: state.settings.userId, n: "" },
    at: now,
    s: state.sessions
      .filter((s) => s.end && (s.end > since || (s.editedAt ?? 0) > since) && !s.sample && (imported || !s.id.startsWith(IMPORTED)))
      .map((s) => ({
        id: s.id,
        t: s.title,
        ...(s.planShareId ? { ps: s.planShareId } : {}),
        st: s.start,
        en: s.end ?? s.start,
        ...(s.editedAt ? { ed: s.editedAt } : {}),
        ...(s.note ? { no: s.note } : {}),
        // One left out and added afterwards was done after all.
        e: [...s.entries, ...(s.skipped ?? []).filter((x) => !s.entries.some((e) => e.exId === x.exId)).map((x): SessionEntry => ({ ...x, sets: [] }))]
          .map((e): ReportPayload["s"][number]["e"][number] => {
            const done = e.sets.filter((x) => x.done);
            const flat = done.flatMap((x) => [x.w, x.r]);
            const note = e.note ?? "";
            const minutes = done.some((x) => x.m != null) ? done.map((x) => x.m ?? 0) : [];
            const warm = done.flatMap((x, n) => (x.warm ? [n] : []));
            const pause = done.flatMap((x, n) => (x.rp ? [n] : []));
            const efforts = done.some((x) => x.effort) ? done.map((x) => x.effort ?? "") : [];
            return [e.exId, e.exName, note, flat, ...extras<number | string>([minutes, warm, pause, efforts, e.target && !e.free ? [e.target, ...(e.side ? ["side"] : [])] : []])] as unknown as ReportPayload["s"][number]["e"][number];
          })
          // What the plan asked and was not done goes too: the trainer must see it was left out.
          .filter((e) => e[3].length > 0 || e[2] || e[8]),
      })),
    ...(m.length ? { m } : {}),
  };
}

export interface ReportResult { state: AppState; clientId: string; added: number; updated: number; duplicates: number; /** Weight or measurements changed here. */ measured: boolean }

/** The client this sender was linked to before: sure, so their workouts go there without asking. */
export function linkedClient(state: Pick<AppState, "clients">, payload: ReportPayload): Client | undefined {
  // The trainer's own choice comes before the id a client was first created with.
  return state.clients.find((c) => c.senderId === payload.c.id) ?? state.clients.find((c) => c.id === payload.c.id);
}

/**
 * For a sender never seen: the client it probably is, only ever proposed to the trainer. One added by name
 * who has not sent yet and either got one of the plans trained here or carries the sender's name.
 */
export function likelyClient(state: Pick<AppState, "clients" | "plans">, payload: ReportPayload): Client | undefined {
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

/** Files the workouts under the client the trainer chose (null: a new one), by default the one linked to the sender, and links them; a workout already there is skipped, or replaced when it was corrected since. */
export function mergeReport(state: AppState, payload: ReportPayload, clientId: string | null = linkedClient(state, payload)?.id ?? null, newName = payload.c.n): ReportResult {
  const existing = state.clients.find((c) => c.id === clientId);
  const linked = linkedClient(state, payload);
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
      entries: s.e.map(([exId, exName, note, flat, minutes, warm, pause, efforts, asked]) => {
        const sets = [];
        for (let i = 0; i + 1 < flat.length; i += 2) {
          const m = Array.isArray(minutes) ? minutes[i / 2] : undefined;
          sets.push({ w: flat[i], r: flat[i + 1], ...(m ? { m } : {}), ...(warm?.includes(i / 2) ? { warm: true } : {}), ...(pause?.includes(i / 2) ? { rp: true } : {}), ...(efforts?.[i / 2] ? { effort: efforts[i / 2] } : {}), done: true });
        }
        return { exId, exName, ...(note ? { note } : {}), ...(asked?.[0] ? { target: asked[0], ...(asked[1] ? { side: true } : {}) } : {}), sets };
      }),
    });
  }
  const moved = linked?.id !== existing?.id || !existing;
  const ids = new Set(fresh.map((x) => x.id));
  // Filed under the wrong client before: these workouts leave them, or two people would share them.
  const wrong = moved ? linked : undefined;
  const inLink = new Set(payload.s.map((x) => x.id));
  const taken = wrong?.sessions.filter((x) => inLink.has(x.id)) ?? [];
  const measures = mergeMeasures(existing, payload.m, payload.at);
  const client: Client = {
    ...existing,
    ...(measures ? { measures } : {}),
    ...(payload.m ? { measuresAt: Math.max(existing?.measuresAt ?? 0, payload.at) } : {}),
    id: existing?.id ?? newId(),
    ...(moved ? { senderId: payload.c.id } : {}),
    name: existing?.name || newName.trim(),
    sessions: [...(existing?.sessions ?? []).filter((s) => !ids.has(s.id)), ...fresh].sort((a, b) => b.start - a.start),
    lastReceived: Math.max(existing?.lastReceived ?? 0, payload.at),
    ...(fresh.length || moved || measures
      ? {
          lastReport: {
            ids: [...ids],
            replaced: (existing?.sessions ?? []).filter((x) => ids.has(x.id)),
            received: existing?.lastReceived ?? 0,
            ...(measures ? { measures: { measures: existing?.measures, measuresAt: existing?.measuresAt } } : {}),
            ...(existing ? {} : { created: true }),
            ...(moved ? { linked: true, ...(existing?.senderId ? { senderId: existing.senderId } : {}), ...(wrong ? { from: wrong.id } : {}), ...(taken.length ? { taken } : {}), ...(wrong && payload.m ? { takenMeasures: { measures: wrong.measures, measuresAt: wrong.measuresAt } } : {}) } : {}),
          },
        }
      : {}),
  };
  // A sender belongs to one client only.
  const others = state.clients.map((c) => {
    if (c.id === client.id) return client;
    if (c.id === wrong?.id) return { ...c, senderId: undefined, sessions: c.sessions.filter((x) => !inLink.has(x.id)), lastReport: undefined, ...(payload.m ? { measures: withoutDays(c.measures, payload.m), measuresAt: undefined } : {}) };
    return c.senderId === payload.c.id ? { ...c, senderId: undefined } : c;
  });
  return {
    state: { ...state, clients: existing ? others : [...others, client] },
    clientId: client.id,
    added: fresh.length - updated,
    updated,
    duplicates,
    measured: measures !== null,
  };
}

/** Takes back the last report filed under a client: its workouts go, those it corrected return as they were, and so does the link to the sender, so the trainer can assign it again. */
export function undoReport(state: AppState, clientId: string): AppState {
  const client = state.clients.find((c) => c.id === clientId);
  const last = client?.lastReport;
  if (!client || !last) return state;
  const gone = new Set(last.ids);
  const { lastReport: _, ...rest } = client;
  const back: Client = {
    ...rest,
    sessions: [...client.sessions.filter((s) => !gone.has(s.id)), ...last.replaced].sort((a, b) => b.start - a.start),
    lastReceived: last.received,
    ...last.measures,
    ...(last.linked ? { senderId: last.senderId } : {}),
  };
  // A client made by that report goes with it, unless the trainer has used it since.
  const empty = last.created && back.sessions.length === 0 && !back.measures?.length && !back.note?.trim() && !state.plans.some((p) => p.clientId === clientId);
  return {
    ...state,
    clients: state.clients.flatMap((c) => (c.id === clientId ? (empty ? [] : [back]) : c.id === last.from ? [{ ...c, ...last.takenMeasures, senderId: client.senderId, sessions: [...c.sessions, ...(last.taken ?? [])].sort((a, b) => b.start - a.start) }] : [c])),
  };
}
