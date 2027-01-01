import { dataCoversText, singularNoun } from "@paneloom/catalog/describe-query";
import { formatDay, formatDayTime, formatTime, isoDayOf } from "@paneloom/catalog/date-format";
import { ApiError } from "./api.js";
import type { AnswerCoverage } from "./types.js";
import { tooExpensiveSentence, words, type TooExpensive } from "./canvas/error-codes.js";

export const GENERIC = "Something went wrong. Try again.";
export const RATE_LIMITED = "Too many requests. Wait a moment and try again.";

/**
 * Fixed English sentences for failures. Raw server text never reaches the screen, so no URL or SQL leaks.
 * `map` keys are an API error code ("source_key_taken") or an HTTP status ("413"); the code wins.
 */
export function errorText(e: unknown, map: Record<string, string> = {}): string {
  if (e instanceof ApiError && e.status === 429) return RATE_LIMITED;
  if (e instanceof ApiError) return (e.code && map[e.code]) || map[String(e.status)] || GENERIC;
  return GENERIC;
}

/** The first sentence of `remote_not_allowed`; the panel adds "See Settings." (a link) for an admin and "Ask an admin to allow remote models." for anyone else. */
export const REMOTE_NOT_ALLOWED = "This server is set to use a remote model, which is not allowed.";
export const REMOTE_ASK_ADMIN = "Ask an admin to allow remote models.";

// Model failure texts by cause (issue #1109): each ends "Nothing was changed."; the cause is `error.code`, and for `provider_http_error` `error.status`.
export const MODEL_KEY_REFUSED = "The model refused its API key. It may have expired or been revoked. An admin needs to set a new key on the server. Nothing was changed.";
export const MODEL_RATE_LIMITED = "The model provider is limiting requests right now. Wait a minute and try again. Nothing was changed.";
export const MODEL_PROVIDER_DOWN = "The model provider is having trouble. Try again in a few minutes. Nothing was changed.";
export const MODEL_NOT_FOUND = "The model set on the server isn't available. An admin needs to check the model name. Nothing was changed.";
export const MODEL_BAD_CONFIG = "The model isn't set up correctly on the server. An admin needs to check its settings. Nothing was changed.";
export const modelRefused = (status: number) => `The model provider refused the request (HTTP ${status}). An admin can check the provider account and key. Nothing was changed.`;

/** Sentences for a model failure code, shown by the Ask AI panel. */
export const modelFailure: Record<string, string> = {
  provider_unreachable: "The model could not be reached. Check that the model server is running and its settings are correct.",
  provider_timeout: "The model took too long to answer.",
  remote_not_allowed: `${REMOTE_NOT_ALLOWED} See Settings.`,
  answer_cut_off: "The answer was too long for the model and was cut off. Ask for less, or one thing at a time.",
  model_not_found: MODEL_NOT_FOUND,
  invalid_config: MODEL_BAD_CONFIG,
  provider_bad_response: MODEL_PROVIDER_DOWN,
  prompt_too_large: "This dashboard is too big for that request. Select one widget and ask again, or add fewer widgets at a time.",
};

/** Under an answer that added widgets and left room for 4 or fewer. */
export const roomLine = (room: number): string => (room === 0 ? "This dashboard is full: 24 widgets." : `You can add ${room} more ${room === 1 ? "widget" : "widgets"} to this dashboard.`);
export const modelFailureDefault = "The model could not build a valid dashboard. Try rephrasing your request.";

/** The two read failures of any source, for screens that map no other source code. */
export const readFailures: Record<string, string> = {
  source_error: "The data source returned an error. Ask an admin to check that its database user can read the tables.",
  query_timeout: "The data source took too long to answer. Try again.",
};

export const sourceErrors: Record<string, string> = {
  source_not_found: "That data source no longer exists.",
  source_unreachable: "The data source could not be reached.",
  ...readFailures,
  source_locked: "This dashboard has had a widget, so its source can no longer change.",
  version_conflict: "The dashboard changed meanwhile. Reload the page and try again.",
};

/** The messages of the forms (form-components): what is wrong and how to fix it, one sentence, no code. */
export const NAME_EMPTY = "Enter a name for this source.";
export const NAME_HINT = "Shown in Sources and in the chat.";
export const UPLOAD_NAME_HINT = "Defaults to the file name.";
export const TOKEN_NAME_EMPTY = "Enter a name for the token, so you can tell it apart later.";
export const ROLE_WRITABLE = "This database user can change data. Use a read-only role.";
export const DETAILS_INVALID = "Some details are not valid. Check the name.";

// ---- Connect PostgreSQL (source-screens)
export const HOST_EMPTY = "Enter the host name or IP address of the database server.";
export const HOST_INVALID = "Enter only the host name or IP address, without postgres://, a port or a path.";
export const PORT_INVALID = "Enter a port number from 1 to 65535.";
export const DATABASE_EMPTY = "Enter the name of the database.";
export const DATABASE_INVALID = "The database name cannot contain / ? # ; : @ & = + $ or a comma.";
export const USER_EMPTY = "Enter the database user.";
export const PASSWORD_EMPTY = "Enter the password of this user.";
export const SCHEMA_INVALID = "Enter a schema name of up to 63 characters.";
export const CA_INVALID = "Paste the certificate in PEM format, starting with -----BEGIN CERTIFICATE-----. It must be smaller than 512 KB.";
export const CA_HINT =
  "PEM format. Leave it empty to use the usual public authorities. A server with a private or self-signed certificate needs its CA certificate here. It is used for this source only.";
