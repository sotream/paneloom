import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

/* eslint-disable @typescript-eslint/no-explicit-any -- parsed response bodies of the API */
// per-resource-access 1f: row J (edit on the job's dashboard for every :id route), the stamps and the resume. `restricted` and grants are set through SQL.
let svc: Service;
let dash: string;
let editor: { id: string; token: string };
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const as = async (token: string, method: string, path: string, body?: unknown) => {
  const r = await fetch(`http://127.0.0.1:${svc.port}${path}`, { method, headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  return { status: r.status, body: text ? (JSON.parse(text) as Record<string, any>) : {} };
};
const mint = async (role: string) => {
  const b = (await svc.api("POST", "/api/v1/tokens", { name: role, role })).body;
  return { id: b.id as string, token: b.token as string };
};
const setLevel = async (level: string | null) => {
  await sql("DELETE FROM dashboard_grants WHERE dashboard_id = $1 AND principal_id = $2", [dash, editor.id]);
  if (level) await sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, $3)", [dash, editor.id, level]);
};
const kpi = { id: "total", component: "KpiCard", props: { title: "Leads", format: "number" }, query: { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, layout: { col: 0, row: 40, w: 3, h: 2 }, confidence: 0.9 };
// a job written by a person (kind user) with stamped groups and role, as the creation route would store it
const job = async (kind: "alert" | "report") =>
  (await sql(
    `INSERT INTO jobs (kind, name, dashboard_id, widget_id, config, schedule, recipients, next_run_at, created_by_id, created_by_kind, created_by_label, created_by_groups, created_by_role)
     VALUES ($1, 'j', $2, $3, $4, $5, '{ops@example.test}', now() + interval '1 day', 'u_creator', 'user', 'Pat', '{finance}', 'editor') RETURNING id`,
    [kind, dash, kind === "alert" ? "total" : null, JSON.stringify(kind === "alert" ? { condition: { operator: "gt", threshold: 0 } } : {}), JSON.stringify(kind === "alert" ? { everyMinutes: 5 } : { frequency: "daily", time: "08:00" })],
  )).rows[0].id as string;
const stamp = async (id: string) => (await sql("SELECT created_by_id, created_by_kind, created_by_groups, created_by_role FROM jobs WHERE id = $1", [id])).rows[0];

beforeAll(async () => {
  await createFixtures();
  svc = await startService({ SCHEDULER_ENABLED: "false", RATE_LIMIT_JOB_ACTIONS: "0", SMTP_HOST: "smtp.example.test", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test" });
  const src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  const made = await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { ...D, title: "J", widgets: [kpi, ...D.widgets.slice(0, 1)] } });
  dash = made.body.id as string;
  editor = await mint("editor");
  await sql("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [dash]);
});
afterAll(async () => {
  await svc?.stop();
});

describe("row J: every :id route of a job needs edit on its dashboard", () => {
  for (const [kind, plural] of [["alert", "alerts"], ["report", "reports"]] as const) {
    it(`${plural}: no grant is the body of an unknown id, view is 403, edit works; PATCH checks before its body`, async () => {
      const id = await job(kind);
      const unknown = "00000000-0000-4000-8000-000000000000";
      const calls: [string, string, unknown?][] = [["GET", ""], ["PATCH", "", { name: "x" }], ["PATCH", "", { name: 5 }], ["DELETE", ""], ["GET", "/runs"]];
      await setLevel(null);
      for (const [m, tail, body] of calls) {
        const hidden = await as(editor.token, m, `/api/v1/${plural}/${id}${tail}`, body);
        const missing = await as(editor.token, m, `/api/v1/${plural}/${unknown}${tail}`, body);
        expect(hidden, `${m}${tail} hidden`).toEqual(missing);
        expect(hidden.status).toBe(404);
        expect(hidden.body.error).toBe(`${kind}_not_found`);
      }
      await setLevel("view");
      for (const [m, tail, body] of calls) {
        const r = await as(editor.token, m, `/api/v1/${plural}/${id}${tail}`, body);
        expect(r.status, `${m}${tail} view`).toBe(403);
        expect(r.body.error).toBe("forbidden");
      }
      expect((await sql("SELECT name FROM jobs WHERE id = $1", [id])).rows[0].name).toBe("j");
      await setLevel("edit");
      expect((await as(editor.token, "GET", `/api/v1/${plural}/${id}`)).status).toBe(200);
      expect((await as(editor.token, "GET", `/api/v1/${plural}/${id}/runs`)).status).toBe(200);
      expect((await as(editor.token, "PATCH", `/api/v1/${plural}/${id}`, { name: 5 })).status).toBe(400);
      expect((await as(editor.token, "PATCH", `/api/v1/${plural}/${id}`, { name: "renamed" })).status).toBe(200);
      expect((await as(editor.token, "DELETE", `/api/v1/${plural}/${id}`)).status).toBe(204);
      expect((await sql("SELECT 1 FROM jobs WHERE id = $1", [id])).rowCount).toBe(0);
    });
  }
});

describe("the stamp", () => {
  it("a non-admin PATCH leaves the creator, groups and role; an admin PATCH takes the job over; the view shows kind and label only", async () => {
    const id = await job("report");
    await setLevel("edit");
    const before = await stamp(id);
    expect(before).toEqual({ created_by_id: "u_creator", created_by_kind: "user", created_by_groups: ["finance"], created_by_role: "editor" });
    const patched = await as(editor.token, "PATCH", `/api/v1/reports/${id}`, { name: "by editor" });
    expect(patched.status).toBe(200);
    expect(await stamp(id)).toEqual(before);
    expect(patched.body.createdBy).toEqual({ kind: "user", label: "Pat" });
    expect(JSON.stringify(patched.body)).not.toMatch(/finance|u_creator|created_by/);
    expect((await svc.api("PATCH", `/api/v1/reports/${id}`, { name: "by admin" })).status).toBe(200);
    expect(await stamp(id)).toEqual({ created_by_id: "static", created_by_kind: "static", created_by_groups: [], created_by_role: null });
  });

  it("a PATCH that changes nothing: an admin's still restamps (and logs `creator`), an editor's does not; an empty body is 400 for both", async () => {
    const id = await job("alert");
    await setLevel("edit");
    const before = await stamp(id);
    expect((await as(editor.token, "PATCH", `/api/v1/alerts/${id}`, { name: "j" })).status).toBe(200);
    expect(await stamp(id)).toEqual(before);
    expect((await as(editor.token, "PATCH", `/api/v1/alerts/${id}`, {})).status).toBe(400);
    expect((await svc.api("PATCH", `/api/v1/alerts/${id}`, {})).status).toBe(400);
    expect(await stamp(id)).toEqual(before);
    const r = await svc.api("PATCH", `/api/v1/alerts/${id}`, { name: "j" });
    expect(r.status).toBe(200);
    expect(r.body.name).toBe("j");
    expect(await stamp(id)).toEqual({ created_by_id: "static", created_by_kind: "static", created_by_groups: [], created_by_role: null });
    const text = (await sql("SELECT text FROM audit WHERE kind = 'job' AND text LIKE $1 ORDER BY at DESC LIMIT 1", [`Updated alert ${id}%`])).rows[0].text as string;
    expect(text).toBe(`Updated alert ${id}: creator`);
  });

  it("creation by a token stores no groups and no role", async () => {
    const r = await as(editor.token, "POST", "/api/v1/reports", { name: "n", dashboardId: dash, schedule: { frequency: "daily", time: "08:00" }, timezone: "UTC", recipients: ["ops@example.test"] });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(await stamp(r.body.id)).toMatchObject({ created_by_kind: "token", created_by_groups: [], created_by_role: null });
  });
});

describe("resume", () => {
  it("an editor with edit resumes a job paused for access_lost: enabled, reason cleared, stamp as it was; a view holder cannot", async () => {
    const id = await job("alert");
    await sql("UPDATE jobs SET enabled = false, disabled_reason = 'access_lost' WHERE id = $1", [id]);
    await setLevel("view");
    expect((await as(editor.token, "PATCH", `/api/v1/alerts/${id}`, { enabled: true })).status).toBe(403);
    await setLevel("edit");
    const read = await as(editor.token, "GET", `/api/v1/alerts/${id}`);
    expect(read.body).toMatchObject({ enabled: false, disabledReason: "access_lost" });
    const resumed = await as(editor.token, "PATCH", `/api/v1/alerts/${id}`, { enabled: true });
    expect(resumed.status).toBe(200);
    expect(resumed.body).toMatchObject({ enabled: true, disabledReason: null });
    expect(await stamp(id)).toMatchObject({ created_by_id: "u_creator", created_by_groups: ["finance"], created_by_role: "editor" });
  });
});
