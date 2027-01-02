/** A TrueType font as a PDF needs it: widths, glyph numbers, kerning, and a copy holding only the letters used. */
export interface Font {
  /** The glyph of a character; 0 when the font has none. */
  glyph: (code: number) => number;
  /** Thousandths of the text size. */
  width: (glyph: number) => number;
  kern: (a: number, b: number) => number;
  subset: (glyphs: Set<number>) => Uint8Array;
  ascent: number;
  descent: number;
  cap: number;
  box: [number, number, number, number];
}

export function readFont(bytes: Uint8Array): Font {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tables: Record<string, { at: number; size: number } | undefined> = {};
  for (let i = 0; i < v.getUint16(4); i++) {
    const at = 12 + i * 16;
    tables[String.fromCharCode(...bytes.subarray(at, at + 4))] = { at: v.getUint32(at + 8), size: v.getUint32(at + 12) };
  }
  const table = (name: string) => {
    const t = tables[name];
    if (!t) throw new Error(`font: no ${name}`);
    return t;
  };
  const head = table("head").at;
  const k = 1000 / v.getUint16(head + 18);
  const long = v.getInt16(head + 50) === 1;
  const hhea = table("hhea").at;
  const metrics = v.getUint16(hhea + 34);
  const hmtx = table("hmtx").at;
  const loca = table("loca").at;
  const glyf = table("glyf").at;
  const count = v.getUint16(table("maxp").at + 4);
  const os2 = table("OS/2").at;
  const place = (g: number) => (long ? v.getUint32(loca + g * 4) : v.getUint16(loca + g * 2) * 2);

  return {
    glyph: readCmap(v, table("cmap").at),
    width: (g) => v.getUint16(hmtx + Math.min(g, metrics - 1) * 4) * k,
    kern: readKerning(v, tables.GPOS?.at, k),
    ascent: v.getInt16(hhea + 4) * k,
    descent: v.getInt16(hhea + 6) * k,
    cap: v.getInt16(os2 + 88) * k,
    box: [36, 38, 40, 42].map((o) => Math.round(v.getInt16(head + o) * k)) as Font["box"],
    subset(used) {
      // Accented letters are built from other glyphs, which must come along.
      const keep = new Set<number>([0]);
      const add = (g: number) => {
        if (keep.has(g) && g !== 0) return;
        keep.add(g);
        let at = glyf + place(g);
        if (place(g + 1) === place(g) || v.getInt16(at) >= 0) return;
        at += 10;
        for (let flags = 0x20; flags & 0x20; ) {
          flags = v.getUint16(at);
          add(v.getUint16(at + 2));
          at += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 0x40 ? 4 : flags & 0x80 ? 8 : 0);
        }
      };
      used.forEach(add);
      // Glyphs keep their numbers; the ones not used are left empty.
      const places = new Uint8Array((count + 1) * 4);
      const pv = new DataView(places.buffer);
      const parts: Uint8Array[] = [];
      let size = 0;
      for (let g = 0; g < count; g++) {
        pv.setUint32(g * 4, size);
        const len = place(g + 1) - place(g);
        if (!keep.has(g) || !len) continue;
        const part = new Uint8Array((len + 3) & ~3);
        part.set(bytes.subarray(glyf + place(g), glyf + place(g) + len));
        parts.push(part);
        size += part.length;
      }
      pv.setUint32(count * 4, size);
      const shapes = new Uint8Array(size);
      let n = 0;
      for (const p of parts) { shapes.set(p, n); n += p.length; }
      const copy = (name: string) => bytes.slice(table(name).at, table(name).at + table(name).size);
      const first = copy("head");
      new DataView(first.buffer).setInt16(50, 1);
      const out: [string, Uint8Array][] = ["cvt ", "fpgm"].filter((t) => tables[t]).map((t) => [t, copy(t)]);
      out.push(["glyf", shapes], ["head", first], ["hhea", copy("hhea")], ["hmtx", copy("hmtx")], ["loca", places], ["maxp", copy("maxp")]);
      if (tables.prep) out.push(["prep", copy("prep")]);
      return pack(out);
    },
  };
}

function pack(list: [string, Uint8Array][]): Uint8Array {
  const total = list.reduce((s, [, d]) => s + ((d.length + 3) & ~3), 12 + list.length * 16);
  const out = new Uint8Array(total);
  const v = new DataView(out.buffer);
  const log = Math.floor(Math.log2(list.length));
  v.setUint32(0, 0x00010000);
  v.setUint16(4, list.length);
  v.setUint16(6, 16 << log);
  v.setUint16(8, log);
  v.setUint16(10, list.length * 16 - (16 << log));
  let at = 12 + list.length * 16;
  list.forEach(([name, data], i) => {
    const e = 12 + i * 16;
    for (let c = 0; c < 4; c++) out[e + c] = name.charCodeAt(c);
    out.set(data, at);
    const end = at + ((data.length + 3) & ~3);
    let sum = 0;
    for (let p = at; p < end; p += 4) sum = (sum + v.getUint32(p)) >>> 0;
    v.setUint32(e + 4, sum);
    v.setUint32(e + 8, at);
    v.setUint32(e + 12, data.length);
    at = end;
  });
  return out;
}

