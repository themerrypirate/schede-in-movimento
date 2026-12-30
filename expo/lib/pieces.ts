import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";

import { fromBase64Url, toBase64Url } from "./share/codec";

/** The part of AsyncStorage used here; tests pass their own. */
export interface KeyValue {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  getAllKeys(): Promise<readonly string[]>;
  multiRemove(keys: string[]): Promise<void>;
}

// Android refuses to read back a value over about 2 MB; a character takes up to 3 bytes.
export const PIECE = 400_000;
const HEAD = /^pieces:([^:]+):(\d+)$/;

export function split(text: string, size = PIECE): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; ) {
    let end = Math.min(text.length, i + size);
    // An emoji is two characters: never cut it in half.
    const c = text.charCodeAt(end - 1);
    if (end < text.length && c >= 0xd800 && c <= 0xdbff) end--;
    out.push(text.slice(i, end));
    i = end;
  }
  return out;
}

/** Writes a text of any length. The new pieces are all in place before the key points to them, so a write cut short leaves the old text. */
export async function writePieces(kv: KeyValue, key: string, text: string, size = PIECE): Promise<void> {
  let mine = "";
  if (text.length <= size) await kv.setItem(key, text);
  else {
    const mark = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    mine = `${key}:part:${mark}:`;
    const parts = split(text, size);
    try {
      for (let i = 0; i < parts.length; i++) await kv.setItem(`${mine}${i}`, parts[i]);
      await kv.setItem(key, `pieces:${mark}:${parts.length}`);
    } catch (e) {
      await kv.multiRemove(parts.map((_, i) => `${mine}${i}`)).catch(() => {});
      throw e;
    }
  }
  // Pieces of earlier writes. Failing to clear them loses nothing: the next write tries again.
  try {
    const old = (await kv.getAllKeys()).filter((k) => k.startsWith(`${key}:part:`) && !(mine && k.startsWith(mine)));
    if (old.length) await kv.multiRemove(old);
  } catch {}
}

export async function readPieces(kv: KeyValue, key: string): Promise<string | null> {
  const text = await kv.getItem(key);
  const m = text ? HEAD.exec(text) : null;
  if (!m) return text;
  let out = "";
  for (let i = 0; i < Number(m[2]); i++) out += (await kv.getItem(`${key}:part:${m[1]}:${i}`)) ?? "";
  return out;
}

const PACKED = "z:";

/** A long text squeezed, for browsers, which give a site only a few MB; a short one stays as it is. */
export function pack(text: string, over = PIECE): string {
  return text.length <= over ? text : PACKED + toBase64Url(deflateSync(strToU8(text), { level: 3 }));
}
/** The text as it was; one that cannot be opened comes back untouched. */
export function unpack(text: string): string {
  if (!text.startsWith(PACKED)) return text;
  try {
    return strFromU8(inflateSync(fromBase64Url(text.slice(PACKED.length))));
  } catch {
    return text;
  }
}
