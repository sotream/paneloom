import type { Dashboard } from "@paneloom/catalog";

export type { Dashboard };

/** One idea of `GET /sources/{id}/suggestions`: the request and the kind of widget it would build. */
export interface Suggestion {
  text: string;
  type: "KpiCard" | "LineChart" | "BarChart" | "DataTable";
}

export interface SourceView {
  id: string;
  key: string;
  name: string;
  type: "postgres" | "mysql" | "csv";
  /** A `mysql` source: the server the account check found. */
  flavor?: "mysql" | "mariadb";
  /** An ISO 4217 code that formats the money values of the source's widgets, or null. */
  currency: string | null;
  createdAt: string;
  /** A CSV source: when its file was last replaced; absent if never. */
  replacedAt?: string;
  /** Only in `GET /sources`: how many dashboards use the source. */
  dashboardCount?: number;
  /** Only in the answer that connected the source: `role_can_create`, the role can create tables in `schema`. */
  warnings?: { code: string; schema: string }[];
  /** A `postgres` or `mysql` source: the tables, views and materialized views the role could read at the last introspection; absent until one. */
  tableCount?: number;
  dataset?: { table: string; rowCount: number; columns: unknown[] };
  /** `{ estimate: false }` when the query cost guard is on and this source cannot be estimated; absent otherwise. */
  capabilities?: { estimate: false };
  /** `GET /sources` rows: the source is restricted. */
  restricted?: boolean;
  /** `GET /sources/{id}`: the mode and the caller's own level (`admin` for an admin, else `use`); never the grant list. */
  access?: { mode: AccessMode; level: "use" | "admin" };
}

export type AccessMode = "open" | "restricted";
/** What a person may do with a dashboard: read it, change it, change who has access. */
export type DashboardLevel = "view" | "edit" | "manage";
const LEVELS: DashboardLevel[] = ["view", "edit", "manage"];
/** The caller's own access to a dashboard, from `GET /dashboards/{id}`. */
export interface DashboardAccess {
  mode: AccessMode;
  level: DashboardLevel;
}
/**
 * Whether `access` reaches `min`. An answer without `access` (an older server) counts as reaching it: the server enforces the level, the app only hides what would be refused.
 */
export const atLeast = (access: Pick<DashboardAccess, "level"> | undefined, min: DashboardLevel): boolean => access === undefined || LEVELS.indexOf(access.level) >= LEVELS.indexOf(min);

export type PrincipalKind = "user" | "group" | "token";
export interface Grant {
  id: string;
  principal: { kind: PrincipalKind; id: string; label: string };
  level: DashboardLevel | "use";
  /** The level the grant gives after the role ceiling; `null` when it gives nothing. */
  effectiveLevel?: DashboardLevel | "use" | null;
  /** Why `effectiveLevel` differs from `level`; absent when it does not (never on a group). */
  limit?: GrantLimit;
  /** `true` on the caller's own grant (a group they are in too); absent otherwise. */
  self?: true;
  createdAt: string;
  createdBy: { label: string };
}
export type GrantLimit = "role" | "unknown_role" | "inactive";
/** The owner of a dashboard, in the grant list: the level they have on it by the rule of a request. */
export interface GrantOwner {
  principal: { kind: PrincipalKind | "static"; id: string; label: string };
  role: Role | null;
  effectiveLevel: DashboardLevel | null;
  limit?: GrantLimit;
  self?: true;
}
/** `GET /dashboards/{id}/grants` and `GET /sources/{id}/grants`. */
export interface GrantList {
  mode: AccessMode;
  /** A dashboard's answer only: `null` for a dashboard with no owner. */
  owner?: GrantOwner | null;
  grants: Grant[];
}
/** A person from `GET /people`: an id and a label, never an email address. */
export interface Person {
  id: string;
  label: string;
  /** The role stored at the last sign-in; `null` when none. */
  role?: Role | null;
}

