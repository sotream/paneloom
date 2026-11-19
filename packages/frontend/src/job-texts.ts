// The words of the job screens (alerts-ui): the designer's drawn texts, the interim ones that wait for her, and how a value becomes words.
import { formatReading } from "@paneloom/catalog/display-order";
import { RECIPIENT_MESSAGES, type JobStateKind } from "@paneloom/design-system";
import { ApiError, type AlertView, type DisabledReason, type JobDisplay, type Operator, type ReportSchedule, type ReportView, type TestResult, type WebhookView } from "./api.js";
import { errorText, relativeTime } from "./messages.js";

/** The error classes of a run (`lastErrorClass`, `RunClass` of the scheduler). Only `source_unreachable` is drawn. */
export const ERROR_CLASS_TEXT: Record<string, string> = {
  source_unreachable: "Source unreachable",
  // interim: waiting for the designer (6.2)
  query_timeout: "Query timed out",
  budget_exceeded: "Query budget used up",
  busy: "Server busy",
  column_hidden: "Uses a hidden column",
  query_rejected: "Query refused",
  query_too_expensive: "Query too expensive",
  widget_gone: "Widget removed",
  not_alertable: "Widget can't be watched",
  not_reportable: "Not a KPI card",
  measure_gone: "Measure removed",
  not_numeric: "Not a number",
  truncated: "Too many rows",
  no_widgets: "No cards to send",
  no_data: "No data",
  timeout: "Took too long",
  internal: "Internal error",
};
export const errorClassText = (c: string | null | undefined): string => (c ? (ERROR_CLASS_TEXT[c] ?? ERROR_CLASS_TEXT["internal"]!) : ERROR_CLASS_TEXT["internal"]!);

// interim: waiting for the designer (6.1)
export const DISABLED_REASON_TEXT: Record<DisabledReason, string> = {
  manual: "Paused",
  creator_token_revoked: "Its creator's token was revoked",
  access_lost: "Its creator lost access to the dashboard",
  invalid_schedule: "Its schedule could not be read",
};
export const disabledText = (r: DisabledReason | null): string => DISABLED_REASON_TEXT[r ?? "manual"] ?? DISABLED_REASON_TEXT.manual;

/** The operators: the Select's words, the sign of a list row, and the word of the line chart's threshold label. */
export const OPERATORS: { value: Operator; words: string; sign: string; short: string }[] = [
  { value: "gt", words: "is above", sign: ">", short: "above" },
  { value: "gte", words: "is at or above", sign: "≥", short: "at or above" },
  { value: "lt", words: "is below", sign: "<", short: "below" },
  { value: "lte", words: "is at or below", sign: "≤", short: "at or below" },
  { value: "eq", words: "equals", sign: "=", short: "equal to" },
  { value: "neq", words: "doesn't equal", sign: "≠", short: "not equal to" },
];
const op = (o: Operator) => OPERATORS.find((x) => x.value === o) ?? OPERATORS[0]!;
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Check every: the presets, without those below `minPeriodMinutes`, and a stored value that is not a preset as one more option. */
export const CHECK_PRESETS: [number, string][] = [[5, "5 minutes"], [15, "15 minutes"], [30, "30 minutes"], [60, "1 hour"], [360, "6 hours"], [1440, "1 day"]];
export function checkOptions(minPeriod: number, stored?: number): [number, string][] {
  const out = CHECK_PRESETS.filter(([m]) => m >= minPeriod);
  if (stored !== undefined && !out.some(([m]) => m === stored)) out.push([stored, `${stored} minutes`]);
  return out.sort((a, b) => a[0] - b[0]);
}
export const FOR_CHECKS: [number, string][] = Array.from({ length: 10 }, (_, i) => [i + 1, `${i + 1} ${i === 0 ? "check" : "checks"} in a row`]);
export const COOLDOWNS: [number, string][] = [[0, "Off"], [15, "15 minutes"], [60, "1 hour"], [360, "6 hours"], [1440, "1 day"], [10080, "1 week"]];
export const RENOTIFY: [number, string][] = [[0, "Off"], [60, "Every hour"], [360, "Every 6 hours"], [1440, "Every day"]];
/** A stored value that is not an option stays one more option, so a save does not change it silently. */
export const withStored = (opts: [number, string][], v: number): [number, string][] => (opts.some(([m]) => m === v) ? opts : [...opts, [v, `${v} minutes`] as [number, string]].sort((a, b) => a[0] - b[0]));