export const CA_BEGIN = "-----BEGIN CERTIFICATE-----";
export const CA_MAX_CHARS = 524_288;
export const USER_HINT = "Use a read-only role. Paneloom only reads data.";
export const SCHEMA_HINT = "Defaults to public.";
/** The Database hint of a MySQL or MariaDB source, which has no schema. */
export const DATABASE_HINT_MYSQL = "The database Paneloom reads. Its tables are the data source.";

/** The options of SSL mode, in order: `value` is what is sent (none for Default), `hint` follows the selection. */
export const SSL_MODES = [
  { value: "", label: "Default", hint: "Verifies the server for remote hosts. No encryption for localhost." },
  { value: "verify-full", label: "Verify full", hint: "Encrypts and checks the server's certificate and name. Stops a man-in-the-middle." },
  { value: "no-verify", label: "Encrypt without verifying", hint: "Encrypts, but does not check who the server is. Does not stop a man-in-the-middle." },
  { value: "disable", label: "Disable", hint: "Sends the password and the data without encryption. Does not stop a man-in-the-middle." },
] as const;

export const COST_GUARD_UNAVAILABLE = "The query cost guard is not available for this source.";

export const CONNECT_FAILED = "Couldn’t connect";
export const TEST_CONNECTED = "Connected";
export const TEST_NOTHING = "Connected, but nothing to read";
const tables = (n: number) => `${n} ${n === 1 ? "table" : "tables"}`;
export const testCanRead = (user: string, n: number, truncated: boolean) =>
  `${user} can read ${truncated ? "at least " : ""}${tables(n)}. Nothing was changed in the database.`;
export const testNothing = (user: string) => `${user} can connect, but the schema has no tables or views it can read. Check the user's rights.`;

const PLUGIN = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const LOCAL_HOST = "From inside Docker, localhost is the container, not your computer.";
/** The sentence of each reason of a `422 source_unreachable` (the ten of the server) and `other` for an unknown one. */
export const connectReason: Record<string, string> = {
  host_unreachable: "The server could not be reached. Check the host and the port, and that the database accepts connections from where Paneloom runs.",
  auth_failed: "The user or password was refused. Check them and try again.",
  database_missing: "The server has no database with this name, or the user may not open it. Check the database name.",
  schema_missing: "The schema was not found, or the user cannot read it. Check the schema under Advanced and the user's rights.",
  ssl_required: "The server requires an encrypted connection. Open Advanced and set SSL mode to Verify full, or to No verify for a self-signed certificate.",
  ssl_unsupported: "The server does not support an encrypted connection. Choose SSL mode: Disable under Advanced if you trust the network.",
  certificate_untrusted:
    "The server's certificate could not be verified. Paste its CA certificate under Advanced, or choose Encrypt without verifying if you trust the network.",
  ssl_failed: "The encrypted connection could not be set up. Check the SSL mode under Advanced and the server's certificate.",
  auth_unsupported:
    "The server asks this user to sign in in a way Paneloom does not support. Use a user that signs in with a password (caching_sha2_password or mysql_native_password), or ask the database admin to switch this user to one.",
  other: "The database did not accept the connection. Check the details and try again.",
};
const CERTIFICATE_WITH_CA =
  "The server's certificate could not be verified with this CA certificate. Check that it is the one that signed the server's certificate, and that the host is the name in that certificate.";

/** The control a reason points at (`name` of the field, or the pressed button for `other`), and whether it is inside "Advanced". */
export const connectFocus: Record<string, { field: string; advanced: boolean }> = {
  host_unreachable: { field: "host", advanced: false },
  auth_failed: { field: "password", advanced: false },
  auth_unsupported: { field: "user", advanced: false },
  database_missing: { field: "database", advanced: false },
  schema_missing: { field: "schema", advanced: true },
  ssl_required: { field: "sslmode", advanced: true },
  ssl_unsupported: { field: "sslmode", advanced: true },
  ssl_failed: { field: "sslmode", advanced: true },
  certificate_untrusted: { field: "caCertificate", advanced: true },
};

/** The text of a failed Test or Connect, from the `reason` of the `422` (and nothing else of the answer). */
export function connectFailure(reason: unknown, o: { host: string; caSent: boolean; plugin?: unknown }): { reason: string; text: string } {
  const r = typeof reason === "string" && Object.hasOwn(connectReason, reason) ? reason : "other";
  // The plugin is the server's value: shown as text only, and only when it has the shape the server validates (else treated as absent).
  if (r === "auth_unsupported" && typeof o.plugin === "string" && PLUGIN.test(o.plugin))
    return { reason: r, text: connectReason[r]!.replace("in a way Paneloom does not support", `with ${o.plugin}, which Paneloom does not support`) };
  if (r === "certificate_untrusted" && o.caSent) return { reason: r, text: CERTIFICATE_WITH_CA };
  const local = ["localhost", "127.0.0.1", "::1"].includes(o.host.trim().toLowerCase().replace(/^\[|\]$/g, ""));
  return { reason: r, text: connectReason[r]! + (r === "host_unreachable" && local ? ` ${LOCAL_HOST}` : "") };
}

