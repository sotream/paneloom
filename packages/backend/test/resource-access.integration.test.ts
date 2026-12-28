import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp, createState } from "../src/app.js";
import type { ApiDeps } from "../src/api/context.js";
import { createLimits } from "../src/limits/index.js";
import { createLogger } from "../src/logger.js";
import { Metrics } from "../src/metrics.js";
import { createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

/* eslint-disable @typescript-eslint/no-explicit-any -- parsed response bodies of the API */
// per-resource-access 1g (task 1.10, the reproducing tests of the threat model): the IDOR table over the route table, the order-of-checks oracle,
// escalation, a stale grant, the token principal, the static token and admin. `restricted` and the grants are set through SQL, so this file does not
// depend on the access PATCH routes (slice 1e-b).
// Covered by the files of earlier slices, named in docs/threat-model.md: the pages of lists (resource-access-lists-jobs), job creation by a view holder
// (resource-access-lists-jobs, "creation"), the owner, own-grant and group-of-the-caller rules (resource-access-grants, resource-access-people).

const UNKNOWN = "00000000-0000-4000-8000-000000000000";
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));

/** The routes the app registers, from the Fastify table (no database is touched). */
async function registeredRoutes(): Promise<string[]> {
  const pool = new pg.Pool({ connectionString: "postgres://127.0.0.1:1/none" });
  pool.on("error", () => undefined);
  const config = {
    authMode: "token" as const, authToken: "t".repeat(32), secretKey: Buffer.alloc(32), sandbox: undefined, queryTimeoutMs: 1, queryMaxRows: 1, queryGuard: { maxCost: 0, maxEstimatedRows: 0, explainTimeoutMs: 1000 }, queryJoins: { maxJoins: 4, indexHintRows: 100000 },
    model: { provider: "ollama" as const, allowRemote: false, ollama: { host: "http://127.0.0.1:1", model: "m", timeoutMs: 1000, numCtx: 4096 } },
    limits: { requests: 0, model: 0, authFailures: 0, sourceTest: 0, sourceTestGlobal: 0, export: 0, jobActions: 0, trust: undefined, runsPerActor: 4, runsPerSource: 8 }, sourcePoolSize: 8, budgets: { sourceQueries: 0, modelTokens: 0 },
  };
  const log = createLogger("silent");
  const deps = {
    pool, config, log, provider: {} as never, adapter: {} as never, version: "0", limits: createLimits(config, pool, log), metrics: new Metrics("0"),
    auth: { mode: "token", staticToken: config.authToken, oidc: undefined, pool },
  } as unknown as ApiDeps;
  const app = buildApp({ log, readiness: async () => ({ store: "ok", migrations: "ok" }), state: createState(), api: deps });
  await app.ready();
  const routes = app.apiRoutes;
  await app.close();
  await pool.end();
  deps.metrics.stop();
  return routes;
}

