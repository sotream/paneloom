import type {
  Dashboard,
  DashboardRecord,
  DashboardSummary,
  ChoicesView,
  VersionChange,
  VersionEntry,
  ChatHistory,
  ChatResponse,
  FindingPickResult,
  FindingRows,
  RowRuleView,
  MergeOption,
  ValueRuleView,
  ReplacePreview,
  ReplaceResponse,
  RequestFilter,
  Hints,
  RunResult,
  SchemaView,
  SettingsView,
  SourceView,
  Suggestion,
  Me,
  TokenView,
  AccessMode,
  DashboardAccess,
  DashboardLevel,
  Grant,
  GrantList,
  Person,
  PrincipalKind,
} from "./types.js";

/** Only an http(s) address is followed: anything else (`javascript:`, `data:`) is ignored. */
const httpUrl = (v: string): boolean => {
  try {
    return ["https:", "http:"].includes(new URL(v).protocol);
  } catch {
    return false;
  }
};

/** The key an older version kept the API token under; the app only removes it. */
export const LEGACY_TOKEN_KEY = "paneloom.token";

// ---- Jobs: alerts, reports and webhook destinations (jobs-api, alerts-ui). Every field marked "alerts-ui" may be absent on an older server.

export type Operator = "gt" | "gte" | "lt" | "lte" | "eq" | "neq";
export type DisabledReason = "manual" | "creator_token_revoked" | "access_lost" | "invalid_schedule";
export type ChannelWarning = { code: "channel_unavailable"; channel: "email" | "webhook" };
/** How the widget formats its numbers (alerts-ui): the list pages format a value like the widget does. */
export type JobDisplay = { format: "number" | "percent" | "currency"; decimals: number | null; unit: string | null; currency: string | null };
interface JobBase {
  id: string;
  name: string;
  enabled: boolean;
  disabledReason: DisabledReason | null;
  dashboardId: string;
  recipients: string[];
  webhookIds: string[];
  stateSince: string;
  lastErrorClass: string | null;
  nextRunAt: string | null;
  createdAt: string;
  updatedAt: string;
  warnings: ChannelWarning[];
  /** alerts-ui */
  dashboardTitle?: string;
}
export interface AlertView extends JobBase {
  widgetId: string;
  condition: { operator: Operator; threshold: number };
  measure?: string;
  point?: "last" | "previous";
  schedule: { everyMinutes: number };
  forChecks: number;
  cooldownMinutes: number;
  renotifyMinutes: number;
  onNoData: "error" | "ignore";
  state: "ok" | "triggered" | "error";
  lastCheckedAt: string | null;
  lastValue: number | null;
  /** alerts-ui: the failed checks in a row. */
  failedChecks?: number;
  /** True while the alert is triggered and its trigger was not sent because of the quiet time (read-only). */
  heldByQuietTime?: boolean;
  /** alerts-ui: `null` when the widget is gone. */
  widget?: { title: string | null; component: string; display: JobDisplay } | null;
}
export type ReportSchedule = { frequency: "daily" | "weekly" | "monthly"; time: string; weekdays?: number[]; dayOfMonth?: number | "last" };
export interface ReportView extends JobBase {
  widgetIds: string[] | null;
  schedule: ReportSchedule;
  timezone: string;
  state: "ok" | "error";
  lastRunAt: string | null;
  lastStatus: string | null;
  /** alerts-ui: the KPI cards it would send now. */
  cards?: number;
  /** alerts-ui: the newest scheduled run. */
  /** run-history-panel: the `JOBS_MISFIRE_GRACE` of the server, in minutes. */
  misfireGraceMinutes?: number;
  lastRun?: { status: "ok" | "partial" | "error" | "skipped"; scheduledFor: string; finishedAt: string | null; cards: { ok: number; noData: number; unavailable: number } | null; skipReason: "missed" | null } | null;
}
/** A delivery in a run history (jobs-api): read-only; no address, URL or message. `target` is a destination id, `null` for email. */
export type RunDelivery = {
  id: string;
  channel: "email" | "webhook";
  target: string | null;
  event: string;
  status: "pending" | "sent" | "failed" | "blocked" | "dropped";
  attempts: number;
  errorClass: string | null;
  httpStatus: number | null;
  sentAt: string | null;
};
/** One run of an alert or a report (`GET /alerts/{id}/runs`, `/reports/{id}/runs`); the value fields are an alert's, `items` a report's. */
export type RunView = {
  id: string;
  scheduledFor: string;
  startedAt: string;
  finishedAt: string | null;
  trigger: "scheduled" | "manual";
  status: "ok" | "no_data" | "error" | "partial" | "skipped";
  attempts: number;
  errorClass: string | null;
  dashboardVersion: number | null;
  value?: number | null;
  conditionMet?: boolean | null;
  stateBefore?: "ok" | "triggered" | "error" | null;
  stateAfter?: "ok" | "triggered" | "error" | null;
  suppressed?: boolean | null;
  items?: { title: string; status: "ok" | "no_data" | "unavailable"; formatted: string; bucket?: string }[] | null;
  deliveries: RunDelivery[];
};
/** One entry of the audit log (`GET /runs`, admin only): only the fields the Activity tab reads; `actor.id` is not typed, so it cannot be shown. */
export type ActivityEntry = {
  id: string;
  at: string;
  kind: string;
  status: string;
  reason?: string;
  durationMs: number;
  dashboardId: string | null;
  sourceId?: string | null;
  widgetId?: string;
  widgetTitle?: string;
  text?: string;
  displaySql?: string;
  /** The query with the values filled in (`GET /runs`), what "Copy SQL" copies. */
  copySql?: string;
  params?: unknown[];
  model?: string;
  promptIds?: string[];
  traceId?: string | null;
  actor: { kind: string; label: string } | null;
};
export interface WebhookView {
  id: string;
  name: string;
  host: string;
  port: number;
  secretRotatedAt: string | null;
  previousSecretUntil: string | null;
  createdAt: string;
  /** alerts-ui: the jobs the caller can see that use it. */
  usedBy?: { alerts: number; reports: number };
}
export type AlertBody = Partial<Pick<AlertView, "name" | "widgetId" | "condition" | "measure" | "point" | "schedule" | "forChecks" | "cooldownMinutes" | "renotifyMinutes" | "onNoData" | "recipients" | "webhookIds" | "enabled">> & { dashboardId?: string };
export type ReportBody = Partial<Pick<ReportView, "name" | "widgetIds" | "schedule" | "timezone" | "recipients" | "webhookIds" | "enabled">> & { dashboardId?: string };
export type TestResult = {
  channel: "email" | "webhook";
  target: string | null;
  status: "sent" | "failed" | "blocked";
  class: string;
  /** Why a webhook was blocked. Only `POST /webhooks/{id}/test` sends it (with `class` "blocked"); the job tests (`POST /alerts/{id}/test`) put the reason in `class`. */
  reason?: string;
};
export type AlertRun = { status: "ok" | "no_data" | "error"; value: number | null; formatted: string | null; conditionMet: boolean; errorClass?: string };
export type ReportRun = { status: string; items: unknown[]; subject: string | null; text: string | null; errorClass?: string };

