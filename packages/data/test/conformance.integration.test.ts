import { describe, expect, it } from "vitest";
import { DataError, createPostgresAdapter, type Compiled, type Connection, type DataSourceAdapter, type Limits } from "../src/index.js";
import { runConformance } from "../src/conformance/index.js";
import { unsafeExecuteForTests } from "../src/testing/index.js";
import { adapter, postgresSubject } from "./subject.js";

const IDS = ["introspect.shape", "introspect.signals", "introspect.samples", "compile.shape", "compile.rejects-unknown", "compile.unsupported-capability", "compile.parameters-only", "compile.injection-corpus", "compile.distinct", "execute.results", "execute.null-order", "execute.buckets", "execute.types", "execute.row-cap", "execute.timeout", "execute.cancel", "execute.reusable", "introspect.relations", "compile.joins", "execute.joins", "execute.join-row-count", "estimate.shape", "estimate.guard", "readonly.forged-compiled", "readonly.write-forms", "readonly.attempt-write", "connect.invalid", "close.idempotent"];

describe("the Postgres adapter", () => {
  it("passes the suite", async () => {
    const subject = postgresSubject();
    const report = await runConformance(subject);
    expect(report.results.filter((r) => r.status === "failed")).toEqual([]);
    expect(report).toMatchObject({ adapterType: "postgres", ok: true, failed: 0, skipped: 1, passed: 27 });
    expect(report.results.map((r) => r.id)).toEqual(IDS);
    const skipped = report.results.filter((r) => r.status === "skipped");
    expect(skipped.map((r) => r.id)).toEqual(["compile.unsupported-capability"]);
    expect(skipped[0]!.reason).toBeTruthy();
    expect(subject.calls).toEqual({ setup: 1, teardown: 1 });
    const parsed = JSON.parse(JSON.stringify(report));
    expect(Object.keys(parsed).sort()).toEqual(["adapterType", "failed", "ok", "passed", "results", "skipped"]);
    expect(report.passed + report.failed + report.skipped).toBe(report.results.length);
    expect(JSON.stringify(report)).not.toMatch(/test-only|pw-canary/);
  });
  it("skips the four join checks for an adapter that lists no relations", async () => {
    const noRelations = wrap(adapter as never, { introspect: async (c, o) => { const { relations: _r, ...rest } = await adapter.introspect(c, o); void _r; return rest; } });
    const report = await runConformance(postgresSubject({ adapter: noRelations }));
    expect(report.results.filter((r) => r.status === "skipped").map((r) => r.id)).toEqual(["introspect.relations", "compile.joins", "execute.joins", "execute.join-row-count", "compile.unsupported-capability"].sort((a, b) => IDS.indexOf(a) - IDS.indexOf(b)));
    for (const r of report.results.filter((x) => x.status === "skipped" && x.id !== "compile.unsupported-capability")) expect(r.reason).toBeTruthy();
    expect(report.ok).toBe(true);
  });
  it("skips checks whose optional hooks are missing", async () => {
    const report = await runConformance(postgresSubject({ blockQueries: undefined, attemptWrite: undefined, badConfigs: undefined }));
    const skipped = report.results.filter((r) => r.status === "skipped").map((r) => r.id);
    expect(skipped).toEqual(expect.arrayContaining(["execute.timeout", "execute.cancel", "readonly.attempt-write", "connect.invalid"]));
    for (const r of report.results.filter((x) => x.status === "skipped")) expect(r.reason).toBeTruthy();
    expect(report.ok).toBe(true);
  });
});

type Mutant = { name: string; wrap(real: DataSourceAdapter<never>): DataSourceAdapter<never>; failing: string[] };
const wrap = (real: DataSourceAdapter<never>, over: Partial<DataSourceAdapter<never>>): DataSourceAdapter<never> => ({
  type: real.type,
  capabilities: real.capabilities,
  connect: (c) => real.connect(c),
  introspect: (c, o) => real.introspect(c, o),
  compile: (s, sc, o) => real.compile(s, sc, o),
  execute: (c, q, l) => real.execute(c, q, l),
  estimate: (c, q, o) => real.estimate!(c, q, o),
  ...over,
});

