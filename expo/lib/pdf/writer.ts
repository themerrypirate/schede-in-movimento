import { strToU8, zlibSync } from "fflate";

import { type Font, readFont } from "./font";

// A small PDF writer: text, lines, boxes, drawings, JPEG pictures and links, all from the top left corner in points.
// Written here because the libraries that do it weigh more than the rest of the browser app's code put together.

export type Box = [x: number, y: number, w: number, h: number];
type Paint = string | { stops: readonly string[]; from: [number, number]; to: [number, number] };
export interface TextStyle<F extends string = string> { font: F; size: number; color?: string; align?: "left" | "center" | "right"; /** Space between the letters, in points. */ track?: number }

const n = (x: number) => String(Math.round(x * 100) / 100);
const rgb = (hex: string) => [1, 3, 5].map((i) => n(parseInt(hex.slice(i, i + 2), 16) / 255)).join(" ");
const hex4 = (x: number) => x.toString(16).padStart(4, "0");
/** Text outside the page: title, bookmarks. */
const utf16 = (t: string) => `<feff${Array.from({ length: t.length }, (_, i) => hex4(t.charCodeAt(i))).join("")}>`;
/** An address inside parentheses. */
const literal = (t: string) => `(${t.replace(/[\\()]/g, "\\$&")})`;

// Cyrillic names are common enough in Italian gyms, and the fonts have no such letters.
const CYRILLIC: Record<string, string> = { а: "a", б: "b", в: "v", г: "h", ґ: "g", д: "d", е: "e", ё: "e", є: "ie", ж: "zh", з: "z", и: "y", і: "i", ї: "i", й: "i", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "iu", я: "ia" };

export class Pdf<F extends string> {
  private fonts: Record<F, { font: Font; used: Map<number, string>; id: string }>;
  private pages: { ops: string[]; links: { box: Box; to: string | number }[] }[] = [];
  private images = new Map<string, { jpeg: Uint8Array; w: number; h: number; id: string }>();
  private shades: string[] = [];
  private alphas = new Map<number, string>();
  private marks: { title: string; page: number }[] = [];
  private at = 0;

  constructor(readonly width: number, readonly height: number, fonts: Record<F, Uint8Array>) {
    const all = (Object.keys(fonts) as F[]).map((name, i) => [name, { font: readFont(fonts[name]), used: new Map<number, string>(), id: `F${i}` }] as const);
    this.fonts = Object.fromEntries(all) as typeof this.fonts;
  }

  get pageCount() { return this.pages.length; }
  addPage(): number {
    this.pages.push({ ops: [], links: [] });
    this.at = this.pages.length - 1;
    return this.at;
  }
  /** Goes back to a page, to write what is known only at the end ("3 / 9"). */
  goTo(page: number) { this.at = page; }
  private op(t: string) { this.pages[this.at].ops.push(t); }
  private y(y: number) { return n(this.height - y); }

  /** What the font can write: other letters become their plain form, and what has none (emoji) is left out. */
  clean(text: string, font: F): string {
    const f = this.fonts[font].font;
    const has = (c: string) => f.glyph(c.codePointAt(0)!) > 0;
    let out = "";
    for (const c of text.normalize("NFC").replace(/[\s\u00a0\u202f]/g, " ")) {
      if (has(c)) { out += c; continue; }
      const low = c.toLowerCase();
      const plain = CYRILLIC[low] ?? c.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if ([...plain].every(has)) out += low !== c && plain ? plain[0].toUpperCase() + plain.slice(1) : plain;
    }
    return out.replace(/ {2,}/g, " ").trim();
  }
  measure(text: string, { font, size, track = 0 }: Pick<TextStyle<F>, "font" | "size" | "track">): number {
    const { font: f } = this.fonts[font];
    let w = 0, prev = -1;
    for (const c of this.clean(text, font)) {
      const g = f.glyph(c.codePointAt(0)!);
      w += f.width(g) + (prev < 0 ? 0 : f.kern(prev, g)) + (track * 1000) / size;
      prev = g;
    }
    return prev < 0 ? 0 : (w * size) / 1000 - track;
  }
  cap(font: F, size: number) { return (this.fonts[font].font.cap * size) / 1000; }