/** What replacing the file of a CSV source would do, from `POST /sources/{id}/csv/preview` (and the `preview` of `409 widgets_affected`). */
export interface ReplacePreview {
  rows: number;
  previousRows: number;
  columns: { kept: string[]; retyped: { name: string; from: string; to: string }[]; added: string[]; removed: string[] };
  dashboards: ReplaceDashboard[];
  affected: number;
}

/** A dashboard of the source with its widgets that no longer fit the new file; `type` is the widget's component, for its icon. */
export interface ReplaceDashboard {
  id: string;
  title: string;
  widgets: { id: string; title: string; type?: string; columns: { name: string; problem: "missing" | "type_changed" }[] }[];
}

/** The `200` of `PUT /sources/{id}/csv`: the source, the counts and where to fix what broke (only the dashboards with an affected widget). */
export interface ReplaceResponse {
  source: SourceView;
  changes: { rows: number; previousRows: number; columnsKept: number; columnsRetyped: number; columnsAdded: number; columnsRemoved: number; widgetsAffected: number };
  dashboards: ReplaceDashboard[];
}

export interface SchemaColumn {
  name: string;
  type: "number" | "text" | "boolean" | "date" | "timestamp" | "other";
  nativeType: string;
  nullable: boolean;
  redacted?: boolean;
  /** Why a hidden column is hidden: the built-in name pattern or the Settings list. */
  hiddenBy?: "setting" | "pattern";
  samples?: unknown[];
}

export interface SchemaView {
  namespace: string;
  truncated: boolean;
  tables: { name: string; kind: string; columns: SchemaColumn[] }[];
}

export interface SettingsView {
  includeSamples: boolean;
  /** An admin only: absent for an editor or a viewer (settings-redact-role). */
  redactColumns?: string[];
  /** The number of entries of the hidden-column list, for every role (names only for an admin). */
  redactColumnsCount: number;
  categoryValues: boolean;
  /** The line "City names": follows `categoryValues` (`value-synonyms`). */
  cityNames?: { sent: boolean };
  qualitySignals: boolean;
  /** An admin in `oidc` mode only (rp-logout-setting). */
  rpLogout?: boolean;
  rpLogoutAvailable?: boolean;
  model: {
    provider: string;
    location: "local" | "remote";
    /** An admin only (settings-target-admin); absent for an editor or a viewer. */
    target?: string;
    categories: { schema: boolean; request: boolean; samples: boolean; categoryValues: boolean; qualitySignals: boolean };
    allowRemote: boolean;
    model: string;
  };
  /** What the server can send (alerts-ui): editors and admins only. */
  jobs?: JobsSettings;
}

/** The `jobs` block of `GET /settings` (alerts-ui). */
export interface JobsSettings {
  email: { available: boolean; allowedDomains: string[] };
  webhooks: { available: boolean; allowedHosts: string[] };
  minPeriodMinutes: number;
}

export interface DashboardRecord {
  id: string;
  sourceId: string;
  title: string;
  version: number;
  /** Layout saves into the current version since it was stored (`PUT .../layout`); 0 for a new version. Absent from an older server. */
  layoutRevision?: number;
  updatedAt: string;
  dashboard: Dashboard;
  /** Only in the answer of `GET /dashboards/{id}`: any version has held a widget, so the source can no longer change. */
  sourceLocked?: boolean;
  /** The caller's own mode and level on the dashboard. */
  access?: DashboardAccess;
}

/** One line of `GET /dashboards`: no widgets' titles, queries or data, only where each widget sits. */
export interface DashboardSummary extends Omit<DashboardRecord, "dashboard" | "sourceLocked" | "access"> {
  /** The dashboard is restricted. */
  restricted?: boolean;
  /** The caller's own level on the dashboard; absent from an older server. */
  level?: DashboardLevel;
  /** Only for a caller who may edit: the widgets of the current version that no longer fit the columns of a CSV source. */
  brokenWidgets?: number;
  layout: { x: number; y: number; w: number; h: number; type: string; title?: string }[];
  widgetCount: number;
}

export interface RunColumn {
  alias: string;
  kind: "dimension" | "measure";
  type: string;
  /** A dimension on an enum column: its labels in declaration order, the natural order of its values. */
  enumOrder?: string[];
}

