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

// The plan as a printed manual, A4, on as few sheets as it can: a first page with the cover, the trainer's note and only
// the explanations it needs, the days, a page to write the weights on, and an invitation to open the same plan in Forge.
// Dark ink on white past the cover: it must read well from a black and white printer too, so nothing is said by colour alone.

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
  /** Where the invitation to Forge goes: a page of its own at the end, or a strip at the foot of the first one. */
  invite: "page" | "cover";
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
/** Past this many characters the small code on the first page has dots under a third of a millimetre, too fine for paper. */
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

  // The first page says it all: cover, note, days, how to read it. Each piece is measured, goes there if there is room
  // and otherwise on a page after it; the dark band takes what is left.
  type Piece = { height: number; draw: (y: number) => void; /** Only worth having if it costs no sheet. */ extra?: boolean };
  const strip = doc.invite === "cover" ? 156 : 0;
  const bandMin = 236, bandMax = strip ? 520 : 640, cellsTall = 78, end = H - 36;
  const terms = termsOf({ ...plan, days }, lang, blanks);
  const pieces: Piece[] = [];
  const noteLines = plan.note ? pdf.wrap(plan.note, { font: "body", size: 10 }, INNER - 32, 88) : [];
  for (let from = 0; from < noteLines.length; from += 44) {
    const part = noteLines.slice(from, from + 44);
    pieces.push({
      height: part.length * 14 + 46,
      draw: (y) => {
        pdf.rect([M, y, INNER, part.length * 14 + 32], tint, { radius: 5 });
        label(trainer ? L(`Da ${trainer}`, `From ${trainer}`) : L("Note", "Notes"), M + 16, y + 18, ember, 8.5);
        part.forEach((l, i) => pdf.text(l, M + 16, y + 33 + i * 14, { font: "body", size: 10, color: ink }));
      },
    });
  }
  if (days.length > 1) {
    pieces.push({
      height: days.length * 24 + 12,
      extra: true,
      draw: (top) => days.forEach((d, i) => {
        const y = top + i * 24;
        pdf.text(String(i + 1), M, y + 17, { font: "title", size: 16, color: ember });
        pdf.text(pdf.wrap(dayTitle(d), { font: "title", size: 14 }, 175, 1)[0] ?? "", M + 26, y + 17, { font: "title", size: 14, color: ink });
        pdf.text(pdf.wrap([facts(d), musclesOf(d, 3)].filter(Boolean).join(" · "), { font: "body", size: 9 }, INNER - 250, 1)[0] ?? "", M + 212, y + 16.5, { font: "body", size: 9, color: soft });
        pdf.text(L(`pag. ${starts[i] + 1}`, `p. ${starts[i] + 1}`), W - M, y + 16.5, { font: "label", size: 10, color: ink, align: "right" });
        pdf.line(M, y + 24, W - M, y + 24, rule);
        pdf.link([M, y, INNER, 24], starts[i]);
      }),
    });
  }
  if (terms.length) {
    // Two columns, filled one after the other to about the same height.
    const width = (INNER - 24) / 2, at = 64, style = { font: "body" as F, size: 9 };
    const tall = terms.map(([t, m]) => Math.max(pdf.wrap(t, { font: "title", size: 11 }, at - 8).length * 12, pdf.wrap(m, style, width - at).length * 12) + 6);
    const all = tall.reduce((a, b) => a + b, 0);
    let first = 0, left = 0;
    while (first < terms.length && left < all / 2) left += tall[first++];
    pieces.push({
      height: 24 + Math.max(left, all - left) + 6,
      draw: (top) => {
        pdf.text(L("Come si legge", "How to read it"), M, top + 14, { font: "title", size: 15, color: ink });
        let y = top + 24;
        terms.forEach(([t, m], i) => {
          if (i === first) y = top + 24;
          const x = M + (i < first ? 0 : width + 24);
          pdf.wrap(t, { font: "title", size: 11 }, at - 8).forEach((l, k) => pdf.text(l, x, y + 10 + k * 12, { font: "title", size: 11, color: ember }));
          para(m, x + at, y + 9.5, width - at, { size: 9, lead: 12 / 9 });
          y += tall[i];
        });
      },
    });
  }
  const fits = new Set<Piece>();
  let room = end - strip - bandMin - cellsTall;
  for (const p of [...pieces.filter((x) => !x.extra), ...pieces.filter((x) => x.extra)]) {
    if (p.height > room) continue;
    fits.add(p);
    room -= p.height;
  }
  const here = pieces.filter((p) => fits.has(p)), later = pieces.filter((p) => !fits.has(p) && !p.extra);
  pdf.addPage();
  const further: [page: number, y: number, p: Piece][] = [];
  for (const p of later) {
    const last = further.at(-1);
    const y = last ? last[1] + last[2].height : 0;
    if (!last || y + p.height > FOOT) further.push([sheet() && pdf.pageCount - 1, 68, p]);
    else further.push([last[0], y, p]);
  }

  // Days: one after the other, a new page only when one does not fit whole. Smaller pictures only if they save a sheet.
  const starts: number[] = [];
  const loose = layDays(false), tight = layDays(true);
  const laid = tight.pages.length < loose.pages.length ? tight : loose;
  const daysAt = pdf.pageCount;
  for (const page of laid.pages) {
    sheet();
    page.forEach((draw) => draw());
  }
  const daysEnd = pdf.pageCount;

  function layDays(dense: boolean): { pages: (() => void)[][] } {
    const pages: (() => void)[][] = [];
    const TOP = 50;
    let y = TOP;
    const put = (draw: () => void) => pages[pages.length - 1].push(draw);
    // What is left of a page is for the pen.
    const close = () => {
      const from = y, free = FOOT - y;
      if (pages.length && free > 92) put(() => {
        label(L("Appunti", "Notes"), M, from + 30, soft, 8);
        for (let i = 1; i <= Math.min(5, Math.floor((free - 34) / 22)); i++) pdf.line(M, from + 32 + i * 22, W - M, from + 32 + i * 22, "#a9adb4", 0.5, [1, 2.5]);
      });
    };
    const open = () => { close(); pages.push([]); y = TOP; };
    days.forEach((day, at) => {
      const title = dayTitle(day), load = loadOf([day]);
      const tall = dense ? 70 : 92;
      const wide = (tall * FIGURE_BOX.width * 2.06) / FIGURE_BOX.height + 16;
      const size = dense ? 25 : 32;
      const heads = pdf.wrap(title, { font: "title", size }, INNER - wide, 2);
      const sub = (dense ? 48 : 60) + (heads.length - 1) * size + (dense ? 15 : 18);
      const head = Math.max(dense ? 94 : 122, sub + (dense ? 24 : 30));
      const blocks = blocksOf(day);
      let n = 0;
      const boxes = blocks.map((b) => b.items.map((i) => exerciseBox(i, b.circuit, ++n, dense)));
      const whole = head + blocks.reduce((t, b, i) => t + (b.circuit ? 38 : 0) + boxes[i].reduce((a, x) => a + x.height, 0), 0);
      const shared = pages.length > 0 && y + 14 + whole <= FOOT;
      if (shared) y += 14; else open();
      const top = y, page = pages.length - 1;
      put(() => {
        starts[at] = daysAt + page;
        pdf.bookmark(plan.routine ? title : `${L("Giorno", "Day")} ${at + 1} · ${title}`);
        if (shared) pdf.line(M, top, W - M, top, ink, 1.2);
        figures(W - M - wide + 16, top + (dense ? 12 : 16), tall, load);
        label(plan.routine ? "Routine" : L(`Giorno ${at + 1} di ${days.length}`, `Day ${at + 1} of ${days.length}`), M, top + (dense ? 24 : 30), ember, dense ? 9 : 10);
        heads.forEach((l, i) => pdf.text(l, M - 1, top + (dense ? 48 : 60) + i * size, { font: "title", size, color: ink }));
        pdf.text(facts(day), M, top + sub, { font: "strong", size: dense ? 9.5 : 10, color: ink });
        const muscles = musclesOf(day, 4);
        if (muscles) para(muscles, M, top + sub + (dense ? 12.5 : 14), INNER - wide, { size: dense ? 9 : 9.5, color: soft, max: 1 });
      });
      y += head;
      let count = 0;
      blocks.forEach(({ circuit, items }, b) => {
        const over = circuit ? 34 : 0;
        items.forEach((_, n) => {
          const box = boxes[b][n];
          // The heading of a circuit never stays alone at the foot of a page.
          if (y + (n ? 0 : over) + box.height > FOOT) {
            open();
            const from = y;
            put(() => pdf.text(pdf.wrap(L(`${title} (segue)`, `${title} (continued)`), { font: "title", size: 15 }, INNER, 1)[0], M, from + 24, { font: "title", size: 15, color: ink }));
            y += 36;
          }
          if (circuit && !n) {
            const from = y;
            put(() => {
              pdf.rect([M, from + 4, INNER, 26], tint, { radius: 4 });
              pdf.rect([M, from + 4, 4, 26], flame[2]);
              const w = pdf.text(L("Circuito", "Circuit").toUpperCase(), M + 14, from + 22, { font: "title", size: 15, color: ink, track: 0.6 });
              pdf.text([some(roundsOf(circuit), L("giro", "round"), L("giri", "rounds")), circuit.rest ? L(`${fmtTime(circuit.rest / 60)} di riposo tra un giro e l'altro`, `${fmtTime(circuit.rest / 60)} of rest between rounds`) : L("senza riposo tra i giri", "no rest between rounds")].join(" · "), M + 24 + w, from + 21.5, { font: "strong", size: 10, color: ink });
            });
            y += over;
          }
          count += 1;
          const from = y, last = n === items.length - 1, line = !last || count < day.items.length;
          put(() => {
            if (circuit) pdf.rect([M, n ? from : from - 6, 4, n ? box.height : box.height + 6], flame[2]);
            box.draw(from);
            if (line) pdf.line(M + (circuit && !last ? 14 : 0), from + box.height, W - M, from + box.height, rule);
          });
          y += box.height;
        });
        if (circuit) y += 4;
      });
    });
    close();
    return { pages };
  }

  /** One exercise: pictures on the left, then its name, its numbers and its note. Measured first, drawn later. */
  function exerciseBox(item: PlanItem, circuit: Circuit | undefined, number: number, dense: boolean): { height: number; draw: (y: number) => void } {
    const e = exercise(item.exId);
    const shots = pictures?.get(item.exId) ?? [];
    const left = M + (circuit ? 14 : 0);
    const pic = dense ? 60 : 82, gap = 4;
    const x = pictures ? left + pic * 2 + gap + 16 : left;
    const width = W - M - x;
    const each = eachOf(item, circuit);
    const num = `${number}`;
    const big = dense ? 16 : 19;
    const indent = pdf.measure(num, { font: "title", size: big }) + (dense ? 6 : 8);
    const heads = pdf.wrap(e.name, { font: "title", size: big }, width - indent, 3);
    const info = [e.muscle ? doc.muscles[e.muscle] : "", e.tools].filter(Boolean).join(" · ");
    // Tight rows keep muscle and tool beside the name, when there is room for them.
    const beside = dense && heads.length === 1 && indent + pdf.measure(heads[0], { font: "title", size: big }) + 12 + pdf.measure(info, { font: "body", size: 8.5 }) <= width;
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

    const head = (dense ? 16 : 20) + (heads.length - 1) * big + (info && !beside ? 13 : 0);
    const figuresAt = head + (dense ? 9 : 12);
    const numbers = each ? 15 + grid : dense ? 32 : 38;
    const pad = dense ? 8 : 11;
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
        const base = y + (dense ? 13 : 16);
        pdf.text(num, x, base, { font: "title", size: big, color: ember });
        heads.forEach((l, i) => pdf.text(l, x + indent, base + i * big, { font: "title", size: big, color: ink }));
        const under = base + (heads.length - 1) * big;
        if (beside) pdf.text(info, x + width, base, { font: "body", size: 8.5, color: soft, align: "right" });
        else if (info) pdf.text(info, x + indent, under + 13, { font: "body", size: 9, color: soft });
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
          const bigNum = dense ? 20 : 24, low = dense ? 25 : 29;
          const wide = cells.map(([k, v, u]) => Math.max(pdf.measure(k.toUpperCase(), { font: "label", size: 7.5, track: 0.9 }), (v ? pdf.measure(v, { font: "title", size: bigNum }) : 34) + (u ? 3 + pdf.measure(u, { font: "strong", size: 9 }) : 0)));
          const space = Math.min(30, (width - wide.reduce((a, b) => a + b, 0)) / Math.max(1, cells.length - 1));
          let cx = x;
          cells.forEach(([k, v, u], i) => {
            if (i) pdf.line(cx - space / 2, t + 1, cx - space / 2, t + low + 1, rule);
            label(k, cx, t + 6, soft, 7.5);
            if (v) pdf.text(v, cx, t + low, { font: "title", size: bigNum, color: ink });
            else pdf.line(cx, t + low, cx + 34, t + low, soft, 0.6);
            if (u) pdf.text(u, cx + (v ? pdf.measure(v, { font: "title", size: bigNum }) : 34) + 3, t + low, { font: "strong", size: 9, color: soft });
            cx += wide[i] + space;
          });
          t += numbers;
        }
        if (note.length) {
          pdf.rect([x, t + 3, 2, note.length * 13], flame[1]);
          note.forEach((l, i) => pdf.text(l, x + 10, t + 12.5 + i * 13, { font: "body", size: 9.5, color: ink }));
        }
      },
    };
  }

  // The page to write on: every day on the same sheet while there is room, easy to photocopy.
  if (doc.log) {
    const head = 74, top = 22, gap = 12, least = 30;
    const grids: { day: PlanDay; at: number; items: PlanItem[] }[] = [];
    const most = Math.floor((FOOT - 50 - head - top) / least);
    days.forEach((day, at) => { for (let i = 0; i < day.items.length; i += most) grids.push({ day, at, items: day.items.slice(i, i + most) }); });
    const pages: (typeof grids)[] = [];
    const used = (list: typeof grids, row: number) => list.reduce((t, g) => t + top + gap + g.items.length * row, -gap);
    for (const g of grids) {
      const last = pages.at(-1);
      if (last && used([...last, g], least) <= FOOT - 50 - head) last.push(g);
      else pages.push([g]);
    }
    // A short plan leaves room for twice the workouts.
    if (pages.length === 1 && used([...pages[0], ...pages[0]], 36) <= FOOT - 50 - head) pages[0].push(...pages[0]);
    const effort = plan.training?.effort?.toUpperCase();
    pages.forEach((list, p) => {
      let y = sheet();
      if (!p) pdf.bookmark(L("Registro dei carichi", "Weight log"));
      pdf.text(L("Registro dei carichi", "Weight log"), M - 1, y + 36, { font: "title", size: 25, color: ink });
      pdf.text(effort ? L(`Una colonna per ogni allenamento. Scrivi carico × ripetizioni e ${effort}, per esempio 60×8 @${effort === "RIR" ? 2 : 8}.`, `One column for each workout. Write weight × reps and ${effort}, for example 60×8 @${effort === "RIR" ? 2 : 8}.`) : L("Una colonna per ogni allenamento. Scrivi carico × ripetizioni, per esempio 60×8.", "One column for each workout. Write weight × reps, for example 60×8."), M, y + 54, { font: "body", size: 9.5, color: soft });
      y += head;
      const count = list.reduce((t, g) => t + g.items.length, 0);
      const row = Math.min(60, (FOOT - y - used(list, 0)) / count);
      const first = 168, cols = 6, col = (INNER - first) / cols;
      for (const { day, at, items } of list) {
        const bottom = y + top + row * items.length;
        pdf.rect([M, y, INNER, top], tint);
        pdf.text(pdf.wrap(plan.routine ? dayTitle(day) : `${at + 1}. ${dayTitle(day)}`, { font: "title", size: 12 }, first - 14, 1)[0] ?? "", M + 8, y + 15.5, { font: "title", size: 12, color: ink });
        for (let c = 0; c < cols; c++) pdf.text("/", M + first + c * col + col / 2, y + 15, { font: "body", size: 11, color: "#8f949c", align: "center" });
        items.forEach((i, n) => {
          const ry = y + top + n * row;
          pdf.line(M, ry, W - M, ry, "#a9adb4");
          const circuit = i.circuit ? day.circuits?.find((c) => c.id === i.circuit) : undefined;
          const names = pdf.wrap(exercise(i.exId).name, { font: "label", size: 11 }, first - 14, row > 44 ? 2 : 1);
          names.forEach((l, k) => pdf.text(l, M + 8, ry + 13.5 + k * 12, { font: "label", size: 11, color: ink }));
          const each = eachOf(i, circuit);
          const goal = each ? `${each.length} × ${[...new Set(each.map((s) => repsText(s.reps)))].join(" / ")}` : `${countOf(i, circuit)} × ${repsText(i.reps) || "–"}`;
          pdf.text(pdf.wrap(`${goal}${!each && i.weight ? ` · ${fmtNum(i.weight)} kg` : ""}`, { font: "body", size: 8 }, first - 14, 1)[0] ?? "", M + 8, ry + 13.5 + names.length * 11, { font: "body", size: 8, color: soft });
        });
        for (let c = 0; c < cols; c++) pdf.line(M + first + c * col, y, M + first + c * col, bottom, "#a9adb4");
        pdf.border([M, y, INNER, bottom - y], "#6d727a");
        y = bottom + gap;
      }
    });
  }

  if (doc.invite === "page") {
    sheet();
    pdf.bookmark(L("Questa scheda in Forge", "This plan in Forge"));
    invite();
  }

  // The first page is written last, when the pages of the days are known.
  pdf.goTo(0);
  cover();
  for (const [page, y, p] of further) {
    pdf.goTo(page);
    p.draw(y);
  }

  function cover() {
    const edge = Math.min(bandMax, bandMin + room);
    pdf.rect([0, 0, W, edge], night);
    // The slanted bar is the arm of the F in the icon.
    pdf.poly([[0, edge - 5], [W * 0.62, edge - 5], [W * 0.62 - 3, edge + 7], [0, edge + 7]], fire([0, 0], [W * 0.62, 0]));
    brand(M, 56, 18, "#ffffff");
    const tall = Math.min(300, edge - 66);
    const wide = (tall * FIGURE_BOX.width * 2.06) / FIGURE_BOX.height;
    figures(W - M - wide + 8, edge - 26 - tall, tall, loadOf(days), true);
    label(plan.routine ? "Routine" : L("Scheda di allenamento", "Workout plan"), M, 98, flame[0], 10);
    const title = name.toUpperCase(), width = INNER - wide - 8, height = edge - 62 - 106;
    let size = 58;
    let lines = pdf.wrap(title, { font: "title", size }, width);
    while (size > 20 && (lines.length * size > height || title.split(" ").some((w) => pdf.measure(w, { font: "title", size }) > width))) {
      size -= 1;
      lines = pdf.wrap(title, { font: "title", size }, width);
    }
    lines = pdf.wrap(title, { font: "title", size }, width, Math.max(1, Math.floor(height / size)));
    lines.forEach((l, i) => pdf.text(l, M - 1, 106 + size * (0.9 + i), { font: "title", size, color: "#ffffff" }));
    let x = M;
    for (const r of [
      plan.routine ? "" : some(days.length, L("giorno", "day"), L("giorni", "days")),
      some(new Set(days.flatMap((d) => d.items.map((i) => i.exId))).size, L("esercizio", "exercise"), L("esercizi", "exercises")),
    ]) {
      if (!r) continue;
      const [num, ...word] = r.split(" ");
      x += pdf.text(num, x, edge - 26, { font: "title", size: 28, color: "#ffffff" }) + 5;
      x += pdf.text(word.join(" "), x, edge - 26, { font: "label", size: 14, color: "#c9ccd2" }) + 18;
    }
    const cells = [[L("Per", "For"), client], [L("Preparata da", "Prepared by"), trainer], [L("Data", "Date"), date]].filter(([, v]) => v);
    const cell = INNER / cells.length;
    cells.forEach(([k, v], i) => {
      const cx = M + i * cell;
      if (i) pdf.line(cx - 12, edge + 22, cx - 12, edge + 62, rule);
      label(k, cx, edge + 30, ember, 8.5);
      let s = 17;
      while (s > 12 && pdf.measure(v, { font: "title", size: s }) > cell - 24) s -= 1;
      pdf.wrap(v, { font: "title", size: s }, cell - 24, s > 12 ? 1 : 2).forEach((l, n) => pdf.text(l, cx, edge + 49 + n * 13, { font: "title", size: s, color: ink }));
    });
    let y = edge + cellsTall;
    for (const p of here) {
      p.draw(y);
      y += p.height;
    }
    if (strip) inviteStrip(end - strip + 16);
  }

  function brandHead() {
    brand(M, 40, 11, ink);
    pdf.text(pdf.wrap([name, client].filter(Boolean).join(" · "), { font: "body", size: 8.5 }, INNER - 90, 1)[0], W - M, 40, { font: "body", size: 8.5, color: soft, align: "right" });
    pdf.line(M, 50, W - M, 50, rule);
  }

  /** The code on white: the plan itself, or the app alone when the plan would make dots too small for paper. */
  function code(x: number, y: number, box: number, quiet: number): boolean {
    const own = doc.link.length <= MAX_QR;
    const cells = toQR(own ? doc.link : doc.site, 1);
    const n = Math.sqrt(cells.length), k = (box - quiet * 2) / n;
    pdf.rect([x, y, box, box], "#ffffff", { radius: 7 });
    // Whole rows in one go keep the file small and leave no thin gaps between the dots.
    for (let r = 0; r < n; r++) for (let c = 0; c < n; ) {
      if (!cells[r * n + c]) { c++; continue; }
      let e = c;
      while (e < n && cells[r * n + e]) e++;
      pdf.rect([x + quiet + c * k, y + quiet + r * k, (e - c) * k, k + 0.05], "#000000");
      c = e;
    }
    pdf.link([x, y, box, box], own ? doc.link : doc.site);
    return own;
  }
  function address(x: number, y: number, width: number, max: number) {
    const t = doc.site.replace(/^https?:\/\//, "").replace(/\/$/, "");
    let size = max;
    while (size > 6.5 && pdf.measure(t, { font: "strong", size }) > width) size -= 0.25;
    const w = pdf.text(t, x, y, { font: "strong", size, color: "#ffffff" });
    pdf.link([x, y - 12, w, 16], doc.site);
  }

  function inviteStrip(top: number) {
    const tall = strip - 16, box = tall - 20;
    pdf.rect([M, top, INNER, tall], night, { radius: 10 });
    const own = code(M + 10, top + 10, box, 7);
    const x = M + box + 30, width = W - M - 18 - x;
    pdf.text(own ? L("La tua scheda, sempre con te", "Your plan, always with you") : L("Allenati con Forge", "Train with Forge"), x, top + 32, { font: "title", size: 23, color: "#ffffff" });
    para(own
      ? L("Inquadra il codice e aprila in Forge, l'app che ti guida serie dopo serie, tiene il tempo dei recuperi e ricorda i tuoi carichi.", "Scan the code to open it in Forge, the app that guides you set by set, times your rests and remembers your weights.")
      : L("Inquadra il codice e scopri l'app che ti guida serie dopo serie, tiene il tempo dei recuperi e ricorda i tuoi carichi.", "Scan the code and discover the app that guides you set by set, times your rests and remembers your weights."), x, top + 50, width, { size: 10, color: "#d8dade" });
    const t = L("Gratuita, senza registrazione", "Free, no sign-up");
    const w = pdf.measure(t, { font: "title", size: 12 }) + 20;
    pdf.rect([x, top + tall - 48, w, 19], fire([x, 0], [x + w, 0]), { radius: 4 });
    pdf.text(t, x + w / 2, top + tall - 34.5, { font: "title", size: 12, color: onFlame, align: "center" });
    address(x, top + tall - 13, width, 9);
  }

  function invite() {
    let y = 106;
    label(L("Forge, la tua app di allenamento", "Forge, your workout app"), M, y - 24, ember, 10);
    y += 22;
    const side = 232, cardAt = 206;
    pdf.rect([M, cardAt, INNER, side + 44], night, { radius: 12 });
    const qx = M + 22, qy = cardAt + 22;
    const own = code(qx, qy, side, 14);
    const head = own ? L("La tua scheda, sempre con te", "Your plan, always with you") : L("Allenati con Forge", "Train with Forge");
    let size = 50;
    while (pdf.measure(head, { font: "title", size }) > INNER) size -= 1;
    pdf.text(head, M - 2, y, { font: "title", size, color: ink });
    para(own
      ? L("Questa scheda è nata in Forge, e lì dà il meglio: ti guida serie dopo serie, tiene il tempo dei recuperi e ricorda ogni tuo carico.", "This plan was made in Forge, and that is where it works best: it guides you set by set, times your rests and remembers every weight.")
      : L("Forge ti guida serie dopo serie, tiene il tempo dei recuperi e ricorda ogni tuo carico.", "Forge guides you set by set, times your rests and remembers every weight."), M, y + 28, 440, { size: 12.5, color: soft });
    const tx = qx + side + 24, tw = M + INNER - 20 - tx;
    let ty = qy + 30;
    for (const l of pdf.wrap(own ? L("Aprila sul telefono", "Open it on your phone") : L("Provala subito", "Try it now"), { font: "title", size: 27 }, tw)) { pdf.text(l, tx, ty, { font: "title", size: 27, color: "#ffffff" }); ty += 28; }
    para(own
      ? L("Inquadra il codice con la fotocamera. Trovi già tutto al suo posto: esercizi, serie, carichi e recuperi. Ti basta salvarla.", "Point your camera at the code. Everything is already in place: exercises, sets, weights and rests. Just save it.")
      : L("Inquadra il codice con la fotocamera: Forge si apre subito, senza installare nulla.", "Point your camera at the code: Forge opens at once, with nothing to install."), tx, ty + 2, tw, { size: 11.5, color: "#d8dade", lead: 1.45 });
    const by = qy + side - 74;
    pdf.rect([tx, by, tw, 26], fire([tx, 0], [tx + tw, 0]), { radius: 6 });
    pdf.text(L("Gratuita, senza registrazione", "Free, no sign-up"), tx + tw / 2, by + 17.5, { font: "title", size: 14.5, color: onFlame, align: "center" });
    label(L("Oppure visita", "Or visit"), tx, qy + side - 24, "#9a9fa8", 8);
    address(tx, qy + side - 8, tw, 11);
    y = cardAt + side + 44 + 52;
    const points: [string, string][] = [
      [L("Ti concentri solo sull'allenamento", "Focus on your workout"), L("Segni ogni serie con un tocco e ritrovi i carichi dell'ultima volta.", "Tick each set with one tap and find last time's weights.")],
      [L("Recuperi al secondo", "Rests to the second"), L("Il timer parte a fine serie e ti avvisa quando è ora di riprendere.", "The timer starts after each set and tells you when to go again.")],
      [L("Vedi quanto sei migliorato", "See how far you've come"), L("Record, grafici e muscoli allenati, settimana dopo settimana.", "Records, charts and trained muscles, week after week.")],
      trainer
        ? [L(`${trainer} segue i tuoi progressi`, `${trainer} follows your progress`), L("Basta un messaggio per inviare gli allenamenti svolti.", "Send the workouts you've done in a simple message.")]
        : [L("I tuoi dati restano tuoi", "Your data stays yours"), L("Rimangono sul tuo telefono, e da nessun'altra parte.", "It stays on your phone, and nowhere else.")],
    ];
    points.forEach(([t, d], i) => {
      const px = M + (i % 2) * (INNER / 2 + 8), py = y + Math.floor(i / 2) * 80, pw = INNER / 2 - 24;
      pdf.poly([[px + 2.5, py - 11], [px + 7, py - 11], [px + 4.5, py + 1], [px, py + 1]], flame[2]);
      const lines = pdf.wrap(t, { font: "title", size: 16 }, pw, 2);
      lines.forEach((l, k) => pdf.text(l, px + 15, py + k * 17, { font: "title", size: 16, color: ink }));
      para(d, px + 15, py + 16 + (lines.length - 1) * 17, pw, { size: 10.5, color: soft });
    });
  }

  for (let p = 1; p < pdf.pageCount; p++) {
    pdf.goTo(p);
    pdf.line(M, H - 42, W - M, H - 42, rule);
    if (trainer) pdf.text(pdf.wrap(L(`Preparata da ${trainer}`, `Prepared by ${trainer}`), { font: "body", size: 8 }, 190, 1)[0], M, H - 28, { font: "body", size: 8, color: soft });
    // The pictures' licence asks for this credit wherever they are shown.
    if (pictures && p >= daysAt && p < daysEnd) {
      const w = pdf.text("Exercise data by RepDB (repdb.co)", W / 2, H - 28, { font: "body", size: 7.5, color: soft, align: "center" });
      pdf.link([W / 2 - w / 2, H - 38, w, 14], "https://repdb.co");
    }
    pdf.text(`${p + 1} / ${pdf.pageCount}`, W - M, H - 28, { font: "label", size: 9, color: ink, align: "right" });
  }
  return pdf.finish({ title: [name, client].filter(Boolean).join(" · "), author: trainer, lang, at: doc.at });
}