/** A failed call: `status` 0 means the network, `code` is the API's `error` field when there was one. */
/** `forAi` in pieces: the opening and the generation requests once for a dashboard, the filters applied to the widget, and the rest of the widget's text. */
export type CopyTexts = { forAi: string; sql: string; parts: { opening: string; requests: string[]; filters: string[]; widget: string; source: string; schema: string } };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code?: string,
    /** The parsed JSON body of the answer, when there was one (`dashboards_changed` carries the current list). */
    readonly body?: Record<string, unknown>,
    /** The seconds of a `retry-after` header (a `429`), when there was one. */
    readonly retryAfter?: number,
  ) {
    super(code ?? `http_${status}`);
  }
}

/** The server's line of a refused name (`409` `name_taken`), else undefined. */
export const nameTakenMessage = (e: unknown): string | undefined => (e instanceof ApiError && e.code === "name_taken" && typeof e.body?.["message"] === "string" ? e.body["message"] : undefined);

const text = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;
/** The `hints` of a run answer or a `query_too_expensive` body: at most 4 indexes, bounded strings, finite numbers; whatever does not fit is ignored. `undefined` when nothing is left. */
export function parseHints(raw: unknown): Hints | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const o = raw as { indexes?: unknown; view?: unknown };
  const indexes: Hints["indexes"] = [];
  for (const e of Array.isArray(o.indexes) ? o.indexes : []) {
    if (indexes.length === 4) break;
    const i = e as { table?: unknown; columns?: unknown; rows?: unknown; sql?: unknown } | null;
    if (typeof i !== "object" || i === null) continue;
    if (!text(i.table, 128) || !text(i.sql, 4000) || typeof i.rows !== "number" || !Number.isFinite(i.rows) || i.rows < 0) continue;
    if (!Array.isArray(i.columns) || i.columns.length < 1 || i.columns.length > 4 || !i.columns.every((c) => text(c, 128))) continue;
    indexes.push({ table: i.table, columns: i.columns as string[], rows: i.rows, sql: i.sql });
  }
  const v = o.view as { sql?: unknown } | null | undefined;
  const view = typeof v === "object" && v !== null && text(v.sql, 4000) ? { sql: v.sql } : undefined;
  return indexes.length === 0 && !view ? undefined : { indexes, ...(view && { view }) };
}

