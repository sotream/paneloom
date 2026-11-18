/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are loose JSON */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { freePort, withClient } from "./helpers.js";
import { admin, createFixtures, crmBody, startService, type Service } from "./api-harness.js";

// per-resource-access 1d-ii: `hints` are left out of a run answer and of the cost refusal for a caller without `use` on the source.
// The fixture is the one of joins-cost-guard: a child table with a foreign key and no index on it.
const CHILD = "hints_orders";
const q = (over: Record<string, unknown>) => ({ source: "crm", table: CHILD, measures: [], dimensions: [], filters: [], orderBy: [], limit: 100, ...over });
const revenue = {
  id: "revenue", component: "DataTable", layout: { col: 0, row: 0, w: 4, h: 3 }, confidence: 0.9,
  props: { title: "Revenue by region", columns: [{ field: "region", label: "Region", type: "text", priority: 1 }, { field: "revenue", label: "Revenue", type: "number", priority: 1 }] },
  query: q({ joins: [{ table: "hints_customers" }], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "hints_customers", alias: "region" }], orderBy: [{ by: "region", dir: "asc" }] }),
};
let cheap: Service; // within limits, hints on: a run answers 200
let strict: Service; // the guard refuses by cost
let src: string;
let dash: string;
let editor: { id: string; token: string };
const sql = (text: string, p: unknown[] = []) => withClient((c) => c.query(text, p));
const runAs = async (svc: Service, token: string | null) => {
  const r = await fetch(`http://127.0.0.1:${svc.port}/api/v1/dashboards/${dash}/widgets/revenue/run`, { method: "POST", headers: { authorization: `Bearer ${token ?? "integration-token-0123456789abcdef"}`, "content-type": "application/json" }, body: "{}" });
  return { status: r.status, body: (await r.json()) as any };
};

beforeAll(async () => {
  await createFixtures();
  await admin(
    `CREATE TABLE crm.hints_customers (id integer PRIMARY KEY, region text);
     INSERT INTO crm.hints_customers SELECT g, 'r' || (g % 5) FROM generate_series(1, 1000) g;
     CREATE TABLE crm."${CHILD}" AS SELECT g AS id, 1 + g % 1000 AS customer_id, g AS amount FROM generate_series(1, 200000) g;
     ALTER TABLE crm."${CHILD}" ADD PRIMARY KEY (id);
     ALTER TABLE crm."${CHILD}" ADD CONSTRAINT hints_orders_customer_fk FOREIGN KEY (customer_id) REFERENCES crm.hints_customers (id);
     ANALYZE crm.hints_customers; ANALYZE crm."${CHILD}";
     GRANT SELECT ON ALL TABLES IN SCHEMA crm TO pa_reader;`,
    "pa_src",
  );
  cheap = await startService({ QUERY_INDEX_HINT_ROWS: "1000", METRICS_PORT: String(await freePort()) });
  strict = await startService({ QUERY_MAX_COST: "1000", QUERY_MAX_ESTIMATED_ROWS: "0", QUERY_INDEX_HINT_ROWS: "1000", METRICS_PORT: String(await freePort()) }, { reset: false });
  src = (await cheap.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  const d = await cheap.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { version: 2, title: "Hints", widgets: [revenue] } });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  dash = d.body.id;
  const t = (await cheap.api("POST", "/api/v1/tokens", { name: "ed", role: "editor" })).body;
  editor = { id: t.id, token: t.token };
  await sql("UPDATE sources SET access = 'restricted' WHERE id = $1", [src]);
});
afterAll(async () => {
  await cheap?.stop();
  await strict?.stop();
});

describe("hints and the source grant", () => {
  it("a run without use has no hints and a run with use has them", async () => {
    const admin200 = await runAs(cheap, null);
    expect(admin200.status).toBe(200);
    expect(admin200.body.hints.indexes).toHaveLength(1);
    const without = await runAs(cheap, editor.token);
    expect(without.status).toBe(200);
    expect(without.body.rows).toHaveLength(5);
    expect(without.body).not.toHaveProperty("hints");
    await sql("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'use')", [src, editor.id]);
    expect((await runAs(cheap, editor.token)).body.hints.indexes).toHaveLength(1);
    await sql("DELETE FROM source_grants WHERE source_id = $1", [src]);
  });

  it("the cost refusal carries hints only with use", async () => {
    const without = await runAs(strict, editor.token);
    expect(without.status).toBe(422);
    expect(without.body.error).toBe("query_too_expensive");
    expect(without.body).not.toHaveProperty("hints");
    expect((await runAs(strict, null)).body.hints.indexes).toHaveLength(1);
    await sql("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'use')", [src, editor.id]);
    expect((await runAs(strict, editor.token)).body.hints.indexes).toHaveLength(1);
    await sql("DELETE FROM source_grants WHERE source_id = $1", [src]);
  });
});