// What a caller needs. `view`, `edit`, `manage`: a level on the dashboard (or on the job's dashboard); `use`: the source grant; `admin`: the role
// floor is above every grant, so an editor is `forbidden` whatever the row; `global`: no resource of this change.
type Need = "view" | "edit" | "manage" | "use" | "admin" | "global";
type Row = { need: Need; path: (w: World) => string; body?: unknown;  };
type World = { dash: string; src: string; widget: string; grant: string; alert: string; report: string };
const P = "/api/v1";
const g = { principal: { kind: "group", id: "ops" }, level: "view" };
const ROWS: Record<string, Row> = {
  [`GET ${P}/dashboards/:id`]: { need: "view", path: (w) => `/dashboards/${w.dash}` },
  [`GET ${P}/dashboards/:id/chat`]: { need: "view", path: (w) => `/dashboards/${w.dash}/chat` },
  [`GET ${P}/dashboards/:id/versions`]: { need: "view", path: (w) => `/dashboards/${w.dash}/versions` },
  [`GET ${P}/dashboards/:id/versions/:version`]: { need: "view", path: (w) => `/dashboards/${w.dash}/versions/1` },
  [`POST ${P}/dashboards/:id/widgets/:widgetId/run`]: { need: "view", path: (w) => `/dashboards/${w.dash}/widgets/${w.widget}/run`, body: {} },
  [`GET ${P}/dashboards/:id/widgets/:widgetId/choices`]: { need: "view", path: (w) => `/dashboards/${w.dash}/widgets/${w.widget}/choices` },
  [`POST ${P}/dashboards/:id/widgets/:widgetId/copy`]: { need: "view", path: (w) => `/dashboards/${w.dash}/widgets/${w.widget}/copy`, body: {} },
  [`POST ${P}/dashboards/:id/widgets/:widgetId/export`]: { need: "view", path: (w) => `/dashboards/${w.dash}/widgets/${w.widget}/export?format=csv`, body: {} },
  [`PUT ${P}/dashboards/:id`]: { need: "edit", path: (w) => `/dashboards/${w.dash}`, body: { baseVersion: 1, dashboard: D } },
  [`PUT ${P}/dashboards/:id/layout`]: { need: "edit", path: (w) => `/dashboards/${w.dash}/layout`, body: { baseVersion: 1, layoutRevision: 0, layout: {} } },
  [`DELETE ${P}/dashboards/:id`]: { need: "edit", path: (w) => `/dashboards/${w.dash}` },
  [`GET ${P}/dashboards/:id/job-counts`]: { need: "edit", path: (w) => `/dashboards/${w.dash}/job-counts` },
  [`POST ${P}/dashboards/:id/revert`]: { need: "edit", path: (w) => `/dashboards/${w.dash}/revert`, body: { toVersion: 1 } },
  [`POST ${P}/dashboards/:id/source`]: { need: "edit", path: (w) => `/dashboards/${w.dash}/source`, body: { baseVersion: 1, sourceId: UNKNOWN } },
  [`POST ${P}/dashboards/:id/widgets/:widgetId/edit`]: { need: "edit", path: (w) => `/dashboards/${w.dash}/widgets/${w.widget}/edit`, body: { instruction: "x" } },
  [`POST ${P}/dashboards/:id/chat`]: { need: "edit", path: (w) => `/dashboards/${w.dash}/chat`, body: { message: "x", baseVersion: 1 } },
  [`GET ${P}/dashboards/:id/grants`]: { need: "manage", path: (w) => `/dashboards/${w.dash}/grants` },
  [`POST ${P}/dashboards/:id/grants`]: { need: "manage", path: (w) => `/dashboards/${w.dash}/grants`, body: g },
  [`DELETE ${P}/dashboards/:id/grants/:grantId`]: { need: "manage", path: (w) => `/dashboards/${w.dash}/grants/${w.grant}` },
  [`PATCH ${P}/dashboards/:id/access`]: { need: "manage", path: (w) => `/dashboards/${w.dash}/access`, body: { mode: "open" } },
  [`GET ${P}/sources/:id`]: { need: "use", path: (w) => `/sources/${w.src}` },
  [`GET ${P}/sources/:id/value-rules`]: { need: "use", path: (w) => `/sources/${w.src}/value-rules` },
  [`PATCH ${P}/sources/:id/value-rules/:ruleId`]: { need: "use", path: (w) => `/sources/${w.src}/value-rules/00000000-0000-4000-8000-000000000000`, body: { name: "x" } },
  [`DELETE ${P}/sources/:id/value-rules/:ruleId`]: { need: "use", path: (w) => `/sources/${w.src}/value-rules/00000000-0000-4000-8000-000000000000` },
  [`GET ${P}/sources/:id/value-rules/:ruleId/merge-options`]: { need: "use", path: (w) => `/sources/${w.src}/value-rules/00000000-0000-4000-8000-000000000000/merge-options` },
  [`POST ${P}/sources/:id/value-rules/:ruleId/merge`]: { need: "use", path: (w) => `/sources/${w.src}/value-rules/00000000-0000-4000-8000-000000000000/merge`, body: { ruleIds: ["00000000-0000-4000-8000-000000000000"] } },
  [`POST ${P}/sources/:id/value-rules/:ruleId/unmerge`]: { need: "use", path: (w) => `/sources/${w.src}/value-rules/00000000-0000-4000-8000-000000000000/unmerge` },
  [`GET ${P}/sources/:id/row-rules`]: { need: "use", path: (w) => `/sources/${w.src}/row-rules` },
  [`DELETE ${P}/sources/:id/row-rules/:ruleId`]: { need: "use", path: (w) => `/sources/${w.src}/row-rules/00000000-0000-4000-8000-000000000000` },
  [`POST ${P}/dashboards/:id/chat/rows`]: { need: "edit", path: (w) => `/dashboards/${w.dash}/chat/rows`, body: { messageId: "00000000-0000-4000-8000-000000000000", action: "keep" } },
  [`GET ${P}/dashboards/:id/chat/rows/:messageId`]: { need: "edit", path: (w) => `/dashboards/${w.dash}/chat/rows/00000000-0000-4000-8000-000000000000` },
  [`POST ${P}/dashboards/:id/chat/finding`]: { need: "edit", path: (w) => `/dashboards/${w.dash}/chat/finding`, body: { messageId: "00000000-0000-4000-8000-000000000000", action: "merge" } },
  [`GET ${P}/sources/:id/schema`]: { need: "use", path: (w) => `/sources/${w.src}/schema` },
  [`GET ${P}/sources/:id/suggestions`]: { need: "use", path: (w) => `/sources/${w.src}/suggestions` },
  [`PUT ${P}/sources/:id/csv`]: { need: "admin", path: (w) => `/sources/${w.src}/csv`, body: {} },
  [`POST ${P}/sources/:id/csv/preview`]: { need: "admin", path: (w) => `/sources/${w.src}/csv/preview`, body: {} },
  [`PATCH ${P}/sources/:id`]: { need: "admin", path: (w) => `/sources/${w.src}`, body: { name: "x" } },
  [`DELETE ${P}/sources/:id`]: { need: "admin", path: (w) => `/sources/${w.src}` },
  [`GET ${P}/sources/:id/job-counts`]: { need: "admin", path: (w) => `/sources/${w.src}/job-counts` },
  [`GET ${P}/sources/:id/grants`]: { need: "admin", path: (w) => `/sources/${w.src}/grants` },
  [`POST ${P}/sources/:id/grants`]: { need: "admin", path: (w) => `/sources/${w.src}/grants`, body: { ...g, level: "use" } },
  [`DELETE ${P}/sources/:id/grants/:grantId`]: { need: "admin", path: (w) => `/sources/${w.src}/grants/${w.grant}` },
  [`PATCH ${P}/sources/:id/access`]: { need: "admin", path: (w) => `/sources/${w.src}/access`, body: { mode: "open" } },
  [`GET ${P}/alerts/:id`]: { need: "edit", path: (w) => `/alerts/${w.alert}` },
  [`PATCH ${P}/alerts/:id`]: { need: "edit", path: (w) => `/alerts/${w.alert}`, body: { name: "x" } },
  [`DELETE ${P}/alerts/:id`]: { need: "edit", path: (w) => `/alerts/${w.alert}` },
  [`POST ${P}/alerts/:id/run`]: { need: "edit", path: (w) => `/alerts/${w.alert}/run`, body: {} },
  [`POST ${P}/alerts/:id/test`]: { need: "edit", path: (w) => `/alerts/${w.alert}/test`, body: {} },
  [`GET ${P}/alerts/:id/runs`]: { need: "edit", path: (w) => `/alerts/${w.alert}/runs` },
  [`GET ${P}/reports/:id`]: { need: "edit", path: (w) => `/reports/${w.report}` },
  [`PATCH ${P}/reports/:id`]: { need: "edit", path: (w) => `/reports/${w.report}`, body: { name: "x" } },
  [`DELETE ${P}/reports/:id`]: { need: "edit", path: (w) => `/reports/${w.report}` },
  [`POST ${P}/reports/:id/run`]: { need: "edit", path: (w) => `/reports/${w.report}/run`, body: {} },
  [`POST ${P}/reports/:id/test`]: { need: "edit", path: (w) => `/reports/${w.report}/test`, body: {} },
  [`GET ${P}/reports/:id/runs`]: { need: "edit", path: (w) => `/reports/${w.report}/runs` },
  [`DELETE ${P}/tokens/:id`]: { need: "global", path: () => `/tokens/${UNKNOWN}` },
  [`GET ${P}/webhooks/:id`]: { need: "global", path: () => `/webhooks/${UNKNOWN}` },
  [`PATCH ${P}/webhooks/:id`]: { need: "global", path: () => `/webhooks/${UNKNOWN}`, body: { name: "x" } },
  [`DELETE ${P}/webhooks/:id`]: { need: "global", path: () => `/webhooks/${UNKNOWN}` },
  [`POST ${P}/webhooks/:id/rotate`]: { need: "global", path: () => `/webhooks/${UNKNOWN}/rotate`, body: {} },
  [`POST ${P}/webhooks/:id/test`]: { need: "global", path: () => `/webhooks/${UNKNOWN}/test`, body: {} },
};

