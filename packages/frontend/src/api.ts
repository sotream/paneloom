import type {
  DashboardRecord,
  EditResponse,
  GenerateResponse,
  RunResult,
  SchemaView,
  SettingsView,
  SourceView,
} from "./types.js";

export const TOKEN_KEY = "paneloom.token";

/** A failed call: `status` 0 means the network, `code` is the API's `error` field when there was one. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code?: string,
  ) {
    super(code ?? `http_${status}`);
  }
}

export const isAbort = (e: unknown): boolean => e instanceof DOMException && e.name === "AbortError";

interface Options {
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  /** Send `body` as it is (a File) instead of JSON. */
  raw?: boolean;
  token?: string;
}

export function createApi(env: { fetch: typeof fetch; storage: Storage; onUnauthorized: () => void }) {
  async function request<T>(method: string, path: string, o: Options = {}): Promise<T> {
    const qs = Object.entries(o.query ?? {}).filter((e): e is [string, string | number] => e[1] !== undefined);
    const url = `/api/v1${path}${qs.length ? `?${qs.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}` : ""}`;
    const headers: Record<string, string> = { ...o.headers };
    const token = o.token ?? env.storage.getItem(TOKEN_KEY);
    if (token) headers["authorization"] = `Bearer ${token}`;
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
    if (res.status === 401 && o.token === undefined) env.onUnauthorized();
    if (!res.ok) {
      let code: string | undefined;
      try {
        const j = (await res.json()) as { error?: unknown };
        if (typeof j.error === "string") code = j.error;
      } catch {
        // no JSON body: the status alone is the error
      }
      throw new ApiError(res.status, code);
    }
    if (res.status === 204) return undefined as T;
    try {
      return (await res.json()) as T;
    } catch (e) {
      if (isAbort(e)) throw e;
      throw new ApiError(res.status, "bad_response");
    }
  }

  const enc = encodeURIComponent;
  return {
    request,
    session: (token: string) => request<{ version?: string }>("GET", "/session", { token }),
    listSources: (signal?: AbortSignal) => request<{ sources: SourceView[] }>("GET", "/sources", { signal }),
    getSource: (id: string, signal?: AbortSignal) => request<SourceView>("GET", `/sources/${enc(id)}`, { signal }),
    createSource: (body: { key: string; name: string; type: "postgres"; url: string; schema?: string }) =>
      request<SourceView>("POST", "/sources", { body }),
    uploadCsv: (file: File, key: string, name: string, signal?: AbortSignal) =>
      request<SourceView>("POST", "/sources/csv", {
        query: { key, name },
        body: file,
        raw: true,
        headers: { "content-type": "text/csv", "x-paneloom-filename": file.name },
        signal,
      }),
    deleteSource: (id: string) => request<void>("DELETE", `/sources/${enc(id)}`),
    getSchema: (id: string, samples: boolean, signal?: AbortSignal) =>
      request<SchemaView>("GET", `/sources/${enc(id)}/schema`, { query: { samples: samples ? 3 : undefined }, signal }),
    getSettings: (signal?: AbortSignal) => request<SettingsView>("GET", "/settings", { signal }),
    putSettings: (body: { includeSamples: boolean; redactColumns: string[] }) =>
      request<SettingsView>("PUT", "/settings", { body }),
    listDashboards: (signal?: AbortSignal) =>
      request<{ dashboards: Omit<DashboardRecord, "dashboard">[] }>("GET", "/dashboards", { signal }),
    getDashboard: (id: string, signal?: AbortSignal) => request<DashboardRecord>("GET", `/dashboards/${enc(id)}`, { signal }),
    deleteDashboard: (id: string) => request<void>("DELETE", `/dashboards/${enc(id)}`),
    revert: (id: string, toVersion: number) =>
      request<DashboardRecord>("POST", `/dashboards/${enc(id)}/revert`, { body: { toVersion } }),
    runWidget: (id: string, widgetId: string, signal?: AbortSignal) =>
      request<RunResult>("POST", `/dashboards/${enc(id)}/widgets/${enc(widgetId)}/run`, { signal }),
    editWidget: (
      id: string,
      widgetId: string,
      body: { instruction: string; priorClarifications?: number },
      signal?: AbortSignal,
    ) => request<EditResponse>("POST", `/dashboards/${enc(id)}/widgets/${enc(widgetId)}/edit`, { body, signal }),
    generate: (body: { sourceId: string; request: string; priorClarifications?: number }, signal?: AbortSignal) =>
      request<GenerateResponse>("POST", "/generate", { body, signal }),
  };
}

export type Api = ReturnType<typeof createApi>;