  /** Lines no wider than `width`; a word longer than a line is cut. With `max`, the last line ends with "…". */
  wrap(text: string, style: Pick<TextStyle<F>, "font" | "size" | "track">, width: number, max = Infinity): string[] {
    const lines: string[] = [];
    const fits = (t: string) => this.measure(t, style) <= width;
    for (const part of text.split(/\n/)) {
      let line = "";
      for (let word of this.clean(part, style.font).split(" ").filter(Boolean)) {
        if (fits(line ? `${line} ${word}` : word)) { line = line ? `${line} ${word}` : word; continue; }
        if (line) lines.push(line);
        while (!fits(word)) {
          let k = word.length - 1;
          while (k > 1 && !fits(word.slice(0, k))) k--;
          lines.push(word.slice(0, k));
          word = word.slice(k);
        }
        line = word;
      }
      if (line) lines.push(line);
    }
    if (lines.length <= max) return lines;
    let last = lines[max - 1];
    while (last && !fits(`${last}…`)) last = last.slice(0, -1);
    return [...lines.slice(0, max - 1), `${last.trimEnd()}…`];
  }

  /** `y` is the line the letters stand on. Gives back the width written. */
  text(text: string, x: number, y: number, style: TextStyle<F>): number {
    const { font: f, used, id } = this.fonts[style.font];
    const t = this.clean(text, style.font);
    if (!t) return 0;
    const width = this.measure(t, style);
    const left = style.align === "center" ? x - width / 2 : style.align === "right" ? x - width : x;
    let out = "<", prev = -1;
    for (const c of t) {
      const g = f.glyph(c.codePointAt(0)!);
      const move = prev < 0 ? 0 : f.kern(prev, g);
      if (move) out += `>${n(-move)}<`;
      out += hex4(g);
      used.set(g, c);
      prev = g;
    }
    this.op(`BT /${id} ${n(style.size)} Tf ${rgb(style.color ?? "#000000")} rg ${n(style.track ?? 0)} Tc ${n(left)} ${this.y(y)} Td [${out}>] TJ ET`);
    return width;
  }

  private outline([x, y, w, h]: Box, r = 0): string {
    const top = this.height - y, bottom = top - h;
    if (!r) return `${n(x)} ${n(bottom)} ${n(w)} ${n(h)} re`;
    const q = Math.min(r, w / 2, h / 2), c = q * 0.5523;
    return [
      `${n(x + q)} ${n(top)} m ${n(x + w - q)} ${n(top)} l`,
      `${n(x + w - q + c)} ${n(top)} ${n(x + w)} ${n(top - q + c)} ${n(x + w)} ${n(top - q)} c ${n(x + w)} ${n(bottom + q)} l`,
      `${n(x + w)} ${n(bottom + q - c)} ${n(x + w - q + c)} ${n(bottom)} ${n(x + w - q)} ${n(bottom)} c ${n(x + q)} ${n(bottom)} l`,
      `${n(x + q - c)} ${n(bottom)} ${n(x)} ${n(bottom + q - c)} ${n(x)} ${n(bottom + q)} c ${n(x)} ${n(top - q)} l`,
      `${n(x)} ${n(top - q + c)} ${n(x + q - c)} ${n(top)} ${n(x + q)} ${n(top)} c h`,
    ].join(" ");
  }
  private paint(shape: string, fill: Paint, alpha = 1) {
    this.op("q");
    if (alpha < 1) this.op(`/${this.alpha(alpha)} gs`);
    if (typeof fill === "string") this.op(`${rgb(fill)} rg ${shape} f`);
    else {
      const pairs = fill.stops.slice(1).map((c, i) => `<< /FunctionType 2 /Domain [0 1] /N 1 /C0 [${rgb(fill.stops[i])}] /C1 [${rgb(c)}] >>`);
      const bounds = pairs.slice(1).map((_, i) => n((i + 1) / pairs.length)).join(" ");
      this.shades.push(`<< /ShadingType 2 /ColorSpace /DeviceRGB /Extend [true true] /Coords [${n(fill.from[0])} ${this.y(fill.from[1])} ${n(fill.to[0])} ${this.y(fill.to[1])}] /Function << /FunctionType 3 /Domain [0 1] /Functions [${pairs.join(" ")}] /Bounds [${bounds}] /Encode [${pairs.map(() => "0 1").join(" ")}] >> >>`);
      this.op(`${shape} W n /S${this.shades.length - 1} sh`);
    }
    this.op("Q");
  }
  private alpha(a: number): string {
    const known = this.alphas.get(a);
    if (known) return known;
    const id = `G${this.alphas.size}`;
    this.alphas.set(a, id);
    return id;
  }

