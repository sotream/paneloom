// The shared conformance suite against the MySQL adapter on each configured server, with 26 checks passed and none skipped, plus the defects
// of the suite injected into the wrapped adapter. Skipped when MYSQL_TEST_URL and MARIADB_TEST_URL are not set (mysql-env.ts). Not run by the author.
import { describe, expect, it } from "vitest";
import { createMysqlAdapter, type Compiled, type Connection, type DataSourceAdapter } from "../src/index.js";
import { runConformance, type ConformanceSubject } from "../src/conformance/index.js";
import { unsafeExecuteForTests } from "../src/testing/index.js";
import { OWNER, READER, adminConnection, seedFixture, servers, urlFor, type Server } from "./mysql-env.js";

const IDS = ["introspect.shape", "introspect.signals", "introspect.samples", "compile.shape", "compile.rejects-unknown", "compile.unsupported-capability", "compile.parameters-only", "compile.injection-corpus", "compile.distinct", "execute.results", "execute.null-order", "execute.buckets", "execute.types", "execute.row-cap", "execute.timeout", "execute.cancel", "execute.reusable", "introspect.relations", "compile.joins", "execute.joins", "execute.join-row-count", "estimate.shape", "estimate.guard", "readonly.forged-compiled", "readonly.write-forms", "readonly.attempt-write", "connect.invalid", "close.idempotent"];
const adapter = createMysqlAdapter();

function subject(server: Server, over: Partial<ConformanceSubject> = {}): ConformanceSubject {
  return {
    name: `mysql (${server.label})`,
    adapter: adapter as never,
    async setup() {
      await seedFixture(server);
      return { config: { url: READER(server), schema: "fx" }, teardown: async () => undefined };
    },
    // another session holds a lock on the fixture's table until released: a metadata lock the reader's SELECT waits for
    async blockQueries() {
      const a = await adminConnection(server);
      await a.query("LOCK TABLES `fx`.`events` WRITE");
      return { release: async () => { await a.query("UNLOCK TABLES").catch(() => undefined); await a.end().catch(() => undefined); } };
    },
    // an INSERT through the test hook with the read-only layers off, as an account that may write: the layers must refuse it
    async attemptWrite() {
      const owner = await adapter.connect({ url: OWNER(server), schema: "fx" });
      try {
        await unsafeExecuteForTests(owner, "INSERT INTO `fx`.`accounts` VALUES (3, 'c@example.com')", [], { readOnlyTransaction: false, commit: true });
      } finally {
        await owner.close();
      }
    },
    foreignKeysIndexed: true, // InnoDB indexes every foreign key
    badConfigs: [
      { config: { url: "mysql://u:pw-canary-3@127.0.0.1:1/db" }, secret: "pw-canary-3" },
      { config: { url: urlFor(server, "fx_reader", "pw-canary-4", "fx") }, secret: "pw-canary-4" },
    ],
    ...over,
  };
}

const wrap = (real: DataSourceAdapter<never>, over: Partial<DataSourceAdapter<never>>): DataSourceAdapter<never> => ({
  type: real.type,
  capabilities: real.capabilities,
  connect: (c) => real.connect(c),
  introspect: (c, o) => real.introspect(c, o),
  compile: (s, sc, o) => real.compile(s, sc, o),
  execute: (c, q, l) => real.execute(c, q, l),
  ...over,
});
const rewrite = (r: DataSourceAdapter<never>, f: (sql: string, c: Compiled) => string): Partial<DataSourceAdapter<never>> => ({ compile: (s, sc, o) => { const c = r.compile(s, sc, o); return { ...c, sql: f(c.sql, c) } as Compiled; } });