function readCmap(v: DataView, cmap: number): Font["glyph"] {
  for (let i = 0; i < v.getUint16(cmap + 2); i++) {
    const t = cmap + v.getUint32(cmap + 4 + i * 8 + 4);
    if (v.getUint16(t) !== 4) continue;
    const segs = v.getUint16(t + 6) / 2;
    const ends = t + 14, starts = ends + segs * 2 + 2, deltas = starts + segs * 2, offsets = deltas + segs * 2;
    return (code) => {
      for (let s = 0; s < segs; s++) {
        if (code > v.getUint16(ends + s * 2)) continue;
        const from = v.getUint16(starts + s * 2);
        if (code < from) return 0;
        const delta = v.getUint16(deltas + s * 2), offset = v.getUint16(offsets + s * 2);
        if (!offset) return (code + delta) & 0xffff;
        const g = v.getUint16(offsets + s * 2 + offset + (code - from) * 2);
        return g ? (g + delta) & 0xffff : 0;
      }
      return 0;
    };
  }
  throw new Error("font: no cmap");
}

/** Where a glyph sits in a coverage table; -1 when it is not there. */
function covered(v: DataView, at: number, g: number): number {
  const n = v.getUint16(at + 2);
  const ranges = v.getUint16(at) === 2;
  for (let lo = 0, hi = n - 1; lo <= hi; ) {
    const m = (lo + hi) >> 1;
    const e = at + 4 + m * (ranges ? 6 : 2);
    const from = v.getUint16(e), to = ranges ? v.getUint16(e + 2) : from;
    if (g < from) hi = m - 1;
    else if (g > to) lo = m + 1;
    else return ranges ? v.getUint16(e + 4) + g - from : m;
  }
  return -1;
}
function classOf(v: DataView, at: number, g: number): number {
  if (v.getUint16(at) === 1) {
    const from = v.getUint16(at + 2);
    return g >= from && g < from + v.getUint16(at + 4) ? v.getUint16(at + 6 + (g - from) * 2) : 0;
  }
  const i = covered(v, at, g);
  if (i < 0) return 0;
  for (let n = 0; n < v.getUint16(at + 2); n++) {
    const e = at + 4 + n * 6;
    if (g >= v.getUint16(e) && g <= v.getUint16(e + 2)) return v.getUint16(e + 4);
  }
  return 0;
}

/** The pairs of the "kern" feature (GPOS): without them big titles look loose ("FORZA A", "PARTE ALTA"). */
function readKerning(v: DataView, gpos: number | undefined, k: number): Font["kern"] {
  if (gpos === undefined) return () => 0;
  const features = gpos + v.getUint16(gpos + 6), lookups = gpos + v.getUint16(gpos + 8);
  const wanted = new Set<number>();
  for (let i = 0; i < v.getUint16(features); i++) {
    if (v.getUint32(features + 2 + i * 6) !== 0x6b65726e) continue;
    const f = features + v.getUint16(features + 2 + i * 6 + 4);
    for (let n = 0; n < v.getUint16(f + 2); n++) wanted.add(v.getUint16(f + 4 + n * 2));
  }
  const subs: number[] = [];
  for (const n of wanted) {
    const l = lookups + v.getUint16(lookups + 2 + n * 2);
    for (let s = 0; s < v.getUint16(l + 4); s++) {
      let at = l + v.getUint16(l + 6 + s * 2);
      let type = v.getUint16(l);
      if (type === 9) { type = v.getUint16(at + 2); at += v.getUint32(at + 4); }
      // Only the plain kind: the first letter's advance, and nothing on the second.
      if (type === 2 && v.getUint16(at + 4) === 4 && v.getUint16(at + 6) === 0) subs.push(at);
    }
  }
  const seen = new Map<number, number>();
  const find = (a: number, b: number): number => {
    for (const at of subs) {
      const i = covered(v, at + v.getUint16(at + 2), a);
      if (i < 0) continue;
      if (v.getUint16(at) === 1) {
        const set = at + v.getUint16(at + 10 + i * 2);
        for (let n = 0; n < v.getUint16(set); n++) if (v.getUint16(set + 2 + n * 4) === b) return v.getInt16(set + 4 + n * 4) * k;
        continue;
      }
      const x = classOf(v, at + v.getUint16(at + 8), a), y = classOf(v, at + v.getUint16(at + 10), b);
      return v.getInt16(at + 16 + (x * v.getUint16(at + 14) + y) * 2) * k;
    }
    return 0;
  };
  return (a, b) => {
    const key = a * 65536 + b;
    let x = seen.get(key);
    if (x === undefined) seen.set(key, (x = find(a, b)));
    return x;
  };
}