/** A dashboard filter as sent to the server: a Filter widget's id and the chosen value (never a column). `null` is a select's no-value choice. */
export type RequestFilter = { filterId: string; value: string | null | string[] | { from?: string; to?: string } };

export type DashboardFilters = {
  /** `period`: a date range that replaced the widget's own period (the range that ran and its column, ISO days). */
  applied: { filterId: string; field: string; text: string; period?: { field: string; from: string; to: string } }[];
  skipped: { filterId: string; reason: "not_a_target" | "column_not_in_table" | "column_hidden" | "type_mismatch"; columnType?: "text" | "number" | "boolean" | "date" | "other" }[];
};

/** "Make this query cheaper": suggested SQL for someone who can change the database. Validated by `parseHints`. */
export interface Hints {
  indexes: { table: string; columns: string[]; rows: number; sql: string }[];
  view?: { sql: string };
}

export interface RunResult {
  columns: RunColumn[];
  rows: Record<string, unknown>[];
  rowCount: number;
  truncated: boolean;
  durationMs: number;
  sql: string;
  /** `sql` laid out one clause per line, for reading; the Query tab shows it. Absent from an older server. */
  displaySql?: string;
  params: unknown[];
  /** The source's currency (a code or null), for money values. Absent from an older server. */
  currency?: string | null;
  /** An empty result with a period: the first and last date of the period's column over the whole table. */
  dataBounds?: { column: string; min: string | null; max: string | null };
  /** A line chart with week, month, quarter or year buckets: whether the first and the last bucket are cut. */
  /** `from` and `until` (ISO days, UTC): the data's first day and its latest day not after today, present when an end is partial. `lastCount`: trailing partial buckets, when 2 or more. */
  partialBuckets?: { first: boolean; last: boolean; lastCount?: number; from?: string; until?: string };
  /** Which dashboard filters the server applied to this widget and which it skipped; present when filters with a value were sent. */
  dashboardFilters?: DashboardFilters;
  /** The fields of sum and avg measures that some of the filtered rows lack (only where `missing` is above 0). */
  missing?: { field: string; missing: number; total: number; /** sum_last: the used days (ISO) that have a gap. */ days?: string[] }[];
  /** Rows a cleaning filter left out as negative (`zeroToo`: 0 or less), counted under the other filters. */
  leftOut?: { field: string; count: number; zeroToo: boolean }[];
  /** The rows that the widget's `unasked` filters leave out, of those that pass the other filters; `from` and `until` (ISO days) when the rows that stay start later or end earlier. */
  notCounted?: { rows: number; total: number; from?: string; until?: string };
  /** Id-like columns of the widget's table that repeat (distinct below rows). Counts only, never values. */
  repeats?: { column: string; rows: number; distinct: number }[];
  /** Rows of the first avg (else sum) field that are 0 or less (negative only for a sum); only above 0. */
  nonPositive?: { field: string; count: number; negativeOnly: boolean };
  /** A KpiCard under a date range with both ends: the measure over the previous period of the same length, and, for a card with a time bucket, over the range. */
  /** Suggested SQL of a joined run (see `Hints`); ephemeral, held with the answer. */
  hints?: Hints;
  comparison?: { previous: { from: string; to: string; value: number | null }; total?: number | null };
  /** Rows dated after today and repeated values made of nines, under the widget's filters. */
  unusual?: (({ kind: "after_today"; column: string; count: number; from: string; to: string } | { kind: "nines"; column: string; value: number; count: number; agg: "avg" | "sum" }) & { /** A row rule excluded these rows. */ leftOut?: true })[];
}

export interface Trace {
  model: string;
  promptIds: string[];
}

/** How the tables of a turn were chosen on a source that does not fit the prompt. */
export interface Selection {
  via: "model" | "filter" | "order";
  tables: string[];
  total: number;
}

