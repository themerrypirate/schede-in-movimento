import { toQR } from "toqr";

import { BACK, BODY, FIGURE_BOX, FRONT, HEAD } from "@/components/app/figure";

import { blocksOf } from "../circuits";
import { EFFORTS } from "../effort";
import { clock, fmtTime, isMax, isTimed, repsText } from "../reps";
import { DEFAULT_PAUSE } from "../rest";
import { kindsIn, targetsOf } from "../set-targets";
import { fmtNum, some, warmSign } from "../stats";
import { flame, onFlame } from "../flame";
import type { Circuit, MuscleId, Plan, PlanDay, PlanItem, SetTarget } from "../types";
import { Pdf } from "./writer";

// The plan as a printed manual, A4: cover, overview with only the explanations it needs, a page or more for each day,
// pages to write the weights on, and an invitation to open the same plan in Forge. Dark ink on white past the cover:
// it must read well from a black and white printer too, so nothing is said by colour alone.

export interface PlanDoc {
  plan: Plan;
  /** Who it is for and who wrote it; empty ones are left out. */
  client: string;
  trainer: string;
  lang: "it" | "en";
  /** The date on the cover, epoch ms. */
  at: number;
  exercise: (id: string) => { name: string; muscle?: MuscleId; second?: MuscleId[]; tools: string; /** Done without a weight: no line to write one on. */ bare: boolean };
  /** Their names in the language of the document. */
  muscles: Record<MuscleId, string>;
  /** One or two JPEG poses per exercise; the ones missing get the muscle figure. Undefined: no pictures at all. */
  pictures?: Map<string, Uint8Array[]>;
  /** Adds the pages to write the weights on. */
  log: boolean;
  /** The plan's own link, and the app's address. */
  link: string;
  site: string;
}
export type PdfFonts = Record<"title" | "label" | "body" | "strong", Uint8Array>;
type F = keyof PdfFonts;
type Say = (it: string, en: string) => string;

const W = 595.28, H = 841.89, M = 42, INNER = W - M * 2, FOOT = H - 54;
const ink = "#17181b", soft = "#555a61", rule = "#d4d6da", tint = "#f4f4f5", ember = "#ad4500", night = "#14161b";
const fire = (from: [number, number], to: [number, number]) => ({ stops: flame, from, to });
/** Past this many characters the code has dots too small for a printed page. */
const MAX_QR = 1100;
const FLAME = "M645 106C672 126 694 146 712 168C744 210 759 252 758 298C757 362 712 420 660 478C716 452 764 440 790 406C816 374 814 330 805 287C852 330 880 386 879 446C878 506 850 556 808 597C826 558 816 526 770 523C690 520 610 562 555 619C556 556 590 494 618 432C520 432 402 498 383 601C362 566 353 534 354 500C358 414 436 352 524 304C592 266 648 238 660 176C665 150 658 126 645 106Z";

const roundsOf = (c: Circuit) => Math.max(1, c.rounds);
const countOf = (i: PlanItem, c?: Circuit) => (c ? roundsOf(c) : Math.max(1, i.sets));
/** One target per set when they differ; the rounds of a circuit are all plain, as in a workout. */
const eachOf = (i: PlanItem, c?: Circuit) => (c ? targetsOf(i, countOf(i, c))?.map(({ mark: _, ...t }) => t) : targetsOf(i, countOf(i))) as SetTarget[] | undefined;
/** Sets that count: a warm-up does not. */
const workSets = (i: PlanItem, c?: Circuit) => countOf(i, c) - (eachOf(i, c) ?? []).filter((t) => t.mark === "warm").length;
const sentence = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** What the plan uses and a reader may not know, each with its few words. */
export function termsOf(plan: Plan, lang: "it" | "en", blanks = false): [term: string, meaning: string][] {
  const L: Say = (it, en) => (lang === "it" ? it : en);
  const items = plan.days.flatMap((d) => d.items);
  const targets = plan.days.flatMap((d) => blocksOf(d).flatMap((b) => b.items.flatMap((i): SetTarget[] => eachOf(i, b.circuit) ?? [i])));
  const kinds = new Set(plan.days.flatMap(kindsIn));
  const range = targets.map((t) => /^(\d+)\s*[-–]\s*(\d+)$/.exec(t.reps.trim())).find(Boolean);
  const { effort, rp, next } = plan.training ?? {};
  const out: [string, string][] = [];
  if (range) out.push([`${range[1]}-${range[2]}`, L(`Da ${range[1]} a ${range[2]} ripetizioni: scegli un carico che ti fa restare lì in mezzo.`, `${range[1]} to ${range[2]} reps: pick a weight that keeps you in between.`)]);
  if (targets.some((t) => isMax(t.reps))) out.push(["max", L("Più che puoi, finché il movimento resta pulito.", "As many as you can while the movement stays clean.")]);
  if (items.some((i) => i.side)) out.push([L("Per lato", "Per side"), L("Il numero vale per ogni braccio o gamba.", "The number is for each arm or leg.")]);
  if (plan.days.some((d) => d.circuits?.length)) out.push([L("Circuito", "Circuit"), L("Gli esercizi uno dopo l'altro, senza pausa. Finito l'ultimo, hai fatto un giro.", "The exercises back to back, with no pause. After the last one, you have done a round.")]);
  if (kinds.has("warm")) out.push([warmSign(), L("Riscaldamento: una serie leggera per prepararti. Non conta tra le serie.", "Warm-up: a light set to get ready. It doesn't count as a set.")]);
  if (kinds.has("rp")) out.push(["RP", L(`Rest-pause o cluster: prima di questa serie riposi solo ${rp ?? DEFAULT_PAUSE} secondi.`, `Rest-pause or cluster: before this set you rest only ${rp ?? DEFAULT_PAUSE} seconds.`)]);
  if (next) out.push([L("Tra gli esercizi", "Between exercises"), L(`Quando cambi esercizio riposi ${fmtTime(next / 60)}.`, `When you change exercise, rest ${fmtTime(next / 60)}.`)]);
  if (effort === "rpe") out.push(["RPE", L(`Quanto è stata dura la serie, da ${EFFORTS.rpe[0]} a 10. Con 10 non ne facevi un'altra, con 8 ne avevi ancora due. Segnalo accanto alla serie.`, `How hard the set was, from ${EFFORTS.rpe[0]} to 10. At 10 you had nothing left, at 8 you had two more reps. Write it next to the set.`)]);
  if (effort === "rir") out.push(["RIR", L("Le ripetizioni che ti restavano a fine serie. 0: non ne facevi un'altra. Segnalo accanto alla serie.", "The reps you had left at the end of the set. 0: you couldn't do one more. Write it next to the set.")]);
  if (blanks) out.push([L("Riga vuota", "Empty line"), L("Scrivi lì il carico che usi.", "Write the weight you use there.")]);
  return out;
}