/** The inspector's Query tab. */
export const NOT_RUN = "Run the widget to see its SQL.";
/**
 * The label of a category with no value (a bar, a text cell, an x label, a filter option): "(No owner)", or "(No value)" when
 * there is no name. The name is the field as a person reads it, lower-cased when it is one capitalised word ("Owner" gives
 * "owner"; "SKU" stays).
 */
export function noCategory(label?: string): string {
  const name = (label ?? "").replace(/_/g, " ").trim();
  if (name === "") return "(No value)";
  return `(No ${/^[A-Z][^A-Z]*$/.test(name) ? name[0]!.toLowerCase() + name.slice(1) : name})`;
}
export const POLARITY_CONFLICT = "The dashboard changed in the meantime, so your change was not saved. Try again.";

/** The Export data section of the Query tab. */
export const EXPORT_HEADING = "Export data";
export const EXPORT_PREPARING = "Preparing…";
export const EXPORT_BUSY = "Preparing your file. This can take a few seconds.";
export const EXPORT_CANCEL = "Cancel";
export const exportHelp = (limit: number) => `Download the rows of this widget, with the dashboard filters you chose. At most ${limit === 1 ? "1 row" : `${grouped(limit)} rows`}.`;
export const exportDone = (name: string, rows: number | undefined) => `Downloaded ${name}.${rows === undefined ? "" : ` ${rows === 1 ? "1 row" : `${grouped(rows)} rows`}.`}`;
export const exportCut = (rows: number | undefined) => rows === undefined ? "The file is not complete. The result is longer than the limit of this service." : `The file has the first ${grouped(rows)} rows. The result is longer than the limit of this service.`;
/** One sentence by status; no code, no status number, no raw text reaches the person. */
export function exportFailure(e: unknown): string {
  if (!(e instanceof ApiError)) return "The file could not be created. Try again.";
  if (e.status === 0) return "The file could not be downloaded. Check your connection and try again.";
  if (e.status === 429) return "Too many downloads in a short time. Wait a moment and try again.";
  if (e.status === 422 && e.code === "query_rejected") return "This query can't be run on the source as it is. Try editing the widget.";
  if (e.status === 422 && e.code === "query_too_expensive") return tooExpensiveSentence(e.body as TooExpensive | undefined);
  if (e.status === 504) return "The query took too long. Nothing was downloaded.";
  if (e.status === 502) return "The data source could not be reached.";
  if (e.status === 404) return "This widget no longer exists.";
  return "The file could not be created. Try again.";
}
export const COPY_LOAD_FAILED = "Could not get the text. Try again.";

/** What row counts and data checks are, under "Where your data goes" and as the help of the admin switch. */
export const QUALITY_SIGNALS_HELP =
  "How many rows each table has, whether an id column repeats, and whether a number column has negative or zero values. Counts and yes or no only, never a value. Never from hidden columns or columns that look personal.";

/** What category values are, under "Where your data goes" and as the help of the admin switch. */
export const CATEGORY_VALUES_HELP = "The distinct values of columns that hold at most 20 short values, such as a status. Never from hidden columns or columns that look personal, except city names (below).";

/** The line under category values (`value-synonyms`; for review by the designer): it follows the same setting, there is no second switch. */
export const CITY_NAMES_HELP = "The values of a column named city, only to suggest that two spellings are the same place, in a separate small request. You confirm every merge.";

/** Under the message box of the Ask AI panel: the message is kept with the dashboard and shown in "Copy for AI" to every role. */
export const REQUEST_VISIBLE = "Visible to everyone with access to this dashboard.";

