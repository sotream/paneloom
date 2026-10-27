import pg from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createPostgresAdapter, toSourceSchema } from "@paneloom/data";
import { dropSeed, loadSeed, seedSchemas } from "../src/index.js";
import { DB, adminUrl, writerUrl } from "./env.js";

const admin = new pg.Client({ connectionString: adminUrl(DB) });
const q = async (sql: string, params: unknown[] = []) => (await admin.query(sql, params)).rows as Record<string, unknown>[];
const one = async (sql: string) => Object.values((await q(sql))[0]!)[0];

beforeAll(async () => {
  await admin.connect();
  await loadSeed(writerUrl(), "crm");
  await loadSeed(writerUrl(), "infra");
});
afterAll(async () => {
  await admin.end();
});

describe("facts about the CRM data", () => {
  it("aggregates", async () => {
    const r = (await q("SELECT count(*)::int AS n, count(email)::int AS e, count(DISTINCT email)::int AS de, count(owner)::int AS o, count(amount)::int AS a, max(amount)::text AS ma, min(created_at) AS mn, max(created_at) AS mx, count(closed_at)::int AS c FROM eval_crm.leads"))[0]!;
    expect({ n: r["n"], e: r["e"], de: r["de"], o: r["o"], a: r["a"], ma: r["ma"], c: r["c"] }).toEqual({ n: 200, e: 185, de: 184, o: 189, a: 90, ma: "1000000.00", c: 25 });
    expect((r["mn"] as Date).toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect((r["mx"] as Date).toISOString()).toBe("2026-03-26T15:00:00.000Z");
    expect(await one("SELECT count(*)::int FROM information_schema.columns WHERE table_schema = 'eval_crm' AND table_name = 'leads'")).toBe(9);
  });
  it("groups", async () => {
    const stages = Object.fromEntries((await q("SELECT stage, count(*)::int AS n FROM eval_crm.leads GROUP BY stage")).map((r) => [r["stage"], r["n"]]));
    expect(stages).toEqual({ new: 60, contacted: 50, qualified: 40, proposal: 25, won: 15, lost: 10 });
    const sources = (await q("SELECT source, count(*)::int AS n FROM eval_crm.leads GROUP BY source ORDER BY source")).map((r) => [r["source"], r["n"]]);
    expect(sources).toEqual([["ads", 50], ["event", 50], ["referral", 50], ["web", 50]]);
    const months = (await q("SELECT to_char(date_trunc('month', created_at AT TIME ZONE 'UTC'), 'YYYY-MM') AS m, count(*)::int AS n FROM eval_crm.leads GROUP BY 1 ORDER BY 1")).map((r) => [r["m"], r["n"]]);
    expect(months).toEqual([["2026-01", 83], ["2026-02", 48], ["2026-03", 69]]);
    const sums = Object.fromEntries((await q("SELECT stage, sum(amount)::text AS s FROM eval_crm.leads WHERE amount IS NOT NULL GROUP BY stage")).map((r) => [r["stage"], r["s"]]));
    expect(sums).toEqual({ lost: "72500.00", proposal: "140000.00", qualified: "1204500.00", won: "70000.00" });
  });
});

describe("facts about the infrastructure data", () => {
  it("aggregates", async () => {
    const r = (await q("SELECT count(*)::int AS n, count(value)::int AS v, max(value) AS mx, min(value) AS mn, count(DISTINCT host)::int AS h, count(DISTINCT metric)::int AS m, min(ts) AS t0, max(ts) AS t1 FROM eval_infra.metrics"))[0]!;
    expect({ n: r["n"], v: r["v"], mx: r["mx"], mn: r["mn"], h: r["h"], m: r["m"] }).toEqual({ n: 853, v: 851, mx: 250, mn: 20, h: 6, m: 3 });
    expect((r["t0"] as Date).toISOString()).toBe("2026-03-01T00:00:00.000Z");
    expect((r["t1"] as Date).toISOString()).toBe("2026-03-02T23:00:00.000Z");
  });
  it("groups", async () => {
    const hosts = Object.fromEntries((await q("SELECT host, count(*)::int AS n FROM eval_infra.metrics GROUP BY host")).map((r) => [r["host"], r["n"]]));
    expect(hosts).toEqual({ "batch-1": 144, "db-1": 144, "db-2": 145, "web-1": 144, "web-2": 144, "web-3": 132 });
    const clusters = Object.fromEntries((await q("SELECT cluster, count(*)::int AS n FROM eval_infra.metrics GROUP BY cluster")).map((r) => [r["cluster"], r["n"]]));
    expect(clusters).toEqual({ "prod-eu": 709, "prod-us": 144 });
    const avg = async (metric: string) => Object.fromEntries((await q("SELECT host, round(avg(value)::numeric, 4)::float AS a FROM eval_infra.metrics WHERE metric = $1 GROUP BY host", [metric])).map((r) => [r["host"], r["a"]]));
    expect(await avg("cpu_percent")).toEqual({ "batch-1": 40.3333, "db-1": 40.8125, "db-2": 39.2653, "web-1": 38.6667, "web-2": 39.1667, "web-3": 39.0455 });
    expect(await avg("disk_percent")).toEqual({ "batch-1": 66.5, "db-1": 56.5, "db-2": 61.5, "web-1": 41.5, "web-2": 46.5, "web-3": 51.5909 });
    expect(await one("SELECT max(value) FROM eval_infra.metrics WHERE metric = 'memory_percent'")).toBe(250);
    expect(await one("SELECT count(*)::int FROM (SELECT host, metric, ts FROM eval_infra.metrics GROUP BY 1, 2, 3 HAVING count(*) > 1) d")).toBe(1);
  });
  it("leaves no temporary table for a new session", async () => {
    const c = new pg.Client({ connectionString: writerUrl() });
    await c.connect();
    const { rows } = await c.query("SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname LIKE 'pg_temp%' AND c.relname LIKE 'pa_%'");
    await c.end();
    expect(rows[0].n).toBe(0);
  });
});

describe("static schemas match the database", () => {
  it("introspection", async () => {
    const adapter = createPostgresAdapter();
    for (const ds of ["crm", "infra"] as const) {
      const conn = await adapter.connect({ url: writerUrl(), schema: `eval_${ds}` });
      const real = await adapter.introspect(conn);
      await conn.close();
      const want = seedSchemas[ds].tables[0]!;
      expect(real.tables).toHaveLength(1);
      expect(real.tables[0]!.name).toBe(want.name);
      expect(real.tables[0]!.columns.map((c) => ({ name: c.name, type: c.type, nativeType: c.nativeType, nullable: c.nullable }))).toEqual(want.columns.map((c) => ({ name: c.name, type: c.type, nativeType: c.nativeType, nullable: c.nullable })));
      expect(toSourceSchema(ds, real).sources[ds]).toBeDefined();
    }
  });
});

describe("loadSeed and dropSeed", () => {
  afterEach(async () => {
    await admin.query("DROP SCHEMA IF EXISTS eval_infra_foreign CASCADE");
  });
  it("load and reload", async () => {
    await loadSeed(writerUrl(), "crm");
    await loadSeed(writerUrl(), "crm");
    expect(await one("SELECT count(*)::int FROM eval_crm.leads")).toBe(200);
    expect(await one("SELECT obj_description(oid, 'pg_namespace') FROM pg_namespace WHERE nspname = 'eval_crm'")).toBe("paneloom:eval-seed");
  });
  it("foreign schemas are safe", async () => {
    await dropSeed(writerUrl(), "infra");
    await admin.query("CREATE SCHEMA eval_infra");
    try {
      await expect(loadSeed(writerUrl(), "infra")).rejects.toMatchObject({ code: "schema_not_ours" });
      await expect(dropSeed(writerUrl(), "infra")).rejects.toMatchObject({ code: "schema_not_ours" });
      expect(await one("SELECT count(*)::int FROM pg_namespace WHERE nspname = 'eval_infra'")).toBe(1);
    } finally {
      await admin.query("DROP SCHEMA eval_infra");
      await loadSeed(writerUrl(), "infra");
    }
  });
  it("the internal store", async () => {
    await admin.query("CREATE DATABASE pa_eval_internal OWNER ev_writer").catch(() => undefined);
    const a = new pg.Client({ connectionString: adminUrl("pa_eval_internal") });
    await a.connect();
    await a.query("CREATE TABLE public.schema_migrations (version integer)");
    await expect(loadSeed(writerUrl("pa_eval_internal"), "crm")).rejects.toMatchObject({ code: "sandbox_is_internal_store" });
    expect((await a.query("SELECT nspname FROM pg_namespace WHERE nspname LIKE 'eval\\_%'")).rows).toEqual([]);
    await a.end();
    await admin.query("DROP DATABASE pa_eval_internal");
  });
  it("unknown dataset and no database", async () => {
    await expect(loadSeed(writerUrl(), "x")).rejects.toMatchObject({ code: "invalid_dataset" });
    const e = await loadSeed("postgres://u:pw-canary-5@127.0.0.1:1/db", "crm").catch((x: Error & { code: string }) => x);
    expect(e).toMatchObject({ code: "connection_failed" });
    expect((e as Error).message + JSON.stringify(e)).not.toMatch(/pw-canary-5|127\.0\.0\.1/);
  });
  it("dropSeed of a missing schema is fine", async () => {
    await dropSeed(writerUrl(), "infra");
    await dropSeed(writerUrl(), "infra");
    await loadSeed(writerUrl(), "infra");
  });
});
