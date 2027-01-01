import { isPlaceholderBase, MAX_LINK_LENGTH, SHARE_FILE_EXT } from "../config";
import { IMPORTED } from "../other-apps";
import { getState, updateSettings } from "../store";
import type { Plan } from "../types";
import { buildLink, encodePayload } from "./codec";
import { currentSiteBase } from "./incoming";
import { buildReport, planToPayload } from "./merge";
import { shareFile, type ShareOutcome, shareText } from "./send";

export type SendResult = { outcome: ShareOutcome | "no-address" | "nothing"; asFile: boolean; count: number };

/** The address links start with: the one in Settings, or in the browser the site it is served from. */
export function shareBase(): string | null {
  const set = getState().settings.baseUrl.trim();
  if (set && !isPlaceholderBase(set)) return set.endsWith("/") ? set : `${set}/`;
  return currentSiteBase();
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "dati";

async function send(link: string, message: string, fileName: string): Promise<{ outcome: ShareOutcome; asFile: boolean }> {
  // Too long for a chat message: the same link travels as a file instead.
  if (link.length > MAX_LINK_LENGTH) return { outcome: await shareFile(`${fileName}.${SHARE_FILE_EXT}`, link), asFile: true };
  return { outcome: await shareText(`${message}\n${link}`), asFile: false };
}

export async function sharePlan(plan: Plan, L: (it: string, en: string) => string): Promise<SendResult> {
  const base = shareBase();
  if (!base) return { outcome: "no-address", asFile: false, count: 0 };
  // The name is the trainer's: with the PT section off there is no field for it, and none is sent.
  const s = getState();
  const { settings } = s;
  const link = buildLink(base, encodePayload(planToPayload(plan, settings.ptOn ? s : { ...s, settings: { ...settings, name: "" } })));
  const r = await send(link, L(`Scheda "${plan.name}": tocca il link per aprirla.`, `Plan "${plan.name}": tap the link to open it.`), `scheda-${slug(plan.name)}`);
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

/** Since when nothing was sent: the last send, or the first workout done here (examples and other apps' workouts say nothing about it). */
export function waitingSince(now: number): number {
  const { settings, sessions } = getState();
  return settings.lastSentAt || sessions.reduce((a, s) => (s.end && !s.sample && !s.id.startsWith(IMPORTED) ? Math.min(a, s.start) : a), now);
}

/** Sends the chosen workouts, then remembers when; `undo` puts the mark back. */
export async function sendReport(L: (it: string, en: string) => string, scope: ReportScope, imported: boolean): Promise<SendResult & { undo?: () => void }> {
  const base = shareBase();
  if (!base) return { outcome: "no-address", asFile: false, count: 0 };
  const s = getState();
  const now = Date.now();
  const { lastSentAt, prevSentAt } = s.settings;
  const since = sinceOf(scope);
  const report = buildReport(s, since, now, imported);
  if (report.s.length === 0) return { outcome: "nothing", asFile: false, count: 0 };
  const link = buildLink(base, encodePayload(report));
  const r = await send(
    link,
    L(`I miei allenamenti (${report.s.length}): tocca il link per aggiungerli.`, `My workouts (${report.s.length}): tap the link to add them.`),
    "allenamenti",
  );
  if (r.outcome === "cancelled" || r.outcome === "unavailable") return { ...r, count: report.s.length };
  updateSettings({ lastSentAt: now, prevSentAt: since });
  return { ...r, count: report.s.length, undo: () => updateSettings({ lastSentAt, prevSentAt }) };
}