/** "15 min", "1 h", "6 h", "1 day", "1 week": a period in its short form. */
export function shortPeriod(minutes: number): string {
  if (minutes % 10080 === 0) return minutes === 10080 ? "1 week" : `${minutes / 10080} weeks`;
  if (minutes % 1440 === 0) return minutes === 1440 ? "1 day" : `${minutes / 1440} days`;
  if (minutes % 60 === 0) return `${minutes / 60} h`;
  return `${minutes} min`;
}
/** The Checks column: "Every 15 min", "Every 1 h", "Every 1 day". */
export const checksText = (everyMinutes: number) => `Every ${shortPeriod(everyMinutes)}`;

/** The summary of the Advanced disclosure: "1 check · quiet for 1 h · no data is an error". */
export function advancedSummary(a: { forChecks: number; cooldownMinutes: number; renotifyMinutes: number; onNoData: "error" | "ignore" }): string {
  return [
    `${a.forChecks} ${a.forChecks === 1 ? "check" : "checks"}`,
    a.cooldownMinutes === 0 ? "no quiet time" : `quiet for ${shortPeriod(a.cooldownMinutes)}`,
    ...(a.renotifyMinutes > 0 ? [`remind every ${shortPeriod(a.renotifyMinutes)}`] : []),
    a.onNoData === "error" ? "no data is an error" : "no data is ignored",
  ].join(" · ");
}

/** A percent widget takes a threshold in percent: a typed 3 is sent as 0.03, a stored 0.03 is shown as 3. */
export const isPercent = (d: Pick<JobDisplay, "format"> | undefined) => d?.format === "percent";
export const toStored = (typed: number, d: Pick<JobDisplay, "format"> | undefined) => (isPercent(d) ? Math.round(typed * 1e10) / 1e12 : typed);
export const toTyped = (stored: number, d: Pick<JobDisplay, "format"> | undefined) => (isPercent(d) ? Math.round(stored * 1e12) / 1e10 : stored);

/** A value as the widget formats it (`display`); the plain number without one. */
export const formatValue = (v: number | null, d: JobDisplay | undefined | null) =>
  formatReading(v, d?.format ?? "number", { ...(d?.decimals !== null && d?.decimals !== undefined && { decimals: d.decimals }), ...(d?.unit && { unit: d.unit }), currency: d?.currency ?? null });

/** "Revenue", or "Revenue (previous point)". */
export const measureText = (label: string, point: "last" | "previous" | undefined) => (point === "previous" ? `${label} (previous point)` : label);

/** The Condition column: "Revenue (previous point) < 5,000". */
export const conditionText = (label: string, a: Pick<AlertView, "condition" | "point">, d: JobDisplay | undefined | null) =>
  `${measureText(label, a.point)} ${op(a.condition.operator).sign} ${formatValue(a.condition.threshold, d)}`;

/** The line chart's threshold label while the form is open: "Alert: above 24". */
export const thresholdLabel = (o: Operator, formatted: string) => `Alert: ${op(o).short} ${formatted}`;
/** Which side of the line is the bad one, for the chart. */
export const badSide = (o: Operator): "above" | "below" => (o === "lt" || o === "lte" ? "below" : "above");

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** "1 address, 1 webhook". */
export const channelsText = (emails: number, webhooks: number) => [emails > 0 && plural(emails, "address", "addresses"), webhooks > 0 && plural(webhooks, "webhook", "webhooks")].filter(Boolean).join(", ");

