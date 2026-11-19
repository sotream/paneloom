import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

/* eslint-disable @typescript-eslint/no-explicit-any -- parsed response bodies of the API */
// per-resource-access 1d-iii: lists, alerts and reports behind the access check. Nothing in the API can set `restricted`, so these tests set it and
// the grants through SQL.
let svc: Service;
let src: string;
let dash: string;
let editor: { id: string; token: string };
let creator: { id: string; token: string };
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const as = async (token: string, method: string, path: string, body?: unknown) => {
  const r = await fetch(`http://127.0.0.1:${svc.port}${path}`, { method, headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  return { status: r.status, text, body: text ? (JSON.parse(text) as Record<string, any>) : {} };
};
const mint = async (role: string) => {
  const b = (await svc.api("POST", "/api/v1/tokens", { name: role, role })).body;
  return { id: b.id as string, token: b.token as string };
};
const grant = (id: string, token: string, level: string) => sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, $3)", [id, token, level]);
const kpi = { id: "total", component: "KpiCard", props: { title: "Leads", format: "number" }, query: { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, layout: { col: 0, row: 40, w: 3, h: 2 }, confidence: 0.9 };
const doc = { ...D, title: "Jobs", widgets: [kpi, ...D.widgets.slice(0, 1)] };
const job = async (kind: "alert" | "report", by: { id: string } | null, recipients = "{}") =>
  (await sql(
    `INSERT INTO jobs (kind, name, dashboard_id, widget_id, config, schedule, recipients, next_run_at, created_by_id, created_by_kind, created_by_label)
     VALUES ($1, 'j', $2, $3, $4, $5, $6, now(), $7, $8, 'x') RETURNING id`,
    [kind, dash, kind === "alert" ? "total" : null, JSON.stringify(kind === "alert" ? { condition: { operator: "gt", threshold: 0 } } : {}), JSON.stringify(kind === "alert" ? { everyMinutes: 5 } : { frequency: "daily", time: "08:00" }), recipients, by?.id ?? null, by ? "token" : null],
  )).rows[0].id as string;
const manualRuns = async (id: string) => Number((await sql("SELECT count(*) AS n FROM job_runs WHERE job_id = $1", [id])).rows[0].n);

beforeAll(async () => {
  await createFixtures();
  svc = await startService({ SCHEDULER_ENABLED: "false", RATE_LIMIT_JOB_ACTIONS: "0" });
  src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  const made = await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: doc });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  dash = made.body.id as string;
  editor = await mint("editor");
  creator = await mint("editor");
});
afterAll(async () => {
  await svc?.stop();
});

describe("Lists leave hidden rows out", () => {
  it("pages of dashboards hold visible rows only, whatever the page size, and next and restricted follow", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 9; i++) ids.push((await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { ...D, title: `L${i}` } })).body.id as string);
    const restricted = ids.filter((_, i) => i % 3 !== 1);
    await sql("UPDATE dashboards SET access = 'restricted' WHERE id = ANY($1)", [restricted]);
    const shown = [dash, ...ids.filter((i) => !restricted.includes(i))].sort();
    const walk = async (token: string, limit: number) => {
      const got: Record<string, any>[] = [];
      let offset: number | null = 0;
      while (offset !== null) {
        const r = await as(token, "GET", `/api/v1/dashboards?limit=${limit}&offset=${offset}`);
        expect(r.status).toBe(200);
        expect(r.body.dashboards.length).toBeLessThanOrEqual(limit);
        if (r.body.next !== null) expect(r.body.dashboards.length).toBe(limit);
        got.push(...r.body.dashboards);
        offset = r.body.next;
      }
      return got;
    };
    for (const limit of [1, 2, 3, 5, 200]) {
      const got = await walk(editor.token, limit);
      expect(got.map((d) => d.id).sort(), `limit ${limit}`).toEqual(shown);
      expect(got.every((d) => d.restricted === false)).toBe(true);
    }
    await grant(restricted[0]!, editor.id, "view");
    expect((await walk(editor.token, 2)).map((d) => d.id).sort()).toEqual([...shown, restricted[0]!].sort());
    const all = await walk("integration-token-0123456789abcdef", 4);
    expect(all.length).toBe(10);
    expect(all.filter((d) => d.restricted).length).toBe(restricted.length);
    await sql("DELETE FROM dashboard_grants WHERE dashboard_id = $1", [restricted[0]]);
    await sql("UPDATE dashboards SET access = 'open' WHERE id = ANY($1)", [restricted]);
  });

  it("sources: a restricted source is out of the list, and dashboardCount counts the visible dashboards", async () => {
    const other = (await svc.api("POST", "/api/v1/sources", { ...crmBody, key: "crm2", name: "CRM2" })).body.id as string;
    const mine = (await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D })).body.id as string;
    await sql("UPDATE dashboards SET source_id = $2 WHERE id = $1", [mine, other]);
    await sql("UPDATE sources SET access = 'restricted' WHERE id = $1", [other]);
    const seen = (await as(editor.token, "GET", "/api/v1/sources")).body.sources as { id: string }[];
    expect(seen.map((s) => s.id)).toEqual([src]);
    const admin = (await svc.api("GET", "/api/v1/sources")).body.sources as { id: string; restricted: boolean; dashboardCount: number }[];
    expect(admin.find((s) => s.id === other)).toMatchObject({ restricted: true, dashboardCount: 1 });
    expect(admin.find((s) => s.id === src)?.restricted).toBe(false);
    await sql("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'use')", [other, editor.id]);
    await sql("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [mine]);
    const counted = ((await as(editor.token, "GET", "/api/v1/sources")).body.sources as { id: string; dashboardCount: number }[]).find((s) => s.id === other);
    expect(counted?.dashboardCount).toBe(0);
    await sql("UPDATE dashboards SET access = 'open' WHERE id = $1", [mine]);
    await sql("UPDATE sources SET access = 'open' WHERE id = $1", [other]);
  });
});

