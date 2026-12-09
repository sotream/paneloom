import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

/* eslint-disable @typescript-eslint/no-explicit-any -- parsed response bodies of the API */
// delete-dialog-counts: GET /dashboards/{id}/job-counts and /sources/{id}/job-counts follow the access of the job lists. Restricted access is set through SQL.
let svc: Service;
let src: string;
let dash: string;
let dash2: string;
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const as = async (token: string, method: string, path: string) => {
  const r = await fetch(`http://127.0.0.1:${svc.port}${path}`, { method, headers: { authorization: `Bearer ${token}` } });
  const text = await r.text();
  return { status: r.status, headers: r.headers, text, body: text ? (JSON.parse(text) as Record<string, any>) : {} };
};
const mint = async (role: string) => {
  const b = (await svc.api("POST", "/api/v1/tokens", { name: role, role })).body;
  return { id: b.id as string, token: b.token as string };
};
const grant = (id: string, who: string, level: string) => sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, $3)", [id, who, level]);
const kpi = { id: "total", component: "KpiCard", props: { title: "Leads", format: "number" }, query: { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, layout: { col: 0, row: 40, w: 3, h: 2 }, confidence: 0.9 };
const job = (kind: "alert" | "report", on: string, enabled = true) =>
  sql(
    `INSERT INTO jobs (kind, name, dashboard_id, widget_id, config, schedule, recipients, next_run_at, enabled, created_by_kind, created_by_label)
     VALUES ($1, 'j', $2, $3, $4, $5, '{}', now(), $6, 'token', 'x')`,
    [kind, on, kind === "alert" ? "total" : null, JSON.stringify(kind === "alert" ? { condition: { operator: "gt", threshold: 0 } } : {}), JSON.stringify(kind === "alert" ? { everyMinutes: 5 } : { frequency: "daily", time: "08:00" }), enabled],
  );

beforeAll(async () => {
  await createFixtures();
  svc = await startService({ SCHEDULER_ENABLED: "false", RATE_LIMIT_JOB_ACTIONS: "0" });
  src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  const doc = { ...D, title: "A", widgets: [kpi, ...D.widgets.slice(0, 1)] };
  dash = (await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: doc })).body.id as string;
  dash2 = (await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { ...doc, title: "B" } })).body.id as string;
  await job("alert", dash);
  await job("alert", dash, false);
  await job("report", dash);
  await job("alert", dash2);
  await job("report", dash2);
});
afterAll(async () => {
  await svc?.stop();
});

describe("Job counts for the delete dialogs", () => {
  it("count enabled and disabled jobs of a dashboard and of a source, for an admin", async () => {
    expect((await svc.api("GET", `/api/v1/dashboards/${dash}/job-counts`)).body).toEqual({ alerts: 2, reports: 1 });
    expect((await svc.api("GET", `/api/v1/sources/${src}/job-counts`)).body).toEqual({ alerts: 3, reports: 2 });
  });

  it("an editor gets what the lists give: 404 with no grant, 403 with view, the counts with edit; the source route is admin only", async () => {
    const editor = await mint("editor");
    await sql("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [dash]);
    const listed = async (kind: string) => (await as(editor.token, "GET", `/api/v1/${kind}s?dashboardId=${dash}&limit=200`)).body[`${kind}s`].length;
    expect(await as(editor.token, "GET", `/api/v1/dashboards/${dash}/job-counts`)).toMatchObject({ status: 404, body: { error: "dashboard_not_found" } });
    expect([await listed("alert"), await listed("report")]).toEqual([0, 0]);
    await grant(dash, editor.id, "view");
    const view = await as(editor.token, "GET", `/api/v1/dashboards/${dash}/job-counts`);
    expect(view.status).toBe(403);
    expect(view.text).not.toMatch(/alerts|reports/);
    expect([await listed("alert"), await listed("report")]).toEqual([0, 0]);
    await sql("UPDATE dashboard_grants SET level = 'edit' WHERE dashboard_id = $1 AND principal_id = $2", [dash, editor.id]);
    const edit = await as(editor.token, "GET", `/api/v1/dashboards/${dash}/job-counts`);
    expect(edit).toMatchObject({ status: 200, body: { alerts: 2, reports: 1 } });
    expect([await listed("alert"), await listed("report")]).toEqual([edit.body["alerts"], edit.body["reports"]]);
    expect((await as(editor.token, "GET", `/api/v1/sources/${src}/job-counts`)).status).toBe(403);
    await sql("UPDATE dashboards SET access = 'open' WHERE id = $1", [dash]);
  });

  it("a viewer is 403 and another method is 405 with allow; nothing is audited", async () => {
    const viewer = await mint("viewer");
    expect((await as(viewer.token, "GET", `/api/v1/dashboards/${dash}/job-counts`)).status).toBe(403);
    const before = Number((await sql("SELECT count(*) AS n FROM audit")).rows[0].n);
    const post = await svc.api("POST", `/api/v1/dashboards/${dash}/job-counts`);
    expect(post.status).toBe(405);
    expect(post.headers.get("allow")).toBe("GET");
    expect((await svc.api("DELETE", `/api/v1/sources/${src}/job-counts`)).status).toBe(405);
    expect(Number((await sql("SELECT count(*) AS n FROM audit")).rows[0].n)).toBe(before);
  });

  it("both routes are in the OpenAPI document", async () => {
    const doc = (await fetch(`http://127.0.0.1:${svc.port}/api/v1/openapi.json`).then((r) => r.json())) as { paths: Record<string, unknown> };
    expect(doc.paths["/api/v1/dashboards/{id}/job-counts"]).toBeDefined();
    expect(doc.paths["/api/v1/sources/{id}/job-counts"]).toBeDefined();
  });
});