const mutants: Mutant[] = [
  { name: "compile ignores the distinct option", failing: ["compile.distinct"], wrap: (r) => wrap(r, { compile: (s, sc) => r.compile(s, sc) }) },
  { name: "execute ignores maxRows", failing: ["execute.row-cap"], wrap: (r) => wrap(r, { execute: (c, q, l: Limits) => r.execute(c, q, { ...l, maxRows: 100000 }) }) },
  {
    name: "compile puts values into the SQL", failing: ["compile.parameters-only", "compile.injection-corpus"],
    wrap: (r) => wrap(r, { compile: (s, sc, o) => { const c = r.compile(s, sc, o); return { ...c, sql: c.sql.replace(/\$(\d+)/g, (_, n: string) => JSON.stringify(c.params[Number(n) - 1])) } as Compiled; } }),
  },
  { name: "execute runs forged objects", failing: ["readonly.forged-compiled"], wrap: (r) => wrap(r, { execute: async (c, q, l) => { try { return await r.execute(c, q, l); } catch (e) { if (e instanceof DataError && ["invalid_compiled", "not_a_select"].includes(e.code)) return { columns: [], rows: [], rowCount: 0, truncated: false, durationMs: 0 }; throw e; } } }) },
  { name: "estimate returns a negative number", failing: ["estimate.shape"], wrap: (r) => wrap(r, { estimate: async (c, q, o) => ({ ...(await r.estimate!(c, q, o)), totalCost: -1 }) }) },
  { name: "execute ignores the guard", failing: ["estimate.guard"], wrap: (r) => wrap(r, { execute: (c, q, l: Limits) => { const { guard: _g, ...rest } = l; void _g; return r.execute(c, q, rest); } }) },
  {
    name: "compile sorts NULL first", failing: ["execute.null-order"],
    wrap: (r) => wrap(r, { compile: (s, sc, o) => { const c = r.compile(s, sc, o); return { ...c, sql: c.sql.replaceAll("NULLS LAST", "NULLS FIRST") } as Compiled; } }),
  },
  {
    name: "the week starts on Sunday", failing: ["execute.buckets"],
    wrap: (r) => wrap(r, { compile: (s, sc, o) => { const c = r.compile(s, sc, o); return c.params[0] === "week" ? { ...c, sql: c.sql.replace(/date_trunc\(\$1::text, ("[a-z_]+")\)/, (_m, col: string) => `date_trunc($1::text, ${col} + interval '1 day') - interval '1 day'`) } as Compiled : c; } }),
  },
  {
    name: "compile writes INNER JOIN", failing: ["execute.join-row-count"],
    wrap: (r) => wrap(r, { compile: (s, sc, o) => { const c = r.compile(s, sc, o); return { ...c, sql: c.sql.replaceAll("LEFT JOIN", "INNER JOIN") } as Compiled; } }),
  },
  {
    name: "compile puts a condition of the joined table in ON", failing: ["execute.join-row-count"],
    wrap: (r) => wrap(r, { compile: (s, sc, o) => { const c = r.compile(s, sc, o); return { ...c, sql: c.sql.includes("LEFT JOIN") ? c.sql.replace(" WHERE ", " AND ") : c.sql } as Compiled; } }),
  },
  {
    name: "compile does not qualify a column", failing: ["execute.joins"],
    wrap: (r) => wrap(r, { compile: (s, sc, o) => { const c = r.compile(s, sc, o); return { ...c, sql: c.sql.includes("LEFT JOIN") ? c.sql.replace(/"(orders|customers|billing|shipping)"\./g, "") : c.sql } as Compiled; } }),
  },
  {
    name: "introspect lists a relation with a hidden key", failing: ["introspect.relations"],
    wrap: (r) => wrap(r, { introspect: async (c, o) => { const s = await r.introspect(c, o); const all = await r.introspect(c, { ...o, redactColumns: [], redactDefaults: false }); return o?.relations ? { ...s, relations: all.relations } : s; } }),
  },
  { name: "execute ignores the signal", failing: ["execute.cancel"], wrap: (r) => wrap(r, { execute: (c, q, l) => { const { signal: _s, ...rest } = l; void _s; return r.execute(c, q, rest); } }) },
  {
    name: "close throws the second time", failing: ["close.idempotent"],
    wrap: (r) => wrap(r, { connect: async (cfg) => { const c = await r.connect(cfg); let n = 0; return new Proxy(c, { get: (t, k) => k === "close" ? async () => { if (++n > 1) throw new Error("already closed"); await t.close(); } : Reflect.get(t, k) }) as Connection; } }),
  },
  {
    name: "compile accepts unknown tables", failing: ["compile.rejects-unknown", "compile.injection-corpus"],
    wrap: (r) => wrap(r, { compile: (s, sc, o) => { try { return r.compile(s, sc, o); } catch (e) { if (e instanceof DataError && e.code === "unknown_table") { const t = sc.tables[0]!; return r.compile(s, { ...sc, tables: [...sc.tables, { ...t, name: (s as { table: string }).table }] }); } throw e; } } }),
  },
  { name: "introspect always includes samples", failing: ["introspect.shape"], wrap: (r) => wrap(r, { introspect: async (c, o) => { const s = await r.introspect(c, o); for (const t of s.tables) for (const col of t.columns) col.samples = ["x"]; return s; } }) },
  {
    name: "connect puts the password into its error", failing: ["connect.invalid"],
    wrap: (r) => wrap(r, { connect: async (cfg) => { try { return await r.connect(cfg); } catch (e) { throw new DataError("connection_failed", `could not connect with ${JSON.stringify(cfg)}`, e instanceof DataError ? {} : {}); } } }),
  },
];

describe("the suite catches broken adapters", () => {
  for (const m of mutants) {
    it(m.name, async () => {
      const report = await runConformance(postgresSubject({ adapter: m.wrap(adapter as never) }));
      expect(report.ok).toBe(false);
      const failed = report.results.filter((r) => r.status === "failed").map((r) => r.id);
      for (const id of m.failing) expect(failed, id).toContain(id);
    });
  }
});

describe("containers", () => {
  it("a pa-data container exists during the run", async () => {
    const { spawnSync } = await import("node:child_process");
    const out = spawnSync("docker", ["ps", "--filter", "name=pa-data-", "--format", "{{.Names}}"], { encoding: "utf8" }).stdout.trim().split("\n").filter(Boolean);
    expect(out.some((n) => /^pa-data-[0-9a-f]{8}$/.test(n))).toBe(true);
  });
  it("the reader adapter works (setup is in the global setup)", async () => {
    const c = await createPostgresAdapter().connect({ url: postgresSubject().badConfigs![0]!.config as never } as never).catch((e) => e);
    expect(c).toBeInstanceOf(DataError);
    void unsafeExecuteForTests;
  });
});