/** "09:12" today, "Nov 12" earlier: the local time of an instant. */
export function shortTime(iso: string, nowMs: number): string {
  const d = new Date(iso);
  const n = new Date(nowMs);
  if (d.toDateString() === n.toDateString()) return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** The state of a job as `JobState` shows it: a disabled job is paused whatever its stored state. */
export const jobState = (j: { enabled: boolean; state: string }): JobStateKind => (!j.enabled ? "paused" : j.state === "triggered" || j.state === "error" ? j.state : "ok");

/** The rule line of an `AlertItem`: "Above 3% · every 15 min · 1 address, 1 webhook". */
export function ruleText(a: AlertView, d: JobDisplay | undefined | null): string {
  const ch = channelsText(a.recipients.length, a.webhookIds.length);
  return [`${upper(op(a.condition.operator).short)} ${formatValue(a.condition.threshold, d)}`, `every ${shortPeriod(a.schedule.everyMinutes)}`, ...(ch ? [ch] : [])].join(" · ");
}

/** Line 3 of an `AlertItem`: the value and when; for an error the reason; for a paused alert why. */
export function itemDetail(a: AlertView, d: JobDisplay | undefined | null, nowMs: number): string {
  const s = jobState(a);
  if (s === "paused") return disabledText(a.disabledReason);
  if (s === "error") return errorClassText(a.lastErrorClass);
  const value = a.lastValue === null ? undefined : `${formatValue(a.lastValue, d)} now`;
  if (s === "triggered") return [value, `triggered at ${shortTime(a.stateSince, nowMs)}`].filter(Boolean).join(" · ");
  // not drawn: an alert that has not been checked yet
  const checked = a.lastCheckedAt ? `checked ${relativeTime(Date.parse(a.lastCheckedAt), nowMs)}` : "not checked yet";
  return [value, checked].filter(Boolean).join(" · ");
}

/** The Last value cell of an `AlertRow`. */
export function lastValueCell(a: AlertView, d: JobDisplay | undefined | null, nowMs: number): { primary: string; secondary?: string } {
  const s = jobState(a);
  if (s === "paused") return { primary: "—", secondary: disabledText(a.disabledReason) };
  if (s === "error") return { primary: "Couldn't check", secondary: `${errorClassText(a.lastErrorClass)} (${a.failedChecks ?? 1}×)` };
  const primary = a.lastValue === null ? "—" : formatValue(a.lastValue, d);
  if (s === "triggered") return { primary, secondary: `since ${shortTime(a.stateSince, nowMs)}` };
  return a.lastCheckedAt ? { primary, secondary: `checked ${relativeTime(Date.parse(a.lastCheckedAt), nowMs)}` } : { primary };
}

/** The AlertBell of a widget: the worst state of its enabled alerts and the label that says it in words. `undefined` when it has no alert. */
export function bellOf(alerts: readonly Pick<AlertView, "enabled" | "state">[]): { state: "ok" | "triggered" | "error"; label: string } | undefined {
  if (alerts.length === 0) return undefined;
  const on = alerts.filter((a) => a.enabled);
  const triggered = on.filter((a) => a.state === "triggered").length;
  const errors = on.filter((a) => a.state === "error").length;
  if (errors > 0) return { state: "error", label: triggered > 0 ? `Alerts: ${triggered} triggered` : `Alerts: ${errors} can't be checked` };
  if (triggered > 0) return { state: "triggered", label: `Alerts: ${triggered} triggered` };
  return { state: "ok", label: "Alerts: all OK" };
}

/** Lists: alerts triggered, error, ok, paused; reports error, ok, paused; then by name. */
const ORDER: Record<JobStateKind, number> = { triggered: 0, error: 1, ok: 2, paused: 3 };
const REPORT_ORDER: Record<JobStateKind, number> = { error: 0, ok: 1, paused: 2, triggered: 1 };
export const byAlertOrder = (a: AlertView, b: AlertView) => ORDER[jobState(a)] - ORDER[jobState(b)] || a.name.localeCompare(b.name);
export const byReportOrder = (a: ReportView, b: ReportView) => REPORT_ORDER[jobState(a)] - REPORT_ORDER[jobState(b)] || a.name.localeCompare(b.name);

// ---- reports

const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_PLURAL = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];
export const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