let svc: Service;
type Who = { id: string; token: string };
let nobody: Who; // an editor with no grant
let viewer: Who; // an editor with view on the dashboard, use on the restricted source
let editor: Who; // an editor with edit on the dashboard
let adminTok: Who;
let w: World; // the restricted dashboard and source, and a job of each kind
let unknownW: World; // the same shape with ids that do not exist
let openSrc: string;
// the registered routes, from the Fastify table
let registered: string[] = [];
const rowsOf = () => Object.entries(ROWS).filter(([k]) => registered.includes(k));

const as = async (who: Who | null, method: string, path: string, body?: unknown, raw?: string) => {
  const r = await svc.api(method, `${P}${path}`, body, { ...(who ? { token: who.token } : {}), ...(raw !== undefined ? { raw, headers: { "content-type": "application/json" } } : {}) });
  const h: Record<string, string> = {};
  r.headers.forEach((v, k) => {
    if (!["x-request-id", "traceparent", "date", "content-length"].includes(k)) h[k] = v;
  });
  return { status: r.status, body: r.body as any, headers: h };
};
const send = (who: Who | null, key: string, world: World, row: Row, body: unknown = row.body) => {
  const m = key.split(" ")[0]!;
  return as(who, m, row.path(world), m === "GET" || m === "DELETE" ? undefined : body);
};
const mint = async (role: string): Promise<Who> => {
  const b = (await svc.api("POST", `${P}/tokens`, { name: `${role}-${Math.random().toString(36).slice(2, 7)}`, role })).body;
  return { id: b.id as string, token: b.token as string };
};
const level = (dash: string, who: Who, lv: string | null) =>
  lv === null
    ? sql("DELETE FROM dashboard_grants WHERE dashboard_id = $1 AND principal_id = $2", [dash, who.id])
    : sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, $3) ON CONFLICT (dashboard_id, principal_kind, principal_id) DO UPDATE SET level = EXCLUDED.level", [dash, who.id, lv]);
