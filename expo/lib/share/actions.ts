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
  const link = buildLink(base, encodePayload(planToPayload(plan, getState())));
  const r = await send(link, L(`Scheda "${plan.name}": tocca il link per aprirla.`, `Plan "${plan.name}": tap the link to open it.`), `scheda-${slug(plan.name)}`);
  return { ...r, count: 1 };
}

/** How many finished workouts wait to be sent. */
export function pendingReportCount(): number {
  const s = getState();
  return buildReport(s, s.settings.lastSentAt, Date.now()).s.length;
}

/** What can go out again when a link got lost: the last send (when it was not everything) and every finished workout. */
export function resendCounts(): { last: number; all: number } {
  const s = getState();
  const { lastSentAt, prevSentAt } = s.settings;
  if (!lastSentAt) return { last: 0, all: 0 };
  const all = buildReport(s, 0, Date.now()).s.length;
  const last = prevSentAt == null ? 0 : buildReport(s, prevSentAt, Date.now()).s.length;
  return { last: last < all ? last : 0, all };
}

/** Since when nothing was sent: the last send, or the first workout done here (examples and other apps' workouts say nothing about it). */
export function waitingSince(now: number): number {
  const { settings, sessions } = getState();
  return settings.lastSentAt || sessions.reduce((a, s) => (s.end && !s.sample && !s.id.startsWith(IMPORTED) ? Math.min(a, s.start) : a), now);
}

/** Sends the workouts done since the last send, or again those of the last one or all of them (the trainer's app skips what it has), then remembers when; `undo` puts the mark back. */
export async function sendReport(L: (it: string, en: string) => string, what: "new" | "last" | "all" = "new"): Promise<SendResult & { undo?: () => void }> {
  const base = shareBase();
  if (!base) return { outcome: "no-address", asFile: false, count: 0 };
  const s = getState();
  const now = Date.now();
  const { lastSentAt, prevSentAt } = s.settings;
  const since = what === "all" ? 0 : what === "last" ? (prevSentAt ?? 0) : lastSentAt;
  const report = buildReport(s, since, now);
  if (report.s.length === 0) return { outcome: "nothing", asFile: false, count: 0 };
  const link = buildLink(base, encodePayload(report));
  const who = s.settings.name || L("un cliente", "a client");
  const r = await send(
    link,
    L(`Allenamenti di ${who} (${report.s.length}): tocca il link per aggiungerli.`, `Workouts from ${who} (${report.s.length}): tap the link to add them.`),
    `allenamenti-${slug(who)}`,
  );
  if (r.outcome === "cancelled" || r.outcome === "unavailable") return { ...r, count: report.s.length };
  updateSettings({ lastSentAt: now, prevSentAt: since });
  return { ...r, count: report.s.length, undo: () => updateSettings({ lastSentAt, prevSentAt }) };
}