  rect(box: Box, fill: Paint, { radius = 0, alpha = 1 }: { radius?: number; alpha?: number } = {}) { this.paint(this.outline(box, radius), fill, alpha); }
  border(box: Box, color: string, { radius = 0, width = 0.75 }: { radius?: number; width?: number } = {}) {
    this.op(`q ${n(width)} w ${rgb(color)} RG ${this.outline(box, radius)} S Q`);
  }
  line(x1: number, y1: number, x2: number, y2: number, color: string, width = 0.5, dash?: [number, number]) {
    this.op(`q ${n(width)} w ${rgb(color)} RG ${dash ? `[${dash.join(" ")}] 0 d ` : ""}${n(x1)} ${this.y(y1)} m ${n(x2)} ${this.y(y2)} l S Q`);
  }
  poly(points: [number, number][], fill: Paint, alpha = 1) {
    this.paint(`${points.map(([x, y], i) => `${n(x)} ${this.y(y)} ${i ? "l" : "m"}`).join(" ")} h`, fill, alpha);
  }
  /** An SVG path made of M, L, C and Z, with its corner at `x`, `y` and `scale` points for each of its units. */
  path(d: string, x: number, y: number, scale: number, fill: Paint, alpha = 1) {
    const out: string[] = [];
    for (const [, kind, rest] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
      if (kind === "Z") { out.push("h"); continue; }
      const v = (rest.match(/-?\d+(?:\.\d+)?/g) ?? []).map((t, i) => (i % 2 ? this.y(y + Number(t) * scale) : n(x + Number(t) * scale)));
      const step = kind === "C" ? 6 : 2;
      for (let i = 0; i < v.length; i += step) out.push(`${v.slice(i, i + step).join(" ")} ${kind === "C" ? "c" : kind === "L" || i ? "l" : "m"}`);
    }
    this.paint(out.join(" "), fill, alpha);
  }
  /** Everything drawn inside stays within the box. */
  clip(box: Box, radius: number, draw: () => void) {
    this.op(`q ${this.outline(box, radius)} W n`);
    draw();
    this.op("Q");
  }
  /** A JPEG picture; the same `key` is stored once however often it is drawn. */
  image(key: string, jpeg: Uint8Array, [x, y, w, h]: Box) {
    let im = this.images.get(key);
    if (!im) {
      im = { jpeg, ...jpegSize(jpeg), id: `I${this.images.size}` };
      this.images.set(key, im);
    }
    this.op(`q ${n(w)} 0 0 ${n(h)} ${n(x)} ${this.y(y + h)} cm /${im.id} Do Q`);
  }
  /** An address, or a page of this document by its number from 0. */
  link(box: Box, to: string | number) { this.pages[this.at].links.push({ box, to }); }
  bookmark(title: string) { this.marks.push({ title, page: this.at }); }