/** The Schedule column: "Every day at 07:00", "Mondays at 08:30", "Mon–Fri at 08:30", "On the 1st at 09:00", "Last day of the month at 18:00". */
export function scheduleText(s: ReportSchedule): string {
  if (s.frequency === "monthly") return s.dayOfMonth === "last" ? `Last day of the month at ${s.time}` : `On the ${ordinal(s.dayOfMonth ?? 1)} at ${s.time}`;
  if (s.frequency === "daily") return `Every day at ${s.time}`;
  const days = [...(s.weekdays ?? [])].sort((a, b) => a - b);
  if (days.length === 7) return `Every day at ${s.time}`;
  if (days.join() === "1,2,3,4,5") return `Mon–Fri at ${s.time}`;
  if (days.length === 1) return `${DAY_PLURAL[days[0]! - 1]} at ${s.time}`;
  return `${days.map((d) => DAY_SHORT[d - 1]).join(", ")} at ${s.time}`;
}

/** "Today, 07:00" or "Nov 17, 08:30" in a time zone. */
export function dateTime(iso: string, nowMs: number, timeZone?: string): string {
  const tz = (() => {
    try {
      return timeZone ? new Intl.DateTimeFormat("en-US", { timeZone }).resolvedOptions().timeZone : undefined;
    } catch {
      return undefined;
    }
  })();
  const day = (ms: number) => new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "short", day: "numeric" }).format(ms);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(Date.parse(iso));
  const date = day(Date.parse(iso)) === day(nowMs) ? "Today" : new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(Date.parse(iso));
  return `${date}, ${time}`;
}

/** The Last sent cell of a `ReportRow`, from `lastRun` (the counts of that run, not the report's current `cards`). */
export function lastSentCell(r: ReportView, nowMs: number): { primary: string; secondary?: string } {
  const l = r.lastRun;
  if (!l) return { primary: "—" };
  const at = l.finishedAt ?? l.scheduledFor;
  if (l.status === "skipped") return { primary: l.skipReason === "missed" ? "Skipped: the service was down" : "Skipped" };
  if (l.status === "error") return { primary: `Failed ${dateTime(at, nowMs, r.timezone).replace(/^Today/, "today")}`, secondary: "No card could be read" };
  const c = l.cards;
  return c ? { primary: dateTime(at, nowMs, r.timezone), secondary: `${c.ok + c.noData} of ${c.ok + c.noData + c.unavailable} cards` } : { primary: dateTime(at, nowMs, r.timezone) };
}

// ---- webhooks

/** "hooks.example.test", or "alerts.example.test:8443". Never the path or the URL. */
export const hostText = (w: Pick<WebhookView, "host" | "port">) => (w.port === 443 ? w.host : `${w.host}:${w.port}`);
/** "2 alerts, 1 report", "1 alert", or "Not used". */
export function usedByText(u: WebhookView["usedBy"]): string {
  const parts = [u && u.alerts > 0 && plural(u.alerts, "alert", "alerts"), u && u.reports > 0 && plural(u.reports, "report", "reports")].filter(Boolean);
  return parts.length ? parts.join(", ") : "Not used";
}
const time = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const dayText = (iso: string, nowMs: number) => (new Date(iso).toDateString() === new Date(nowMs).toDateString() ? "today" : new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }));
/** The Secret column: "Created Nov 3", "Rotated Nov 12", "Rotated today · old secret valid until 14:20". */
export function secretText(w: WebhookView, nowMs: number): string {
  if (w.previousSecretUntil && Date.parse(w.previousSecretUntil) > nowMs && w.secretRotatedAt) return `Rotated ${dayText(w.secretRotatedAt, nowMs)} · old secret valid until ${time(Date.parse(w.previousSecretUntil))}`;
  if (w.secretRotatedAt) return `Rotated ${dayText(w.secretRotatedAt, nowMs)}`;
  return `Created ${dayText(w.createdAt, nowMs)}`;
}
/** "The old secret keeps working until <time tomorrow>." */
export const oldSecretLine = (until: string, nowMs: number) => `The old secret keeps working until ${new Date(until).toDateString() === new Date(nowMs).toDateString() ? "" : "tomorrow, "}${time(Date.parse(until))}.`;