const mutants: { name: string; failing: string[]; over(r: DataSourceAdapter<never>): Partial<DataSourceAdapter<never>> }[] = [
  { name: "ascending order puts NULL first", failing: ["execute.null-order"], over: (r) => rewrite(r, (sql) => sql.replace(/ISNULL\(`[^`]+`\), /g, "")) },
  { name: "the week starts on Sunday", failing: ["execute.buckets"], over: (r) => rewrite(r, (sql) => sql.replaceAll("WEEKDAY(", "(DAYOFWEEK(").replace(/\(DAYOFWEEK\((`[^`]+`)\)/g, "(DAYOFWEEK($1) - 1")) },
  { name: "LIKE without LOWER (case-sensitive)", failing: ["compile.injection-corpus"], over: (r) => rewrite(r, (sql) => sql.replace(/LOWER\((`[^`]+`)\) LIKE LOWER\(\?\)/g, "$1 LIKE BINARY ?")) },
  {
    name: "introspect lists a relation with a hidden key", failing: ["introspect.relations"],
    over: (r) => ({ introspect: async (c, o) => { const s = await r.introspect(c, o); const all = await r.introspect(c, { ...o, redactColumns: [], redactDefaults: false }); return o?.relations ? { ...s, relations: all.relations } : s; } }),
  },
  { name: "compile writes INNER JOIN", failing: ["execute.join-row-count"], over: (r) => rewrite(r, (sql) => sql.replaceAll("LEFT JOIN", "INNER JOIN")) },
  { name: "compile puts a condition of the joined table in ON", failing: ["execute.join-row-count"], over: (r) => rewrite(r, (sql) => (sql.includes("LEFT JOIN") ? sql.replace(" WHERE ", " AND ") : sql)) },
  { name: "compile does not qualify a column", failing: ["execute.joins"], over: (r) => rewrite(r, (sql) => (sql.includes("LEFT JOIN") ? sql.replace(/`(orders|customers|billing|shipping)`\./g, "") : sql)) },
];

for (const server of servers) {
  describe(`the MySQL adapter on ${server.label}`, () => {
    it("passes the whole suite: no check skipped but the one allowed", async () => {
      const report = await runConformance(subject(server));
      expect(report.results.filter((r) => r.status === "failed")).toEqual([]);
      expect(report.results.map((r) => r.id)).toEqual(IDS);
      // the estimate checks run: MySQL gives a cost, MariaDB none, and both give rows; only compile.unsupported-capability skips (the adapter supports the whole vocabulary)
      expect(report.results.filter((r) => r.status === "skipped").map((r) => r.id)).toEqual(["compile.unsupported-capability"]);
      expect(report).toMatchObject({ adapterType: "mysql", ok: true, failed: 0, skipped: 1, passed: 27 });
      expect(JSON.stringify(report)).not.toMatch(/test-only|pw-canary/);
    });
    for (const m of mutants)
      it(`catches: ${m.name}`, async () => {
        const report = await runConformance(subject(server, { adapter: wrap(adapter as never, m.over(adapter as never)) }));
        expect(report.ok).toBe(false);
        const failed = report.results.filter((r) => r.status === "failed").map((r) => r.id);
        for (const id of m.failing) expect(failed, id).toContain(id);
      });
    it("the connection reports its flavor and a read-only session", async () => {
      const c = (await adapter.connect({ url: READER(server), schema: "fx" })) as Connection & { describeSession(): Promise<{ flavor: string; transactionReadOnly: boolean; timezone: string; sqlMode: string }> };
      try {
        const info = await c.describeSession();
        expect(info.flavor).toBe(server.label);
        expect(info.transactionReadOnly).toBe(true);
        expect(info.timezone).toBe("+00:00");
        expect(info.sqlMode).toContain("ONLY_FULL_GROUP_BY");
        expect(info.sqlMode).not.toMatch(/ANSI_QUOTES|NO_BACKSLASH_ESCAPES|PIPES_AS_CONCAT|IGNORE_SPACE/);
      } finally {
        await c.close();
      }
    });
  });
}

// vitest needs a suite in the file: with no server configured this one is reported as skipped
if (servers.length === 0) it.skip("the MySQL adapter: set MYSQL_TEST_URL and/or MARIADB_TEST_URL to run (see mysql-env.ts)", () => undefined);