  finish(info: { title: string; author: string; lang: string; at: number }): Uint8Array {
    const parts: Uint8Array[] = [];
    const places: number[] = [];
    let size = 0;
    const push = (b: Uint8Array) => { parts.push(b); size += b.length; };
    const put = (t: string) => push(strToU8(t, true));
    // Numbers are given out first, so objects can name one another in any order.
    let last = 0;
    const next = () => ++last;
    const object = (id: number, body: string, stream?: Uint8Array) => {
      places[id] = size;
      put(`${id} 0 obj\n${stream ? body.replace(/>>$/, `/Length ${stream.length} >>`) : body}\n`);
      if (stream) { put("stream\n"); push(stream); put("\nendstream\n"); }
      put("endobj\n");
    };
    const packed = (b: Uint8Array) => zlibSync(b, { level: 9 });

    put("%PDF-1.7\n%\u00e2\u00e3\u00cf\u00d3\n");
    const root = next(), tree = next(), about = next(), shared = next();
    const pageIds = this.pages.map(next);
    const named: Record<"Font" | "XObject" | "Shading" | "ExtGState", string[]> = { Font: [], XObject: [], Shading: [], ExtGState: [] };

    for (const { font, used, id } of Object.values<{ font: Font; used: Map<number, string>; id: string }>(this.fonts)) {
      if (!used.size) continue;
      const [top, down, desc, file, map] = [next(), next(), next(), next(), next()];
      const name = `FORGE${String.fromCharCode(65 + Number(id.slice(1)))}+Barlow${id}`;
      const glyphs = [...used.keys()].sort((a, b) => a - b);
      const data = font.subset(new Set(glyphs));
      object(top, `<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${down} 0 R] /ToUnicode ${map} 0 R >>`);
      object(down, `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${desc} 0 R /CIDToGIDMap /Identity /W [${glyphs.map((g) => `${g} [${n(font.width(g))}]`).join(" ")}] >>`);
      object(desc, `<< /Type /FontDescriptor /FontName /${name} /Flags 32 /FontBBox [${font.box.join(" ")}] /ItalicAngle 0 /Ascent ${n(font.ascent)} /Descent ${n(font.descent)} /CapHeight ${n(font.cap)} /StemV 90 /FontFile2 ${file} 0 R >>`);
      object(file, `<< /Filter /FlateDecode /Length1 ${data.length} >>`, packed(data));
      // What lets a reader search and copy the text.
      const rows = glyphs.map((g) => `<${hex4(g)}> <${Array.from(used.get(g)!, (c) => hex4(c.charCodeAt(0))).join("")}>`);
      const blocks: string[] = [];
      for (let i = 0; i < rows.length; i += 100) blocks.push(`${Math.min(100, rows.length - i)} beginbfchar\n${rows.slice(i, i + 100).join("\n")}\nendbfchar`);
      object(map, "<< /Filter /FlateDecode >>", packed(strToU8(`/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /F def /CMapType 2 def\n1 begincodespacerange <0000> <ffff> endcodespacerange\n${blocks.join("\n")}\nendcmap end end`)));
      named.Font.push(`/${id} ${top} 0 R`);
    }
    for (const im of this.images.values()) {
      const id = next();
      object(id, `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode >>`, im.jpeg);
      named.XObject.push(`/${im.id} ${id} 0 R`);
    }
    this.shades.forEach((s, i) => { const id = next(); object(id, s); named.Shading.push(`/S${i} ${id} 0 R`); });
    this.alphas.forEach((name, a) => named.ExtGState.push(`/${name} << /ca ${n(a)} >>`));
    object(shared, `<< ${Object.entries(named).map(([k, list]) => `/${k} << ${list.join(" ")} >>`).join(" ")} >>`);

    this.pages.forEach((p, i) => {
      const content = next();
      object(content, "<< /Filter /FlateDecode >>", packed(strToU8(p.ops.join("\n"), true)));
      const links = p.links.map(({ box: [x, y, w, h], to }) => `<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [${n(x)} ${this.y(y + h)} ${n(x + w)} ${this.y(y)}] ${typeof to === "number" ? `/Dest [${pageIds[to]} 0 R /Fit]` : `/A << /S /URI /URI ${literal(to)} >>`} >>`);
      object(pageIds[i], `<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${n(this.width)} ${n(this.height)}] /Resources ${shared} 0 R /Contents ${content} 0 R${links.length ? ` /Annots [${links.join(" ")}]` : ""} >>`);
    });
    object(tree, `<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map((i) => `${i} 0 R`).join(" ")}] >>`);

    let outlines = "";
    if (this.marks.length) {
      const top = next();
      const ids = this.marks.map(next);
      this.marks.forEach((m, i) => object(ids[i], `<< /Title ${utf16(m.title)} /Parent ${top} 0 R /Dest [${pageIds[m.page]} 0 R /Fit]${i ? ` /Prev ${ids[i - 1]} 0 R` : ""}${i < ids.length - 1 ? ` /Next ${ids[i + 1]} 0 R` : ""} >>`));
      object(top, `<< /Type /Outlines /Count ${ids.length} /First ${ids[0]} 0 R /Last ${ids[ids.length - 1]} 0 R >>`);
      outlines = ` /Outlines ${top} 0 R`;
    }
    const d = new Date(info.at);
    const stamp = `D:${d.getFullYear()}${[d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()].map((x) => String(x).padStart(2, "0")).join("")}`;
    object(root, `<< /Type /Catalog /Pages ${tree} 0 R /Lang (${info.lang}) /ViewerPreferences << /DisplayDocTitle true >>${outlines} >>`);
    object(about, `<< /Title ${utf16(info.title)}${info.author ? ` /Author ${utf16(info.author)}` : ""} /Creator (Forge) /CreationDate (${stamp}) >>`);

    const table = size;
    put(`xref\n0 ${last + 1}\n0000000000 65535 f \n${Array.from({ length: last }, (_, i) => `${String(places[i + 1]).padStart(10, "0")} 00000 n \n`).join("")}`);
    put(`trailer\n<< /Size ${last + 1} /Root ${root} 0 R /Info ${about} 0 R >>\nstartxref\n${table}\n%%EOF\n`);
    const out = new Uint8Array(size);
    let to = 0;
    for (const p of parts) { out.set(p, to); to += p.length; }
    return out;
  }
}

function jpegSize(b: Uint8Array): { w: number; h: number } {
  for (let i = 2; i < b.length; ) {
    const kind = b[i + 1];
    if (kind >= 0xc0 && kind <= 0xcf && kind !== 0xc4 && kind !== 0xc8 && kind !== 0xcc) return { h: b[i + 5] * 256 + b[i + 6], w: b[i + 7] * 256 + b[i + 8] };
    i += 2 + b[i + 2] * 256 + b[i + 3];
  }
  throw new Error("not a JPEG");
}