const kpi = { id: "total", component: "KpiCard", props: { title: "Leads", format: "number" }, query: { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, layout: { col: 0, row: 40, w: 3, h: 2 }, confidence: 0.9 };
const job = async (dash: string, kind: "alert" | "report") =>
  (await sql(
    `INSERT INTO jobs (kind, name, dashboard_id, widget_id, config, schedule, recipients, next_run_at, created_by_id, created_by_kind, created_by_label)
     VALUES ($1, 'j', $2, $3, $4, $5, '{ops@example.test}', now() + interval '1 day', 'static', 'static', 'static token') RETURNING id`,
    [kind, dash, kind === "alert" ? "total" : null, JSON.stringify(kind === "alert" ? { condition: { operator: "gt", threshold: 0 } } : {}), JSON.stringify(kind === "alert" ? { everyMinutes: 5 } : { frequency: "daily", time: "08:00" })],
  )).rows[0].id as string;
const isHidden = (r: { status: number; body: any }) => r.status === 404 && /^(dashboard|source|alert|report)_not_found$/.test(r.body?.error);
const isLow = (r: { status: number; body: any }) => r.status === 403 && r.body?.error === "forbidden";

beforeAll(async () => {
  registered = await registeredRoutes();
  await createFixtures();
  svc = await startService({ SCHEDULER_ENABLED: "false", RATE_LIMIT_JOB_ACTIONS: "0", RATE_LIMIT_EXPORT: "0", SMTP_HOST: "smtp.example.test", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test" });
  const src = (await svc.api("POST", `${P}/sources`, crmBody)).body.id as string;
  openSrc = src;
  const hr = (await svc.api("POST", `${P}/sources`, { ...crmBody, key: "hr", name: "HR" })).body.id as string;
  const dash = (await svc.api("POST", `${P}/dashboards`, { sourceId: src, dashboard: { ...D, title: "Restricted", widgets: [kpi, ...D.widgets.slice(0, 1)] } })).body.id as string;
  [nobody, viewer, editor, adminTok] = [await mint("editor"), await mint("editor"), await mint("editor"), await mint("admin")];
  await sql("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [dash]);
  await sql("UPDATE sources SET access = 'restricted' WHERE id = $1", [hr]);
  await level(dash, viewer, "view");
  await level(dash, editor, "edit");
  await sql("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'use')", [hr, viewer.id]);
  const grant = (await svc.api("POST", `${P}/dashboards/${dash}/grants`, { principal: { kind: "group", id: "elsewhere" }, level: "view" })).body.id as string;
  w = { dash, src: hr, widget: kpi.id, grant, alert: await job(dash, "alert"), report: await job(dash, "report") };
  unknownW = { dash: UNKNOWN, src: UNKNOWN, widget: kpi.id, grant: UNKNOWN, alert: UNKNOWN, report: UNKNOWN };
}, 120_000);
afterAll(async () => {
  await svc?.stop();
});

describe("the IDOR table is complete", () => {
  it("has a row for every registered route that has an :id, and no row for a route that is not registered", async () => {
    const routes = (await registeredRoutes()).filter((r) => r.includes(":id") && !r.startsWith("HEAD "));
    expect(routes.length).toBeGreaterThan(30);
    expect(routes.filter((r) => !(r in ROWS))).toEqual([]);
    expect(Object.keys(ROWS).filter((k) => !registered.includes(k))).toEqual([]);
  });
});

describe("a caller with no grant", () => {
  for (const [key, row] of Object.entries(ROWS)) {
    it(`${key}: the answer is that of an unknown id, whatever the body`, async () => {
      if (!registered.includes(key)) return;
      const bodies: unknown[] = [row.body, { baseVersion: 999, dashboard: {} }, [], { unexpected: true }];
      for (const [i, body] of bodies.entries()) {
        const hidden = await send(nobody, key, w, row, body);
        const unknown = await send(nobody, key, unknownW, row, body);
        expect(hidden, JSON.stringify(body)).toEqual(unknown);
        // the plausible body reaches the lookup; an invalid one is a 400 that depends on the body alone, equal for both
        if (i === 0 && row.need !== "admin" && row.need !== "global") expect(isHidden(hidden), key).toBe(true);
        else if (i === 0) expect(hidden.status === 403 || hidden.status === 404, key).toBe(true);
      }
    });
  }
  it("a malformed id has the shape of an unknown one", async () => {
    for (const path of ["/dashboards/not-a-uuid", "/sources/not-a-uuid", "/alerts/not-a-uuid"]) expect(await as(nobody, "GET", path), path).toEqual(await as(nobody, "GET", path.replace("not-a-uuid", UNKNOWN)));
    expect(await as(nobody, "GET", `/dashboards/${w.dash}`)).toEqual(await as(nobody, "GET", `/dashboards/${UNKNOWN}`));
  });
});

describe("a caller with view (and use on the source)", () => {
  for (const [key, row] of Object.entries(ROWS)) {
    it(`${key}: ${row.need === "view" || row.need === "use" ? "passes the lookup" : "is 403 forbidden"}`, async () => {
      if (!registered.includes(key)) return;
      const r = await send(viewer, key, w, row);
      if (row.need === "view" || row.need === "use") {
        expect(isHidden(r) || isLow(r), `${key} ${r.status} ${JSON.stringify(r.body).slice(0, 120)}`).toBe(false);
      } else if (row.need !== "global") {
        expect(r.status, key).toBe(403);
        expect(r.body.error).toBe("forbidden");
        // the sentence is fixed and carries no id or title
        expect(JSON.stringify(r.body)).not.toMatch(new RegExp(`${w.dash}|${w.src}|Restricted`));
      }
    });
  }
  it("the 403 is the same fixed answer on every route that is too high", async () => {
    const bodies = new Set<string>();
    for (const [key, row] of rowsOf()) if (row.need === "edit" || row.need === "manage") bodies.add(JSON.stringify((await send(viewer, key, w, row)).body));
    expect(bodies.size).toBe(1);
  });
});

describe("a caller with edit", () => {
  it("is 403 on every route that needs manage and on the grants of the dashboard", async () => {
    for (const [key, row] of rowsOf()) if (row.need === "manage") expect(isLow(await send(editor, key, w, row)), key).toBe(true);
  });
  it("does not pass the lookup of a destructive edit route as hidden", async () => {
    const r = await as(editor, "POST", `/dashboards/${w.dash}/revert`, { toVersion: 1 });
    expect(isHidden(r) || isLow(r)).toBe(false);
  });
});

describe("the order of checks is not an oracle", () => {
  it("a malformed, stale or empty body answers the same for a hidden and an unknown dashboard, on every write route", async () => {
    const writes = rowsOf().filter(([k, r]) => !k.startsWith("GET") && !k.startsWith("DELETE") && r.need !== "admin" && r.need !== "global");
    for (const [key, row] of writes) {
      for (const raw of ["{", "null", `{"baseVersion":"x"}`, "[]", `{"baseVersion":1,"dashboard":{"title":1}}`]) {
        const [a, b] = [w, unknownW].map((world) => as(nobody, key.split(" ")[0]!, row.path(world), undefined, raw));
        expect(await a, `${key} ${raw}`).toEqual(await b);
      }
    }
  });
  it("job creation by a view holder is the same 403 for an existing, a missing and a non-alertable widget", async () => {
    const make = (widgetId: string) => as(viewer, "POST", "/alerts", { name: "n", dashboardId: w.dash, widgetId, condition: { operator: "gt", threshold: 1 }, schedule: { everyMinutes: 5 }, recipients: ["ops@example.test"] });
    const answers = await Promise.all([make("total"), make("nope"), make(D.widgets[0]!.id)]);
    for (const a of answers) expect(a).toEqual(answers[0]);
    expect(answers[0]!.status).toBe(403);
    // a hidden dashboard on creation is the not-found of an unknown one
    const hidden = await as(nobody, "POST", "/alerts", { name: "n", dashboardId: w.dash, widgetId: "total", condition: { operator: "gt", threshold: 1 }, schedule: { everyMinutes: 5 }, recipients: ["ops@example.test"] });
    expect(hidden).toEqual(await as(nobody, "POST", "/alerts", { name: "n", dashboardId: UNKNOWN, widgetId: "total", condition: { operator: "gt", threshold: 1 }, schedule: { everyMinutes: 5 }, recipients: ["ops@example.test"] }));
  });
});

describe("a deleted grant is effective on the next request", () => {
  it("a view grant and a use grant stop at once, and the answer becomes the unknown id's", async () => {
    const t = await mint("editor");
    await level(w.dash, t, "view");
    await sql("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'use')", [w.src, t.id]);
    expect((await as(t, "POST", `/dashboards/${w.dash}/widgets/${w.widget}/run`, {})).status).toBe(200);
    expect((await as(t, "GET", `/sources/${w.src}`)).status).toBe(200);
    await level(w.dash, t, null);
    await sql("DELETE FROM source_grants WHERE principal_id = $1", [t.id]);
    expect(await as(t, "POST", `/dashboards/${w.dash}/widgets/${w.widget}/run`, {})).toEqual(await as(t, "POST", `/dashboards/${UNKNOWN}/widgets/${w.widget}/run`, {}));
    expect(await as(t, "GET", `/sources/${w.src}`)).toEqual(await as(t, "GET", `/sources/${UNKNOWN}`));
    expect(await as(t, "GET", `/dashboards/${w.dash}/versions`)).toEqual(await as(t, "GET", `/dashboards/${UNKNOWN}/versions`));
  });
  it("revoking a grant through the route is effective at once", async () => {
    const t = await mint("editor");
    const made = await svc.api("POST", `${P}/dashboards/${w.dash}/grants`, { principal: { kind: "token", id: t.id }, level: "view" });
    expect(made.status).toBe(201);
    expect((await as(t, "GET", `/dashboards/${w.dash}`)).status).toBe(200);
    expect((await svc.api("DELETE", `${P}/dashboards/${w.dash}/grants/${made.body.id}`)).status).toBe(204);
    expect(isHidden(await as(t, "GET", `/dashboards/${w.dash}`))).toBe(true);
  });
});

describe("the access PATCH routes", () => {
  const mode = async (table: string, id: string) => (await sql(`SELECT access FROM ${table} WHERE id = $1`, [id])).rows[0].access as string;
  it("a closed body: an unknown key, a wrong mode, no mode, restrictDashboards on a dashboard, a non-object are 400 and store nothing", async () => {
    const m = await mint("editor");
    const mine = (await svc.api("POST", `${P}/dashboards`, { sourceId: openSrc, dashboard: D }, { token: m.token })).body.id as string;
    const before = (await sql("SELECT count(*)::int AS n FROM audit WHERE kind = 'access'")).rows[0].n;
    const bad: unknown[] = [{ mode: "open", extra: 1 }, { mode: "closed" }, {}, { mode: "restricted", restrictDashboards: true }, { mode: 1 }, [], null];
    for (const b of bad) {
      expect((await as(m, "PATCH", `/dashboards/${mine}/access`, b)).status, JSON.stringify(b)).toBe(400);
    }
    for (const b of [{ mode: "open", extra: 1 }, { mode: "closed" }, {}, { mode: "restricted", restrictDashboards: "yes" }, { mode: 1 }, [], null])
      expect((await as(null, "PATCH", `/sources/${openSrc}/access`, b)).status, JSON.stringify(b)).toBe(400);
    expect(await mode("dashboards", mine)).toBe("open");
    expect(await mode("sources", openSrc)).toBe("open");
    expect((await sql("SELECT count(*)::int AS n FROM audit WHERE kind = 'access'")).rows[0].n).toBe(before);
  });
  it("the owner and a manage holder change a dashboard's mode; an edit holder, a viewer role and a no-grant caller cannot; a non-admin never changes a source", async () => {
    const m = await mint("editor");
    const mine = (await svc.api("POST", `${P}/dashboards`, { sourceId: openSrc, dashboard: D }, { token: m.token })).body.id as string;
    expect((await as(m, "PATCH", `/dashboards/${mine}/access`, { mode: "restricted" })).status).toBe(200);
    expect(await mode("dashboards", mine)).toBe("restricted");
    const mgr = await mint("editor");
    await level(mine, mgr, "manage");
    expect((await as(mgr, "PATCH", `/dashboards/${mine}/access`, { mode: "open" })).status).toBe(200);
    await sql("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [mine]);
    const ed = await mint("editor");
    await level(mine, ed, "edit");
    expect(isLow(await as(ed, "PATCH", `/dashboards/${mine}/access`, { mode: "open" }))).toBe(true);
    expect(isHidden(await as(nobody, "PATCH", `/dashboards/${mine}/access`, { mode: "open" }))).toBe(true);
    const v = await mint("viewer");
    await level(mine, v, "manage");
    expect(isLow(await as(v, "PATCH", `/dashboards/${mine}/access`, { mode: "open" }))).toBe(true);
    expect(await mode("dashboards", mine)).toBe("restricted");
    // a source's mode is admin only, whatever the caller's grants or ownership
    for (const who of [mgr, m, viewer]) expect(isLow(await as(who, "PATCH", `/sources/${w.src}/access`, { mode: "open" }))).toBe(true);
    expect(await mode("sources", w.src)).toBe("restricted");
  });
});

describe("escalation through grants", () => {
  const post = (who: Who, dash: string, body: unknown) => as(who, "POST", `/dashboards/${dash}/grants`, body);
  it("an edit holder and a no-grant editor cannot grant any level, to anyone", async () => {
    const t = await mint("editor");
    for (const lv of ["view", "edit", "manage"]) {
      expect(isLow(await post(editor, w.dash, { principal: { kind: "token", id: t.id }, level: lv })), lv).toBe(true);
      expect(isLow(await post(editor, w.dash, { principal: { kind: "group", id: "ops" }, level: lv })), lv).toBe(true);
      expect(isHidden(await post(nobody, w.dash, { principal: { kind: "group", id: "ops" }, level: lv })), lv).toBe(true);
    }
    expect((await sql("SELECT 1 FROM dashboard_grants WHERE principal_id = $1 OR principal_id = 'ops'", [t.id])).rowCount).toBe(0);
  });
  it("a viewer role with a manage grant manages nothing, and cannot read the grants", async () => {
    const v = await mint("viewer");
    await level(w.dash, v, "manage");
    expect((await as(v, "GET", `/dashboards/${w.dash}`)).body.access).toEqual({ mode: "restricted", level: "view" });
    expect(isLow(await post(v, w.dash, { principal: { kind: "group", id: "ops" }, level: "view" }))).toBe(true);
    expect(isLow(await as(v, "GET", `/dashboards/${w.dash}/grants`))).toBe(true);
    expect((await sql("SELECT 1 FROM dashboard_grants WHERE dashboard_id = $1 AND principal_id = 'ops'", [w.dash])).rowCount).toBe(0);
  });
  it("a manage holder grants up to manage but cannot change or revoke their own row, and cannot revoke the owner", async () => {
    const m = await mint("editor");
    const mine = (await svc.api("POST", `${P}/dashboards`, { sourceId: openSrc, dashboard: D }, { token: m.token })).body.id as string;
    const other = await mint("editor");
    await level(mine, other, "manage");
    expect((await post(other, mine, { principal: { kind: "group", id: "ops" }, level: "manage" })).status).toBe(201);
    expect(isLow(await post(other, mine, { principal: { kind: "token", id: other.id }, level: "view" }))).toBe(true);
    const own = (await sql("SELECT id FROM dashboard_grants WHERE dashboard_id = $1 AND principal_id = $2", [mine, other.id])).rows[0].id;
    expect(isLow(await as(other, "DELETE", `/dashboards/${mine}/grants/${own}`))).toBe(true);
    // the owner holds no row; a grant row of the owner cannot be revoked by another manager
    await level(mine, m, "edit");
    const ownerRow = (await sql("SELECT id FROM dashboard_grants WHERE dashboard_id = $1 AND principal_id = $2", [mine, m.id])).rows[0].id;
    expect(isLow(await as(other, "DELETE", `/dashboards/${mine}/grants/${ownerRow}`))).toBe(true);
  });
});

describe("the token principal", () => {
  it("a grant to a token id is the token's, a token with another id sees nothing, a revoked token is 401", async () => {
    const t = await mint("editor");
    const other = await mint("editor");
    expect((await svc.api("POST", `${P}/dashboards/${w.dash}/grants`, { principal: { kind: "token", id: t.id }, level: "view" })).status).toBe(201);
    expect((await as(t, "GET", `/dashboards/${w.dash}`)).status).toBe(200);
    expect(isHidden(await as(other, "GET", `/dashboards/${w.dash}`))).toBe(true);
    // a user grant whose id equals a token id is not that token's
    const u = await mint("editor");
    await sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'user', $2, 'view')", [w.dash, u.id]);
    expect(isHidden(await as(u, "GET", `/dashboards/${w.dash}`))).toBe(true);
    expect((await svc.api("DELETE", `${P}/tokens/${t.id}`)).status).toBeLessThan(300);
    expect((await as(t, "GET", `/dashboards/${w.dash}`)).status).toBe(401);
  });
});

describe("the static token and an admin token see everything", () => {
  it("every read route that has a level answers for them, and the lists hold the restricted rows; a caller with no grant sees none", async () => {
    for (const who of [null, adminTok]) {
      for (const [key, row] of rowsOf()) {
        if (row.need !== "view" && row.need !== "use") continue;
        const r = await send(who, key, w, row);
        expect(isHidden(r) || isLow(r), `${who ? "admin" : "static"} ${key}`).toBe(false);
      }
      expect((await as(who, "GET", "/dashboards")).body.dashboards.some((d: { id: string }) => d.id === w.dash)).toBe(true);
      expect((await as(who, "GET", "/sources")).body.sources.some((s: { id: string }) => s.id === w.src)).toBe(true);
    }
    const mine = await as(nobody, "GET", "/dashboards?limit=1");
    expect(mine.body.dashboards.every((d: { id: string }) => d.id !== w.dash)).toBe(true);
    expect(JSON.stringify((await as(nobody, "GET", "/sources")).body)).not.toContain(w.src);
    expect((await as(viewer, "GET", "/alerts")).body).toEqual({ alerts: [], next: null });
    expect((await as(nobody, "GET", "/reports")).body).toEqual({ reports: [], next: null });
  });
});
