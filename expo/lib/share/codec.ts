import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";

import { cleanEffort } from "../effort";
import { cleanDays, type SentDay } from "../measures";
import { cleanTraining } from "../rest";
import type { Equip, MuscleId, Training } from "../types";

const MUSCLE_IDS: Record<MuscleId, true> = { chest: true, back: true, shoulders: true, biceps: true, triceps: true, forearms: true, abs: true, glutes: true, quads: true, hamstrings: true, calves: true };
const EQUIPS: Record<Equip, true> = { barbell: true, dumbbell: true, machine: true, cable: true, band: true, kettlebell: true, body: true, other: true };

/** A plan as it travels in a link. Short keys: every character counts. */
export interface PlanPayload {
  t: "p";
  v: 1;
  tr: { id: string; n: string };
  p: {
    sid: string;
    n: string;
    no?: string;
    /** 1 for a routine (a single saved workout). */
    r?: 1;
    /** What the trainer asks for in its workouts; an older app ignores it. */
    w?: Training;
    u: number;
    /** `i[][6]` is the id of the exercise's circuit, when it has one; `i[][7]` the target of each set, when they differ; `i[][8]` is 1 when the numbers are for each side; `i[][9]` has a letter per set, when some are marked: "w" a warm-up, "r" rest-pause or cluster, "." plain; `c` lists the day's circuits. */
    d: { id: string; n: string; i: [exId: string, sets: number, reps: string, weight: number, rest: number, note: string, circuit?: string, each?: [reps: string, weight: number][], side?: 0 | 1, marks?: string][]; c?: [id: string, rounds: number, rest: number][] }[];
  };
  /** `cx[][4]` lists every tool of a custom exercise, when it names more than its main one. */
  /** `cx[][5]` lists its secondary muscles, which count half on the muscle map. */
  cx: [id: string, name: string, muscle: MuscleId, equip: Equip, tools?: string[], second?: MuscleId[]][];
}

/** Workouts a client sends back to the trainer. `s[].e[][3]` is weight, reps, weight, reps… of the done sets; `[4]`, on timed exercises, the minutes of each; `[5]` which of them, from 0, are warm-ups, `[6]` which are rest-pause or cluster sets; `[7]` the effort of each, "" when not written; `[8]` what the plan asked, with "side" after it when it was for each side. Trailing empty lists are left out. */
export interface ReportPayload {
  t: "r";
  v: 1;
  c: { id: string; n: string };
  at: number;
  s: { id: string; t: string; ps?: string; st: number; en: number; /** When it was corrected. */ ed?: number; no?: string; e: [exId: string, name: string, note: string, sets: number[], minutes?: number[], warm?: number[], pause?: number[], efforts?: string[], asked?: string[]][] }[];
  /** Weight and measurements, a row a day (`lib/measures`): all the client has, only when they chose to send them. An older app ignores it. */
  m?: SentDay[];
}
type Logged = ReportPayload["s"][number]["e"][number];

export type Payload = PlanPayload | ReportPayload;

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const REV: Record<string, number> = {};
for (let i = 0; i < B64.length; i++) REV[B64[i]] = i;

export function toBase64Url(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)];
    if (i + 1 < bytes.length) out += B64[((b & 15) << 2) | (c >> 6)];
    if (i + 2 < bytes.length) out += B64[c & 63];
  }
  return out;
}

export function fromBase64Url(text: string): Uint8Array {
  const n = Math.floor((text.length * 3) / 4);
  const out = new Uint8Array(n);
  let o = 0;
  for (let i = 0; i < text.length; i += 4) {
    const a = REV[text[i]] ?? 0;
    const b = REV[text[i + 1]] ?? 0;
    const c = REV[text[i + 2]] ?? 0;
    const d = REV[text[i + 3]] ?? 0;
    if (o < n) out[o++] = (a << 2) | (b >> 4);
    if (o < n) out[o++] = ((b & 15) << 4) | (c >> 2);
    if (o < n) out[o++] = ((c & 3) << 6) | d;
  }
  return out;
}

export function encodePayload(payload: Payload): string {
  return toBase64Url(deflateSync(strToU8(JSON.stringify(payload)), { level: 9 }));
}