// interim: waiting for the designer (6.5)
export const WEBHOOK_BLOCKED: Record<string, string> = {
  too_long: "This URL is too long.",
  invalid: "Enter the full address of the receiver, starting with https.",
  scheme: "Use an address that starts with https.",
  userinfo: "Leave the user name and password out of the URL.",
  query: "Leave the query (after ?) out of the URL.",
  host_is_ip: "Use a host name, not an IP address.",
  host_not_allowed: "This host isn't allowed on this server.",
  port_not_allowed: "This port isn't allowed on this server.",
};
// interim: waiting for the designer (6.5)
export const WEBHOOKS_OFF = "Webhooks are off on this server. An admin can turn them on by setting the allowed hosts.";

// ---- the drawn texts of the forms

export const EMAIL_OFF = "Email isn't set up on this server. An admin can turn it on.";
export const POINT_HINT = "The last point can still be filling up. The previous point is the last complete one.";
export const RESET_HINT = "Changing the value, point or condition resets the state to OK.";
export const nowHint = (value: string | undefined) => `${value === undefined ? "" : `Now ${value} on the card. `}The server reads the widget without dashboard filters, so its number can differ.`;
export const TRIGGER_HINT = "One odd reading won't notify anyone.";
export const QUIET_HINT = "A new trigger within this time changes the state but sends nothing.";
export const NO_DATA_HINT = "Three empty checks in a row put the alert in Error.";
export const CARDS_HINT = "Up to 12 cards. Charts and tables can't be in a report yet.";
export const PREVIEW_HINT = "What the next email will say, read now. Nothing was sent.";

/** The Run now result. Only "met" is drawn. */
export function runNowText(measure: string, r: { status: string; formatted: string | null; conditionMet: boolean; errorClass?: string }): { tone: "info" | "warning" | "error"; text: string } {
  if (r.status === "ok" && r.conditionMet) return { tone: "info", text: `${measure} is ${r.formatted ?? ""}. The condition is met. Nothing was sent: this was a dry run.` };
  // interim: waiting for the designer (6.4)
  if (r.status === "ok") return { tone: "info", text: `${measure} is ${r.formatted ?? ""}. The condition is not met. Nothing was sent: this was a dry run.` };
  // interim: waiting for the designer (6.4)
  if (r.status === "no_data") return { tone: "warning", text: "The widget returned no data. Nothing was sent: this was a dry run." };
  // interim: waiting for the designer (6.4)
  return { tone: "error", text: `Couldn't check: ${errorClassText(r.errorClass)}. Nothing was sent: this was a dry run.` };
}

// interim: waiting for the designer (6.4)
const RESULT_WORD = { sent: "sent", failed: "failed", blocked: "blocked" } as const;
/** The per-channel results of Send test, matched to the recipients and destinations by order (a result names no address). */
export function testResultLines(results: readonly TestResult[], recipients: readonly string[], webhookNames: readonly string[]): { tone: "success" | "warning" | "error"; lines: string[] } {
  let e = 0;
  let w = 0;
  // interim: waiting for the designer (6.4)
  const lines = results.map((r) => `${r.channel === "email" ? (recipients[e++] ?? "Email") : (webhookNames[w++] ?? "Webhook")}: ${RESULT_WORD[r.status] ?? r.status}`);
  const sent = results.filter((r) => r.status === "sent").length;
  return { tone: sent === results.length ? "success" : sent === 0 ? "error" : "warning", lines };
}