/** The connection of a PostgreSQL source in fields: the server builds the URL. `sslmode` and `caCertificate` are sent only when set. */
export interface ConnectionFields {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  schema?: string;
  sslmode?: "disable" | "no-verify" | "verify-full";
  caCertificate?: string;
}

/** The file name of a `Content-Disposition` header: `filename*` (RFC 5987, UTF-8) first, else `filename`; `undefined` when neither is usable. */
export function dispositionName(header: string | null): string | undefined {
  if (!header) return undefined;
  const star = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header)?.[1];
  if (star) {
    try {
      return decodeURIComponent(star.trim());
    } catch {
      // not valid percent-encoding: try the plain name
    }
  }
  const plain = /filename\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;]+))/i.exec(header);
  const name = (plain?.[1]?.replace(/\\(.)/g, "$1") ?? plain?.[2])?.trim();
  return name || undefined;
}

/** A downloaded file: the answer of the export route. */
export interface ExportedFile {
  blob: Blob;
  filename: string;
  /** From `X-Paneloom-Rows`; `undefined` when the header is missing. */
  rows: number | undefined;
  truncated: boolean;
}

export const isAbort = (e: unknown): boolean => e instanceof DOMException && e.name === "AbortError";

interface Options {
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  /** Send `body` as it is (a File) instead of JSON. */
  raw?: boolean;
  /** A check of the session itself: a `401` is the answer, not a session that ended. */
  probe?: boolean;
}

/** The version a save is based on and the layout revision of it that the screen shows (absent: 0, a version no layout save has touched yet). */
export type Base = { version: number; layoutRevision?: number | undefined };

