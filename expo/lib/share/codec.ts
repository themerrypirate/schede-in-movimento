import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";

import type { Equip, MuscleId } from "../types";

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
    u: number;
    /** `i[][6]` is the id of the exercise's circuit, when it has one; `c` lists the day's circuits. */
    d: { id: string; n: string; i: [exId: string, sets: number, reps: string, weight: number, rest: number, note: string, circuit?: string][]; c?: [id: string, rounds: number, rest: number][] }[];
  };
  /** `cx[][4]` lists every tool of a custom exercise, when it names more than its main one. */
  /** `cx[][5]` lists its secondary muscles, which count half on the muscle map. */
  cx: [id: string, name: string, muscle: MuscleId, equip: Equip, tools?: string[], second?: MuscleId[]][];
}

/** Workouts a client sends back to the trainer. `s[].e[][3]` is weight, reps, weight, reps… of the done sets; `[4]`, on timed exercises, the minutes of each. */
export interface ReportPayload {
  t: "r";
  v: 1;
  c: { id: string; n: string };
  at: number;
  s: { id: string; t: string; ps?: string; st: number; en: number; no?: string; e: [exId: string, name: string, note: string, sets: number[], minutes?: number[]][] }[];
}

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

export function decodePayload(input: string): Payload {
  const code = extractCode(input);
  if (!code) throw new Error("invalid");
  let data: unknown;
  try {
    data = JSON.parse(strFromU8(inflateSync(fromBase64Url(code))));
  } catch {
    throw new Error("invalid");
  }
  const p = data as Partial<Payload> | null;
  if (!p || typeof p !== "object" || p.v !== 1) throw new Error("invalid");
  if (p.t === "p") {
    const x = p as Partial<PlanPayload>;
    if (!x.p || typeof x.p.sid !== "string" || !Array.isArray(x.p.d) || !x.tr) throw new Error("invalid");
    return { ...(x as PlanPayload), cx: Array.isArray(x.cx) ? x.cx : [] };
  }
  if (p.t === "r") {
    const x = p as Partial<ReportPayload>;
    if (!x.c || typeof x.c.id !== "string" || !Array.isArray(x.s)) throw new Error("invalid");
    return x as ReportPayload;
  }
  throw new Error("invalid");
}