// ---- server answers

/** The form field a JSON Pointer of a `400` issue or a `422` names, and the index in a list (`/recipients/2`). */
export function fieldOf(path: string): { field: string; index?: number } | undefined {
  const parts = path.split("/").slice(1);
  const index = parts[1] !== undefined && /^\d+$/.test(parts[1]) ? Number(parts[1]) : undefined;
  const key = parts[0] === "condition" ? "threshold" : parts[0] === "schedule" ? (parts[1] ?? "schedule") : parts[0];
  if (!key) return undefined;
  return { field: key, ...(index !== undefined && { index }) };
}

/** The fixed sentence under a field; the server's message is never shown as it is. */
export const FIELD_TEXT: Record<string, string> = {
  name: "Enter a name of 1 to 80 characters on one line.",
  threshold: "Enter a number.",
  everyMinutes: "Choose how often the server checks.",
  recipients: "Add at least one address or one webhook.",
  webhookIds: "Pick up to 3 webhooks.",
  forChecks: "Choose from 1 to 10 checks.",
  cooldownMinutes: "Choose a quiet time.",
  renotifyMinutes: "Choose a reminder that isn't shorter than the quiet time.",
  onNoData: "Choose what no data means.",
  measure: "Choose a value of the chart.",
  point: "Choose a point.",
  widgetIds: "Pick from 1 to 12 KPI cards.",
  weekdays: "Pick at least one day",
  time: "Enter a time as HH:MM, like 08:30.",
  timezone: "Choose a time zone.",
  dayOfMonth: "Choose a day of the month.",
  frequency: "Choose how often it repeats.",
  url: "Enter the full address of the receiver, starting with https.",
};

/** A refusal that has no field: the `Notice` above the footer. */
export function refusalText(e: unknown, kind: "alert" | "report" | "webhook" = "alert"): { tone: "warning" | "error"; text: string } {
  if (e instanceof ApiError && e.status === 429) return { tone: "warning", text: retryText(e) };
  const channel = e instanceof ApiError ? e.body?.["channel"] : undefined;
  return {
    tone: "error",
    text: errorText(e, {
      jobs_limit: "This server holds as many alerts and reports as it allows. Delete one to add another.",
      webhooks_limit: "This server holds 20 destinations, the most it allows. Delete one to add another.",
      access_lost: "Its creator can no longer edit this dashboard, so a test can't be sent. Save it to take it over.",
      channel_unavailable: channel === "webhook" ? "Webhooks aren't set up on this server." : "Email isn't set up on this server.",
      not_alertable: "Only a KPI card or a line chart can have an alert.",
      not_reportable: "Only KPI cards can be in a report.",
      alert_not_found: "This alert no longer exists.",
      report_not_found: "This report no longer exists.",
      webhook_not_found: "This destination no longer exists.",
      dashboard_not_found: "This dashboard no longer exists.",
      widget_not_found: "This widget is no longer on the dashboard.",
      forbidden: kind === "webhook" ? "Only an admin can change destinations." : "You can't change this dashboard.",
      "400": "Some fields are not valid.",
    }),
  };
}

/** A `429`: when to try again, from `retry-after`. */
export function retryText(e: ApiError): string {
  const s = e.retryAfter;
  const wait = s === undefined ? "in a moment" : s < 60 ? `in ${Math.max(1, Math.ceil(s))} ${Math.ceil(s) <= 1 ? "second" : "seconds"}` : `in ${Math.ceil(s / 60)} ${Math.ceil(s / 60) === 1 ? "minute" : "minutes"}`;
  return e.code === "budget_exceeded" ? `The query budget of this source is used up. Try again ${wait}.` : `Too many runs and tests. Try again ${wait}.`;
}

