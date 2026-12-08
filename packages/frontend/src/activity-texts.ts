// The words of the Activity tab (activity-log "The Activity list", "The event column", "Activity details"): how an entry of the audit log becomes text.
import type { ActivityEntry } from "./api.js";
import { ERROR_CLASSES } from "./job-texts.js";
import { SERVER_TOKEN, serverTokenName } from "./messages.js";

/** The kinds in the order of the filter, with their words. */
export const KIND_WORDS: readonly (readonly [string, string])[] = [
  ["generate", "Generated"], ["edit", "Edited"], ["run", "Query"], ["delete", "Deleted"], ["chat", "Chat"], ["replace", "File replaced"],
  ["export", "Exported"], ["alert", "Alert check"], ["report", "Report"], ["notify", "Notification"], ["job", "Alert or report changed"], ["access", "Access"],
  ["settings", "Settings changed"],
];
/** A kind not in the list is shown as it is. */
export const kindText = (kind: string): string => KIND_WORDS.find(([k]) => k === kind)?.[1] ?? kind;

export const ACTIVITY_FAILED = "The activity could not be loaded.";
export const ACTIVITY_NONE = "No events yet.";
export const ACTIVITY_NO_MATCH = "No events match these filters";
export const DELETED_DASHBOARD = "Deleted dashboard";
const NONE = "—";

/** By: 'Token "Grafana sync"', "scheduler", the label of a person or the static token, "—" for an entry older than actors. Never the id. */
export function byText(actor: ActivityEntry["actor"]): string {
  if (!actor) return NONE;
  if (actor.kind === "token") return `Token "${actor.label}"`;
  if (actor.kind === "job") return "scheduler";
  return actor.kind === "static" ? SERVER_TOKEN : serverTokenName(actor.label);
}

/** The failures are in `status-error`; "Rejected" is a rule that worked, not a failure. A fixed list, not a guess from the word. */
const FAILURES: ReadonlySet<string> = new Set(["error", "failed", "timeout", "unreachable", "refused"]);

/** Status: "OK", "Rejected: source budget used up" (or "Rejected"), or the word with a capital and "_" as a space. */
export function statusView(e: Pick<ActivityEntry, "status" | "reason">): { text: string; error: boolean } {
  if (e.status === "ok") return { text: "OK", error: false };
  if (e.status === "rejected") {
    const short = e.reason ? ERROR_CLASSES[e.reason]?.short : undefined;
    return { text: short ? `Rejected: ${short.charAt(0).toLowerCase()}${short.slice(1)}` : "Rejected", error: false };
  }
  const words = e.status.replaceAll("_", " ");
  return { text: `${words.charAt(0).toUpperCase()}${words.slice(1)}`, error: FAILURES.has(e.status) };
}

/** Took: "340 ms", "6.2 s", "—" for 0 or none. */
export function tookText(ms: number | null | undefined): string {
  if (!ms) return NONE;
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

/** The Dashboard cell: its title, "Deleted dashboard" (muted) when it is not among the dashboards, "—" when the entry has none. */
export function dashboardCell(e: Pick<ActivityEntry, "dashboardId">, titles: ReadonlyMap<string, string>): { text: string; muted?: boolean } {
  if (!e.dashboardId) return { text: NONE };
  const t = titles.get(e.dashboardId);
  return t === undefined ? { text: DELETED_DASHBOARD, muted: true } : { text: t };
}

/** The Event cell: the kind in words over the entry's text, else its widget's title, else the dashboard's title, else nothing. */
export function eventLines(e: ActivityEntry, titles: ReadonlyMap<string, string>): { title: string; subtitle?: string } {
  const subtitle = e.text || e.widgetTitle || (e.dashboardId ? titles.get(e.dashboardId) : undefined);
  return { title: kindText(e.kind), ...(subtitle ? { subtitle } : {}) };
}
