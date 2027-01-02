import { MAX_LINK_LENGTH } from "../config";
import { keysIn, ownMeasures } from "../measures";
import { IMPORTED } from "../other-apps";
import { getState, markSent, updateSettings } from "../store";
import type { MeasureKey, Plan } from "../types";
import { buildLink, encodePayload } from "./codec";
import { currentSiteBase } from "./incoming";
import { buildReport, planToPayload } from "./merge";
import { shareFile, type ShareOutcome, shareText } from "./send";

export type SendResult = { outcome: ShareOutcome | "nothing"; asFile: boolean; count: number };

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "dati";

async function send(link: string, message: string, fileName: string, howTo: string): Promise<{ outcome: ShareOutcome; asFile: boolean }> {
  // Too long for a chat message: the same link travels as a file instead, which says by itself how to open it.
  if (link.length > MAX_LINK_LENGTH) return { outcome: await shareFile(`${fileName}.txt`, `${howTo}\n\n${link}\n`), asFile: true };
  return { outcome: await shareText(`${message}\n${link}`), asFile: false };
}

export async function sharePlan(plan: Plan, L: (it: string, en: string) => string): Promise<SendResult> {
  // The name is the trainer's: with the PT section off there is no field for it, and none is sent.
  const s = getState();
  const { settings } = s;
  const link = buildLink(currentSiteBase(), encodePayload(planToPayload(plan, settings.ptOn ? s : { ...s, settings: { ...settings, name: "" } })));
  const r = await send(link, plan.name.trim() ? L(`Scheda "${plan.name.trim()}": tocca il link per aprirla.`, `Plan "${plan.name.trim()}": tap the link to open it.`) : L("Scheda di allenamento: tocca il link per aprirla.", "Workout plan: tap the link to open it."), `scheda-${slug(plan.name)}`, L("Questa è una scheda. Per aprirla: salva questo file, poi nell'app vai in Training, tocca la freccia in alto e «Scegli un file».", "This is a workout plan. To open it: save this file, then in the app go to Training, tap the arrow at the top and “Pick a file”."));
  if (r.outcome !== "cancelled" && r.outcome !== "unavailable") markSent(plan.id, plan.updatedAt);
  return { ...r, count: 1 };
}

/** How many finished workouts wait to be sent; the ones from other apps go only when asked for. */
export function pendingReportCount(): number {
  const s = getState();
  return buildReport(s, s.settings.lastSentAt, Date.now()).s.length;
}

/** "new": done since the last send. "last" and "all": again, when a link got lost (the trainer's app skips what it has). */
export type ReportScope = "new" | "last" | "all";

function sinceOf(scope: ReportScope): number {
  const { lastSentAt, prevSentAt } = getState().settings;
  return scope === "all" ? 0 : scope === "last" ? (prevSentAt ?? 0) : lastSentAt;
}

/** What each choice would send: done in Forge, and imported from other apps. "last" and "all" are there only after a first send, "last" only if it was not everything. */
export function reportChoices(): { new: ReportCount; last?: ReportCount; all?: ReportCount } {
  const s = getState();
  const count = (scope: ReportScope): ReportCount => {
    const own = buildReport(s, sinceOf(scope), Date.now()).s.length;
    return { own, imported: buildReport(s, sinceOf(scope), Date.now(), true).s.length - own };
  };
  const { lastSentAt, prevSentAt } = s.settings;
  return { new: count("new"), ...(lastSentAt ? { all: count("all"), ...(prevSentAt ? { last: count("last") } : {}) } : {}) };
}
export interface ReportCount { own: number; imported: number }

/** The kinds of measurement the person has to send; empty when there are none. */
export const measuresToSend = (): MeasureKey[] => keysIn(ownMeasures(getState()));

/** Sends the chosen workouts, then remembers when; `undo` puts the mark back. With `measures`, weight and measurements go too, even on their own. */
export async function sendReport(L: (it: string, en: string) => string, scope: ReportScope, imported: boolean, measures: boolean): Promise<SendResult & { undo?: () => void }> {
  const s = getState();
  const now = Date.now();
  const { lastSentAt, prevSentAt } = s.settings;
  const since = sinceOf(scope);
  const report = buildReport(s, since, now, imported, measures);
  const n = report.s.length;
  if (n === 0 && !report.m) return { outcome: "nothing", asFile: false, count: 0 };
  const link = buildLink(currentSiteBase(), encodePayload(report));
  const r = await send(
    link,
    n === 0
      ? L("Il mio peso e le mie misure: tocca il link per aggiungerli.", "My weight and measurements: tap the link to add them.")
      : L(`I miei allenamenti (${n}): tocca il link per aggiungerli.`, `My workouts (${n}): tap the link to add them.`),
    n === 0 ? "misure" : "allenamenti",
    n === 0 ? L("Questi sono peso e misure per il trainer. Per aprirli: salva questo file, poi nell'app vai in PT (o Training), tocca la freccia in alto e «Scegli un file».", "These are weight and measurements for the trainer. To open them: save this file, then in the app go to PT (or Training), tap the arrow at the top and “Pick a file”.") : L("Questi sono allenamenti per il trainer. Per aprirli: salva questo file, poi nell'app vai in PT (o Training), tocca la freccia in alto e «Scegli un file».", "These are workouts for the trainer. To open them: save this file, then in the app go to PT (or Training), tap the arrow at the top and “Pick a file”."),
  );
  if (r.outcome === "cancelled" || r.outcome === "unavailable") return { ...r, count: n };
  // No workouts went: the mark stays, so the last ones sent can still be sent again.
  if (n === 0) return { ...r, count: 0 };
  updateSettings({ lastSentAt: now, prevSentAt: since });
  return { ...r, count: n, undo: () => updateSettings({ lastSentAt, prevSentAt }) };
}
