import { StrictMode } from "react";
import { expect } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { App } from "../src/index.js";
import type { Dashboard } from "@paneloom/catalog";
import type { SourceView } from "../src/types.js";

export const T = "tok-secret-1";
export const SRC: SourceView = { id: "s1", key: "crm", name: "CRM", type: "postgres", currency: null, createdAt: "2026-10-01T10:00:00.000Z" };
export const D = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../../catalog/fixtures/v2/crm-overview.json"), "utf8"),
) as Dashboard;

export interface Call {
  method: string;
  path: string;
  query: URLSearchParams;
  headers: Record<string, string>;
  /** Parsed JSON body, or the raw body (a File) for uploads. */
  body: unknown;
  signal?: AbortSignal | null;
  /** The fetch options that matter to the browser's handling of an answer (sign-out checks them). */
  redirect?: string;
  credentials?: string;
}
/** `file` answers with those bytes (text) and no JSON; `headers` are added to the answer. */
export type Answer = { status?: number; body?: unknown; file?: string; headers?: Record<string, string> };
export type Handler = Answer | ((call: Call) => Answer | Promise<Answer>);

/** A fake `fetch`: answers from a `{ method, path } -> handler` table, records every call, 404 for the rest. */
export function fakeApi() {
  const table = new Map<string, Handler>();
  const calls: Call[] = [];
  const on = (method: string, path: string, h: Handler) => {
    table.set(`${method} ${path}`, h);
  };
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === "/auth/config") {
      const h = table.get("GET /auth/config");
      const a = h === undefined ? { status: 404, body: {} } : typeof h === "function" ? await h(undefined as never) : h;
      return new Response(JSON.stringify(a.body ?? {}), { status: a.status ?? 200, headers: { "content-type": "application/json" } });
    }
    if (!url.pathname.startsWith("/api/v1/") && url.pathname !== "/auth/logout" && url.pathname !== "/auth/token-login") throw new Error(`request outside /api/v1/, /auth/config, /auth/token-login and /auth/logout: ${url.pathname}`);
    const headers = Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
    let body: unknown = init?.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        // keep the text
      }
    }
    const call: Call = { method: init?.method ?? "GET", path: url.pathname, query: url.searchParams, headers, body, signal: init?.signal, redirect: init?.redirect, credentials: init?.credentials };
    calls.push(call);
    const h = table.get(`${call.method} ${call.path}`);
    const run = async (): Promise<Answer> => (h === undefined ? { status: 404, body: { error: "not_found" } } : typeof h === "function" ? h(call) : h);
    const answer = await new Promise<Answer>((resolve, reject) => {
      const sig = init?.signal;
      if (sig?.aborted) return reject(new DOMException("Aborted", "AbortError"));
      sig?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
      run().then(resolve, reject);
    });
    const status = answer.status ?? 200;
    // `fetch` with `redirect: "manual"` reports a redirect as an opaque one (type `opaqueredirect`, what sign-out counts as success)
    if (status === 302 && init?.redirect === "manual") return Object.defineProperty(new Response(null, { status, headers: answer.headers ?? {} }), "type", { value: "opaqueredirect" });
    if (answer.file !== undefined) return new Response(answer.file, { status, headers: answer.headers ?? {} });
    return new Response(status === 204 ? null : JSON.stringify(answer.body ?? {}), { status, headers: { "content-type": "application/json", ...answer.headers } });
  }) as typeof fetch;
  const callsTo = (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path);
  // the request may not be made yet under load: wait until n calls are recorded
  const waitForCalls = (method: string, path: string, n = 1) => waitFor(() => { const c = callsTo(method, path); expect(c.length).toBeGreaterThanOrEqual(n); return c; });
  const has = (method: string, path: string) => table.has(`${method} ${path}`);
  return { fetch: fetchFn, calls, on, has, callsTo, waitForCalls };
}

/** A promise-returning handler that never answers (until its call is aborted). */
export const never: Handler = () => new Promise<Answer>(() => {});

export function memoryStorage(initial?: Record<string, string>): Storage {
  const m = new Map(Object.entries(initial ?? {}));
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

/**
 * Renders `App` at `hash`. Signed in (the default) means the cookie stands for a session: `GET /session` answers 200 unless the test set it. The app finds that out
 * after it starts, so a test waits for the screen (`findBy...`). `signedIn: false` leaves the answer to the test (404: the sign-in screen).
 * The store only holds what an older version left (`legacy`: the token it kept under `paneloom.token`).
 */
export function renderApp(api: ReturnType<typeof fakeApi>, o: { hash?: string; signedIn?: boolean; now?: () => number; strict?: boolean; legacy?: Record<string, string> } = {}) {
  const store = memoryStorage(o.legacy);
  if (o.signedIn !== false && !api.has("GET", "/api/v1/session")) api.on("GET", "/api/v1/session", { body: { version: "1" } });
  window.location.hash = o.hash ?? "#/dashboards/new";
  const user = userEvent.setup();
  // `strict`: the app as main.tsx mounts it (StrictMode mounts, unmounts and mounts every effect again)
  const app = <App fetch={api.fetch} storage={store} now={o.now} />;
  const view = render(o.strict ? <StrictMode>{app}</StrictMode> : app);
  return { store, user, ...view };
}

/** The empty dashboard `#/dashboards/new` creates, and what the Ask AI panel reads for it. */
export const EMPTY_ID = "new1";
export function emptyDashboardApi(a: ReturnType<typeof fakeApi>, o: { suggestions?: (string | { text: string; type: string })[]; sourceId?: string } = {}) {
  const sourceId = o.sourceId ?? SRC.id;
  const dashboard = { version: 2, title: "Untitled dashboard", widgets: [] };
  a.on("POST", "/api/v1/dashboards", { body: { id: EMPTY_ID, sourceId, title: "Untitled dashboard", version: 1, updatedAt: "2026-11-16T10:00:00.000Z", dashboard } });
  a.on("GET", `/api/v1/dashboards/${EMPTY_ID}`, { body: { id: EMPTY_ID, sourceId, title: "Untitled dashboard", version: 1, updatedAt: "2026-11-16T10:00:00.000Z", dashboard } });
  a.on("GET", `/api/v1/dashboards/${EMPTY_ID}/chat`, { body: { version: 1, messages: [] } });
  a.on("GET", `/api/v1/sources/${sourceId}/suggestions`, { body: { suggestions: (o.suggestions ?? ["Total leads"]).map((x) => (typeof x === "string" ? { text: x, type: "KpiCard" } : x)) } });
}

/**
 * Token mode as the server behaves: `GET /session` is `401` until `POST /auth/token-login` has answered success (`login`, `204` unless set), then `session`.
 * Returns what the login call carried, so a test can check the token left the page only in that body.
 */
export function tokenSignIn(a: ReturnType<typeof fakeApi>, o: { session?: Answer; login?: Handler } = {}) {
  let authed = false;
  const sent: unknown[] = [];
  a.on("GET", "/auth/config", { body: { mode: "token" } });
  a.on("POST", "/auth/token-login", async (call) => {
    sent.push(call.body);
    const h = o.login ?? { status: 204 };
    const r = typeof h === "function" ? await h(call) : h;
    if ((r.status ?? 200) < 300) authed = true;
    return r;
  });
  a.on("GET", "/api/v1/session", () => (authed ? (o.session ?? { body: { version: "1" } }) : { status: 401, body: { error: "unauthorized" } }));
  return { sent };
}