/** The stored channels that are not available now (`warnings`): which one is off. */
export const warningText = (w: { channel: "email" | "webhook" }) => (w.channel === "email" ? "Email isn't set up on this server, so this sends no email." : "Webhooks are off on this server, so this posts to no webhook.");

/** A field error of a recipient that the server refused: the drawn messages. */
export const recipientText = (code: string | undefined, domains: readonly string[]) => (code === "recipient_not_allowed" && domains.length > 0 ? RECIPIENT_MESSAGES.domains(domains) : RECIPIENT_MESSAGES.plain);

/** Errors of a server answer, by field; what has no field is `notice`. */
export function serverErrors(e: unknown, kind: "alert" | "report" | "webhook", domains: readonly string[] = []): { fields: Record<string, string>; indexes: Record<string, number[]>; notice?: { tone: "warning" | "error"; text: string } } {
  const fields: Record<string, string> = {};
  const indexes: Record<string, number[]> = {};
  const add = (path: string, code?: string) => {
    const f = fieldOf(path);
    if (!f) return false;
    if (f.index !== undefined) (indexes[f.field] ??= []).push(f.index);
    fields[f.field] ??= f.field === "recipients" && f.index !== undefined ? recipientText(code, domains) : (FIELD_TEXT[f.field] ?? "Check this field.");
    return true;
  };
  if (e instanceof ApiError && e.status === 400 && Array.isArray(e.body?.["issues"])) {
    const issues = (e.body["issues"] as { path?: unknown }[]).filter((i) => typeof i?.path === "string");
    const placed = issues.map((i) => add(i.path as string)).some(Boolean);
    if (placed) return { fields, indexes };
  }
  if (e instanceof ApiError && e.status === 422 && typeof e.body?.["path"] === "string" && add(e.body["path"], e.code)) return { fields, indexes };
  if (e instanceof ApiError && kind === "webhook") {
    if (e.code === "webhook_blocked") return { fields: { url: WEBHOOK_BLOCKED[String(e.body?.["reason"])] ?? WEBHOOK_BLOCKED["invalid"]! }, indexes };
    if (e.code === "channel_unavailable") return { fields: { url: WEBHOOKS_OFF }, indexes };
    if (e.code === "webhook_name_taken") return { fields: { name: "A destination has this name. Choose another." }, indexes };
  }
  return { fields, indexes, notice: refusalText(e, kind) };
}

export const DELETE_ALERT = (name: string) => ({
  // interim: waiting for the designer (6.5)
  title: `Delete ${name}?`,
  // interim: waiting for the designer (6.5)
  text: "It stops checking and its history is deleted. This can’t be undone.",
});
export const DELETE_REPORT = (name: string) => ({
  // interim: waiting for the designer (6.5)
  title: `Delete ${name}?`,
  // interim: waiting for the designer (6.5)
  text: "No more emails are sent and its history is deleted. This can’t be undone.",
});
export const DELETE_WEBHOOK = (name: string) => ({
  // interim: waiting for the designer (6.5)
  title: `Delete ${name}?`,
  // interim: waiting for the designer (6.5)
  text: "Alerts and reports can no longer post to it. This can’t be undone.",
});
// interim: waiting for the designer (6.5)
export const IN_USE_TEXT = "It can't be deleted while these use it. Remove it from them first:";
// interim: waiting for the designer (6.5)
export const ROTATED_TITLE = "Secret rotated";
// interim: waiting for the designer (6.6)
export const REPORTS_EMPTY_LINE = "A report emails the KPI cards of a dashboard on a schedule.";
// interim: waiting for the designer (6.6)
export const ALERTS_EMPTY_WITH_REPORTS = { heading: "No alerts yet", body: "Open a dashboard, select a KPI card or a line chart, and add an alert in its Alerts tab." };