export function createApi(env: { fetch: typeof fetch; onUnauthorized: () => void }) {
  /** Who wants to know that a dashboard answered the unknown-id 404 (hidden or deleted): the page that shows it. */
  const goneListeners = new Set<(dashboardId: string) => void>();
  /** The CSRF value of the session. Kept in memory only. */
  let csrf: string | undefined;
  let signingOut = false;
  /** One call with the app's headers (the CSRF value); a failed answer is thrown as an `ApiError`, a good one is returned unread. */
  async function call(method: string, path: string, o: Options = {}): Promise<Response> {
    const qs = Object.entries(o.query ?? {}).filter((e): e is [string, string | number] => e[1] !== undefined);
    const url = `/api/v1${path}${qs.length ? `?${qs.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}` : ""}`;
    const headers: Record<string, string> = { ...o.headers };
    if (csrf && method !== "GET") headers["x-paneloom-csrf"] = csrf;
    let body: BodyInit | undefined;
    if (o.body !== undefined) {
      if (o.raw) body = o.body as BodyInit;
      else {
        body = JSON.stringify(o.body);
        headers["content-type"] = "application/json";
      }
    }
    let res: Response;
    try {
      res = await env.fetch(url, { method, headers, body, signal: o.signal });
    } catch (e) {
      if (isAbort(e)) throw e;
      throw new ApiError(0, "network");
    }
    if (res.status === 401 && !o.probe) env.onUnauthorized();
    if (!res.ok) {
      let code: string | undefined;
      let body: Record<string, unknown> | undefined;
      try {
        const j = (await res.json()) as Record<string, unknown> | null;
        if (j && typeof j === "object") body = j;
        if (typeof j?.["error"] === "string") code = j["error"];
      } catch {
        // no JSON body: the status alone is the error
      }
      if (res.status === 404 && code === "dashboard_not_found") {
        const id = /^\/dashboards\/([^/?]+)/.exec(path)?.[1];
        if (id !== undefined) for (const f of goneListeners) f(decodeURIComponent(id));
      }
      const wait = Number(res.headers.get("retry-after") ?? NaN);
      throw new ApiError(res.status, code, body, Number.isFinite(wait) && wait >= 0 ? wait : undefined);
    }
    return res;
  }
  async function request<T>(method: string, path: string, o: Options = {}): Promise<T> {
    const res = await call(method, path, o);
    if (res.status === 204) return undefined as T;
    try {
      return (await res.json()) as T;
    } catch (e) {
      if (isAbort(e)) throw e;
      throw new ApiError(res.status, "bad_response");
    }
  }

  const enc = encodeURIComponent;
  /** Every page of a job list: `next` is the offset of the next page, `null` on the last. */
  async function all<T>(path: string, key: string, signal?: AbortSignal, dashboardId?: string): Promise<T[]> {
    const out: T[] = [];
    let offset: number | null = 0;
    // ponytail: at most 50 pages (10 000 jobs; JOBS_MAX defaults to 100), a guard against a server that never says null
    for (let i = 0; offset !== null && i < 50; i++) {
      const r: Record<string, unknown> = await request("GET", path, { query: { dashboardId, limit: 200, ...(offset > 0 && { offset }) }, signal });
      out.push(...((r[key] as T[] | undefined) ?? []));
      offset = typeof r["next"] === "number" ? r["next"] : null;
    }
    return out;
  }
  return {
    request,
    /** Calls `f` with the id of a dashboard that answers `404 dashboard_not_found`; returns the way to stop. */
    onDashboardGone: (f: (dashboardId: string) => void) => {
      goneListeners.add(f);
      return () => void goneListeners.delete(f);
    },
    /** Signs a typed token in: the one call that carries it, in the body. The session cookie is the answer; a failed answer is thrown as an `ApiError` (`401`: not accepted, `0`: no answer). */
    tokenLogin: async (token: string): Promise<void> => {
      let res: Response;
      try {
        res = await env.fetch("/auth/token-login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }), credentials: "same-origin" });
      } catch {
        throw new ApiError(0, "network");
      }
      if (!res.ok) throw new ApiError(res.status);
    },
    /** Reads the session the cookie stands for and returns who it is. A `401` is thrown, never taken as an ended session. */
    session: async (): Promise<{ version?: string; me?: Me }> => {
      let r: { version?: string; actor?: Me; expiresAt?: string | null; csrf?: string };
      try {
        r = await request<{ version?: string; actor?: Me; expiresAt?: string | null; csrf?: string }>("GET", "/session", { probe: true });
      } catch (e) {
        // a session with no role gets its CSRF value with the `no_access` answer, so it can still sign out
        if (e instanceof ApiError && e.code === "no_access") csrf = typeof e.body?.["csrf"] === "string" ? (e.body["csrf"] as string) : undefined;
        throw e;
      }
      csrf = r.csrf;
      return { ...(r.version !== undefined ? { version: r.version } : {}), ...(r.actor ? { me: { ...r.actor, ...(r.expiresAt !== undefined && { expiresAt: r.expiresAt }) } } : {}) };
    },
    /**
     * Signs the session out: `POST /auth/logout` with the CSRF value. `{ to }` is where to go on success (`/`, or the provider's sign-out address); `"failed"` is any other answer
     * (the session may still be valid) and a network error; `"busy"` is a second call while one is in flight (nothing is sent). The CSRF value is kept until a success.
     */
    signOut: async (): Promise<{ to: string } | "failed" | "busy"> => {
      if (signingOut) return "busy";
      signingOut = true;
      try {
        const res = await env.fetch("/auth/logout", { method: "POST", headers: csrf === undefined ? {} : { "x-paneloom-csrf": csrf }, redirect: "manual", credentials: "same-origin" });
        // the 302 to `/` is an opaque redirect; 401 and 403 mean no session is left to end
        if (res.type === "opaqueredirect" || res.status === 401 || res.status === 403) {
          csrf = undefined;
          return { to: "/" };
        }
        // sign-out at the provider (rp-logout-setting): `200 { endSession }`
        if (res.status === 200) {
          const j = (await res.json()) as { endSession?: unknown };
          if (typeof j.endSession === "string" && httpUrl(j.endSession)) {
            csrf = undefined;
            return { to: j.endSession };
          }
        }
      } catch {
        // no answer, or one that is not JSON: the session may still be valid
      } finally {
        signingOut = false;
      }
      return "failed";
    },
    /** How people sign in here. Any failure counts as the token form. */
    authConfig: async (): Promise<{ mode: "token" | "oidc"; providerName?: string }> => {
      try {
        const res = await env.fetch("/auth/config");
        const j = (await res.json()) as { mode?: unknown; providerName?: unknown };
        if (res.ok && j.mode === "oidc") return { mode: "oidc", ...(typeof j.providerName === "string" ? { providerName: j.providerName } : {}) };
      } catch {
        // not reachable or not JSON: the token form
      }
      return { mode: "token" };
    },
    listTokens: (signal?: AbortSignal) => request<{ tokens: TokenView[] }>("GET", "/tokens", { signal }),
    createToken: (body: { name: string; role: string; expiresInDays?: number; neverExpires?: true }) => request<TokenView & { token: string }>("POST", "/tokens", { body }),
    revokeToken: (id: string) => request<void>("DELETE", `/tokens/${enc(id)}`),
    listSources: (signal?: AbortSignal) => request<{ sources: SourceView[] }>("GET", "/sources", { signal }),
    getSource: (id: string, signal?: AbortSignal) => request<SourceView>("GET", `/sources/${enc(id)}`, { signal }),
    /** The connection in fields (the app) or as a URL (scripts); `key` is left out so the server derives it from the name. */
    createSource: (body: { key?: string; name: string; type: "postgres" | "mysql"; currency?: string } & (ConnectionFields | { url: string; schema?: string })) =>
      request<SourceView>("POST", "/sources", { body }),
    /** Tries a connection and stores nothing. A failure is a `422` with a `reason` (`ApiError.body`). */
    testSource: (body: ConnectionFields & { type: "postgres" | "mysql" }, signal?: AbortSignal) =>
      request<{ ok: true; tables: number; truncated?: boolean; capabilities?: { estimate: false } }>("POST", "/sources/test", { body, signal }),
    uploadCsv: (file: File, name: string, signal?: AbortSignal, currency?: string, key?: string) =>
      request<SourceView>("POST", "/sources/csv", {
        query: { key, name, currency },
        body: file,
        raw: true,
        headers: { "content-type": "text/csv", "x-paneloom-filename": file.name },
        signal,
      }),
    /** Compares a file with a CSV source and changes nothing (admin): the dashboards on it and the widgets the new columns would break. */
    previewCsvReplacement: (id: string, file: File, signal?: AbortSignal) =>
      request<ReplacePreview>("POST", `/sources/${enc(id)}/csv/preview`, { body: file, raw: true, headers: { "content-type": "text/csv", "x-paneloom-filename": file.name }, signal }),
    /** Replaces the file of a CSV source (admin). `affected` is the number of affected widgets the person was shown; the server refuses (409 `widgets_affected`, with the fresh `preview`) when it is not the current number. */
    replaceCsv: (id: string, file: File, affected: number, signal?: AbortSignal) =>
      request<ReplaceResponse>("PUT", `/sources/${enc(id)}/csv`, {
        query: { affected },
        body: file,
        raw: true,
        headers: { "content-type": "text/csv", "x-paneloom-filename": file.name },
        signal,
      }),
    /** The one field of a source that can change (admin). */
    setSourceCurrency: (id: string, currency: string | null) => request<SourceView>("PATCH", `/sources/${enc(id)}`, { body: { currency } }),
    /** A source's name (admin); the key never changes. */
    renameSource: (id: string, name: string) => request<SourceView>("PATCH", `/sources/${enc(id)}`, { body: { name } }),
    /** `dashboards` is the number of dashboards the person was shown; the server refuses (409 `dashboards_changed`) when it is not the current number. */
    deleteSource: (id: string, dashboards?: number) => request<void>("DELETE", `/sources/${enc(id)}`, { query: { dashboards } }),
    getSchema: (id: string, samples: boolean, signal?: AbortSignal) =>
      request<SchemaView>("GET", `/sources/${enc(id)}/schema`, { query: { samples: samples ? 3 : undefined }, signal }),
    getSettings: (signal?: AbortSignal) => request<SettingsView>("GET", "/settings", { signal }),
    putSettings: (body: { includeSamples: boolean; redactColumns?: string[]; categoryValues: boolean; qualitySignals: boolean; rpLogout?: boolean }) =>
      request<SettingsView>("PUT", "/settings", { body }),
    listDashboards: (signal?: AbortSignal, sourceId?: string) =>
      request<{ dashboards: DashboardSummary[] }>("GET", "/dashboards", { query: { sourceId }, signal }),
    /** Stores a dashboard as a new one (version 1). */
    createDashboard: (sourceId: string, dashboard: Dashboard) => request<DashboardRecord>("POST", "/dashboards", { body: { sourceId, dashboard } }),
    getDashboard: (id: string, signal?: AbortSignal) => request<DashboardRecord>("GET", `/dashboards/${enc(id)}`, { signal }),
    /** The alerts and reports a delete of the dashboard takes with it (edit needed). */
    dashboardJobCounts: (id: string) => request<{ alerts: number; reports: number }>("GET", `/dashboards/${enc(id)}/job-counts`),
    /** The alerts and reports of all dashboards of a source (admin). */
    sourceJobCounts: (id: string) => request<{ alerts: number; reports: number }>("GET", `/sources/${enc(id)}/job-counts`),
    deleteDashboard: (id: string) => request<void>("DELETE", `/dashboards/${enc(id)}`),
    /** `undoTurn`: only the chat's Undo sends it, so the name a chat rename changed comes back (#943). */
    revert: (id: string, toVersion: number, change?: VersionChange, undoTurn?: boolean) =>
      request<DashboardRecord>("POST", `/dashboards/${enc(id)}/revert`, { body: { toVersion, ...(change && { change }), ...(undoTurn && { undoTurn }) } }),
    /** The versions of a dashboard, newest first; with `widgetId` only those that changed that widget and the generation that created it. */
    listVersions: (id: string, widgetId?: string, signal?: AbortSignal) =>
      request<{ versions: VersionEntry[] }>("GET", `/dashboards/${enc(id)}/versions`, { query: { widgetId }, signal }),
    /** Who pinned each pinned path of a widget. */
    getChoices: (id: string, widgetId: string, signal?: AbortSignal) =>
      request<ChoicesView>("GET", `/dashboards/${enc(id)}/widgets/${enc(widgetId)}/choices`, { signal }),
    getVersion: (id: string, version: number, signal?: AbortSignal) =>
      request<{ version: number; reason: string; createdAt: string; dashboard: Dashboard }>("GET", `/dashboards/${enc(id)}/versions/${version}`, { signal }),
    /** Runs a widget; `filters` are the dashboard filters with a value (a Filter widget's id and the chosen value): the server applies them. */
    runWidget: async (id: string, widgetId: string, signal?: AbortSignal, filters?: RequestFilter[]) => {
      const r = await request<RunResult>("POST", `/dashboards/${enc(id)}/widgets/${enc(widgetId)}/run`, { signal, ...(filters && filters.length > 0 && { body: { filters } }) });
      const { hints: raw, ...rest } = r as RunResult & { hints?: unknown };
      const hints = parseHints(raw);
      return hints ? { ...rest, hints } : rest;
    },
    /** The rows of a widget as a file (`csv` or `xlsx`), under the dashboard filters with a value. Read as a Blob; a body that stops is `ApiError(0, "network")`. */
    exportWidget: async (id: string, widgetId: string, format: "csv" | "xlsx", filters?: RequestFilter[], signal?: AbortSignal): Promise<ExportedFile> => {
      const res = await call("POST", `/dashboards/${enc(id)}/widgets/${enc(widgetId)}/export`, { query: { format }, signal, ...(filters && filters.length > 0 && { body: { filters } }) });
      let blob: Blob;
      try {
        blob = await res.blob();
      } catch (e) {
        if (isAbort(e)) throw e;
        throw new ApiError(0, "network");
      }
      const rows = Number(res.headers.get("x-paneloom-rows"));
      return {
        blob,
        filename: dispositionName(res.headers.get("content-disposition")) ?? `${widgetId}.${format}`,
        rows: res.headers.get("x-paneloom-rows") !== null && Number.isFinite(rows) ? rows : undefined,
        truncated: res.headers.get("x-paneloom-truncated") === "true",
      };
    },
    /** The texts of a widget (`forAi`, `sql`, and `parts`: `forAi` in pieces, for a text of several widgets), built on the server for the current version. Nothing runs on the source. */
    copyTexts: (id: string, widgetId: string, signal?: AbortSignal, filters?: RequestFilter[]) =>
      request<CopyTexts>("POST", `/dashboards/${enc(id)}/widgets/${enc(widgetId)}/copy`, { signal, ...(filters && filters.length > 0 && { body: { filters } }) }),
    /**
     * Saves a new version; `409 version_conflict` when `base.version`, or `base.layoutRevision` (the layout revision the screen shows, widget-rows), is no longer
     * current, so a save never puts back a layout another editor saved.
     */
    saveDashboard: (id: string, base: Base, dashboard: Dashboard, change?: VersionChange, appliesMessageId?: string) =>
      request<DashboardRecord>("PUT", `/dashboards/${enc(id)}`, {
        body: { baseVersion: base.version, layoutRevision: base.layoutRevision ?? 0, dashboard, ...(change && { change }), ...(appliesMessageId && { appliesMessageId }) },
      }),
    /** Saves a move or a resize into the current version (no new version); `409 version_conflict` when the version or its layout revision changed. */
    saveLayout: (id: string, base: Base, layout: Record<string, Dashboard["widgets"][number]["layout"]>) =>
      request<DashboardRecord>("PUT", `/dashboards/${enc(id)}/layout`, { body: { baseVersion: base.version, layoutRevision: base.layoutRevision ?? 0, layout } }),
    /** Moves a dashboard that has never had a widget to another source (a save of its empty document); `409 source_locked` otherwise. */
    moveDashboard: (id: string, base: Base, dashboard: Dashboard, sourceId: string) =>
      request<DashboardRecord>("PUT", `/dashboards/${enc(id)}`, { body: { baseVersion: base.version, layoutRevision: base.layoutRevision ?? 0, dashboard, sourceId } }),
    /** A source change from the chat: no version; the chat is kept (`chatCleared: false`) or, for a restricted old source, cleared. */
    changeDashboardSource: (id: string, baseVersion: number, sourceId: string) =>
      request<DashboardRecord & { chatCleared: boolean }>("POST", `/dashboards/${enc(id)}/source`, { body: { baseVersion, sourceId } }),
    /** The conversation of a dashboard, oldest first. */
    getChat: (id: string, signal?: AbortSignal) => request<ChatHistory>("GET", `/dashboards/${enc(id)}/chat`, { signal }),
    /** One turn: `baseVersion` is the version the panel showed (`409 version_changed` when it is not current); `widgetId` is the selected widget. */
    sendChat: (id: string, body: { message: string; baseVersion: number; widgetId?: string }, signal?: AbortSignal) =>
      request<ChatResponse>("POST", `/dashboards/${enc(id)}/chat`, { body, signal }),
    /** A pick on a finding of the chat (`merge`, `keep` or `add`; `groups` the indexes, default every pending one; `names` a name per index). `409 finding_decided` when another pick got there first. */
    pickFinding: (id: string, body: { messageId: string; action: "merge" | "keep" | "add"; groups?: number[]; names?: Record<number, string> }) =>
      request<FindingPickResult>("POST", `/dashboards/${enc(id)}/chat/finding`, { body }),
    /** The rules of a source that merge spellings of one text column; any role that can use the source. */
    pickRows: (id: string, body: { messageId: string; action: "keep" | "leave_out" }) => request<FindingPickResult>("POST", `/dashboards/${enc(id)}/chat/rows`, { body }),
    findingRows: (id: string, messageId: string, signal?: AbortSignal) => request<FindingRows>("GET", `/dashboards/${enc(id)}/chat/rows/${enc(messageId)}`, { signal }),
    rowRules: (sourceId: string, signal?: AbortSignal) => request<{ rules: RowRuleView[] }>("GET", `/sources/${enc(sourceId)}/row-rules`, { signal }),
    removeRowRule: (sourceId: string, ruleId: string) => request<void>("DELETE", `/sources/${enc(sourceId)}/row-rules/${enc(ruleId)}`),
    valueRules: (sourceId: string, signal?: AbortSignal) => request<{ rules: ValueRuleView[] }>("GET", `/sources/${enc(sourceId)}/value-rules`, { signal }),
    renameValueRule: (sourceId: string, ruleId: string, name: string) => request<ValueRuleView>("PATCH", `/sources/${enc(sourceId)}/value-rules/${enc(ruleId)}`, { body: { name } }),
    removeValueRule: (sourceId: string, ruleId: string) => request<void>("DELETE", `/sources/${enc(sourceId)}/value-rules/${enc(ruleId)}`),
    mergeOptions: (sourceId: string, ruleId: string, signal?: AbortSignal) => request<{ options: MergeOption[]; dashboards: number }>("GET", `/sources/${enc(sourceId)}/value-rules/${enc(ruleId)}/merge-options`, { signal }),
    mergeValueRule: (sourceId: string, ruleId: string, body: { with: ({ ruleId: string } | { value: string })[]; name: string }) => request<ValueRuleView>("POST", `/sources/${enc(sourceId)}/value-rules/${enc(ruleId)}/merge`, { body }),
    unmergeValueRule: (sourceId: string, ruleId: string) => request<ValueRuleView>("POST", `/sources/${enc(sourceId)}/value-rules/${enc(ruleId)}/unmerge`),
    /** Who has access to a dashboard (`manage`; `403` otherwise, `404` when hidden). */
    getDashboardGrants: (id: string, signal?: AbortSignal) => request<GrantList>("GET", `/dashboards/${enc(id)}/grants`, { signal }),
    /** Grants `level` to a principal (`201`, or `200` when it changed the principal's grant). */
    grantDashboard: (id: string, principal: { kind: PrincipalKind; id: string }, level: DashboardLevel) =>
      request<Grant>("POST", `/dashboards/${enc(id)}/grants`, { body: { principal, level } }),
    revokeDashboardGrant: (id: string, grantId: string) => request<void>("DELETE", `/dashboards/${enc(id)}/grants/${enc(grantId)}`),
    /** Sets the dashboard open or restricted; answers the dashboard view. */
    setDashboardAccess: (id: string, mode: AccessMode) => request<DashboardRecord & { access: DashboardAccess }>("PATCH", `/dashboards/${enc(id)}/access`, { body: { mode } }),
    /** Admin: who may use a source. */
    getSourceGrants: (id: string, signal?: AbortSignal) => request<GrantList>("GET", `/sources/${enc(id)}/grants`, { signal }),
    grantSource: (id: string, principal: { kind: PrincipalKind; id: string }) => request<Grant>("POST", `/sources/${enc(id)}/grants`, { body: { principal, level: "use" } }),
    revokeSourceGrant: (id: string, grantId: string) => request<void>("DELETE", `/sources/${enc(id)}/grants/${enc(grantId)}`),
    /** Admin: `restrictDashboards` restricts the source's open dashboards in the same call (else `409 dashboards_open` lists them). */
    setSourceAccess: (id: string, mode: AccessMode, restrictDashboards?: boolean) =>
      request<SourceView>("PATCH", `/sources/${enc(id)}/access`, { body: restrictDashboards === undefined ? { mode } : { mode, restrictDashboards } }),
    /** People who signed in, for a grant picker (at most 20; `q` is part of the label). */
    listPeople: (q?: string, signal?: AbortSignal) => request<{ people: Person[] }>("GET", "/people", { query: { q }, signal }),
    /** Every alert the caller can see (all pages, `limit` 200), of one dashboard when `dashboardId` is given. */
    listAlerts: (signal?: AbortSignal, dashboardId?: string) => all<AlertView>("/alerts", "alerts", signal, dashboardId),
    getAlert: (id: string, signal?: AbortSignal) => request<AlertView>("GET", `/alerts/${enc(id)}`, { signal }),
    createAlert: (body: AlertBody) => request<AlertView>("POST", "/alerts", { body }),
    /** Only the changed keys. */
    updateAlert: (id: string, body: AlertBody) => request<AlertView>("PATCH", `/alerts/${enc(id)}`, { body }),
    deleteAlert: (id: string) => request<void>("DELETE", `/alerts/${enc(id)}`),
    /** A dry run of a saved alert: it reads the widget and sends nothing. */
    runAlert: (id: string) => request<AlertRun>("POST", `/alerts/${enc(id)}/run`),
    testAlert: (id: string) => request<{ results: TestResult[] }>("POST", `/alerts/${enc(id)}/test`),
    listReports: (signal?: AbortSignal) => all<ReportView>("/reports", "reports", signal),
    createReport: (body: ReportBody) => request<ReportView>("POST", "/reports", { body }),
    updateReport: (id: string, body: ReportBody) => request<ReportView>("PATCH", `/reports/${enc(id)}`, { body }),
    deleteReport: (id: string) => request<void>("DELETE", `/reports/${enc(id)}`),
    /** The preview: it records a manual run and takes a run slot, so it is called on "Preview email" only. */
    runReport: (id: string) => request<ReportRun>("POST", `/reports/${enc(id)}/run`),
    testReport: (id: string) => request<{ results: TestResult[] }>("POST", `/reports/${enc(id)}/test`),
    /** Read only: 50 runs from `offset`, newest first. */
    listRuns: (kind: "alert" | "report", id: string, offset: number, signal?: AbortSignal) =>
      request<{ runs: RunView[]; next: number | null }>("GET", `/${kind === "alert" ? "alerts" : "reports"}/${enc(id)}/runs`, { query: { limit: 50, ...(offset > 0 && { offset }) }, signal }),
    /** Read only (admin): 50 entries, newest first; `before` is the `next` of the page before. */
    listActivity: (f: { before?: string; kind?: string; dashboardId?: string; sourceId?: string }, signal?: AbortSignal) =>
      request<{ runs: ActivityEntry[]; next: string | null }>("GET", "/runs", { query: { limit: 50, before: f.before, kind: f.kind, dashboardId: f.dashboardId, sourceId: f.sourceId }, signal }),
    /** Every dashboard the caller may see, all pages (`limit` 200, then `offset=<next>` until `next` is null): the Dashboards page searches and counts them in the browser. */
    listAllDashboardRows: (signal?: AbortSignal) => all<DashboardSummary>("/dashboards", "dashboards", signal),
    /** The id and title of every dashboard of the admin, all pages. */
    listAllDashboards: (signal?: AbortSignal) => all<{ id: string; title: string; createdAt?: string }>("/dashboards", "dashboards", signal),
    listWebhooks: (signal?: AbortSignal) => request<{ webhooks: WebhookView[] }>("GET", "/webhooks", { signal }),
    /** The answer holds the signing secret, once. */
    createWebhook: (body: { name: string; url: string }) => request<WebhookView & { secret: string }>("POST", "/webhooks", { body }),
    updateWebhook: (id: string, body: { name?: string; url?: string }) => request<WebhookView>("PATCH", `/webhooks/${enc(id)}`, { body }),
    rotateWebhook: (id: string) => request<WebhookView & { secret: string }>("POST", `/webhooks/${enc(id)}/rotate`),
    testWebhook: (id: string) => request<{ status: "sent" | "failed" | "blocked"; class: string; reason?: string }>("POST", `/webhooks/${enc(id)}/test`),
    deleteWebhook: (id: string) => request<void>("DELETE", `/webhooks/${enc(id)}`),
    /** What to try on an empty dashboard, built from the source's column names (no model call). */
    suggestions: (sourceId: string, signal?: AbortSignal) => request<{ suggestions: Suggestion[] }>("GET", `/sources/${enc(sourceId)}/suggestions`, { signal }),
    /** Every idea of every table, for the ideas menu of the message field (`?all=true`: the same schema read, no model call). */
    allSuggestions: (sourceId: string, signal?: AbortSignal) => request<{ suggestions: Suggestion[] }>("GET", `/sources/${enc(sourceId)}/suggestions?all=true`, { signal }),
  };
}

export type Api = ReturnType<typeof createApi>;
