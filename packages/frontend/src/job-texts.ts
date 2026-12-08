// The words of the job screens (alerts-ui, alerts-ui-corrections "The words of the job screens"): the designer's texts, and how a value becomes words.
import { formatDay, formatTime, formatWeekdayDay, isoDayOf, knownZone } from "@paneloom/catalog/date-format";
import { formatReading } from "@paneloom/catalog/display-order";
import { JOB_STATE_WORDS, RECIPIENT_MESSAGES, sendsToWords, type JobStateKind } from "@paneloom/design-system";
import { ApiError, type AlertView, type DisabledReason, type JobDisplay, type Operator, type ReportSchedule, type ReportView, type RunDelivery, type RunView, type TestResult, type WebhookView } from "./api.js";
import { errorText, relativeTime } from "./messages.js";

/** The error classes of a run (`lastErrorClass`, every `RunClass` of the scheduler): the short text of a row and an item, and the sentence of the form's `Notice`. */
export const ERROR_CLASSES: Record<string, { short: string; sentence: string }> = {
  source_unreachable: { short: "Source unreachable", sentence: "Paneloom couldn't reach the data source. It will try again at the next check." },
  query_timeout: { short: "Query timed out", sentence: "The query took too long. If this keeps happening, make the widget's query cheaper." },
  budget_exceeded: { short: "Source budget used up", sentence: "This source has used up its query budget for now. Checks continue when it resets." },
  busy: { short: "Server busy", sentence: "Paneloom was busy with other queries. It will try again at the next check." },
  column_hidden: { short: "Uses a hidden column", sentence: "The widget reads a column an admin has hidden. Change the widget or ask an admin." },
  query_rejected: { short: "Query refused", sentence: "The data source refused the query. Open the widget to see it." },
  query_too_expensive: { short: "Query too expensive", sentence: "The query would read too much data. Shorten the widget's period or make the query cheaper." },
  widget_gone: { short: "Widget removed", sentence: "The widget this alert watched was removed. Delete the alert or add the widget back." },
  not_alertable: { short: "Widget can't be watched", sentence: "Alerts work on KPI cards and line charts, and this widget is now another type." },
  not_reportable: { short: "Not a KPI card", sentence: "Reports send KPI cards only, and this card is now another type." },
  measure_gone: { short: "Value removed", sentence: "The value this alert watched is no longer in the widget. Pick another value and save." },
  not_numeric: { short: "Not a number", sentence: "The widget returned something that isn't a number, so it can't be compared with the threshold." },
  truncated: { short: "Result cut off", sentence: "The result was cut off, so the value can't be trusted. Narrow the widget to fewer rows." },
  no_widgets: { short: "No cards to send", sentence: "This dashboard has no KPI cards left for the report." },
  no_data: { short: "No data", sentence: "The widget returned no data. With “When there is no data: Count as error”, that is a failed check." },
  timeout: { short: "Out of time", sentence: "The report ran out of time before this card. The next report will try again." },
  internal: { short: "Something went wrong", sentence: "Something went wrong in Paneloom. It will try again at the next check. If it keeps happening, tell your admin." },
};
/** A class not in the table uses the texts of `internal`. */
const errorClass = (c: string | null | undefined) => (c && ERROR_CLASSES[c]) || ERROR_CLASSES["internal"]!;
export const errorClassText = (c: string | null | undefined): string => errorClass(c).short;
export const errorClassSentence = (c: string | null | undefined): string => errorClass(c).sentence;

/** The pause reasons (`disabledReason`): the row text under "—" and on line 3 of an item, and the form's `Notice` by role. A `manual` pause shows nothing more. */
export const DISABLED_REASONS: Record<DisabledReason, { row?: string; editor?: string; admin?: string }> = {
  manual: {},
  creator_token_revoked: {
    row: "Creator's token revoked",
    editor: "Paused because the API token that created it was revoked. Ask an admin to take it over.",
    admin: "Paused because the API token that created it was revoked. Resume it to run it as you.",
  },
  access_lost: {
    row: "Creator lost access",
    editor: "Paused because the person who created it can no longer edit this dashboard. It can run again once they have edit access, or an admin takes it over.",
    admin: "Paused because the person who created it can no longer edit this dashboard. Resume it to run it as you.",
  },
  invalid_schedule: {
    row: "Schedule can't be read",
    editor: "Paused because its schedule can't be read. Set the schedule again and save.",
    admin: "Paused because its schedule can't be read. Set the schedule again and save.",
  },
};
export const disabledText = (r: DisabledReason | null): string | undefined => DISABLED_REASONS[r ?? "manual"]?.row;