// ---- the Edit tab: History, Settings
export const HISTORY_HEADING = "History";
export const SETTINGS_HEADING = "Settings";
export const SETTINGS_SUBTITLE = "Apply at once. Edited fields are pinned, so AI won't change them.";
export const SETTINGS_CONFLICT = "The dashboard changed in the meantime, so your change was not saved. Try again.";
/** A move or a resize that did not save for any reason but a conflict (canvas "A layout change is saved into the current version"). */
export const LAYOUT_SAVE_FAILED = "The layout wasn’t saved. Try again.";
export const SETTINGS_SAVING = "Saving...";
export const otherWidgetBroken = (title: string): string => `Not saved: “${title}” on this dashboard has an error. Fix or remove that widget first.`;
export const TITLE_INVALID = "Enter a title of 1 to 80 characters.";
export const PIN_LIMIT = "You can pin at most 8 fields on one widget.";
export const PINNED_TOOLTIP = "Pinned: AI won't change this";
export const NOT_PINNED_TOOLTIP = "Not pinned: AI can change this";
export const FIELD_TITLE = "Title";
export const FIELD_POLARITY = "Which change is good";
export const FIELD_SORT = "Sort by";
export const DIRECTION_OPTIONS = [
  { value: "higher_is_better", label: "Higher is better" },
  { value: "lower_is_better", label: "Lower is better" },
  { value: "neutral", label: "Neutral" },
] as const;
export const CATEGORY_ORDER_NATURAL = "Natural order";
export const NOT_SORTED = "Not sorted";
export const sortDirectionName = (word: string) => `Sort direction: ${word}`;
export const NO_HISTORY = "No changes yet.";
export const NOTHING_TO_UNDO = "Nothing to undo.";
export const UNDO_FAILED = "The change could not be undone.";
export const HISTORY_FAILED = "The history could not be loaded.";
export const pinName = (field: string) => `Pin ${field}`;
export const undoName = (entry: string) => `Undo: ${entry.charAt(0).toLowerCase()}${entry.slice(1)}`;
/** What "Change" prefills in the Edit tab's AI field; the request is stored with it, the History list and Version history show only what the person typed after it. */
export const changeNote = (sentence: string) => `Change this: "${sentence}". Instead: `;
export const typedRequest = (request: string) => request.replace(/^Change this: ".*"\. Instead: /s, "");
/** The entries of the History list (the text on the left of a row). */
export const history = {
  created: (request: string) => `Created from "${request}"`,
  aiEdit: (request: string) => `Refined: "${typedRequest(request)}"`,
  set: (value: string) => `Set "${value}"`,
  changed: (field: string) => `Changed "${field}"`,
  pinned: (field: string) => `Pinned "${field}"`,
  unpinned: (field: string) => `Unpinned "${field}"`,
  undid: (field: string) => `Undid "${field}"`,
  undidAi: "Undid the AI edit",
  widget: "Changed this widget",
} as const;
export const whoLabel = { you: "You", ai: "AI" } as const;
/** "17 Nov 2027": the day of an instant in the viewer's time zone, the year always (an access token's dates). */
export const dayText = (iso: string): string => (Number.isFinite(Date.parse(iso)) ? formatDay(isoDayOf(Date.parse(iso)), { year: "always" }) : "");
// calendar days between the two local dates (UTC math on the date parts, so a DST change cannot skew it)
const calendarDays = (thenMs: number, nowMs: number): number => Math.round((Date.parse(isoDayOf(nowMs)) - Date.parse(isoDayOf(thenMs))) / 86_400_000);
/** "15 Nov", "15 Nov 2025" (the year when it is not this one): the date of a day, never "Today". */
export const dateLabel = (thenMs: number, nowMs: number): string => formatDay(isoDayOf(thenMs), { year: "unless-current", nowMs });
/** "15 Nov, 14:30", "15 Nov 2025, 14:30" (the year when it is not this one): a date of a thing in the app with its time, in the viewer's time zone. */
export const dateTimeLabel = (thenMs: number, nowMs: number): string => formatDayTime(thenMs, { year: "unless-current", nowMs });
/** "just now", "20 min ago", "5 h ago", "Yesterday", "3 days ago", "12 Nov", "12 Nov 2025": local time zone, calendar days; the future is "just now". */
export function relativeTime(thenMs: number, nowMs: number): string {
  const s = Math.max(0, Math.floor((nowMs - thenMs) / 1000));
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const days = calendarDays(thenMs, nowMs);
  if (days === 0) return `${Math.floor(m / 60)} h ago`;
  if (days === 1) return "Yesterday";
  if (days <= 7) return `${days} days ago`;
  return dateLabel(thenMs, nowMs);
}
/** The day of a version in the viewer's time zone: "Today", "Yesterday", "15 Nov", "15 Nov 2025" (the year when it is not this one). */
export function dayLabel(thenMs: number, nowMs: number): string {
  const days = calendarDays(thenMs, nowMs);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return dateLabel(thenMs, nowMs);
}
/** "14:02": 24 hours, the viewer's time zone. */
export const clock = (ms: number): string => formatTime(ms);
/** "4 Dec 2026, 14:30": the full date and time of an instant for a `title`, in the viewer's time zone, the year always. */
export const fullTime = (at: string | number | Date): string => {
  const ms = new Date(at).getTime();
  return Number.isFinite(ms) ? formatDayTime(ms, { year: "always" }) : "";
};
export const RESTORE_FAILED_TITLE = "Couldn’t restore this version";
export const RESTORE_FAILED = "The dashboard wasn’t changed. Check your connection and try again.";
export const CHANGE_BUTTON = "Change";

/** The token set in the server's configuration is stored as "static token", which says nothing to a person: wherever an actor label is drawn it reads "Server token" (activity-log "The server token has one name"). A display mapping only. */
export const SERVER_TOKEN = "Server token";
export const serverTokenName = (label: string): string => (label === "static token" ? SERVER_TOKEN : label);

// ---- the Query tab's Choices
export const CHOICES_HEADING = "Choices";
export const CHOICES_SUBTITLE = "What AI decided and what you set. Check these first.";
export const CHOICES_EMPTY = "Nothing to check here.";
/** The badge text of a choice another person made, and (`SET_MANUALLY`) when no author is known. */
export const setBy = (label: string) => `Set by ${serverTokenName(label)}`;
export const SET_MANUALLY = "Set manually";