export function planPdf(doc: PlanDoc, fonts: PdfFonts): Uint8Array {
  const { plan, lang, exercise, pictures } = doc;
  const L: Say = (it, en) => (lang === "it" ? it : en);
  const pdf = new Pdf<F>(W, H, fonts);
  const days = plan.days.filter((d) => d.items.length);
  const name = pdf.clean(plan.name, "title") || L("Scheda di allenamento", "Workout plan");
  const client = pdf.clean(doc.client, "title"), trainer = pdf.clean(doc.trainer, "title");
  const date = new Date(doc.at).toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  const needsLine = (i: PlanItem, t: SetTarget = i) => !t.weight && !exercise(i.exId).bare;
  const blanks = days.some((d) => blocksOf(d).some((b) => b.items.some((i) => (eachOf(i, b.circuit) ?? [i]).some((t) => needsLine(i, t)))));

  const label = (t: string, x: number, y: number, color: string = soft, size = 8) => pdf.text(t.toUpperCase(), x, y, { font: "label", size, color, track: size * 0.12 });
  const para = (t: string, x: number, y: number, width: number, { size = 10, color = ink as string, lead = 1.4, max = Infinity, font = "body" as F } = {}) => {
    const lines = pdf.wrap(t, { font, size }, width, max);
    lines.forEach((l, i) => pdf.text(l, x, y + i * size * lead, { font, size, color }));
    return lines.length * size * lead;
  };
  const brand = (x: number, y: number, size: number, color: string) => {
    const k = (size * 1.05) / 565;
    pdf.path(FLAME, x - 353 * k, y - size * 0.9 - 90 * k, k, fire([x, y - size], [x, y]));
    pdf.text("FORGE", x + size * 1.12, y, { font: "title", size, color, track: size * 0.04 });
  };

  const loadOf = (list: PlanDay[], helpers = true) => {
    const load = new Map<MuscleId, number>();
    const add = (m: MuscleId, n: number) => load.set(m, (load.get(m) ?? 0) + n);
    for (const d of list) for (const b of blocksOf(d)) for (const i of b.items) {
      const e = exercise(i.exId);
      if (!e.muscle) continue;
      add(e.muscle, workSets(i, b.circuit));
      if (helpers) e.second?.forEach((m) => add(m, workSets(i, b.circuit) / 2));
    }
    return load;
  };
  /** The muscle map of the app, front or back. */
  const figure = (side: "front" | "back", x: number, y: number, height: number, load: Map<MuscleId, number>, dark = false) => {
    const k = height / FIGURE_BOX.height;
    const top = Math.max(1, ...load.values());
    for (const d of [BODY, HEAD]) pdf.path(d, x, y, k, dark ? "#3a3f49" : "#dfe1e5");
    for (const [m, shapes] of Object.entries(side === "front" ? FRONT : BACK) as [MuscleId, string[]][]) {
      const t = (load.get(m) ?? 0) / top;
      for (const d of shapes) {
        pdf.path(d, x, y, k, dark ? "#555b67" : "#c3c6cc");
        if (t) pdf.path(d, x, y, k, fire([x, y], [x, y + height]), Math.round((0.35 + 0.65 * t) * 20) / 20);
      }
    }
  };
  const figures = (x: number, y: number, height: number, load: Map<MuscleId, number>, dark = false) => {
    const w = (height * FIGURE_BOX.width) / FIGURE_BOX.height;
    figure("front", x, y, height, load, dark);
    figure("back", x + w * 1.06, y, height, load, dark);
    return w * 2.06;
  };
  const musclesOf = (d: PlanDay, max: number) =>
    [...loadOf([d], false)].sort((a, b) => b[1] - a[1]).slice(0, max).map(([m]) => doc.muscles[m]).map((t, i) => (i ? t.toLowerCase() : t)).join(", ");
  const dayTitle = (d: PlanDay) => {
    const t = pdf.clean(d.name, "title");
    if (plan.routine) return name;
    return t.length > 2 ? t : L(`Allenamento ${t}`, `Workout ${t}`).trim();
  };
  const facts = (d: PlanDay) => {
    const sets = blocksOf(d).reduce((s, b) => s + b.items.reduce((n, i) => n + workSets(i, b.circuit), 0), 0);
    return `${some(d.items.length, L("esercizio", "exercise"), L("esercizi", "exercises"))} · ${some(sets, L("serie", "set"), L("serie", "sets"))}`;
  };

  /** A page with its running head; the foot is written at the end, when the pages are counted. */
  const sheet = () => {
    pdf.addPage();
    brandHead();
    return 50;
  };

  // Cover
  {
    pdf.addPage();
    pdf.bookmark(L("Copertina", "Cover"));
    const edge = 590;
    pdf.rect([0, 0, W, edge], night);
    // The slanted bar is the arm of the F in the icon.
    pdf.poly([[0, edge - 5], [W * 0.62, edge - 5], [W * 0.62 - 3, edge + 7], [0, edge + 7]], fire([0, 0], [W * 0.62, 0]));
    brand(M, 66, 20, "#ffffff");
    label(plan.routine ? "Routine" : L("Scheda di allenamento", "Workout plan"), M, 128, flame[0], 11);
    let size = 62;
    let lines = pdf.wrap(name.toUpperCase(), { font: "title", size }, INNER);
    while (size > 26 && (lines.length > 3 || (lines.length > 2 && size > 46) || name.toUpperCase().split(" ").some((w) => pdf.measure(w, { font: "title", size }) > INNER))) {
      size -= 2;
      lines = pdf.wrap(name.toUpperCase(), { font: "title", size }, INNER);
    }
    lines = lines.slice(0, 5);
    lines.forEach((l, i) => pdf.text(l, M - 2, 128 + size * 0.98 + i * size * 0.98, { font: "title", size, color: "#ffffff" }));
    const after = 128 + lines.length * size * 0.98 + 26;
    const load = loadOf(days);
    const tall = Math.min(300, edge - 40 - after);
    const wide = (tall * FIGURE_BOX.width * 2.06) / FIGURE_BOX.height;
    figures(W - M - wide + 12, edge - 34 - tall, tall, load, true);
    const rows = [
      plan.routine ? "" : some(days.length, L("giorno", "day"), L("giorni", "days")),
      some(new Set(days.flatMap((d) => d.items.map((i) => i.exId))).size, L("esercizio", "exercise"), L("esercizi", "exercises")),
    ].filter(Boolean);
    rows.forEach((r, i) => {
      const y = edge - 118 + (i - rows.length + 2) * 44;
      const [num, ...word] = r.split(" ");
      const w = pdf.text(num, M, y, { font: "title", size: 40, color: "#ffffff" });
      pdf.text(word.join(" "), M + w + 8, y, { font: "label", size: 18, color: "#c9ccd2" });
    });
    const cells = [[L("Per", "For"), client], [L("Preparata da", "Prepared by"), trainer], [L("Data", "Date"), date]].filter(([, v]) => v);
    const cell = INNER / cells.length;
    cells.forEach(([k, v], i) => {
      const x = M + i * cell;
      if (i) pdf.line(x - 12, edge + 50, x - 12, edge + 110, rule);
      label(k, x, edge + 60, ember, 9);
      pdf.wrap(v, { font: "title", size: 20 }, cell - 24, 3).forEach((l, n) => pdf.text(l, x, edge + 84 + n * 22, { font: "title", size: 20, color: ink }));
    });
  }

  // Overview: its page numbers are written at the end, when they are known. What does not fit goes on a second page;
  // one workout with nothing to explain needs none.
  const terms = termsOf({ ...plan, days }, lang, blanks);
  const sizes = terms.map(([, m]) => Math.max(1, pdf.wrap(m, { font: "body", size: 10 }, INNER - 110).length) * 14 + 9);
  const need = terms.length ? 44 + sizes.reduce((a, b) => a + b, 0) : 0;
  const entries = days.length + (doc.log ? 1 : 0) + 1;
  const noteRoom = Math.max(3, Math.floor((FOOT - 118 - 48 - entries * 25) / 15));
  const noteLines = plan.note ? pdf.wrap(plan.note, { font: "body", size: 10.5 }, INNER - 32, noteRoom + Math.floor((FOOT - 68 - 48 - need) / 15)) : [];
  const contentsAt = 118 + (noteLines.length ? Math.min(noteLines.length, noteRoom) * 15 + 48 : 0);
  const further = noteLines.length > noteRoom || contentsAt + entries * 25 + need > FOOT;
  const overview = days.length > 1 || noteLines.length || terms.length ? pdf.addPage() : -1;
  if (further && overview > 0) pdf.addPage();

  // Days
  const starts: number[] = [];
  days.forEach((day, at) => {
    let y = sheet();
    const load = loadOf([day]);
    starts.push(pdf.pageCount - 1);
    const title = dayTitle(day);
    pdf.bookmark(plan.routine ? title : `${L("Giorno", "Day")} ${at + 1} · ${title}`);
    const wide = figures(W - M - 92, y + 16, 92, load) + 16;
    label(plan.routine ? "Routine" : L(`Giorno ${at + 1} di ${days.length}`, `Day ${at + 1} of ${days.length}`), M, y + 30, ember, 10);
    const heads = pdf.wrap(title, { font: "title", size: 32 }, INNER - wide, 2);
    heads.forEach((l, i) => pdf.text(l, M - 1, y + 60 + i * 32, { font: "title", size: 32, color: ink }));
    const sub = y + 60 + (heads.length - 1) * 32 + 18;
    pdf.text(facts(day), M, sub, { font: "strong", size: 10, color: ink });
    const muscles = musclesOf(day, 4);
    if (muscles) para(muscles, M, sub + 14, INNER - wide, { size: 9.5, color: soft, max: 1 });
    y = Math.max(y + 122, sub + 30);

    const newPage = () => {
      y = sheet();
      pdf.text(L(`${title} (segue)`, `${title} (continued)`), M, y + 24, { font: "title", size: 15, color: ink });
      y += 36;
    };
    let count = 0;
    for (const block of blocksOf(day)) {
      const { circuit } = block;
      const top = circuit ? 34 : 0;
      block.items.forEach((item, n) => {
        const height = exerciseBox(item, circuit, count + 1).height;
        // The heading of a circuit never stays alone at the foot of a page.
        const lead = n ? 0 : top;
        if (y + lead + height > FOOT) newPage();
        if (circuit && !n) {
          pdf.rect([M, y + 4, INNER, 26], tint, { radius: 4 });
          pdf.rect([M, y + 4, 4, 26], flame[2]);
          const w = pdf.text(L("Circuito", "Circuit").toUpperCase(), M + 14, y + 22, { font: "title", size: 15, color: ink, track: 0.6 });
          pdf.text([some(roundsOf(circuit), L("giro", "round"), L("giri", "rounds")), circuit.rest ? L(`${fmtTime(circuit.rest / 60)} di riposo tra un giro e l'altro`, `${fmtTime(circuit.rest / 60)} of rest between rounds`) : L("senza riposo tra i giri", "no rest between rounds")].join(" · "), M + 24 + w, y + 21.5, { font: "strong", size: 10, color: ink });
          y += top;
        }
        count += 1;
        if (circuit) pdf.rect([M, n ? y : y - 6, 4, n ? height : height + 6], flame[2]);
        exerciseBox(item, circuit, count).draw(y);
        y += height;
        const last = n === block.items.length - 1;
        if (!last || count < day.items.length) pdf.line(M + (circuit && !last ? 14 : 0), y, W - M, y, rule);
      });
      if (circuit) y += 4;
    }
    // What is left of the page is for the pen.
    const free = FOOT - y;
    if (free > 92) {
      label(L("Appunti", "Notes"), M, y + 30, soft, 8);
      for (let i = 1; i <= Math.min(5, Math.floor((free - 34) / 22)); i++) pdf.line(M, y + 32 + i * 22, W - M, y + 32 + i * 22, "#a9adb4", 0.5, [1, 2.5]);
    }
  });

  /** One exercise: pictures on the left, then its name, its numbers and its note. Measured first, drawn later. */
  function exerciseBox(item: PlanItem, circuit: Circuit | undefined, number: number): { height: number; draw: (y: number) => void } {
    const e = exercise(item.exId);
    const shots = pictures?.get(item.exId) ?? [];
    const left = M + (circuit ? 14 : 0);
    const pic = 82, gap = 4;
    const x = pictures ? left + pic * 2 + gap + 16 : left;
    const width = W - M - x;
    const each = eachOf(item, circuit);
    const num = `${number}`;
    const indent = pdf.measure(num, { font: "title", size: 19 }) + 8;
    const heads = pdf.wrap(e.name, { font: "title", size: 19 }, width - indent, 3);
    const info = [e.muscle ? doc.muscles[e.muscle] : "", e.tools].filter(Boolean).join(" · ");
    const timed = isTimed(item.reps);
    const per = item.side ? L("per lato", "per side") : "";
    const kilos = (t: SetTarget) => (t.weight ? `${fmtNum(t.weight)} kg` : "");
    const rest = !circuit && item.rest ? clock(item.rest / 60) : undefined;
    // Up to seven on a line (a slip on the number of sets can make dozens), and lines of about the same length.
    const gridRows = each ? Math.ceil(each.length / (each.length > 42 ? 12 : 7)) : 1;
    const cols = each ? Math.ceil(each.length / gridRows) : 0;
    const col = each ? Math.min(62, width / cols) : 0;
    const tall = each?.some((t) => t.weight || needsLine(item, t)) ? 47 : 34;
    const grid = each ? gridRows * (tall + 4) : 0;

    const head = 20 + (heads.length - 1) * 19 + (info ? 13 : 0);
    const figuresAt = head + 12;
    const numbers = each ? 15 + grid : 38;
    const pad = 11;
    // The longest note is what a page can hold: an exercise is never split.
    const note = item.note ? pdf.wrap(item.note, { font: "body", size: 9.5 }, width - 12, Math.max(1, Math.floor((FOOT - 86 - 34 - pad * 2 - figuresAt - numbers - 5) / 13))) : [];
    const body = figuresAt + numbers + (note.length ? 5 + note.length * 13 : 0);
    return {
      height: Math.max(pictures ? pic : 0, body) + pad * 2,
      draw(top) {
        const y = top + pad;
        if (pictures) {
          [0, 1].forEach((n) => {
            const box: [number, number, number, number] = [left + n * (pic + gap), y, pic, pic];
            const shot = shots[n];
            pdf.clip(box, 5, () => {
              if (shot) return pdf.image(`${item.exId}-${n}`, shot, box);
              // No picture: the muscles it trains, front and back, or one of the two beside a single pose.
              pdf.rect(box, tint);
              const load = new Map<MuscleId, number>([...(e.second ?? []).map((m) => [m, 1] as const), ...(e.muscle ? [[e.muscle, 2] as const] : [])]);
              const h = pic * 0.86, w = (h * FIGURE_BOX.width) / FIGURE_BOX.height;
              const back = shots.length ? Boolean(e.muscle && !FRONT[e.muscle]) : n === 1;
              figure(back ? "back" : "front", box[0] + (pic - w) / 2, y + (pic - h) / 2, h, load);
            });
            pdf.border(box, rule, { radius: 5 });
          });
        }
        pdf.text(num, x, y + 16, { font: "title", size: 19, color: ember });
        heads.forEach((l, i) => pdf.text(l, x + indent, y + 16 + i * 19, { font: "title", size: 19, color: ink }));
        const under = y + 16 + (heads.length - 1) * 19;
        if (info) pdf.text(info, x + indent, under + 13, { font: "body", size: 9, color: soft });
        let t = y + figuresAt;
        if (each) {
          const warm = each.length - workSets(item, circuit);
          const line = [circuit ? "" : some(each.length - warm, L("serie", "set"), L("serie", "sets")), warm ? L(`${warm} di riscaldamento`, `${warm} warm-up`) : "", per, rest ? L(`pausa ${rest.join(" ")}`, `rest ${rest.join(" ")}`) : ""].filter(Boolean).join(" · ");
          pdf.text(sentence(line || L("Giro per giro", "Round by round")), x, t + 6, { font: "strong", size: 9.5, color: ink });
          t += 15;
          each.forEach((s, i) => {
            const cx = x + (i % cols) * col, cy = t + Math.floor(i / cols) * (tall + 4), w = col - 4;
            const mark = s.mark === "warm" ? warmSign() : s.mark === "rp" ? "RP" : String(each.slice(0, i + 1).filter((z) => z.mark !== "warm").length);
            pdf.rect([cx, cy, w, tall], tint, { radius: 3 });
            if (s.mark) pdf.rect([cx + w / 2 - 9, cy + 3, 18, 10], s.mark === "warm" ? "#ffffff" : ink, { radius: 2 });
            pdf.text(mark, cx + w / 2, cy + 10.8, { font: "label", size: 8, color: s.mark === "rp" ? "#ffffff" : s.mark ? ink : soft, align: "center" });
            const reps = repsText(s.reps) || "–";
            let size = 15;
            while (size > 8 && pdf.measure(reps, { font: "title", size }) > w - 6) size -= 1;
            pdf.text(reps, cx + w / 2, cy + 27, { font: "title", size, color: ink, align: "center" });
            if (kilos(s)) pdf.text(kilos(s), cx + w / 2, cy + 40, { font: "strong", size: w > 36 ? 8.5 : 6, color: ink, align: "center" });
            else if (tall > 40 && needsLine(item, s)) {
              pdf.line(cx + 6, cy + 41, cx + w - 18, cy + 41, soft, 0.5);
              pdf.text("kg", cx + w - 5, cy + 41, { font: "body", size: 7.5, color: soft, align: "right" });
            }
          });
          t += grid;
        } else {
          const [value, unit] = repsText(item.reps).split(/ (?=s$|min$)/);
          const cells: [string, string, string][] = [];
          if (!circuit) cells.push([L("Serie", "Sets"), fmtNum(item.sets), ""]);
          cells.push([timed ? L("Tempo", "Time") : L("Ripetizioni", "Reps"), value || "–", [unit, per].filter(Boolean).join(" ")]);
          if (item.weight) cells.push([L("Carico", "Weight"), fmtNum(item.weight), "kg"]);
          else if (needsLine(item)) cells.push([L("Carico", "Weight"), "", "kg"]);
          if (rest) cells.push([L("Pausa", "Rest"), rest[0], rest[1]]);
          const wide = cells.map(([k, v, u]) => Math.max(pdf.measure(k.toUpperCase(), { font: "label", size: 7.5, track: 0.9 }), (v ? pdf.measure(v, { font: "title", size: 24 }) : 34) + (u ? 3 + pdf.measure(u, { font: "strong", size: 9 }) : 0)));
          const space = Math.min(30, (width - wide.reduce((a, b) => a + b, 0)) / Math.max(1, cells.length - 1));
          let cx = x;
          cells.forEach(([k, v, u], i) => {
            if (i) pdf.line(cx - space / 2, t + 1, cx - space / 2, t + 30, rule);
            label(k, cx, t + 6, soft, 7.5);
            if (v) pdf.text(v, cx, t + 29, { font: "title", size: 24, color: ink });
            else pdf.line(cx, t + 29, cx + 34, t + 29, soft, 0.6);
            if (u) pdf.text(u, cx + (v ? pdf.measure(v, { font: "title", size: 24 }) : 34) + 3, t + 29, { font: "strong", size: 9, color: soft });
            cx += wide[i] + space;
          });
          t += 38;
        }
        if (note.length) {
          pdf.rect([x, t + 3, 2, note.length * 13], flame[1]);
          note.forEach((l, i) => pdf.text(l, x + 10, t + 12.5 + i * 13, { font: "body", size: 9.5, color: ink }));
        }
      },
    };
  }

  // The pages to write on, one for each day: a clean grid, easy to photocopy.
  let logs = -1;
  if (doc.log) {
    logs = pdf.pageCount;
    days.forEach((day, at) => {
      const rows = day.items;
      const perPage = 14;
      for (let from = 0; from < rows.length; from += perPage) {
        const part = rows.slice(from, from + perPage);
        let y = sheet();
        if (!at && !from) pdf.bookmark(L("Registro dei carichi", "Weight log"));
        label(L("Registro dei carichi", "Weight log"), M, y + 28, ember, 10);
        const t = pdf.wrap(plan.routine ? title(day) : `${at + 1}. ${title(day)}`, { font: "title", size: 24 }, INNER, 1);
        pdf.text(t[0], M - 1, y + 54, { font: "title", size: 24, color: ink });
        const effort = plan.training?.effort?.toUpperCase();
        pdf.text(effort ? L(`Una colonna per ogni allenamento. Scrivi carico × ripetizioni e ${effort}, per esempio 60×8 @8.`, `One column for each workout. Write weight × reps and ${effort}, for example 60×8 @8.`).replace("@8", effort === "RIR" ? "@2" : "@8") : L("Una colonna per ogni allenamento. Scrivi carico × ripetizioni, per esempio 60×8.", "One column for each workout. Write weight × reps, for example 60×8."), M, y + 70, { font: "body", size: 9.5, color: soft });
        y += 84;
        // A short day leaves room for twice the workouts on the same page.
        const grids = part.length <= 6 ? 2 : 1;
        for (let g = 0; g < grids; g++) {
          const first = 150, cols = 6, col = (INNER - first) / cols, top = 26;
          const row = Math.min(84, ((FOOT - y - (grids - 1 - g) * 18) / (grids - g) - top) / part.length);
          const bottom = y + top + row * part.length;
          pdf.rect([M, y, INNER, top], tint);
          pdf.text(L("Data", "Date"), M + 8, y + 16.5, { font: "label", size: 10, color: ink });
          for (let c = 0; c < cols; c++) pdf.text("/", M + first + c * col + col / 2, y + 17, { font: "body", size: 11, color: "#8f949c", align: "center" });
          part.forEach((i, n) => {
            const ry = y + top + n * row;
            pdf.line(M, ry, W - M, ry, "#a9adb4");
            const circuit = i.circuit ? day.circuits?.find((c) => c.id === i.circuit) : undefined;
            const names = pdf.wrap(exercise(i.exId).name, { font: "label", size: 11.5 }, first - 14, row > 44 ? 2 : 1);
            names.forEach((l, k) => pdf.text(l, M + 8, ry + 15 + k * 12.5, { font: "label", size: 11.5, color: ink }));
            const each = eachOf(i, circuit);
            const goal = each ? `${each.length} × ${[...new Set(each.map((s) => repsText(s.reps)))].join(" / ")}` : `${countOf(i, circuit)} × ${repsText(i.reps) || "–"}`;
            pdf.text(pdf.wrap(`${goal}${!each && i.weight ? ` · ${fmtNum(i.weight)} kg` : ""}`, { font: "body", size: 8.5 }, first - 14, 1)[0] ?? "", M + 8, ry + 15 + names.length * 12.5, { font: "body", size: 8.5, color: soft });
          });
          for (let c = 0; c < cols; c++) pdf.line(M + first + c * col, y, M + first + c * col, bottom, "#a9adb4");
          pdf.border([M, y, INNER, bottom - y], "#6d727a");
          y = bottom + 18;
        }
      }
    });
  }
  function title(d: PlanDay) { return dayTitle(d); }

  // The last page invites to open this same plan in Forge.
  sheet();
  pdf.bookmark(L("Questa scheda in Forge", "This plan in Forge"));
  invite();

  if (overview > 0) {
    pdf.goTo(overview);
    brandHead();
    pdf.bookmark(L("In breve", "At a glance"));
    pdf.text(L("In breve", "At a glance"), M - 1, 100, { font: "title", size: 32, color: ink });
    const noteBox = (lines: string[], y: number) => {
      pdf.rect([M, y, INNER, lines.length * 15 + 34], tint, { radius: 5 });
      label(trainer ? L(`Da ${trainer}`, `From ${trainer}`) : L("Note", "Notes"), M + 16, y + 19, ember, 8.5);
      lines.forEach((l, i) => pdf.text(l, M + 16, y + 35 + i * 15, { font: "body", size: 10.5, color: ink }));
      return y + lines.length * 15 + 48;
    };
    if (noteLines.length) noteBox(noteLines.slice(0, noteRoom), 118);
    let y = contentsAt;
    const contents: [string, string, string, number][] = days.map((d, i) => [plan.routine ? "" : String(i + 1), dayTitle(d), [facts(d), musclesOf(d, 3)].filter(Boolean).join(" · "), starts[i]]);
    if (logs >= 0) contents.push(["", L("Registro dei carichi", "Weight log"), L("Per segnare a mano i tuoi progressi", "To write down your progress by hand"), logs]);
    contents.push(["", L("Questa scheda in Forge", "This plan in Forge"), L("Gratis, sul telefono", "Free, on your phone"), pdf.pageCount - 1]);
    const row = Math.max(Math.min(25, (FOOT - y) / entries), Math.min(44, (FOOT - y - (further ? 0 : need)) / entries));
    for (const [n, t, d, page] of contents) {
      const mid = y + row / 2;
      if (n) pdf.text(n, M, mid + Math.min(8, row / 3), { font: "title", size: Math.min(24, row * 0.9), color: ember });
      const two = row >= 36;
      const tx = M + (plan.routine ? 0 : 30);
      const head = pdf.wrap(t, { font: "title", size: 15 }, two ? INNER - 70 : 190, 1)[0] ?? "";
      pdf.text(head, tx, two ? mid - 1 : mid + 5, { font: "title", size: 15, color: ink });
      pdf.text(pdf.wrap(d, { font: "body", size: 9.5 }, two ? INNER - 70 : INNER - 260, 1)[0] ?? "", two ? tx : tx + 200, two ? mid + 12 : mid + 4.5, { font: "body", size: 9.5, color: soft });
      pdf.text(String(page + 1), W - M, mid + 5, { font: "title", size: 15, color: ink, align: "right" });
      pdf.line(M, y + row, W - M, y + row, rule);
      pdf.link([M, y, INNER, row], page);
      y += row;
    }
    if (further) {
      pdf.goTo(overview + 1);
      brandHead();
      y = 62;
      if (noteLines.length > noteRoom) y = noteBox(noteLines.slice(noteRoom), 68) - 14;
    }
    if (terms.length) {
      y += 30;
      pdf.text(L("Come si legge", "How to read it"), M, y, { font: "title", size: 18, color: ink });
      y += 8;
      terms.forEach(([t, m], i) => {
        pdf.text(t, M, y + 16, { font: "title", size: 13, color: ember });
        para(m, M + 110, y + 15, INNER - 110);
        y += sizes[i];
      });
    }
  }
  function brandHead() {
    brand(M, 40, 11, ink);
    pdf.text(pdf.wrap([name, client].filter(Boolean).join(" · "), { font: "body", size: 8.5 }, INNER - 90, 1)[0], W - M, 40, { font: "body", size: 8.5, color: soft, align: "right" });
    pdf.line(M, 50, W - M, 50, rule);
  }

  function invite() {
    const own = doc.link.length <= MAX_QR;
    const target = own ? doc.link : doc.site;
    let y = 106;
    label(L("Un invito", "An invitation"), M, y - 24, ember, 10);
    const head = own ? L("Questa scheda sta anche in tasca", "This plan fits in your pocket too") : L("Allenati con Forge", "Train with Forge");
    let size = 52;
    while (pdf.measure(head, { font: "title", size }) > INNER) size -= 1;
    y += 22;
    pdf.text(head, M - 2, y, { font: "title", size, color: ink });
    y += 30;
    y += para(L("Forge è l'app con cui è stata fatta. Apri la tua scheda sul telefono e lascia la penna a casa.", "Forge is the app it was made with. Open your plan on your phone and leave the pen at home."), M, y + 4, 400, { size: 12.5, color: soft }) + 26;
    const side = 232;
    pdf.rect([M, y, INNER, side + 44], night, { radius: 12 });
    const cells = toQR(target, 1);
    const n = Math.sqrt(cells.length);
    const box = side, qx = M + 22, qy = y + 22;
    pdf.rect([qx, qy, box, box], "#ffffff", { radius: 8 });
    // Whole rows in one go keep the file small and leave no thin gaps between the dots.
    const quiet = 14, k = (box - quiet * 2) / n;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; ) {
      if (!cells[r * n + c]) { c++; continue; }
      let e = c;
      while (e < n && cells[r * n + e]) e++;
      pdf.rect([qx + quiet + c * k, qy + quiet + r * k, (e - c) * k, k + 0.05], "#000000");
      c = e;
    }
    pdf.link([qx, qy, box, box], target);
    const tx = qx + box + 24, tw = M + INNER - 20 - tx;
    let ty = qy + 30;
    for (const l of pdf.wrap(own ? L("Inquadra o tocca il codice", "Scan or tap the code") : L("Inquadra e prova", "Scan and try"), { font: "title", size: 27 }, tw)) { pdf.text(l, tx, ty, { font: "title", size: 27, color: "#ffffff" }); ty += 28; }
    ty += para(own ? L("Si apre Forge con questa scheda già pronta: esercizi, serie, carichi e pause. La salvi con un tocco.", "Forge opens with this plan ready: exercises, sets, weights and rests. One tap saves it.") : L("Si apre Forge, pronta da usare.", "Forge opens, ready to use."), tx, ty + 2, tw, { size: 11.5, color: "#d8dade", lead: 1.45 }) + 18;
    pdf.rect([tx, ty - 4, tw, 26], fire([tx, 0], [tx + tw, 0]), { radius: 6 });
    pdf.text(L("Gratis. Senza account.", "Free. No account."), tx + tw / 2, ty + 13.5, { font: "title", size: 15, color: onFlame, align: "center" });
    const address = doc.site.replace(/^https?:\/\//, "").replace(/\/$/, "");
    label(L("Oppure vai su", "Or go to"), tx, qy + box - 26, "#9a9fa8", 8);
    let as = 11;
    while (as > 6.5 && pdf.measure(address, { font: "strong", size: as }) > tw) as -= 0.25;
    const aw = pdf.text(address, tx, qy + box - 10, { font: "strong", size: as, color: "#ffffff" });
    pdf.link([tx, qy + box - 22, aw, 16], doc.site);
    y += side + 44 + 52;
    const points: [string, string][] = [
      [L("Segni le serie con un tocco", "Tick sets with one tap"), L("Ritrovi da solo i carichi dell'ultima volta.", "Last time's weights are already there.")],
      [L("Il recupero parte da sé", "The rest starts by itself"), L("E il telefono ti avvisa quando è finito.", "And your phone tells you when it's over.")],
      [L("Vedi i progressi", "See your progress"), L("Grafici, record e muscoli allenati.", "Charts, records and trained muscles.")],
      trainer
        ? [L(`Resti in contatto con ${trainer}`, `Stay in touch with ${trainer}`), L("Mandi gli allenamenti fatti con un messaggio.", "Send the workouts you've done in a message.")]
        : [L("I dati restano tuoi", "Your data stays yours"), L("Sono solo sul tuo telefono.", "It is only on your phone.")],
    ];
    points.forEach(([t, d], i) => {
      const px = M + (i % 2) * (INNER / 2 + 8), py = y + Math.floor(i / 2) * 74, pw = INNER / 2 - 24;
      pdf.poly([[px + 2.5, py - 11], [px + 7, py - 11], [px + 4.5, py + 1], [px, py + 1]], flame[2]);
      const lines = pdf.wrap(t, { font: "title", size: 16 }, pw, 2);
      lines.forEach((l, k2) => pdf.text(l, px + 15, py + k2 * 17, { font: "title", size: 16, color: ink }));
      para(d, px + 15, py + 15 + (lines.length - 1) * 17, pw, { size: 10.5, color: soft });
    });
  }

  for (let p = 1; p < pdf.pageCount; p++) {
    pdf.goTo(p);
    pdf.line(M, H - 42, W - M, H - 42, rule);
    if (trainer) pdf.text(pdf.wrap(L(`Preparata da ${trainer}`, `Prepared by ${trainer}`), { font: "body", size: 8 }, 190, 1)[0], M, H - 28, { font: "body", size: 8, color: soft });
    // The pictures' licence asks for this credit wherever they are shown.
    if (pictures && p >= starts[0] && p < (logs >= 0 ? logs : pdf.pageCount - 1)) {
      const w = pdf.text("Exercise data by RepDB (repdb.co)", W / 2, H - 28, { font: "body", size: 7.5, color: soft, align: "center" });
      pdf.link([W / 2 - w / 2, H - 38, w, 14], "https://repdb.co");
    }
    pdf.text(`${p + 1} / ${pdf.pageCount}`, W - M, H - 28, { font: "label", size: 9, color: ink, align: "right" });
  }
  return pdf.finish({ title: [name, client].filter(Boolean).join(" · "), author: trainer, lang, at: doc.at });
}
