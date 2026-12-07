import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

/*
 * Black-box API tests of activity-readable, audit-log "A run entry carries the SQL to copy" (copySql), written by the tester from
 * openspec/changes/activity-readable (audit-log delta, activity-log "Activity details") and openspec/specs/copy-for-ai "SQL for
 * reading" only. Entries are seeded through the store's audit table (no billed model call) and also produced by real runs.
 *
 * Assumed: the literal rules are those of copy-for-ai "SQL for reading" (strings single-quoted with quotes doubled, numbers and
 * booleans as they are, null as NULL, dates as quoted ISO strings). Where the spec leaves the schema qualifier open for a seeded
 * `sql` (it only says "no technical schema qualifier"), the seeded SQL carries none.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let sourceId = "";
let dashId = "";
const CANARY = "ACTOR-ID-CANARY-API";

beforeAll(async () => {
  await createFixtures();
  s = await startService();
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  expect(src.status).toBe(201);
  sourceId = src.body.id;
  const d = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: "Shop sales" } });
  expect(d.status).toBe(201);
  dashId = d.body.id;
}, 120_000);
afterAll(async () => {
  await s?.stop();
});

type Row = { kind?: string; sql?: string | null; params?: unknown[] | null; dash?: string | null; text?: string; actor?: [string, string, string] | null };
async function seed(rows: Row[]) {
  await withClient(async (c) => {
    await c.query("DELETE FROM audit");
    let i = 0;
    for (const r of rows)
      await c.query(
        `INSERT INTO audit (at, kind, status, duration_ms, dashboard_id, text, sql, params, trace_id, actor_kind, actor_label, actor_id)
         VALUES (now() - interval '${++i} minutes', $1, 'ok', 5, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [r.kind ?? "run", r.dash === undefined ? dashId : r.dash, r.text ?? null, r.sql ?? null, r.params ? JSON.stringify(r.params) : null, `trace-${i}`, r.actor?.[0] ?? "user", r.actor?.[1] ?? "Ariel", r.actor?.[2] ?? CANARY],
      );
  });
  return ((await s.api("GET", "/api/v1/runs?limit=200")).body.runs as Any[]).sort((a, b) => a.traceId.localeCompare(b.traceId, undefined, { numeric: true }));
}
/** copySql is the display form (one clause per line): only whitespace may differ from the plain statement. */
const flat = (x: string) => x.replace(/\s+/g, " ").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").trim();
const SQL = `SELECT count(*) FROM leads WHERE "month" = $1 AND "day" >= $2`;

