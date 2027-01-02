import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { strFromU8, unzlibSync } from "fflate";

import { setDecimalComma } from "../stats";
import type { Plan, PlanItem } from "../types";
import { type PlanDoc, type PdfFonts, planPdf, termsOf } from "./plan-doc";
import { Pdf } from "./writer";

setDecimalComma(true);
const font = (path: string) => new Uint8Array(readFileSync(`${import.meta.dir}/../../node_modules/@expo-google-fonts/${path}.ttf`));
const fonts: PdfFonts = {
  title: font("barlow-condensed/700Bold/BarlowCondensed_700Bold"), label: font("barlow-condensed/600SemiBold/BarlowCondensed_600SemiBold"),
  body: font("barlow/400Regular/Barlow_400Regular"), strong: font("barlow/600SemiBold/Barlow_600SemiBold"),
};
const item = (patch: Partial<PlanItem> = {}): PlanItem => ({ id: "i", exId: "bench", sets: 3, reps: "8", ...patch });
const plan = (...days: PlanItem[][]): Plan => ({ id: "p", shareId: "p", name: "Forza", updatedAt: 1, days: days.map((items, i) => ({ id: `${i}`, name: `Giorno ${i}`, items })) });
const muscles = Object.fromEntries(["chest", "back", "shoulders", "biceps", "triceps", "forearms", "abs", "glutes", "quads", "hamstrings", "calves"].map((m) => [m, m])) as PlanDoc["muscles"];
const make = (p: Plan, patch: Partial<PlanDoc> = {}) =>
  strFromU8(planPdf({ plan: p, client: "", trainer: "", lang: "it", at: 0, muscles, log: false, invite: "page", link: "https://a.b/#d=x", site: "https://a.b/", exercise: () => ({ name: "Panca", muscle: "chest", tools: "Bilanciere", bare: false }), ...patch }, fonts), true);
const pages = (pdf: string) => Number(/\/Type \/Pages \/Count (\d+)/.exec(pdf)![1]);
const links = (pdf: string) => [...pdf.matchAll(/\/URI \((.*?)\)/g)].map((m) => m[1]);

test("the file is sound: every object is where the table says", () => {
  const pdf = make(plan([item()], [item()]), { client: "Łucja (Ž)", trainer: "Олена 💪", log: true });
  const table = Number(/startxref\n(\d+)/.exec(pdf)![1]);
  expect(pdf.slice(table, table + 4)).toBe("xref");
  const places = pdf.slice(table).match(/\d{10} 00000 n/g)!;
  places.forEach((p, i) => expect(pdf.slice(Number(p.slice(0, 10))).startsWith(`${i + 1} 0 obj`)).toBe(true));
  // First page, both days on one sheet, the log, the invitation.
  expect(pages(pdf)).toBe(4);
  expect(pdf).not.toContain("NaN");
});

test("names keep their accents, Cyrillic is spelled out, emoji go", () => {
  const pdf = new Pdf(100, 100, fonts);
  expect(pdf.clean("  Łucja Però 💪", "title")).toBe("Łucja Però");
  expect(pdf.clean("Олена Щ", "title")).toBe("Olena Shch");
});

test("a long word is cut and a long text ends with an ellipsis, all within the width", () => {
  const pdf = new Pdf(100, 100, fonts);
  const style = { font: "body" as const, size: 10 };
  const lines = pdf.wrap(`${"a".repeat(80)} b c d e f g h i l m n o p q r s t u v z ${"parola ".repeat(20)}`, style, 60, 9);
  expect(lines.length).toBe(9);
  expect(lines.at(-1)!.endsWith("…")).toBe(true);
  for (const l of lines) expect(pdf.measure(l, style)).toBeLessThanOrEqual(60);
});

test("explains only what the plan uses", () => {
  const terms = (p: Plan) => termsOf(p, "it").map(([t]) => t);
  expect(terms(plan([item()]))).toEqual([]);
  const rich = plan([item({ reps: "6-8", side: true }), item({ each: [{ reps: "12", mark: "warm" }, { reps: "max", mark: "rp" }] })]);
  expect(terms({ ...rich, training: { effort: "rir", next: 90 } })).toEqual(["6-8", "max", "Per lato", "R", "RP", "Tra gli esercizi", "RIR"]);
});

test("the code holds the plan, or only the app's address when the plan is too long for it", () => {
  const long = `https://a.b/#d=${"x".repeat(2000)}`;
  expect(links(make(plan([item()])))).toContain("https://a.b/#d=x");
  const pdf = make(plan([item()]), { link: long });
  expect(links(pdf)).not.toContain(long);
  expect(links(pdf)).toContain("https://a.b/");
});

test("a day stays on one sheet when smaller pictures are enough, and the invitation can go on the first page", () => {
  const eight = plan(Array.from({ length: 8 }, () => item()), Array.from({ length: 5 }, () => item()));
  const pictures = new Map();
  expect(pages(make(eight, { pictures }))).toBe(4);
  const strip = make(eight, { pictures, invite: "cover" });
  expect(pages(strip)).toBe(3);
  expect(links(strip)).toContain("https://a.b/#d=x");
});

test("the credit goes with the pictures", () => {
  expect(links(make(plan([item()]), { pictures: new Map() }))).toContain("https://repdb.co");
  expect(links(make(plan([item()])))).not.toContain("https://repdb.co");
});

test("nothing is written outside the page, however much there is", () => {
  const many = Array.from({ length: 30 }, (_, i) => item({ note: "nota ".repeat(i * 20), each: i % 2 ? Array.from({ length: i === 29 ? 99 : 1 + i }, () => ({ reps: "12-15", weight: 102.5 })) : undefined, sets: i === 29 ? 99 : 1 + i }));
  const p = { ...plan(many, ...Array.from({ length: 24 }, () => [item()])), note: "riga\n".repeat(200) };
  for (const invite of ["page", "cover"] as const) within(make(p, { client: "nome ".repeat(20), trainer: "nome ".repeat(20), log: true, pictures: new Map(), invite }));
});
function within(pdf: string) {
  for (const m of pdf.matchAll(/\/Length (\d+) >>\nstream\n/g)) {
    const from = m.index + m[0].length;
    let text: string;
    try { text = strFromU8(unzlibSync(Uint8Array.from(pdf.slice(from, from + Number(m[1])), (c) => c.charCodeAt(0)))); } catch { continue; }
    for (const [, x, y] of text.matchAll(/ Tc (\S+) (\S+) Td/g)) {
      expect(Number(x)).toBeGreaterThan(20);
      expect(Number(x)).toBeLessThan(575);
      expect(Number(y)).toBeGreaterThan(20);
      expect(Number(y)).toBeLessThan(820);
    }
  }
}
