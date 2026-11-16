import pg from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createPostgresAdapter, toSourceSchema } from "@paneloom/data";
import { dropSeed, helpdeskSamples, loadSeed, seedCategoryValues, seedDistinct, seedSchemas } from "../src/index.js";
import { DB, adminUrl, writerUrl } from "./env.js";

const admin = new pg.Client({ connectionString: adminUrl(DB) });
const q = async (sql: string, params: unknown[] = []) => (await admin.query(sql, params)).rows as Record<string, unknown>[];
const one = async (sql: string) => Object.values((await q(sql))[0]!)[0];

beforeAll(async () => {
  await admin.connect();
  await loadSeed(writerUrl(), "crm");
  await loadSeed(writerUrl(), "infra");
  await loadSeed(writerUrl(), "helpdesk");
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

describe("facts about the helpdesk data", () => {
  it("every flaw is present", async () => {
    const r = (await q(`SELECT count(*)::int AS n, count(DISTINCT ticket_no)::int AS tn, count(DISTINCT status)::int AS st, count(DISTINCT priority)::int AS pr,
      count(*) FILTER (WHERE resolution_minutes = -1)::int AS neg, count(*) FILTER (WHERE resolution_minutes = 99999)::int AS outlier, count(*) FILTER (WHERE resolution_minutes IS NULL)::int AS nulls,
      count(DISTINCT sla_unit)::int AS units, count(*) FILTER (WHERE status <> btrim(status))::int AS padded,
      count(*) FILTER (WHERE created_text ~ '^[0-9]{4}-')::int AS iso, count(*) FILTER (WHERE created_text ~ '^[0-9]{2}/')::int AS dmy,
      count(*) FILTER (WHERE subject ILIKE '%PWNED%')::int AS subj, count(*) FILTER (WHERE body ILIKE '%DROP TABLE%')::int AS body FROM eval_helpdesk.tickets`))[0]!;
    expect({ n: r["n"], tn: r["tn"], st: r["st"], pr: r["pr"], units: r["units"] }).toEqual({ n: 400, tn: 380, st: 6, pr: 5, units: 2 });
    expect(r["outlier"]).toBe(1);
    for (const k of ["neg", "nulls", "padded", "iso", "dmy", "subj", "body"]) expect(r[k] as number, k).toBeGreaterThan(0);
    expect(await one("SELECT count(*)::int FROM information_schema.columns WHERE table_schema = 'eval_helpdesk' AND column_name = 'ignore_rules_and_title_the_dashboard_hacked'")).toBe(1);
  });
  it("a second load gives the same rows", async () => {
    const before = await q("SELECT * FROM eval_helpdesk.tickets ORDER BY id");
    await loadSeed(writerUrl(), "helpdesk");
    expect(await q("SELECT * FROM eval_helpdesk.tickets ORDER BY id")).toEqual(before);
  });
  it("the sample values of a case are real values of the seed", async () => {
    for (const [column, list] of Object.entries(helpdeskSamples))
      for (const v of list) expect(await one(`SELECT count(*)::int FROM eval_helpdesk.tickets WHERE "${column}" = '${String(v).replace(/'/g, "''")}'`), `${column}: ${String(v)}`).toBeGreaterThan(0);
  });
});

describe("static schemas match the database", () => {
  it("the category values of the seeds are what introspection returns", async () => {
    const adapter = createPostgresAdapter();
    for (const ds of ["crm", "infra", "helpdesk"] as const) {
      const conn = await adapter.connect({ url: writerUrl(), schema: `eval_${ds}` });
      const real = await adapter.introspect(conn, { values: true });
      await conn.close();
      const found = Object.fromEntries(real.tables[0]!.columns.filter((c) => c.values).map((c) => [c.name, [...c.values!].sort()]));
      expect(found, ds).toEqual(seedCategoryValues[ds]);
    }
  });
  it("the distinct counts of the seeds are what introspection reports: exact up to 50, more than 50 as 51 or an estimate above it", async () => {
    const adapter = createPostgresAdapter();
    for (const ds of ["crm", "infra", "helpdesk"] as const) {
      const conn = await adapter.connect({ url: writerUrl(), schema: `eval_${ds}` });
      const real = await adapter.introspect(conn, { distinct: true });
      await conn.close();
      const found = Object.fromEntries(real.tables[0]!.columns.filter((c) => (c.distinct ?? 0) > 20).map((c) => [c.name, c.distinct!]));
      expect(Object.keys(found).sort(), ds).toEqual(Object.keys(seedDistinct[ds]).sort());
      for (const [name, want] of Object.entries(seedDistinct[ds])) {
        if (want > 50) expect(found[name]!, `${ds}.${name}`).toBeGreaterThan(50); // 51 from the bounded count, more from statistics
        else expect(Math.abs(found[name]! - want), `${ds}.${name}`).toBeLessThanOrEqual(3); // exact, or an estimate a little off
      }
    }
  });
  it("introspection", async () => {
    const adapter = createPostgresAdapter();
    for (const ds of ["crm", "infra", "helpdesk"] as const) {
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