describe("copySql: the query with every parameter filled in", () => {
  it("values filled in: 'month' and '2026-02-01' replace $1 and $2; sql is unchanged byte for byte", async () => {
    const [e] = await seed([{ sql: SQL, params: ["month", "2026-02-01"] }]);
    expect(e.sql).toBe(SQL);
    expect(e.params).toEqual(["month", "2026-02-01"]);
    expect(flat(e.copySql)).toBe(`SELECT count(*) FROM leads WHERE "month" = 'month' AND "day" >= '2026-02-01'`);
    expect(e.copySql).not.toMatch(/\$\d/);
  });

  it("a quote is doubled: O'Neil is 'O''Neil'", async () => {
    const [e] = await seed([{ sql: `SELECT 1 FROM leads WHERE name = $1`, params: ["O'Neil"] }]);
    expect(e.copySql).toContain(`'O''Neil'`);
    expect(e.copySql).not.toContain("$1");
  });

  it("a number and a boolean are written as they are, null as NULL", async () => {
    const [e] = await seed([{ sql: `SELECT 1 FROM leads WHERE a = $1 AND b = $2 AND c = $3 AND d = $4 AND e = $5`, params: [5, 2.5, true, false, null] }]);
    expect(flat(e.copySql)).toBe(`SELECT 1 FROM leads WHERE a = 5 AND b = 2.5 AND c = true AND d = false AND e = NULL`);
  });

  it("$10 is not read as $1 followed by 0: ten parameters are each replaced by their own value", async () => {
    const params = Array.from({ length: 10 }, (_, i) => `v${i + 1}`);
    const sql = `SELECT ${params.map((_, i) => `$${i + 1}`).join(", ")}`;
    const [e] = await seed([{ sql, params }]);
    expect(flat(e.copySql)).toBe(`SELECT ${params.map((v) => `'${v}'`).join(", ")}`);
  });

  it("a parameter that holds '$2' as text is not replaced again", async () => {
    const [e] = await seed([{ sql: `SELECT $1, $2`, params: ["$2", "x"] }]);
    expect(flat(e.copySql)).toBe(`SELECT '$2', 'x'`);
  });

  it("an entry with no SQL (chat) has no copySql key; one with SQL and no params has the SQL as it is", async () => {
    const [chat, plain] = await seed([{ kind: "chat", text: "Hi" }, { sql: "SELECT 1 FROM leads", params: [] }]);
    expect("copySql" in chat).toBe(false);
    expect("sql" in chat && chat.sql !== null && chat.sql !== undefined, "a chat entry has no sql").toBe(false);
    expect(flat(plain.copySql)).toBe("SELECT 1 FROM leads");
  });

  it("copySql adds nothing that sql and params do not hold: no actor id, no connection string, no token", async () => {
    const all = await seed([{ sql: SQL, params: ["month", "2026-02-01"] }, { kind: "chat" }, { kind: "alert" }]);
    for (const e of all) if (e.copySql !== undefined) for (const w of [CANARY, "postgres://", "pa_reader", "reader-test-only", "password", String(e.id)]) expect(e.copySql).not.toContain(w);
  });

  it("is computed on read and stored nowhere: the audit table has no copy column", async () => {
    await seed([{ sql: SQL, params: ["a", "b"] }]);
    const cols = await withClient((c) => c.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'audit'`));
    expect(cols.rows.map((r) => r.column_name).filter((n) => /copy/i.test(n))).toEqual([]);
    const stored = await withClient((c) => c.query(`SELECT sql FROM audit LIMIT 1`));
    expect(stored.rows[0].sql).toBe(SQL);
  });

  it("filters and paging keep the field: kind=run and a page of one", async () => {
    await seed([{ sql: SQL, params: ["month", "2026-02-01"] }, { sql: SQL, params: ["a", "b"] }]);
    const r = await s.api("GET", "/api/v1/runs?kind=run&limit=1");
    expect(r.status).toBe(200);
    expect(r.body.runs).toHaveLength(1);
    expect(typeof r.body.runs[0].copySql).toBe("string");
  });

  it("only an admin reads it: an editor and a viewer token get 403, as before", async () => {
    for (const role of ["editor", "viewer"]) {
      const t = await s.api("POST", "/api/v1/tokens", { name: `ar-${role}`, role, expiresInDays: 1 });
      expect(t.status).toBe(201);
      const r = await s.api("GET", "/api/v1/runs", undefined, { token: t.body.token });
      expect(r.status, role).toBe(403);
      expect(JSON.stringify(r.body)).not.toContain("copySql");
    }
  });

  it("an entry of a deleted dashboard (its source is gone from reach) still reads: copySql has the literals and no placeholder", async () => {
    const d = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: "Doomed dash" } });
    expect(d.status, JSON.stringify(d.body)).toBe(201);
    await seed([{ sql: SQL, params: ["month", "2026-02-01"], dash: d.body.id }, { sql: SQL, params: ["month", "2026-02-01"], dash: "11111111-2222-4333-8444-555555555555" }]);
    expect((await s.api("DELETE", `/api/v1/dashboards/${d.body.id}`)).status).toBeLessThan(300);
    const r = await s.api("GET", "/api/v1/runs");
    expect(r.status).toBe(200);
    const runs = r.body.runs.filter((e: Any) => e.kind === "run");
    expect(runs).toHaveLength(2);
    for (const e of runs) expect(flat(e.copySql)).toBe(`SELECT count(*) FROM leads WHERE "month" = 'month' AND "day" >= '2026-02-01'`);
  });
});

describe("copySql of real runs: it runs as it is", () => {
  it("every run entry that has sql has a copySql with no $n and that the source accepts as it is (read only, schema crm)", async () => {
    await withClient((c) => c.query("DELETE FROM audit"));
    const widgets = (D.widgets as Any[]).filter((w) => w.query);
    for (const w of widgets) await s.api("POST", `/api/v1/dashboards/${dashId}/widgets/${w.id}/run`, {});
    const runs = ((await s.api("GET", "/api/v1/runs?kind=run&limit=200")).body.runs as Any[]).filter((e) => typeof e.sql === "string");
    expect(runs.length).toBeGreaterThan(0);
    const c = new pg.Client({ connectionString: SRC_URL });
    await c.connect();
    try {
      await c.query("SET search_path TO crm");
      await c.query("SET default_transaction_read_only = on");
      for (const e of runs) {
        expect(typeof e.copySql, e.sql).toBe("string");
        if ((e.params ?? []).length) expect(e.copySql, e.sql).not.toMatch(/\$\d/);
        // the literals of the params are in it
        for (const p of e.params ?? []) if (typeof p === "string") expect(e.copySql).toContain(`'${p.replace(/'/g, "''")}'`);
        const res = await c.query(e.copySql).catch((err: Error) => err);
        expect(res instanceof Error ? res.message : "ok", e.copySql).toBe("ok");
      }
    } finally {
      await c.end();
    }
  });

  it("a run's sql and params in the answer are the ones that ran: sql keeps its placeholders", async () => {
    const runs = ((await s.api("GET", "/api/v1/runs?kind=run&limit=200")).body.runs as Any[]).filter((e) => (e.params ?? []).length > 0);
    for (const e of runs) expect(e.sql).toMatch(/\$\d/);
  });
});