// ---- the empty state and the data notes
export const CHANGE_PERIOD = "Change period";
export const PERIOD_OUTSIDE_DATA = "This period is outside the data";
export const dataCoversSpan = (span: string) => `Data covers ${span}.`;
/** The model's reading of a period the request left open: "AI read “February” as 2025." */
export const periodReadAs = (said: string, chose: string) => `AI read “${said}” as ${chose}.`;
export const dataCovers = (range: string) => `Data covers ${range}`;
const grouped = (n: number) => n.toLocaleString("en-US");
/** "Showing first 50 values, A–Z": the list of a Filter is cut at its limit. */
export const valuesCutNote = (shown: number) => `Showing first ${grouped(shown)} values, A–Z`;
const rowsOf = (n: number) => `${grouped(n)} ${n === 1 ? "row" : "rows"}`;
const has = (n: number) => (n === 1 ? "has" : "have");
/**
 * "9 of 3,436 rows have no MRR, $", "1 of 5 rows has no amount"; for a sum_last gap "2 rows on 31 Oct have no MRR, $" (`days` are written by the caller).
 * `label` is the finished label (the stored one, or the column's name; never a KPI's title).
 */
export const missingNote = (missing: number, total: number, label: string, days: readonly string[] = []) =>
  days.length === 0
    ? `${grouped(missing)} of ${grouped(total)} rows ${has(missing)} no ${label}`
    : `${rowsOf(missing)} on ${days.length === 1 ? days[0] : `${grouped(days.length)} days`} ${has(missing)} no ${label}`;
