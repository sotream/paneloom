import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

// per-resource-access 1d-ii: the source grant (`use`) on the model routes, in the run answer and in Copy for AI. Nothing in the API can set `restricted`
// yet, so the tests set it, and the grants, through SQL. The model is never called: a refusal here is before the budget and before introspection.
const seed = readFileSync(new URL("../../evals/seeds/helpdesk.sql", import.meta.url), "utf8");
let svc: Service;
let src: string;
let hd: string;
let dash: string;
let hdDash: string;
let editor: { id: string; token: string };
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const as = async (token: string, method: string, path: string, body?: unknown) => {
  const r = await fetch(`http://127.0.0.1:${svc.port}${path}`, { method, headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, text: await r.text() };
};
const UNKNOWN = "00000000-0000-4000-8000-000000000000";
const w = () => D.widgets[0]!.id;
const NOT_FOUND = '{"error":"source_not_found","message":"No such source."}';
const tickets = { id: "t", component: "BarChart", props: { title: "t" }, query: { source: "hd", table: "tickets", measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "priority", alias: "priority" }], filters: [], orderBy: [], limit: 20 }, layout: { col: 0, row: 0, w: 4, h: 3 }, confidence: 0.9 };

beforeAll(async () => {
  await createFixtures();
  await admin(`CREATE SCHEMA hd; SET search_path = hd; ${seed}; GRANT USAGE ON SCHEMA hd TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA hd TO pa_reader;`, "pa_src");
  svc = await startService();
  src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  hd = (await svc.api("POST", "/api/v1/sources", { ...crmBody, key: "hd", name: "HD", schema: "hd" })).body.id as string;
  dash = (await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D })).body.id as string;
  hdDash = (await svc.api("POST", "/api/v1/dashboards", { sourceId: hd, dashboard: { version: 2, title: "HD", widgets: [tickets] } })).body.id as string;
  const b = (await svc.api("POST", "/api/v1/tokens", { name: "ed", role: "editor" })).body;
  editor = { id: b.id, token: b.token };
  // the sources are restricted, the dashboards stay open: the editor has `edit` through the role and no `use`
  await sql("UPDATE sources SET access = 'restricted'");
});
afterAll(async () => {
  await svc?.stop();
});

describe("a model route needs use on the source", () => {
  it("answers 404 source_not_found, the body of an unknown source, before any model call", async () => {
    const d = `/api/v1/dashboards/${dash}`;
    const calls: [string, string, unknown][] = [
      ["POST", "/api/v1/generate", { sourceId: src, request: "leads per stage" }],
      ["POST", `${d}/widgets/${w()}/edit`, { instruction: "make it a bar" }],
      ["POST", `${d}/chat`, { message: "hello", baseVersion: 1 }],
      ["GET", `${d}/chat`, undefined],
      ["PUT", d, { baseVersion: 1, dashboard: D }],
      ["PUT", d, { baseVersion: 1, dashboard: { ...D, widgets: [] }, sourceId: hd }],
      ["POST", "/api/v1/dashboards", { sourceId: src, dashboard: D }],
      ["GET", `/api/v1/sources/${src}/schema`, undefined],
      ["GET", `/api/v1/sources/${src}/suggestions`, undefined],
    ];
    for (const [m, p, b] of calls) {
      const r = await as(editor.token, m, p, b);
      expect(r, `${m} ${p}`).toMatchObject({ status: 404, text: NOT_FOUND });
    }
    expect(await as(editor.token, "POST", "/api/v1/generate", { sourceId: UNKNOWN, request: "leads per stage" })).toMatchObject({ status: 404, text: NOT_FOUND });
    expect(svc.fake.requests).toHaveLength(0);
  });

  it("a view grant on the dashboard does not give the chat turns; a use grant does", async () => {
    expect((await as(editor.token, "GET", `/api/v1/dashboards/${dash}/chat`)).status).toBe(404);
    await sql("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'use')", [src, editor.id]);
    expect((await as(editor.token, "GET", `/api/v1/dashboards/${dash}/chat`)).status).toBe(200);
    await sql("DELETE FROM source_grants WHERE source_id = $1", [src]);
    expect((await svc.api("GET", `/api/v1/dashboards/${dash}/chat`)).status).toBe(200);
  });

  it("revert and delete need the dashboard level only", async () => {
    const mine = (await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D })).body.id as string;
    await sql("UPDATE dashboards SET access = 'open' WHERE id = $1", [mine]); // made on a restricted source, so created restricted
    expect((await as(editor.token, "POST", `/api/v1/dashboards/${mine}/revert`, { toVersion: 1 })).status).toBe(200);
    expect((await as(editor.token, "DELETE", `/api/v1/dashboards/${mine}`)).status).toBe(204);
  });
});

describe("the run answer and Copy for AI without use", () => {
  const run = async (token: string) => JSON.parse((await as(token, "POST", `/api/v1/dashboards/${hdDash}/widgets/t/run`, {})).text);
  it("leaves repeats out for a caller without use and keeps them with it", async () => {
    // the widget counts rows of a table with a repeating id-like column (the evals' helpdesk seed)
    expect((await svc.api("POST", `/api/v1/dashboards/${hdDash}/widgets/t/run`)).status).toBe(200);
    expect((await run(editor.token)).repeats).toBeUndefined();
    expect((await svc.api("POST", `/api/v1/dashboards/${hdDash}/widgets/t/run`)).body.repeats).toEqual([{ column: "ticket_no", rows: 400, distinct: 380 }]);
    await sql("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'use')", [hd, editor.id]);
    expect((await run(editor.token)).repeats).toEqual([{ column: "ticket_no", rows: 400, distinct: 380 }]);
    await sql("DELETE FROM source_grants WHERE source_id = $1", [hd]);
  });

  it("cuts the schema of a copy to the widget's tables without use", async () => {
    const copy = async () => (await svc.api("POST", `/api/v1/dashboards/${dash}/widgets/${w()}/copy`, {})).body.parts.schema as string;
    const lines = async (token: string) => JSON.parse((await as(token, "POST", `/api/v1/dashboards/${dash}/widgets/${w()}/copy`, {})).text).parts.schema as string;
    // the crm schema holds `leads` and the view `slow`: the widget reads `leads` only
    expect(await copy()).toContain("slow");
    const cut = await lines(editor.token);
    expect(cut).toContain("leads");
    expect(cut).not.toContain("slow");
  });
});
