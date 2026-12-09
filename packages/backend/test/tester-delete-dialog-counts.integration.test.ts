import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

/*
 * Black-box API tests of delete-dialog-counts (jobs-api "Job counts for the delete dialogs", source-delete-cascade
 * "Deleting a source deletes the jobs of its dashboards"), written by the tester from openspec/changes/delete-dialog-counts
 * only. oidc mode: an editor, a colleague with `edit`, a person with `view`, a stranger and an owner; the static token is admin.
 * Restricted access and grants are set with SQL (as the other access suites do). Jobs never run (SCHEDULER_ENABLED=false).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let issuer: FakeIssuer;
let smtp: FakeSmtp;
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const KPI = (D.widgets as Any[]).find((w) => w.component === "KpiCard").id as string;
const P = (sub: string, groups: string[]) => ({ token: issuer.token({ sub, name: `Person ${sub}`, groups }) });
const owner = () => P("pt-owner", ["analytics"]);
const colleague = () => P("pt-colleague", ["analytics"]);
const viewGrantee = () => P("pt-viewgrant", ["analytics"]);
const stranger = () => P("pt-stranger", ["analytics"]);
const plainViewer = () => P("pt-plainviewer", ["eng"]);
let srcA = "";
let srcB = "";
const uids: Record<string, string> = {};
const keys: Record<string, string> = {};
const newDash = async (src: string, title: string, auth: Any = {}) => {
  const widgets = (D.widgets as Any[]).map((w) => ({ ...w, query: { ...w.query, source: keys[src] } }));
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { ...D, title, widgets } }, auth);
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body.id as string;
};
const alert = async (dashboardId: string, auth: Any = {}, over: Any = {}) => {
  const r = await s.api("POST", "/api/v1/alerts", { name: `pt ${Math.random().toString(36).slice(2, 8)}`, dashboardId, widgetId: KPI, condition: { operator: "lt", threshold: -1 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"], ...over }, auth);
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body.id as string;
};
const report = async (dashboardId: string, auth: Any = {}, over: Any = {}) => {
  const r = await s.api("POST", "/api/v1/reports", { name: `pt rep ${Math.random().toString(36).slice(2, 8)}`, dashboardId, schedule: { frequency: "weekly", weekdays: [1], time: "08:30" }, timezone: "Europe/Kyiv", recipients: ["ops@example.test"], ...over }, auth);
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body.id as string;
};
const grant = (id: string, who: string, level: string) =>
  q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'user', $2, $3) ON CONFLICT (dashboard_id, principal_kind, principal_id) DO UPDATE SET level = EXCLUDED.level", [id, uids[who], level]);
const dc = (id: string, auth: Any = {}) => s.api("GET", `/api/v1/dashboards/${id}/job-counts`, undefined, auth);
const sc = (id: string, auth: Any = {}) => s.api("GET", `/api/v1/sources/${id}/job-counts`, undefined, auth);
/** What the person can list: the jobs of one dashboard in GET /alerts and GET /reports. */
const listed = async (dashboardId: string, auth: Any) => {
  const a = await s.api("GET", "/api/v1/alerts?limit=200", undefined, auth);
  const r = await s.api("GET", "/api/v1/reports?limit=200", undefined, auth);
  return { alerts: (a.body.alerts as Any[]).filter((x) => x.dashboardId === dashboardId).length, reports: (r.body.reports as Any[]).filter((x) => x.dashboardId === dashboardId).length };
};
const auditCount = async () => ((await s.api("GET", "/api/v1/runs?limit=200")).body.runs as Any[]).length;

let dRestricted = "";
let dOpen = "";
let dEmpty = "";
let dOther = "";