/** "54 rows with a negative amount left out", "1 row with amount of 0 or less left out". */
export const leftOutNote = (count: number, label: string, zeroToo: boolean) => `${rowsOf(count)} with ${zeroToo ? `${label} of 0 or less` : `a negative ${label}`} excluded`;
/** "948 of 3,044 rows are not counted · data until 31 Aug · only rows where vat included is false". `from` and `until` are written by the caller, `conditions` in words. */
export const notCountedNote = (rows: number, total: number, dates: { from?: string | undefined; until?: string | undefined }, conditions: readonly string[]) => {
  const { from, until } = dates;
  const data = from && until ? `data ${from} – ${until}` : until ? `data until ${until}` : from ? `data from ${from}` : undefined;
  return [`${grouped(rows)} of ${rowsOf(total)} ${rows === 1 ? "is" : "are"} not counted`, ...(data ? [data] : []), ...(conditions.length > 0 ? [`only rows where ${conditions.join(" and ")}`] : [])].join(" · ");
};
/** "2,096 of 3,044 rows, Jan–Aug", "All 3,044 rows, mixed": the second line of an answer. `years`: a month is shown with its year. */
export const coverageText = ({ rows, total, mixed, from, until }: AnswerCoverage, years = false) => {
  const all = rows === total ? `All ${rowsOf(total)}` : `${grouped(rows)} of ${rowsOf(total)}`;
  const span = from && until ? dataCoversText(from, until) : undefined;
  return [all, ...(span ? [years ? span : span.replace(/ \d{4}/g, "")] : []), ...(mixed ? ["mixed"] : [])].join(", ");
};
const spaced = (field: string) => field.replace(/_/g, " ");
/** "Ticket no repeats: 400 rows, 380 distinct". */
export const repeatsNote = (column: string, rows: number, distinct: number) => {
  const name = spaced(column);
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} repeats: ${grouped(rows)} rows, ${grouped(distinct)} distinct`;
};
/** "23 rows have resolution minutes of 0 or less" (avg), "1 row has a negative amount" (sum). */
export const nonPositiveNote = (count: number, label: string, negativeOnly: boolean) =>
  `${rowsOf(count)} ${has(count)} ${negativeOnly ? `a negative ${label}` : `${label} of 0 or less`}`;
/** "3 tickets dated after today excluded", "4 values of 99,999 excluded". */
export const excludedAfterTodayNote = (count: number, noun: string) => `${grouped(count)} ${count === 1 ? singularNoun(noun) : noun} dated after today excluded`;
export const excludedNinesNote = (count: number, value: number) => `${grouped(count)} ${count === 1 ? "value" : "values"} of ${grouped(value)} excluded`;
/** "3 tickets are dated after today". */
export const afterTodayNote = (count: number, noun: string) => (count === 1 ? `1 ${singularNoun(noun)} is dated after today` : `${grouped(count)} ${noun} are dated after today`);
/** "4 values of 99,999 raise the averages" (a sum: "raise the total"). */
export const ninesNote = (count: number, value: number, agg: "avg" | "sum") =>
  `${grouped(count)} ${count === 1 ? "value" : "values"} of ${grouped(value)} ${count === 1 ? "raises" : "raise"} ${agg === "avg" ? "the averages" : "the total"}`;
/**
 * "Last week is partial · data until 25 Mar", "First month is partial · data from 14 Jan",
 * "First and last weeks are partial · data 12 Jan – 25 Mar"; without dates just "Last week is partial".
 * `from` and `until` are written by the caller ("25 Mar"). With `lastCount` N: "Last N months are partial".
 */
export function partialNote(bucket: string, p: { first: boolean; last: boolean; lastCount?: number }, dates: { from?: string | undefined; until?: string | undefined } = {}): string | undefined {
  const { from, until } = dates;
  const range = from && until ? ` · data ${from} – ${until}` : "";
  const many = p.last && p.lastCount !== undefined && p.lastCount > 1 ? p.lastCount : undefined;
  if (p.first && many) return `First ${bucket} and last ${many} ${bucket}s are partial${range}`;
  if (many) return `Last ${many} ${bucket}s are partial${until ? ` · data until ${until}` : ""}`;
  if (p.first && p.last) return `First and last ${bucket}s are partial${range}`;
  if (p.first) return `First ${bucket} is partial${from ? ` · data from ${from}` : ""}`;
  if (p.last) return `Last ${bucket} is partial${until ? ` · data until ${until}` : ""}`;
  return undefined;
}

// ---- a source's currency
export const RENAME_ITEM = "Rename";
export const CURRENCY_ITEM = "Currency…";
export const CURRENCY_NONE = "None — show plain numbers";
export const CURRENCY_SUGGESTED = "Suggested";
export const CURRENCY_ALL = "All currencies";
export const CURRENCY_SEARCH = "Search currencies";
export const currencyNoMatch = (q: string) => `No currencies match “${q}”.`;
/** The field of the Connect and Upload forms and of the Currency dialog. */
export const CURRENCY_FIELD = "Show money values in";
/** The hint is this text and the example. */
export const CURRENCY_HINT = "Formatting only, nothing is converted. Example:";
/** The hint for "None": the plain number widgets show. */
export const CURRENCY_NONE_HINT = "Money values show as plain numbers:";
export const currencyTitle = (name: string) => `Currency of “${name}”`;
/** "Changes how money looks on 2 dashboards: A, B." / "...on 5 dashboards: A, B, C and 2 more." / without names while they are not known. */
export function dashboardsTouched(n: number, titles: readonly string[]): string {
  const head = `Changes how money looks on ${n} ${n === 1 ? "dashboard" : "dashboards"}`;
  const shown = titles.slice(0, 3);
  if (shown.length === 0) return `${head}.`;
  const more = n - shown.length;
  return `${head}: ${shown.join(", ")}${more > 0 ? ` and ${more} more` : ""}.`;
}
export const RENAME_FAILED = "The name could not be saved. It is unchanged.";
export const SOURCE_NAME_LABEL = "Source name";
export const CURRENCY_SAVE_FAILED = "The currency could not be saved. It is unchanged.";

/** The header note of a widget a chosen dashboard filter was not applied to: "Not filtered by Stage, Owner". */
export const notFilteredBy = (labels: readonly string[]) => `Not filtered by ${labels.join(", ")}`;
/** One line of its tooltip, by the reason the server gave. */
export const NOT_FILTERED_REASON = {
  column_not_in_table: (label: string) => `No ${label} column in this table`,
  column_hidden: (label: string) => `${label} isn’t in this widget’s data`,
  type_mismatch: (label: string, column: string | undefined, filter: string) =>
    column === undefined ? `${label} does not fit this column` : `${label} is ${column} here, the filter is ${filter}`,
} as const;
export const COLUMN_TYPE_TEXT = { date: "a date", number: "a number", text: "text", boolean: "yes/no" } as const;

/** A cancelled widget: the title and the detail ("You stopped it after 4 s."; whole seconds, at least 1; no time when the run had not started). */
export const QUERY_CANCELLED = "Query cancelled";
export const cancelledDetail = (elapsedMs: number | undefined): string =>
  elapsedMs === undefined ? "You stopped it." : `You stopped it after ${Math.max(1, Math.round(elapsedMs / 1000))} s.`;

// ---- the Ask AI panel
export const CHAT_NEW_PROMPT = "Describe the dashboard you want";
/** The placeholders of the field name the ideas menu ("The Ideas button"); a scoped message and an open question keep their own. */
export const CHAT_PLACEHOLDER_NEW = `${CHAT_NEW_PROMPT}, or type / for ideas`;
export const CHAT_PLACEHOLDER = "Ask for a change, or type / for ideas";
// ---- the ideas menu of the field (chat-panel "The ideas menu")
export const IDEAS_LOADING = "Loading ideas…";
export const IDEAS_NONE = "No ideas for this source. Enter sends it as typed.";
export const ideasNoMatch = (query: string): string => `No ideas match “${query}”. Enter sends it as typed.`;
// ---- the start screen (dashboard-start-screen)
export const START_DATA_HEADING = "Start with your data";
export const START_DATA_LINE_ADMIN = "A dashboard is built on one source. Add one, then describe what you want to see.";
export const START_DATA_LINE_OTHER = "A dashboard is built on one source. Ask an admin to connect a database or upload a CSV file.";
export const START_CARD_UPLOAD = { title: "Upload a CSV file", description: "Comma, semicolon or tab separated, up to 50 MB." };
export const START_CARD_CONNECT = { title: "Connect a database", description: "PostgreSQL or MySQL, read-only. Paneloom never writes to it." };
export const START_DESCRIBE_LINE = "Paneloom picks the widgets and shows the query behind every number.";
export const START_PLACEHOLDER = `${CHAT_NEW_PROMPT}, or type / for ideas`;
export const START_IDEA_HEADING = "Start from an idea";
export const START_IDEA_LINE = "Pick one to put it in the Ask AI field, then change it as you like.";
export const START_WAITING_LINE = "Answer in Ask AI, and your first widget will appear here.";
export const DASHBOARD_EMPTY = "This dashboard is empty.";
export const BUILDING_FIRST = "building the first widgets";
export const CHAT_CHANGED = "The dashboard changed";
/** `version_changed` (ask-ai-panel-states): the new version is loaded and the request is back in the field; a typographic apostrophe (U+2019). */
export const CHAT_STALE = "The dashboard changed meanwhile, so your message was not sent. It’s back in the field.";
export const CHAT_STOPPED = "Stopped. Nothing changed.";
export const CHAT_WIDGET_GONE = "That widget no longer exists.";
export const CHAT_WAIT_UNDO = "Wait for the answer";
export const CHAT_FAILED = "The model could not give a valid answer. Nothing was changed. Try again, or say it another way.";
export const CHAT_UNDO_FAILED = "The change could not be undone.";
export const CHAT_PICK_FAILED = "The choice could not be saved. Try again.";
export const CHAT_REMOVE_FAILED = "The widgets could not be removed.";
export const CHAT_LOAD_FAILED = "The conversation could not be loaded.";

/** The help under "Token name" in the create-token dialog. */
export const TOKEN_NAME_HELP = "So you can tell tokens apart later, e.g. \"Nightly export\".";

// ---- the Settings switches (they apply at once)
/** The error line of a settings row or a View data row: the switch is the only retry. */
export const SETTING_NOT_SAVED = "The setting was not saved and is unchanged. Use the switch to try again.";
/** A 400: trying again would not help. */
export const SETTINGS_INVALID = "The setting was not saved and is unchanged.";

// ---- Upload CSV: what the screen checks before it sends, and what each failure of the server says (design of `form-components`, section 8)
export const CSV_HINT = "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns.";
/** The hint of Upload CSV only: the one consequence worth knowing before "Upload". */
export const CSV_UPLOAD_HINT = `${CSV_HINT} Paneloom keeps a copy: later changes to your file won't show here until you replace it.`;
/** What the file chooser offers, for the upload and the replacement. */
export const CSV_ACCEPT = ".csv,.tsv,text/csv,text/tab-separated-values";
export const CSV_MAX_BYTES = 52_428_800;
export const CSV_REQUIRED = "Choose a CSV file to upload.";
const CSV_ONE_FILE = "Drop one file at a time. Choose the file you want to upload.";
const CSV_NOT_CSV = "That is not a CSV or TSV file. Choose a file that ends in .csv or .tsv. In a spreadsheet, use Save as and pick CSV.";
const CSV_TOO_LARGE = "That file is larger than 50 MB. Remove columns or rows you do not need, or split it into smaller files.";
const CSV_EMPTY = "The file is empty. Choose a file whose first line holds the column names.";
const CSV_UNREADABLE = "That file could not be read as CSV. Open it in a spreadsheet, check it, and save it again as CSV.";
const CSV_NOT_STORED = "The server could not store this file. The file may be fine. Try again, and if it keeps failing ask an admin to check the sandbox database.";