describe("alerts and reports behind the access check", () => {
  it("lists: no grant and a view grant see an empty list; an edit grant sees the job; paging counts visible rows", async () => {
    const a = await job("alert", creator);
    const r = await job("report", creator);
    await sql("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [dash]);
    for (const [path, key] of [["alerts", "alerts"], ["reports", "reports"]] as const) {
      expect((await as(editor.token, "GET", `/api/v1/${path}`)).body).toEqual({ [key]: [], next: null });
    }
    await grant(dash, editor.id, "view");
    expect((await as(editor.token, "GET", "/api/v1/alerts")).body).toEqual({ alerts: [], next: null });
    expect((await as(editor.token, "GET", `/api/v1/alerts/${a}/runs`)).status).toBe(404);
    await sql("UPDATE dashboard_grants SET level = 'edit' WHERE dashboard_id = $1 AND principal_id = $2", [dash, editor.id]);
    expect(((await as(editor.token, "GET", "/api/v1/alerts?limit=1")).body.alerts as { id: string }[]).map((x) => x.id)).toEqual([a]);
    expect(((await as(editor.token, "GET", "/api/v1/reports")).body.reports as { id: string }[]).map((x) => x.id)).toEqual([r]);
    expect((await as(editor.token, "GET", `/api/v1/alerts/${a}/runs`)).status).toBe(200);
    expect((await svc.api("GET", "/api/v1/alerts")).body.alerts.length).toBe(1);
    await sql("DELETE FROM dashboard_grants WHERE dashboard_id = $1", [dash]);
  });

  it("run and test of a hidden dashboard are not_found: nothing runs, nothing is recorded", async () => {
    const a = await job("alert", creator);
    const r = await job("report", creator);
    const runsBefore = (await svc.api("GET", "/api/v1/runs?kind=run&limit=200")).body.runs.length;
    for (const [kind, id] of [["alerts", a], ["reports", r]] as const) {
      for (const verb of ["run", "test"]) {
        const res = await as(editor.token, "POST", `/api/v1/${kind}/${id}/${verb}`, {});
        expect(res.status, `${kind} ${verb}`).toBe(404);
        expect(res.body.error).toBe(kind === "alerts" ? "alert_not_found" : "report_not_found");
      }
      expect(await manualRuns(id)).toBe(0);
    }
    expect((await svc.api("GET", "/api/v1/runs?kind=run&limit=200")).body.runs.length).toBe(runsBefore);
  });

  it("a view holder gets 403, an edit holder runs; the manual run is the only write", async () => {
    const a = await job("alert", creator);
    await grant(dash, editor.id, "view");
    expect((await as(editor.token, "POST", `/api/v1/alerts/${a}/run`, {})).status).toBe(403);
    expect(await manualRuns(a)).toBe(0);
    await sql("UPDATE dashboard_grants SET level = 'edit' WHERE dashboard_id = $1", [dash]);
    const ok = await as(editor.token, "POST", `/api/v1/alerts/${a}/run`, {});
    expect(ok.status).toBe(200);
    expect(typeof ok.body.value).toBe("number");
    expect(await manualRuns(a)).toBe(1);
  });

  it("Test: 409 access_lost when the creator lost access, before any query and with no notify entry; Run now still works", async () => {
    const a = await job("alert", creator);
    const r = await job("report", creator);
    // the creator has no grant on the restricted dashboard
    const notify = async () => Number((await sql("SELECT count(*) AS n FROM audit WHERE kind IN ('notify', 'run')")).rows[0].n);
    const before = await notify();
    for (const [kind, id] of [["alerts", a], ["reports", r]] as const) {
      const res = await as(editor.token, "POST", `/api/v1/${kind}/${id}/test`, {});
      expect(res.status).toBe(409);
      expect(res.body).toEqual({ error: "access_lost", message: "The creator of this job no longer has access to its dashboard." });
    }
    expect(await notify()).toBe(before);
    expect((await as(editor.token, "POST", `/api/v1/alerts/${a}/run`, {})).status).toBe(200);
    // an edit grant to the creator lets Test through; a demoted token (role read live) does not
    await grant(dash, creator.id, "edit");
    expect((await as(editor.token, "POST", `/api/v1/alerts/${a}/test`, {})).status).toBe(200);
    await sql("UPDATE api_tokens SET role = 'viewer' WHERE id = $1", [creator.id]);
    {
      const t = await as(editor.token, "POST", `/api/v1/reports/${r}/test`, {});
      expect(t.status, t.text).toBe(409);
    }
    await sql("UPDATE api_tokens SET role = 'editor' WHERE id = $1", [creator.id]);
    // an open dashboard is not rechecked
    await sql("UPDATE dashboards SET access = 'open' WHERE id = $1", [dash]);
    await sql("DELETE FROM dashboard_grants WHERE dashboard_id = $1 AND principal_id = $2", [dash, creator.id]);
    expect((await as(editor.token, "POST", `/api/v1/alerts/${a}/test`, {})).status).toBe(200);
    await sql("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [dash]);
  });

  it("creation: the access lookup comes before widget_not_found, not_alertable and config issues", async () => {
    const base = { name: "n", dashboardId: dash, condition: { operator: "gt", threshold: 1 }, schedule: { everyMinutes: 5 }, recipients: ["ops@example.test"] };
    // dashboard is restricted and editor holds `edit` from the previous test: drop to view
    await sql("UPDATE dashboard_grants SET level = 'view' WHERE dashboard_id = $1 AND principal_id = $2", [dash, editor.id]);
    const bodies = [{ ...base, widgetId: "total" }, { ...base, widgetId: "no-such-widget" }, { ...base, widgetId: D.widgets[0]!.id }, { ...base, widgetId: "total", measure: "x" }];
    for (const b of bodies) {
      const res = await as(editor.token, "POST", "/api/v1/alerts", b);
      expect(res.status, JSON.stringify(b)).toBe(403);
      expect(res.body.error).toBe("forbidden");
    }
    const rep = await as(editor.token, "POST", "/api/v1/reports", { name: "n", dashboardId: dash, widgetIds: [D.widgets[0]!.id, "nope"], schedule: { frequency: "daily", time: "08:00" }, timezone: "UTC", recipients: ["ops@example.test"] });
    expect(rep.status).toBe(403);
    // no grant: the 404 of an unknown dashboard, for a real and a missing widget alike
    await sql("DELETE FROM dashboard_grants WHERE dashboard_id = $1", [dash]);
    const hidden = await as(editor.token, "POST", "/api/v1/alerts", bodies[0]);
    const missing = await as(editor.token, "POST", "/api/v1/alerts", { ...bodies[0], dashboardId: "00000000-0000-4000-8000-000000000000" });
    expect(hidden).toEqual(missing);
    expect(hidden.status).toBe(404);
  });

  it("Test on an open dashboard still refuses a creator token that is revoked, expired or gone; a live one works", async () => {
    await sql("UPDATE dashboards SET access = 'open' WHERE id = $1", [dash]);
    const live = await mint("editor");
    const a = await job("alert", live);
    const r = await job("report", live);
    for (const [kind, id] of [["alerts", a], ["reports", r]] as const) expect((await as(editor.token, "POST", `/api/v1/${kind}/${id}/test`, {})).status).toBe(200);
    for (const [label, change] of [["revoked", "UPDATE api_tokens SET revoked_at = now() WHERE id = $1"], ["expired", "UPDATE api_tokens SET revoked_at = NULL, expires_at = now() - interval '1 hour' WHERE id = $1"], ["gone", "DELETE FROM api_tokens WHERE id = $1"]] as const) {
      await sql(change, [live.id]);
      for (const [kind, id] of [["alerts", a], ["reports", r]] as const) {
        const res = await as(editor.token, "POST", `/api/v1/${kind}/${id}/test`, {});
        expect(res.status, `${label} ${kind}`).toBe(409);
        expect(res.body.error).toBe("access_lost");
      }
    }
  });
});