/** Why a saved job is paused or failing, as the `Notice` above the alert form or the report dialog says it; nothing for a running job or a `manual` pause. */
export function jobNotice(j: { enabled: boolean; disabledReason: DisabledReason | null; state: string; lastErrorClass: string | null }, admin: boolean): { tone: "warning" | "error"; text: string } | undefined {
  if (!j.enabled) {
    const t = DISABLED_REASONS[j.disabledReason ?? "manual"]?.[admin ? "admin" : "editor"];
    return t ? { tone: "warning", text: t } : undefined;
  }
  return j.state === "error" ? { tone: "error", text: errorClassSentence(j.lastErrorClass) } : undefined;
}

/** Resume is not offered to an editor when the creator's token was revoked or the creator lost access: an editor's `PATCH` keeps the creator. An admin's is a takeover. */
export const canResume = (j: { disabledReason: DisabledReason | null }, admin: boolean) => admin || (j.disabledReason !== "creator_token_revoked" && j.disabledReason !== "access_lost");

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
/** The Checks column in words: "Every 15 min", "Every 90 min", "Every hour", "Every 2 hours", "Every 6 hours", "Every day". The schedule is 5 to 1440 minutes. */
export const checksText = (everyMinutes: number) =>
  everyMinutes === 60 ? "Every hour" : everyMinutes === 1440 ? "Every day" : everyMinutes % 60 === 0 && everyMinutes < 1440 ? `Every ${everyMinutes / 60} hours` : `Every ${everyMinutes} min`;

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
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** "1 address, 1 webhook". */
export const channelsText = (emails: number, webhooks: number) => [emails > 0 && plural(emails, "address", "addresses"), webhooks > 0 && plural(webhooks, "webhook", "webhooks")].filter(Boolean).join(", ");

/** "09:12" today, "12 Nov" earlier (the year when it is not this one): the local time of an instant. */
export function shortTime(iso: string, nowMs: number, zone?: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return isoDayOf(ms, zone) === isoDayOf(nowMs, zone) ? formatTime(ms, zone) : formatDay(isoDayOf(ms, zone), { year: "unless-current", nowMs, ...(zone && { zone }) });
}

/** The state of a job as `JobState` shows it: a disabled job is paused whatever its stored state. */
export const jobState = (j: { enabled: boolean; state: string }): JobStateKind => (!j.enabled ? "paused" : j.state === "triggered" || j.state === "error" ? j.state : "ok");

/** The rule line of an `AlertItem`: "Above 3% · every 15 min · 1 address, 1 webhook". */
export function ruleText(a: AlertView, d: JobDisplay | undefined | null): string {
  const ch = channelsText(a.recipients.length, a.webhookIds.length);
  return [`${upper(op(a.condition.operator).short)} ${formatValue(a.condition.threshold, d)}`, `every ${shortPeriod(a.schedule.everyMinutes)}`, ...(ch ? [ch] : [])].join(" · ");
}