/** The rows of an answer and of its table; the first and last day (YYYY-MM-DD) when they are not the table's; `mixed`: an answer with no filter. */
export type AnswerCoverage = { rows: number; total: number; mixed?: true; from?: string; until?: string };
export type ChatOutcome = "changes" | "clarify" | "message" | "propose_remove" | "propose_merge" | "merged" | "propose_rows" | "rows_decided";

/** One group of spellings of a finding (`value-merge-chat`): what a merge of it would make. */
export interface FindingGroupView {
  name: string;
  rows: number;
  values: { value: string; rows: number }[];
  /** More spellings than the engine listed (its cut): only the listed ones are merged. */
  more?: true;
  /** The rows whose spelling is not the proposed name: what a merge changes. */
  changeRows: number;
  status: "pending" | "merged" | "kept";
  /** A new-spelling group: the id of the rule its values join. */
  add?: string;
  /** Merged by a rule that another dashboard made. */
  elsewhere?: boolean;
  /** Decided together with other groups by one pick: no line of its own. */
  bulk?: true;
}

/** The `detail` of a message of outcome `propose_merge`, made by the server's code (every caller reads it; for a column that is hidden, the groups are dropped). */
export interface FindingDetailView {
  codeMade: true;
  kind: "merge" | "add";
  table: string;
  column: string;
  /** The non-null rows read of the column: the denominator of every share. */
  rows: number;
  more?: true;
  partial?: true;
  /** A merge by hand: the person asked for it. */
  requested?: true;
  /** A group that a model suggested (`value-synonyms`): one group, the card says so. */
  origin?: "ai";
  groups: FindingGroupView[];
  /** The finding still takes picks. */
  open?: boolean;
  /** The other dashboards a merge would change. */
  others?: number;
}

/** A rule of a source that merges spellings of one text column (`GET /sources/{id}/value-rules`). */
export interface ValueRuleView {
  id: string;
  table: string;
  column: string;
  name: string;
  values: { value: string; rows: number }[];
  /** False when the column is no longer a text column of the source. */
  active: boolean;
  actor: { id: string; kind: string; label: string } | null;
  /** The name is not one of the spellings. */
  renamed: boolean;
  /** Who renamed it; null when not renamed or unknown. */
  renamedBy: { id: string; kind: string; label: string } | null;
  /** How many dashboards of the source read the column. */
  dashboards: number;
  createdAt: string;
  /** A merge made on the Value rules page can be undone. */
  canUndo?: boolean;
  /** What the undoable merges brought together, largest first; only with `canUndo`. */
  merged?: { values: ValueRuleView["values"] }[];
}

/** What a rule can be merged with: another rule of the column (`ruleId`) or a raw value no rule holds (`value`). */
export interface MergeOption {
  ruleId?: string;
  value?: string;
  name: string;
  values: ValueRuleView["values"];
}

/** A message of the conversation as `GET /dashboards/{id}/chat` gives it. */
/** The `detail` of a message of outcome `propose_rows`; `value`, `from` and `to` are dropped for a column that is hidden. */
export interface RowFindingDetailView {
  codeMade: true;
  table: string;
  column: string;
  test: "after_today" | "nines";
  value?: number;
  count: number;
  total: number;
  open?: boolean;
  others?: number;
  agg?: "avg" | "sum";
}

/** The rows of a row finding (`Show rows`), values as stored. */
export interface FindingRows {
  total: number;
  columns: string[];
  rows: (string | number | boolean | null)[][];
}

export interface RowRuleView {
  id: string;
  table: string;
  column: string;
  test: "after_today" | "nines";
  value: number | null;
  active: boolean;
  actor: { id: string; kind: string; label: string } | null;
  createdAt: string;
  rows: number | null;
  dashboards: number;
}