/** Problems of the file itself, by the `reason` of a `422 csv_invalid` (the loader's `DataError` code). `csv_malformed` has its own text when the row is known. */
export const csvReasonText: Record<string, string> = {
  csv_empty: CSV_EMPTY,
  csv_too_large: CSV_TOO_LARGE,
  csv_too_many_rows: "The file has more than 1,000,000 rows. Split it into smaller files, or keep only the rows you need.",
  csv_too_many_columns: "The file has more than 200 columns. Remove the columns you do not need.",
  csv_cell_too_large: "A cell or a column name holds more than 64 KB of text. Shorten it or remove that column.",
  csv_too_many_cells: "The file has too many cells (rows times columns, empty cells count). Remove the columns or rows you do not need, or split it into smaller files.",
  csv_malformed: "The file could not be read as CSV. Open it in a spreadsheet, look for a stray quotation mark, and save it again as CSV.",
  csv_invalid_encoding: "The file has characters that cannot be read, so it may not be a text file. Open it in a spreadsheet and save it again as CSV (UTF-8).",
};
const csvMalformedAt = (row: number) =>
  `Row ${row} could not be read. Row 1 is the column names. Check that every row uses the same separator (comma, semicolon or tab), that a value that holds the separator is in quotes, and that every opening quote has a closing one.`;
/** The sandbox failed, not the file: shown as a notice of the form, and the file stays chosen. */
export const csvServerReasons: readonly string[] = [
  "permission_denied",
  "execution_failed",
  "sandbox_is_internal_store",
  "dataset_exists",
  "dataset_not_found",
  "invalid_dataset_id",
  "invalid_config",
];

