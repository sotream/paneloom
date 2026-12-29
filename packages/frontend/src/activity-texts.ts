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

const DELETED_SOURCE = "Deleted source";
const DASHBOARD_JOBS = /^Deleted dashboard ([\s\S]*?)(?:, and (\d+) alerts and reports)?$/;
const SOURCE_DASHBOARDS = /^Deleted source ([\s\S]*) with (\d+) (dashboards?)$/;

/** Line 1: what happened to what; other kinds keep their word. */
export function eventTitle(e: Pick<ActivityEntry, "kind" | "dashboardId" | "sourceId" | "text">): string {
  if (e.kind === "delete") return e.dashboardId ? "Dashboard deleted" : "Source deleted";
  if (e.kind === "settings" && e.sourceId) return e.text?.startsWith("Added source ") ? "Source added" : "Source changed";
  return kindText(e.kind);
}

/** The Where cell: the source for a source event, else the dashboard, else the source; "—" when the entry has neither. A deleted thing is named by its delete entry's text, else muted. */
export function whereCell(e: Pick<ActivityEntry, "kind" | "dashboardId" | "sourceId" | "text">, titles: ReadonlyMap<string, string>, sources: ReadonlyMap<string, string>): { text: string; muted?: boolean } {
  const sourceEvent = e.kind === "replace" || (e.kind === "settings" && !!e.sourceId) || (e.kind === "delete" && !e.dashboardId);
  const useSource = !!e.sourceId && (sourceEvent || !e.dashboardId);
  const id = useSource ? e.sourceId : e.dashboardId;
  if (!id) return { text: NONE };
  const name = (useSource ? sources : titles).get(id);
  if (name !== undefined) return { text: name };
  const stored = e.kind === "delete" ? (useSource ? SOURCE_DASHBOARDS : DASHBOARD_JOBS).exec(e.text ?? "")?.[1] : undefined;
  return stored ? { text: stored } : { text: useSource ? DELETED_SOURCE : DELETED_DASHBOARD, muted: true };
}

/** Line 2 is the stored text without what line 1 and Where already say; a text of another shape is shown as it is. "" means there is nothing left to say. */
function detailText(kind: string, text: string): string {
  if (kind === "delete") {
    const d = DASHBOARD_JOBS.exec(text);
    if (d) return d[2] ? `With ${d[2]} alerts and reports` : "";
    const s = SOURCE_DASHBOARDS.exec(text);
    if (s) return s[2] === "0" ? "" : `With ${s[2]} ${s[3]}`;
  } else if (kind === "settings") {
    const added = /^Added source [\s\S]* \(([^()]*)\)$/.exec(text);
    if (added) return added[1]!;
    if (text.startsWith("Renamed source ")) return text.replace("Renamed source ", "Renamed ");
    // the row rules end with the source, which Where says
    const rows = /^((?:Rows (?:excluded|kept) by|Row rule undone in) “[\s\S]*?”) \([\s\S]*\)$/.exec(text);
    if (rows) return rows[1]!;
    const rule = /^((?:Value rules? |Kept separate: )[\s\S]*?”) \([\s\S]*?\)( \(suggested by AI\))?$/.exec(text);
    if (rule) return `${rule[1]!.replace(/^(Kept separate: 1 group)s/, "$1")}${rule[2] ?? ""}`;
  } else if (kind === "replace") {
    return /^Replaced the file of [\s\S]* \((\d+ rows,[^()]*)\)$/.exec(text)?.[1] ?? text;
  }
  // the stored "1 rows, 1 columns" of an export
  return kind === "export" ? text.replace(/\b1 (row|column)s\b/g, "1 $1") : text;
}

/** The Event cell: line 1 over the entry's text, else (no text) its widget's title, else nothing. */
export function eventLines(e: ActivityEntry): { title: string; subtitle?: string } {
  const subtitle = e.text ? detailText(e.kind, e.text) : e.widgetTitle;
  return { title: eventTitle(e), ...(subtitle ? { subtitle } : {}) };
}