export interface ChatMessageView {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: string;
  /** The widget that was selected when the person wrote it. */
  widgetId?: string;
  /** A user message with `widgetId`: the widget's title and catalog type, read by the server (none when it cannot be found). */
  widget?: { title: string; type: string };
  outcome?: ChatOutcome;
  /** `changes`: the version the turn stored; `propose_remove`: the version of the save that applied it (none until it is applied). */
  version?: number;
  detail?: {
    changes?: { id: string; action: "added" | "replaced"; title: string; type?: string }[];
    /** The stored answer came from the repair attempt. */
    repaired?: boolean;
    /** `changes` that added a widget: how many more fit, when 4 or fewer. */
    room?: number;
    restored?: { widgetId: string; paths: string[] }[];
    options?: string[];
    /** `clarify` whose options keep different rows: what each covers, in the order of the options, counted by the server. */
    coverage?: AnswerCoverage[];
    /** The dates of the table cross a calendar year: a month of `coverage` is shown with its year. */
    coverageYears?: true;
    widgets?: { id: string; title: string; type?: string }[];
    /** The tables the model looked at on a large source (`table-selection`). */
    selection?: Selection;
    /** Made by the server's code, not the model (a finding, a pick's result, a hand merge). */
    codeMade?: true;
    /** `propose_merge`: the groups and the rest of `FindingDetailView`; `merged`: how many groups the pick took. */
    groups?: FindingGroupView[] | number;
    kind?: "merge" | "add";
    table?: string;
    column?: string;
    more?: true;
    partial?: true;
    requested?: true;
    origin?: "ai";
    open?: boolean;
    others?: number;
    /** `propose_merge`: the rows read; `merged`: the change rows as text ("city · 4 spellings — merged"). */
    rows?: number | string[];
    /** `merged`: how many spellings the pick took. */
    spellings?: number;
  };
  /** A user message: who wrote it (`you`, and a label with no id). */
  actor?: { you: boolean; label: string };
}

export interface ChatHistory {
  version: number;
  messages: ChatMessageView[];
}

export type ChatResponse =
  | { status: "ok"; outcome: ChatOutcome; version: number; user: ChatMessageView; assistant: ChatMessageView; /** A finding of spellings that follows the turn (made by code). */ finding?: ChatMessageView; dashboard?: Dashboard; trace: Trace }
  | { status: "failed"; error: { code: string; message?: string; status?: number; providerCode?: string; issues?: unknown[] }; trace: Trace };

/** The answer of a pick on a finding: the person's message, the composed answer, the finding with its groups marked, and the version (the same as before for `keep`). */
export interface FindingPickResult {
  status: "ok";
  version: number;
  user: ChatMessageView;
  assistant: ChatMessageView;
  finding: ChatMessageView;
}

export type Role = "viewer" | "editor" | "admin";
export const ROLE_ORDER: Role[] = ["viewer", "editor", "admin"];

/** Who is signed in, from `GET /api/v1/session`. */
export interface Me {
  kind: "static" | "token" | "user";
  role: Role;
  label: string;
  /** When the credential expires (ISO 8601); `null` when it does not. Limits the expiry choices of a new access token. */
  expiresAt?: string | null;
}

export interface TokenView {
  id: string;
  name: string;
  role: Role;
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

/** What a person changed in a manual version (the `change` of a version). */
export interface VersionChange {
  widgetId: string;
  action: "edit" | "pin" | "unpin" | "undo";
  field?: string;
  value?: string;
}

/** One line of `GET /dashboards/:id/versions`. */
export interface VersionEntry {
  version: number;
  reason: "create" | "generate" | "save" | "edit" | "revert";
  createdAt: string;
  widgetId: string | null;
  change: VersionChange | null;
  /** Who made it; `null` for a version from before migration 0008. No id, kind or email. */
  actor: { you: boolean; label: string } | null;
  /** The version a revert restored and that version's time; `null` for any other version. */
  restoredFrom: { version: number; createdAt: string } | null;
  /** The newest entry only: it is a restore and the dashboard still equals the restored version (title left out). */
  restoredUnchanged?: boolean;
  /** The request or instruction, cut to 80 characters (generation and AI edit only). */
  request?: string;
}

/** `GET /dashboards/:id/widgets/:widgetId/choices`: who pinned each pinned path (`you`, and the label the auth layer gives them). */
export interface ChoicesView {
  pinned: { path: string; by: { you: boolean; label: string } | null }[];
}