beforeAll(async () => {
  await createFixtures();
  issuer = await startFakeIssuer();
  smtp = await fakeSmtp({ mode: "none" });
  s = await startService({
    AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform",
    SMTP_HOST: "localhost", SMTP_PORT: String(smtp.port), SMTP_TLS: "none", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test",
    RATE_LIMIT_JOB_ACTIONS: "0", SCHEDULER_ENABLED: "false", JOBS_MAX: "500",
  });
  srcA = (await s.api("POST", "/api/v1/sources", { name: "CRM A", key: "crm_a", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  srcB = (await s.api("POST", "/api/v1/sources", { name: "CRM B", key: "crm_b", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  keys[srcA] = "crm_a";
  keys[srcB] = "crm_b";
  // user ids: the owner stamp of a dashboard each person creates
  for (const [who, auth] of [["owner", owner()], ["colleague", colleague()], ["viewgrant", viewGrantee()], ["stranger", stranger()]] as const) {
    const id = await newDash(srcB, `pt uid ${who}`, auth);
    uids[who] = (await q("SELECT owner_id FROM dashboards WHERE id = $1", [id]))[0].owner_id;
    await s.api("DELETE", `/api/v1/dashboards/${id}`);
  }
  dRestricted = await newDash(srcA, "Restricted jobs", owner());
  await s.api("PATCH", `/api/v1/dashboards/${dRestricted}/access`, { mode: "restricted" }, owner());
  await grant(dRestricted, "colleague", "edit");
  await grant(dRestricted, "viewgrant", "view");
  // 2 alerts (one disabled) and 1 report on the restricted dashboard
  await alert(dRestricted, owner());
  await alert(dRestricted, owner(), { enabled: false });
  await report(dRestricted, owner());
  dOpen = await newDash(srcA, "Open jobs", owner());
  await alert(dOpen, owner());
  await report(dOpen, owner());
  dEmpty = await newDash(srcA, "No jobs", owner());
  // another source: its jobs never count for srcA
  dOther = await newDash(srcB, "Other source", owner());
  await alert(dOther, owner());
  await report(dOther, owner());
  await report(dOther, owner());
}, 180_000);
afterAll(async () => {
  await s?.stop();
  smtp?.close();
  await issuer?.close();
});

describe("the dashboard route", () => {
  it("counts enabled and disabled alerts and the reports of the dashboard", async () => {
    const r = await dc(dRestricted, owner());
    expect([r.status, r.body]).toEqual([200, { alerts: 2, reports: 1 }]);
    expect((await dc(dOpen, owner())).body).toEqual({ alerts: 1, reports: 1 });
  });

  it("a dashboard with no job answers zeros", async () => {
    expect((await dc(dEmpty, owner())).body).toEqual({ alerts: 0, reports: 0 });
  });

  it("an admin (the static token) and a colleague with edit get the same numbers", async () => {
    expect((await dc(dRestricted)).body).toEqual({ alerts: 2, reports: 1 });
    expect((await dc(dRestricted, colleague())).body).toEqual({ alerts: 2, reports: 1 });
  });

  it("no leak: the count equals what the person can list", async () => {
    for (const [who, auth] of [["owner", owner()], ["colleague", colleague()]] as const) {
      const r = await dc(dRestricted, auth);
      expect(r.status, who).toBe(200);
      expect(r.body, who).toEqual(await listed(dRestricted, auth));
    }
    // a person who loses edit gets 403 and lists none of its jobs
    await grant(dRestricted, "colleague", "view");
    try {
      const r = await dc(dRestricted, colleague());
      expect(r.status).toBe(403);
      expect(await listed(dRestricted, colleague())).toEqual({ alerts: 0, reports: 0 });
    } finally {
      await grant(dRestricted, "colleague", "edit");
    }
  });

  it("view on the dashboard is 403 with nothing about the jobs", async () => {
    const r = await dc(dRestricted, viewGrantee());
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).not.toMatch(/alerts|reports|[0-9]/);
  });

  it("a restricted dashboard with no grant is 404 dashboard_not_found, as the delete answers", async () => {
    const r = await dc(dRestricted, stranger());
    expect([r.status, (r.body as Any).error]).toEqual([404, "dashboard_not_found"]);
    const del = await s.api("DELETE", `/api/v1/dashboards/${dRestricted}`, undefined, stranger());
    expect(del.status).toBe(404);
  });

  it("a viewer role is refused; an unknown or malformed id is 404; no credential is 401", async () => {
    expect((await dc(dOpen, plainViewer())).status).toBe(403);
    for (const id of ["00000000-0000-4000-8000-000000000000", "not-a-uuid"]) expect((await dc(id, owner())).status, id).toBe(404);
    expect((await s.api("GET", `/api/v1/dashboards/${dOpen}/job-counts`, undefined, { token: null })).status).toBe(401);
  });

  it("every other method is 405 with allow", async () => {
    for (const m of ["POST", "PUT", "PATCH", "DELETE"]) {
      const r = await s.api(m, `/api/v1/dashboards/${dOpen}/job-counts`, m === "DELETE" ? undefined : {}, owner());
      expect(r.status, m).toBe(405);
      expect(r.headers.get("allow"), m).toBeTruthy();
    }
    expect((await dc(dOpen, owner())).body).toEqual({ alerts: 1, reports: 1 });
  });
});

describe("the source route", () => {
  it("an admin gets the sums over all dashboards of the source, restricted ones too, and none of another source", async () => {
    const r = await sc(srcA);
    expect([r.status, r.body]).toEqual([200, { alerts: 3, reports: 2 }]);
    expect((await sc(srcB)).body).toEqual({ alerts: 1, reports: 2 });
  });

  it("an editor (even the owner of the dashboards) and a viewer get 403 with nothing about the jobs", async () => {
    for (const auth of [owner(), colleague(), plainViewer()]) {
      const r = await sc(srcA, auth);
      expect(r.status).toBe(403);
      expect(JSON.stringify(r.body)).not.toMatch(/alerts|reports|[0-9]/);
    }
  });

  it("an unknown source is 404; every other method is 405 with allow", async () => {
    expect((await sc("00000000-0000-4000-8000-000000000000")).status).toBe(404);
    for (const m of ["POST", "PUT", "PATCH", "DELETE"]) {
      const r = await s.api(m, `/api/v1/sources/${srcA}/job-counts`, m === "DELETE" ? undefined : {});
      expect(r.status, m).toBe(405);
      expect(r.headers.get("allow"), m).toBeTruthy();
    }
    // the 405 DELETE did not delete the source
    expect((await s.api("GET", `/api/v1/sources/${srcA}`)).status).toBe(200);
  });
});

describe("read-only, documented, and consistent with the delete", () => {
  it("both routes are in the OpenAPI document", async () => {
    const paths = (await s.api("GET", "/api/v1/openapi.json", undefined, { token: null })).body.paths as Any;
    for (const p of ["/api/v1/dashboards/{id}/job-counts", "/api/v1/sources/{id}/job-counts"]) {
      const key = Object.keys(paths).find((k) => k.replace(/\{[^}]+\}/g, "{id}") === p);
      expect(key, p).toBeDefined();
      expect(paths[key!].get, p).toBeDefined();
    }
  });

  it("the calls write no audit entry and change no job", async () => {
    const a0 = await auditCount();
    const jobs0 = await q("SELECT id, enabled, updated_at FROM jobs ORDER BY id");
    await dc(dRestricted, owner());
    await sc(srcA);
    await dc(dRestricted, stranger());
    expect(await auditCount()).toBe(a0);
    expect(await q("SELECT id, enabled, updated_at FROM jobs ORDER BY id")).toEqual(jobs0);
  });

  it("the counts are what the delete then removes: a source with its dashboards deletes the counted jobs", async () => {
    const src = (await s.api("POST", "/api/v1/sources", { name: "CRM C", key: "crm_c", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
    keys[src] = "crm_c";
    const d1 = await newDash(src, "C one", owner());
    const d2 = await newDash(src, "C two", owner());
    await alert(d1, owner());
    await alert(d2, owner());
    await report(d2, owner());
    expect((await sc(src)).body).toEqual({ alerts: 2, reports: 1 });
    const before = await q("SELECT count(*)::int AS n FROM jobs");
    const del = await s.api("DELETE", `/api/v1/sources/${src}?dashboards=2`);
    expect(del.status, JSON.stringify(del.body)).toBeLessThan(300);
    expect((await q("SELECT count(*)::int AS n FROM jobs"))[0].n).toBe(before[0].n - 3);
    expect((await sc(src)).status).toBe(404);
  });

  it("deleting a dashboard removes the counted jobs of it only", async () => {
    const d = await newDash(srcA, "Doomed", owner());
    await alert(d, owner());
    await alert(d, owner());
    await report(d, owner());
    expect((await dc(d, owner())).body).toEqual({ alerts: 2, reports: 1 });
    const before = (await q("SELECT count(*)::int AS n FROM jobs"))[0].n;
    expect((await s.api("DELETE", `/api/v1/dashboards/${d}`, undefined, owner())).status).toBeLessThan(300);
    expect((await q("SELECT count(*)::int AS n FROM jobs"))[0].n).toBe(before - 3);
    expect((await dc(dOpen, owner())).body).toEqual({ alerts: 1, reports: 1 });
  });
});