/** The link carries the data after `#`, which browsers never send to a server. */
export function buildLink(baseUrl: string, code: string): string {
  const base = baseUrl.trim().replace(/#.*$/, "");
  return `${base}#d=${code}`;
}

/** Pulls the code out of a pasted link, a file's text or a bare code. */
export function extractCode(input: string): string | null {
  const text = input.trim();
  const m = /[#?&]d=([A-Za-z0-9_-]+)/.exec(text);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{8,}$/.test(text) ? text : null;
}

const str = (x: unknown): string => (typeof x === "string" ? x : "");
const num = (x: unknown, max = 1e15): number => (typeof x === "number" && Number.isFinite(x) ? Math.min(max, Math.max(0, x)) : 0);
/** At most 99 sets or rounds: a wrong number must not fill the phone. */
const times = (x: unknown): number => Math.max(1, Math.round(num(x, 99)));
/** At most as many as the sets can be. An older app reads only the shared numbers, so a damaged list is just dropped. */
const targets = (x: unknown): [string, number][] => (Array.isArray(x) ? x.slice(0, 99).filter(Array.isArray).map((t) => [str(t[0]), num(t[1])]) : []);
const list = (x: unknown): unknown[] => {
  if (!Array.isArray(x)) throw new Error("invalid");
  return x;
};
const id = (x: unknown): string => {
  if (typeof x !== "string" || !x) throw new Error("invalid");
  return x;
};
const obj = (x: unknown): Record<string, unknown> => {
  if (!x || typeof x !== "object") throw new Error("invalid");
  return x as Record<string, unknown>;
};

/** Every field checked: once imported, a damaged plan would break the screens at each opening. */
function cleanPlan(x: Record<string, unknown>): PlanPayload {
  const p = obj(x.p);
  const tr = obj(x.tr);
  return {
    t: "p",
    v: 1,
    tr: { id: str(tr.id), n: str(tr.n) },
    p: {
      sid: id(p.sid),
      n: str(p.n),
      ...(str(p.no) ? { no: str(p.no) } : {}),
      ...(p.r ? { r: 1 as const } : {}),
      ...(cleanTraining(p.w) ? { w: cleanTraining(p.w) } : {}),
      u: num(p.u),
      d: list(p.d).map(obj).map((d) => ({
        id: id(d.id),
        n: str(d.n),
        i: list(d.i).map(list).map((i) => [id(i[0]), times(i[1]), str(i[2]), num(i[3]), num(i[4]), str(i[5]), ...(/[wr]/.test(str(i[9])) && targets(i[7]).length ? [str(i[6]), targets(i[7]), i[8] ? 1 : 0, str(i[9]).slice(0, 99)] : i[8] ? [str(i[6]), targets(i[7]), 1] : targets(i[7]).length ? [str(i[6]), targets(i[7])] : str(i[6]) ? [str(i[6])] : [])] as PlanPayload["p"]["d"][number]["i"][number]),
        ...(Array.isArray(d.c) ? { c: d.c.map(list).map((c): [string, number, number] => [id(c[0]), times(c[1]), num(c[2])]) } : {}),
      })),
    },
    cx: (Array.isArray(x.cx) ? x.cx.map(list) : [])
      .filter((e) => typeof e[0] === "string" && e[0] && Object.hasOwn(MUSCLE_IDS, str(e[2])))
      .map((e) => [e[0], str(e[1]), e[2], Object.hasOwn(EQUIPS, str(e[3])) ? e[3] : "other", ...(Array.isArray(e[4]) ? [e[4], ...(Array.isArray(e[5]) ? [e[5]] : [])] : [])] as PlanPayload["cx"][number]),
  };
}

/** The optional lists of an exercise in a report, without the empty ones at the end: an older app ignores those it does not know. */
export function extras<T>(lists: T[][]): T[][] {
  let n = lists.length;
  while (n && !lists[n - 1].length) n--;
  return lists.slice(0, n);
}

function cleanReport(x: Record<string, unknown>): ReportPayload {
  const c = obj(x.c);
  const m = cleanDays(x.m);
  return {
    t: "r",
    v: 1,
    c: { id: id(c.id), n: str(c.n) },
    at: num(x.at),
    s: list(x.s).map(obj).map((s) => ({
      id: id(s.id),
      t: str(s.t),
      ...(str(s.ps) ? { ps: str(s.ps) } : {}),
      st: num(s.st),
      en: num(s.en),
      ...(num(s.ed) ? { ed: num(s.ed) } : {}),
      ...(str(s.no) ? { no: str(s.no) } : {}),
      e: list(s.e).map(list).map((e) => [id(e[0]), str(e[1]), str(e[2]), list(e[3]).map((n) => num(n)), ...extras<number | string>([...[e[4], e[5], e[6]].map((l) => (Array.isArray(l) ? l.map((n) => num(n)) : [])), Array.isArray(e[7]) ? e[7].map((t) => cleanEffort(t) ?? "") : [], Array.isArray(e[8]) && str(e[8][0]) ? [str(e[8][0]).slice(0, 400), ...(e[8][1] === "side" ? ["side"] : [])] : []])] as unknown as Logged),
    })),
    ...(m.length ? { m } : {}),
  };
}

export function decodePayload(input: string): Payload {
  const code = extractCode(input);
  if (!code) throw new Error("invalid");
  let data: unknown;
  try {
    data = JSON.parse(strFromU8(inflateSync(fromBase64Url(code))));
  } catch {
    throw new Error("invalid");
  }
  const x = obj(data);
  if (x.v === 1 && x.t === "p") return cleanPlan(x);
  if (x.v === 1 && x.t === "r") return cleanReport(x);
  throw new Error("invalid");
}