/** The first problem of the files the person chose or dropped, or undefined when one file can be uploaded. */
export function csvFileProblem(files: readonly File[]): string | undefined {
  if (files.length > 1) return CSV_ONE_FILE;
  const f = files[0];
  if (!f) return undefined;
  if (!/\.(csv|tsv)$/i.test(f.name) && f.type !== "text/csv" && f.type !== "text/tab-separated-values") return CSV_NOT_CSV;
  if (f.size === 0) return CSV_EMPTY;
  if (f.size > CSV_MAX_BYTES) return CSV_TOO_LARGE;
  return undefined;
}

/** Where a failed upload is shown: on the zone, on a field, or as the notice at the top of the form. */
export type CsvFailure = { at: "file" | "name" | "form"; text: string };

export function csvFailure(e: unknown): CsvFailure {
  if (!(e instanceof ApiError)) return { at: "form", text: GENERIC };
  if (e.status === 429 && e.code === "csv_busy") return { at: "form", text: "Another file is being loaded right now. Wait a moment and try again." };
  if (e.status === 429) return { at: "form", text: RATE_LIMITED };
  if (e.status === 0) return { at: "form", text: "The upload did not reach the server. Check your connection and try again." };
  if (e.status === 413) return { at: "file", text: CSV_TOO_LARGE };
  if (e.status === 415) return { at: "file", text: "Only CSV or TSV files can be uploaded. Choose a file that ends in .csv or .tsv." };
  if (e.status === 403) return { at: "form", text: "Only an admin can add a source." };
  if (e.status === 503) return { at: "form", text: "CSV upload is not set up on this server. Ask an admin to check the sandbox database settings." };
  if (e.status === 422 && e.code === "csv_invalid") {
    const reason = e.body?.["reason"];
    const row = e.body?.["row"];
    if (typeof reason === "string" && csvServerReasons.includes(reason)) return { at: "form", text: CSV_NOT_STORED };
    if (reason === "csv_malformed" && typeof row === "number") return { at: "file", text: csvMalformedAt(row) };
    return { at: "file", text: (typeof reason === "string" && Object.hasOwn(csvReasonText, reason) ? csvReasonText[reason] : undefined) ?? CSV_UNREADABLE };
  }
  if (e.status === 400) {
    const issues = e.body?.["issues"];
    const paths = Array.isArray(issues) ? issues.map((i) => (i as { path?: unknown } | null)?.path) : [];
    if (paths.includes("/name")) return { at: "name", text: NAME_EMPTY };
    return { at: "form", text: DETAILS_INVALID };
  }
  return { at: "form", text: GENERIC };
}

/** Where a failure of the replacement is shown: on the zone, as a notice, or it ends or restarts the flow (`gone`: the source was deleted; `changed`: another replacement committed first). */
export type ReplaceFailure = { at: "file" | "form" | "gone" | "changed"; text: string };

/** The failures of "Replace file": the upload's table for the file and the server, and its own words for who may, and for the state of the source. */
export function replaceFailure(e: unknown): ReplaceFailure {
  if (e instanceof ApiError) {
    if (e.status === 403) return { at: "form", text: "Only an admin can replace a file." };
    if (e.status === 404) return { at: "gone", text: "This source no longer exists." };
    if (e.code === "source_changed") return { at: "changed", text: "The file of this source was replaced while you were reading this. Choose the file again." };
    if (e.code === "source_not_csv") return { at: "form", text: "This source has no file to replace." };
    if (e.status === 409) return { at: "form", text: GENERIC };
  }
  const f = csvFailure(e);
  return f.at === "name" ? { at: "form", text: GENERIC } : (f as ReplaceFailure);
}

/** A name in a dialog title, in curly quotes (U+201C, U+201D), as the person wrote it: `Delete “Q3 sales”?`. */
export const quoted = (name: string) => `“${name}”`;

/** The "Make this query cheaper" section of the Query tab. */
export const CHEAPER_HEADING = "Make this query cheaper";
export const CHEAPER_INTRO = "Paneloom only reads your data. Someone who can change the database can run this SQL to make the query faster.";
export const indexHintLine = (table: string, columns: string[]) => `Index on ${table} (${columns.join(", ")})`;
export const indexHintWhy = (table: string, rows: number) => `This query reads about ${words(rows)} rows of ${table} to join it. An index on these columns may let the database skip most of them.`;
export const viewHintLine = (tables: string[]) => `A view that joins ${tables.join(", ")}`;
export const VIEW_HINT_WHY = "A view is not faster by itself. It gives you one table to point a widget at, and a place to decide how repeated rows are handled. Ask whoever runs the database about a materialized view if it is still slow.";
export const suggestedSqlLabel = (line: string) => `Suggested SQL: ${line}`;

/** The source label of a dashboard whose source the caller may not see: it names nothing. */
export const NEUTRAL_SOURCE = "Another source";

// ---- the source picker of Ask AI (ask-ai-source-select, the designer's texts in #759)
export const SOURCE_SEARCH = "Search sources";
export const SOURCE_ACTION_UPLOAD = "Upload CSV…";
/** "A source change in the chat": the button under the latest answer and the line before it. */
export const SOURCE_CHANGE = "Change source";
export const SOURCE_ACTION_CONNECT = "Connect database…";
export const sourceNoMatch = (query: string) => `No sources match “${query}”.`;