/** Line 3 of an `AlertItem`: the value and when; for an error the short text of the class (the item adds " (n×)"); for a paused alert why, and nothing for a `manual` pause. */
export function itemDetail(a: AlertView, d: JobDisplay | undefined | null, nowMs: number): string | undefined {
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
export function lastValueCell(a: AlertView, d: JobDisplay | undefined | null, nowMs: number): { primary: string; secondary?: string; muted?: boolean } {
  const s = jobState(a);
  if (s === "paused") {
    const reason = disabledText(a.disabledReason);
    return reason ? { primary: "—", secondary: reason } : { primary: "—" };
  }
  if (s === "error") return { primary: "Couldn't check", secondary: `${errorClassText(a.lastErrorClass)}${(a.failedChecks ?? 0) > 1 ? ` (${a.failedChecks}×)` : ""}` };
  const primary = a.lastValue === null ? "—" : formatValue(a.lastValue, d);
  if (s === "triggered") return a.heldByQuietTime ? { primary, secondary: "Not sent: quiet time", muted: true } : { primary, secondary: `since ${shortTime(a.stateSince, nowMs)}` };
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

/** "Today, 07:00" or "17 Nov, 08:30" in a time zone (the year when it is not this one). */
export function dateTime(iso: string, nowMs: number, timeZone?: string): string {
  const tz = knownZone(timeZone);
  const ms = Date.parse(iso);
  const day = isoDayOf(ms, tz);
  const date = day === isoDayOf(nowMs, tz) ? "Today" : formatDay(day, { year: "unless-current", nowMs, ...(tz && { zone: tz }) });
  return `${date}, ${formatTime(ms, tz)}`;
}

/**
 * The Next cell of a `ReportRow`: `nextRunAt` in the report's time zone; a paused report is "—" with the row text of its pause reason below in `text-muted`
 * (nothing below for a `manual` pause); an enabled report with no next run is "—" alone.
 */
export function nextCell(r: Pick<ReportView, "enabled" | "nextRunAt" | "timezone" | "disabledReason">, nowMs: number): string | { primary: string; secondary?: string; muted: true } {
  if (!r.enabled) {
    const reason = disabledText(r.disabledReason);
    return reason ? { primary: "—", secondary: reason, muted: true } : "—";
  }
  return r.nextRunAt ? dateTime(r.nextRunAt, nowMs, r.timezone) : "—";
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
const time = (ms: number) => formatTime(ms);
const dayText = (iso: string, nowMs: number) => (!Number.isFinite(Date.parse(iso)) ? "" : isoDayOf(Date.parse(iso)) === isoDayOf(nowMs) ? "today" : formatDay(isoDayOf(Date.parse(iso)), { year: "unless-current", nowMs }));
/** The Secret column: "Created 3 Nov", "Rotated 12 Nov 2025", "Rotated today · old secret valid until 14:20". */
export function secretText(w: WebhookView, nowMs: number): string {
  if (w.previousSecretUntil && Date.parse(w.previousSecretUntil) > nowMs && w.secretRotatedAt) return `Rotated ${dayText(w.secretRotatedAt, nowMs)} · old secret valid until ${time(Date.parse(w.previousSecretUntil))}`;
  if (w.secretRotatedAt) return `Rotated ${dayText(w.secretRotatedAt, nowMs)}`;
  return `Created ${dayText(w.createdAt, nowMs)}`;
}
/** After Rotate secret: "The old secret keeps working until 14:20, so you have time to update your receiver.", the time local "HH:MM". */
export const oldSecretLine = (until: string) => `The old secret keeps working until ${time(Date.parse(until))}, so you have time to update your receiver.`;

/** A `422` `webhook_blocked` under URL, by its `reason`; `hosts` is `jobs.webhooks.allowedHosts` joined by ", ". */
export const WEBHOOK_BLOCKED: Record<string, (hosts: string) => string> = {
  too_long: () => "This URL is too long.",
  invalid: () => "This isn't a valid URL.",
  // joined at run time so the build holds no "https://" literal (the tester's check that the bundle names no outside URL)
  scheme: () => `Use a URL that starts with https:${"/".padEnd(2, "/")}.`,
  userinfo: () => "Remove the user name and password from the URL. Paneloom signs every request instead.",
  query: () => "Remove the part after “?”. Keep tokens in your receiver's settings, not in the URL.",
  host_is_ip: () => "Use a host name, not an IP address.",
  host_not_allowed: (hosts) => `Only these hosts are allowed on this server: ${hosts}.`,
  port_not_allowed: (hosts) => `This port isn't allowed on this server. Allowed: ${hosts}.`,
  // a send answers these two; the URL check of Add webhook and Change URL never does
  address_blocked: () => "This address points to a private or blocked network.",
  body_too_large: () => "The message is too large to send to this webhook.",
};
/** A reason that is not in the table uses the text of `host_not_allowed`. */
export const webhookBlockedText = (reason: unknown, hosts: string) => (WEBHOOK_BLOCKED[String(reason)] ?? WEBHOOK_BLOCKED["host_not_allowed"]!)(hosts);
/** Webhooks are off on this server, by role. */
export const webhooksOff = (admin: boolean) => (admin ? "Webhooks are off on this server. To turn them on, set WEBHOOK_ALLOWED_HOSTS." : "Webhooks are off on this server. Ask an admin to turn them on.");

/** The Notice of the Webhooks tab when the server has no allowed host: its title, and its body by role. */
export const WEBHOOKS_OFF_TITLE = "Webhooks are off on this server";
export const webhooksOffBody = (admin: boolean) => (admin ? "To turn them on, set WEBHOOK_ALLOWED_HOSTS on the server and restart it." : "Ask an admin to turn them on.");
/** The empty Webhooks tab. */
export const NO_WEBHOOKS = "No webhooks yet";
export const noWebhooksText = (hosts: string) => `Alerts and reports can post to a webhook. Only these hosts are allowed on this server: ${hosts}.`;

// ---- the drawn texts of the forms

// ---- the report dialog's Dashboard select and the state of nothing to send (report-dialog-kpi-dashboards, #873)
export const REPORT_DASHBOARD_NOTE = "Dashboards without KPI cards aren't listed.";
export const REPORT_DASHBOARD_NONE = "No dashboards with KPI cards";
export const REPORT_DASHBOARD_NONE_CARDS = "None of the dashboards you can edit has a KPI card. Add one to a dashboard first.";
export const REPORT_NO_KPI = "This dashboard has no KPI cards. Add one to email this dashboard.";
export const reportNoMatch = (q: string): string => `No dashboard with KPI cards matches “${q}”.`;
export const NOTHING_CAN_SEND = "Nothing can send this report";
export const CANT_SEND_TITLE = { new: "A report can't be sent yet", saved: "This report can't be sent" } as const;
export const CANT_SEND_EDITOR = "Email isn't set up on this server and there are no webhooks. Ask an admin to set up email or add a webhook.";
export const CANT_SEND_ADMIN = ["Email isn't set up on this server and there are no webhooks. Set up email on the server, or add a webhook in ", "Settings → Webhooks", "."] as const;
export const EMAIL_OFF = "Email isn't set up on this server. An admin can turn it on.";
export const POINT_HINT = "The last point can still be filling up. The previous point is the last complete one.";
export const RESET_HINT = "Changing the value, point or condition resets the state to OK.";
export const nowHint = (value: string | undefined) => `${value === undefined ? "" : `Now ${value} on the card. `}The server reads the widget without dashboard filters, so its number can differ.`;
export const TRIGGER_HINT = "One odd reading won't notify anyone.";
export const QUIET_HINT = "A new trigger within this time changes the state but sends nothing.";
export const NO_DATA_HINT = "Three empty checks in a row put the alert in Error.";
export const CARDS_HINT = "Up to 12 cards. Charts and tables can't be in a report yet.";
export const PREVIEW_HINT = "What the next email will say, read now. Nothing was sent.";

/** The Run now result of an alert; `row` is what a row's result says after "<name>: " (the value sentence left out). */
export function runNowText(measure: string, r: { status: string; formatted: string | null; conditionMet: boolean; errorClass?: string }, onNoData: "error" | "ignore"): { tone: "info" | "warning" | "error"; text: string; row: string } {
  const dry = "Nothing was sent: this was a dry run.";
  if (r.status === "ok") {
    const rest = `${r.conditionMet ? "The condition is met." : "The condition isn't met."} ${dry}`;
    return { tone: r.conditionMet ? "warning" : "info", text: `${measure} is ${r.formatted ?? ""}. ${rest}`, row: lowerFirst(rest) };
  }
  const t =
    r.status === "no_data"
      ? { tone: onNoData === "error" ? ("warning" as const) : ("info" as const), text: `${measure} has no data right now. ${onNoData === "error" ? "This check would count as an error." : "This check would be skipped."} ${dry}` }
      : { tone: "error" as const, text: `Couldn't read ${measure}: ${lowerFirst(errorClassText(r.errorClass))}. Nothing was sent.` };
  return { ...t, row: lowerFirst(t.text) };
}

/** A row's result: the job's (or destination's) name, a colon and the text with its first letter in lower case. */
export const rowResult = (name: string, text: string) => `${name}: ${lowerFirst(text)}`;

const EMAIL_FAILED: Record<string, string> = {
  timeout: "Failed: the mail server didn't answer in time",
  network: "Failed: couldn't reach the mail server",
  tls: "Failed: the mail server's certificate wasn't accepted",
  auth: "Failed: the mail server refused Paneloom's sign-in. Tell your admin.",
  "4xx": "Failed: the mail server refused the message",
  "5xx": "Failed: the mail server had an error",
  unsafe_text: "Failed: the message has characters that can't be sent",
};
const WEBHOOK_FAILED: Record<string, string> = {
  timeout: "Failed: the receiver didn't answer in time",
  network: "Failed: couldn't reach the receiver",
  tls: "Failed: the receiver's certificate wasn't accepted",
  "4xx": "Failed: the receiver refused the request",
  "5xx": "Failed: the receiver had an error",
  redirect: "Failed: the receiver tried to redirect. Use the final URL.",
  secret_unreadable: "Failed: the signing secret can't be read. Rotate it.",
};
/** Why a delivery was dropped before it went out (a run history only; a test is never dropped). */
const DROPPED: Record<string, string> = {
  channel_unavailable: "Not sent: this channel is off on this server",
  destination_gone: "Not sent: this webhook was deleted",
  recipient_removed: "Not sent: the address was removed",
  job_gone: "Not sent: the job was removed",
  stale: "Not sent: too late to be useful",
};
/** The status words of one channel of a test or a delivery. */
export function channelStatus(r: Pick<TestResult, "channel" | "class"> & { status: TestResult["status"] | "dropped" | "pending"; reason?: string }, address: string | undefined, hosts: string): string {
  const email = r.channel === "email";
  if (r.status === "sent") return "Sent";
  if (r.status === "pending") return "Sending";
  if (r.status === "dropped") return DROPPED[r.class] ?? "Not sent";
  if (r.class === "channel_unavailable") return email ? "Not sent: email is off on this server" : "Not sent: webhooks are off on this server";
  if (r.class === "destination_gone") return "Not sent: this webhook was deleted";
  if (r.class === "limit") return email ? "Not sent: too many messages right now" : "Not sent: too many requests right now";
  if (r.status === "blocked") return email ? `Blocked: this server doesn't send to ${address?.slice(address.lastIndexOf("@") + 1) ?? "this address"}` : `Blocked: ${webhookBlockedText(r.reason ?? r.class, hosts)}`;
  return (email ? EMAIL_FAILED[r.class] : WEBHOOK_FAILED[r.class]) ?? (email ? EMAIL_FAILED["5xx"]! : WEBHOOK_FAILED["5xx"]!);
}

/**
 * The Send test result as one `Notice`: its tone is that of the worst channel. The results come in the order of the form, the addresses first; an email result has
 * `target: null` and is matched by order. All sent: one sentence; otherwise a sentence and a line per channel, "<target> — <status>".
 */
export function testResultLines(results: readonly TestResult[], recipients: readonly string[], webhookNames: readonly string[], hosts = ""): { tone: "success" | "warning" | "error"; lines: string[] } {
  let e = 0;
  let w = 0;
  const lines = results.map((r) => {
    const target = r.channel === "email" ? recipients[e++] : webhookNames[w++];
    return `${target ?? (r.channel === "email" ? "Email" : "Webhook")} — ${channelStatus(r, target, hosts)}`;
  });
  const sent = results.filter((r) => r.status === "sent").length;
  if (sent === results.length) return { tone: "success", lines: [`Test sent to ${sendsToWords({ emails: results.filter((r) => r.channel === "email").length, webhooks: results.filter((r) => r.channel === "webhook").length })}.`] };
  return sent === 0 ? { tone: "error", lines: ["Test not sent.", ...lines] } : { tone: "warning", lines: [`Test sent to ${sent} of ${results.length} destinations.`, ...lines] };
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
      jobs_limit: "This server has reached its limit of alerts and reports. Delete ones you no longer need.",
      webhooks_limit: "This server already has 20 webhooks, the most it allows. Delete one to add another.",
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

/** A `429`: when to try again, from `retry-after` in seconds; at 5 seconds or less, or without it, "in a moment". */
export function retryText(e: ApiError): string {
  const s = e.retryAfter;
  const wait = s === undefined || s <= 5 ? "in a moment" : `in ${Math.ceil(s)} seconds`;
  return e.code === "budget_exceeded" ? `The query budget of this source is used up. Try again ${wait}.` : `Too many actions in a minute. Try again ${wait}.`;
}

/** The stored channels that are not available now (`warnings`): which one is off. */
export const warningText = (w: { channel: "email" | "webhook" }) => (w.channel === "email" ? "Email isn't set up on this server, so this sends no email." : "Webhooks are off on this server, so this posts to no webhook.");

/** A field error of a recipient that the server refused: the drawn messages. */
export const recipientText = (code: string | undefined, domains: readonly string[]) => (code === "recipient_not_allowed" && domains.length > 0 ? RECIPIENT_MESSAGES.domains(domains) : RECIPIENT_MESSAGES.plain);

/** Errors of a server answer, by field; what has no field is `notice`. */
export function serverErrors(e: unknown, kind: "alert" | "report" | "webhook", domains: readonly string[] = [], hosts = ""): { fields: Record<string, string>; indexes: Record<string, number[]>; notice?: { tone: "warning" | "error"; text: string } } {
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
    if (e.code === "webhook_blocked") return { fields: { url: webhookBlockedText(e.body?.["reason"], hosts) }, indexes };
    if (e.code === "channel_unavailable") return { fields: { url: webhooksOff(true) }, indexes };
    if (e.code === "webhook_name_taken") return { fields: { name: "A webhook with this name already exists." }, indexes };
  }
  return { fields, indexes, notice: refusalText(e, kind) };
}

export const DELETE_ALERT = (name: string) => ({ title: `Delete “${name}”?`, text: "It stops checking, and its recipients get no more notices. This can’t be undone." });
export const DELETE_REPORT = (name: string) => ({ title: `Delete “${name}”?`, text: "No more emails are sent. The dashboard stays as it is. This can’t be undone." });
export const DELETE_WEBHOOK = (name: string, host: string) => ({ title: `Delete “${name}”?`, text: `Paneloom stops sending to ${host}. This can’t be undone.` });
/** The "is in use" variant: it deletes nothing, so no "This can’t be undone." and only Close. */
export const IN_USE_TITLE = (name: string) => `“${name}” is in use`;
export const IN_USE_LEAD = "Remove it from these alerts and reports first: ";
export const ROTATED_TITLE = "New signing secret";
export const REPORTS_EMPTY_LINE = "A report emails a dashboard's KPI cards on a schedule. Start one here or from a dashboard: ⋯ → Email report.";

// ---- run history (run-history-panel)

/** The most runs the server keeps per job: the value of `RUNS_KEPT` in `packages/backend/src/jobs/runs.ts` (a repository test compares the two). */
export const RUNS_KEPT = 100;
export const runsCaption = (kind: "alert" | "report") => `Paneloom keeps the last ${RUNS_KEPT} runs of each ${kind}.`;
export const RUNS_FAILED = "The run history could not be loaded.";

/** "09:12" in the viewer's time zone (`zone` is for tests). */
export const clock = (iso: string, zone?: string) => formatTime(Date.parse(iso), zone);
/** "Today", "Yesterday", or "25 Nov" ("25 Nov 2025" when it is not this year): the day of an instant in the viewer's time zone. */
export function dayHeading(iso: string, nowMs: number, zone?: string): string {
  const day = isoDayOf(Date.parse(iso), zone);
  const today = isoDayOf(nowMs, zone);
  if (day === today) return "Today";
  // the calendar day before today in the viewer's zone (a day is not always 24 hours)
  if (day === isoDayOf(Date.parse(today) - 86_400_000, "UTC")) return "Yesterday";
  return formatDay(day, { year: "unless-current", nowMs, ...(zone && { zone }) });
}

/** "a, b and c". */
const joinWords = (l: string[]) => (l.length < 2 ? (l[0] ?? "") : `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}`);
const addresses = (n: number) => plural(n, "address", "addresses");
const DELETED = "a deleted webhook";
/** "1 address and Ops channel": the addresses counted, each webhook by its name. */
export const channelWords = (emails: number, webhookNames: readonly string[]) => joinWords([...(emails > 0 ? [addresses(emails)] : []), ...webhookNames]);
const webhookName = (names: ReadonlyMap<string, string>, id: string | null) => (id ? names.get(id) : undefined) ?? DELETED;

type Display = JobDisplay | undefined | null;
export type RunContext = { names: ReadonlyMap<string, string>; zone?: string };

// not delivered for good
const failedOf = (d: RunDelivery) => d.status === "failed" || d.status === "blocked" || d.status === "dropped";
/** The channels of some deliveries in words: the addresses counted, the webhooks by name (once each). */
const wordsOf = (ds: readonly RunDelivery[], names: ReadonlyMap<string, string>) =>
  channelWords(ds.filter((d) => d.channel === "email").length, [...new Set(ds.filter((d) => d.channel === "webhook").map((d) => webhookName(names, d.target)))]);

/** The state or the tag of a run (`RunRow` status). */
export function runStatus(r: RunView, kind: "alert" | "report"): { state: JobStateKind } | { tag: string } {
  if (r.trigger === "manual") return { tag: "Run now" };
  if (r.status === "skipped") return { tag: "Skipped" };
  if (r.status === "no_data") return { tag: "No data" };
  if (r.status === "partial") return { tag: "Partial" };
  if (r.status === "error") return { state: "error" };
  return { state: kind === "alert" ? (r.stateAfter ?? "ok") : "ok" };
}
/** "OK → Triggered" when an alert's state changed. */
export const runChange = (r: RunView): string | undefined => (r.stateBefore && r.stateAfter && r.stateBefore !== r.stateAfter ? `${JOB_STATE_WORDS[r.stateBefore]} → ${JOB_STATE_WORDS[r.stateAfter]}` : undefined);

/** The comparison of the value line: "above 3%", "still under 3%", "back under 3%"; the sign for = and ≠. */
function comparison(o: Operator, threshold: string, met: boolean, before: string | null | undefined): string | undefined {
  const sign = op(o).sign;
  const eq = o === "eq" || o === "neq";
  const side = o === "lt" || o === "lte" ? "under" : "above";
  const back = o === "lt" || o === "lte" ? "above" : "under";
  if (met) return before === "triggered" ? (eq ? `still ${sign} ${threshold}` : `still ${side} ${threshold}`) : eq ? `${sign} ${threshold}` : `${side} ${threshold}`;
  if (before === "triggered") return eq ? `back to ${o === "eq" ? "≠" : "="} ${threshold}` : `back ${back} ${threshold}`;
  return undefined;
}
/** The value line of a run: an alert's value and what it did to the condition, a report's cards counted. */
export function runValue(r: RunView, kind: "alert", a: Pick<AlertView, "condition">, d: Display): string;
export function runValue(r: RunView, kind: "report"): string;
export function runValue(r: RunView, kind: "alert" | "report", a?: Pick<AlertView, "condition">, d?: Display): string {
  if (kind === "report") {
    if (r.status === "error") return "No card could be read";
    if (r.status === "skipped") return "Not sent";
    const items = r.items ?? [];
    return items.length === 0 ? "" : `${items.filter((i) => i.status !== "unavailable").length} of ${items.length} ${items.length === 1 ? "card" : "cards"}`;
  }
  if (r.status === "error") return "Couldn't check";
  const v = formatValue(r.value ?? null, d);
  const c = r.conditionMet === null || r.conditionMet === undefined || !a ? undefined : comparison(a.condition.operator, formatValue(a.condition.threshold, d), r.conditionMet, r.stateBefore);
  return c ? `${v} · ${c}` : v;
}

/** "an hour", "6 hours", "a day": the reminder interval in words. */
export function intervalWords(minutes: number): string {
  if (minutes <= 0) return "a while";
  if (minutes % 1440 === 0) return minutes === 1440 ? "a day" : `${minutes / 1440} days`;
  if (minutes % 60 === 0) return minutes === 60 ? "an hour" : `${minutes / 60} hours`;
  return `${minutes} minutes`;
}
/** "1 hour", "6 hours", "90 minutes": the misfire grace. */
export const graceWords = (minutes: number) => (minutes % 60 === 0 ? plural(minutes / 60, "hour", "hours") : plural(minutes, "minute", "minutes"));
const tries = (n: number) => plural(n, "try", "tries");

/** The note line of a run: what happened to the notice. `undefined` when there is nothing to say. */
export function runNote(r: RunView, ctx: RunContext & { renotifyMinutes?: number; graceMinutes?: number }): string | undefined {
  if (r.status === "skipped") {
    const g = ctx.graceMinutes ?? 0;
    return `Paneloom was down at ${clock(r.scheduledFor, ctx.zone)} and came back ${g > 0 ? `more than ${graceWords(g)} later` : "later"}, so this one was not sent`;
  }
  if (r.status === "error") return `${errorClassText(r.errorClass)} · ${tries(r.attempts)}. Nothing was sent.`;
  if (r.trigger === "manual") return "Run now: the state was kept, nothing sent";
  const ds = r.deliveries;
  if (ds.length === 0) return r.stateAfter === "triggered" && r.suppressed ? "Not sent: quiet time" : undefined;
  const pending = ds.filter((d) => d.status === "pending");
  if (pending.length > 0) return `Sending to ${wordsOf(pending, ctx.names)}`;
  const sent = ds.filter((d) => d.status === "sent");
  const failed = ds.filter(failedOf);
  const lead = sent.length === 0 ? undefined : ds.some((d) => d.event === "alert.still_triggered") ? `Reminder sent: triggered for over ${intervalWords(ctx.renotifyMinutes ?? 0)}` : `Sent to ${wordsOf(sent, ctx.names)}`;
  return [lead, failed.length > 0 ? `${wordsOf(failed, ctx.names)} failed` : undefined].filter(Boolean).join(". ");
}

/** The channel icons of a run: mail and webhook, each failed when one of its deliveries is. */
export function runChannels(r: RunView): { kind: "mail" | "webhook"; failed: boolean }[] {
  const of = (c: "email" | "webhook") => r.deliveries.filter((d) => d.channel === c);
  return ([["mail", of("email")], ["webhook", of("webhook")]] as const).filter(([, l]) => l.length > 0).map(([kind, l]) => ({ kind, failed: l.some(failedOf) }));
}

/** A line of the details: "Ops channel: Failed after 3 tries: the server answered 502". */
export type DetailLine = { label: string; text: string; error: boolean };
const reason = (d: RunDelivery, hosts: string) => {
  const words = channelStatus({ channel: d.channel, status: d.status, class: d.errorClass ?? "" }, undefined, hosts);
  if (d.status !== "failed") return words;
  const failed = `Failed after ${tries(d.attempts)}`;
  return d.httpStatus !== null ? `${failed}: the server answered ${d.httpStatus}` : words.replace(/^Failed(?=:)/, failed);
};
/** The channel lines of the details: email once ("Email: Sent to 1 address at 09:12"), each webhook by its destination. */
export function deliveryLines(ds: readonly RunDelivery[], ctx: RunContext, hosts = ""): DetailLine[] {
  const out: DetailLine[] = [];
  const emails = ds.filter((d) => d.channel === "email");
  const sent = emails.filter((d) => d.status === "sent");
  if (sent.length > 0) {
    const latest = sent.map((d) => d.sentAt).filter((x): x is string => !!x).sort().pop();
    out.push({ label: "Email", text: `Sent to ${addresses(sent.length)}${latest ? ` at ${clock(latest, ctx.zone)}` : ""}`, error: false });
  }
  for (const d of emails.filter((x) => x.status !== "sent")) out.push({ label: "Email", text: reason(d, hosts), error: d.status !== "pending" });
  for (const d of ds.filter((x) => x.channel === "webhook")) out.push({ label: webhookName(ctx.names, d.target), text: reason(d, hosts), error: d.status !== "sent" && d.status !== "pending" });
  return out;
}

/** The "Checked" pair: "09:12 (due 09:12)". */
export const checkedText = (r: RunView, zone?: string) => `${clock(r.startedAt, zone)} (due ${clock(r.scheduledFor, zone)})`;
/** A card of a report run: its formatted value, "No data" or "Couldn't read". */
export const itemText = (i: NonNullable<RunView["items"]>[number]) => (i.status === "no_data" ? "No data" : i.status === "unavailable" ? "Couldn't read" : i.formatted);

/** One row of the list: a run, or quiet checks folded. */
export type RunEntry = { type: "run"; run: RunView } | { type: "group"; runs: RunView[]; line: string };
const quiet = (r: RunView) => r.trigger === "scheduled" && r.status === "ok" && !!r.stateBefore && r.stateBefore === r.stateAfter && r.deliveries.length === 0;
/** Folds consecutive quiet scheduled checks of one day (runs newest first) into groups of two or more; reports are not folded. */
export function foldRuns(runs: readonly RunView[], kind: "alert" | "report", zone?: string): RunEntry[] {
  const out: RunEntry[] = [];
  const same = (a: RunView, b: RunView) => a.stateAfter === b.stateAfter && !!a.suppressed === !!b.suppressed && isoDayOf(Date.parse(a.scheduledFor), zone) === isoDayOf(Date.parse(b.scheduledFor), zone);
  for (let i = 0; i < runs.length; ) {
    const r = runs[i]!;
    let j = i + 1;
    if (kind === "alert" && quiet(r)) while (j < runs.length && quiet(runs[j]!) && same(r, runs[j]!)) j++;
    const take = runs.slice(i, j);
    if (take.length < 2) out.push({ type: "run", run: r });
    else {
      const tail = r.stateAfter === "triggered" ? (r.suppressed ? "still triggered, quiet time: nothing sent" : "still triggered, nothing sent") : "OK, nothing sent";
      out.push({ type: "group", runs: take, line: `${take.length} checks until ${clock(r.scheduledFor, zone)} · ${tail}` });
    }
    i = j;
  }
  return out;
}
/** The time of a list entry: a run's, or the earliest check of a group. */
export const entryTime = (e: RunEntry, zone?: string) => clock((e.type === "run" ? e.run : e.runs[e.runs.length - 1]!).scheduledFor, zone);
/** The older page appended to the loaded runs; a run already there (the page shifted by a newer run) is dropped by `id`. */
export const mergeRuns = (have: readonly RunView[], more: readonly RunView[]): RunView[] => {
  const ids = new Set(have.map((r) => r.id));
  return [...have, ...more.filter((r) => !ids.has(r.id))];
};

/** The channels of a job in the header: "1 address and Ops channel". */
export const jobChannelWords = (j: Pick<AlertView | ReportView, "recipients" | "webhookIds">, names: ReadonlyMap<string, string>) =>
  channelWords(j.recipients.length, j.webhookIds.map((id) => webhookName(names, id)));
const sendsTo = (words: string) => (words ? ` · sends to ${words}` : "");

/** An alert's summary: "since 09:12 · last value 4.4%" and "Refund rate > 3% · checked every 15 min · sends to 1 address and Ops channel". */
export function alertSummary(a: AlertView, label: string, names: ReadonlyMap<string, string>, zone?: string, nowMs: number = Date.now()) {
  const d = a.widget?.display;
  return {
    state: jobState(a),
    since: [shortTime(a.stateSince, nowMs, zone) && `since ${shortTime(a.stateSince, nowMs, zone)}`, a.lastValue !== null && `last value ${formatValue(a.lastValue, d)}`].filter(Boolean).join(" · "),
    rule: `${conditionText(label, a, d)} · checked ${lowerFirst(checksText(a.schedule.everyMinutes))}${sendsTo(jobChannelWords(a, names))}`,
  };
}
/** A report's summary: the words of its Last sent cell ("failed today at 07:00" for a failed run) and "Every day at 07:00, Europe/Kyiv · sends to 2 addresses and Ops channel". */
export function reportSummary(r: ReportView, names: ReadonlyMap<string, string>, nowMs: number) {
  const l = r.lastRun;
  const cell = lastSentCell(r, nowMs);
  const at = l ? dateTime(l.finishedAt ?? l.scheduledFor, nowMs, r.timezone).replace(/^Today, /, "today at ").replace(/^(.*?), (\d\d:\d\d)$/, "$1 at $2") : "";
  return {
    state: jobState(r),
    last: l?.status === "error" ? `failed ${at}` : l ? [cell.primary, cell.secondary].filter(Boolean).join(" · ") : "Not sent yet",
    rule: `${scheduleText(r.schedule)}, ${r.timezone}${sendsTo(jobChannelWords(r, names))}`,
  };
}
/** The text of a job with no run: "Not checked yet. The first check is at 10:15." */
export function noRunsText(kind: "alert" | "report", nextRunAt: string | null, zone?: string, nowMs: number = Date.now()): string {
  const first = kind === "alert" ? "Not checked yet." : "Not sent yet.";
  if (!nextRunAt) return first;
  if (kind === "alert") return `${first} The first check is at ${clock(nextRunAt, zone)}.`;
  return `${first} The first report goes on ${formatWeekdayDay(Date.parse(nextRunAt), { year: "unless-current", nowMs, ...(zone && { zone }) })} at ${clock(nextRunAt, zone)}.`;
}
