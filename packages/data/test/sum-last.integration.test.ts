// sum_last (snapshot-measures): the sum per day, then the last day of each group, on Postgres and (when MYSQL_TEST_URL / MARIADB_TEST_URL are set) MySQL and MariaDB.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMysqlAdapter, createPostgresAdapter, defaultLimits, type Connection, type DataSourceAdapter, type Schema } from "../src/index.js";
import { READER_URL } from "./env.js";
import { adminQuery } from "./pg.js";
import { adminConnection, READER, seedFixture, servers } from "./mysql-env.js";

type Row = [string | null, string, number];
const ROWS: Row[] = [
  ["2026-09-30", "EU", 9], ["2026-09-30", "US", 19], ["2026-09-30", "APAC", 4],
  ["2026-10-30", "EU", 10], ["2026-10-30", "US", 20], ["2026-10-30", "APAC", 5],
  ["2026-10-31", "EU", 11], ["2026-10-31", "US", 21], ["2026-10-31", "APAC", 6],
  ["2026-11-15", "EU", 12], ["2026-11-15", "US", 22], ["2026-11-15", "APAC", 7],
  ["2026-11-16", "EU", 13], ["2026-11-16", "US", 23], ["2026-11-16", "APAC", 8],
  [null, "EU", 1000], // no day: belongs to no day and is left out
];
const GAP = ROWS.filter((r) => !(r[0] === "2026-10-31" && r[1] === "EU")); // EU has no row on its month's last calendar day

const Q = (o: object = {}) => ({ source: "x", table: "metrics", measures: [{ agg: "sum_last", field: "mrr", dateField: "date", alias: "mrr" }], dimensions: [], filters: [], orderBy: [], limit: 100, ...o });
const MONTH = { field: "date", bucket: "month", alias: "month" };
const monthly = (extra: object = {}) => Q({ dimensions: [MONTH], orderBy: [{ by: "month", dir: "asc" }], ...extra });

function suite(label: string, adapter: DataSourceAdapter<never>, connect: () => Promise<Connection>, seed: (table: string, rows: Row[]) => Promise<void>, drop: () => Promise<void>) {
  describe(`sum_last on ${label}`, () => {
    let conn: Connection;
    let schema: Schema;
    beforeAll(async () => {
      await seed("metrics", ROWS);
      await seed("metrics_gap", GAP);
      conn = await connect();
      schema = await adapter.introspect(conn);
    });
    afterAll(async () => {
      await conn?.close();
      await drop();
    });
    const run = async (spec: object) => (await adapter.execute(conn, adapter.compile(spec, schema), { ...defaultLimits })).rows.map((r) => ({ ...r }));
    const nums = (rows: Record<string, unknown>[], key = "mrr") => rows.map((r) => Number(r[key]));

    it("daily MRR over three regions by month", async () => {
      expect(nums(await run(monthly()))).toEqual([32, 38, 44]);
    });
    it("the compiled text is one SELECT, every value a parameter", () => {
      const c = adapter.compile(monthly(), schema);
      expect(c.sql.match(/SELECT/g)).toHaveLength(3);
      expect(c.sql).not.toContain("2026");
      expect(c.columns).toEqual([{ alias: "month", kind: "dimension", type: "timestamp" }, { alias: "mrr", kind: "measure", type: "number" }]);
    });
    it("a flow beside it is a different widget", async () => {
      // every row of the month: October is 35 + 38; the row with no date is a group of its own, last
      expect(nums(await run(monthly({ measures: [{ agg: "sum", field: "mrr", alias: "mrr" }] })))).toEqual([32, 73, 85, 1000]);
    });
    it("grouped by region, each region's own last day", async () => {
      const rows = await run(monthly({ table: "metrics_gap", dimensions: [MONTH, { field: "region", alias: "region" }], orderBy: [{ by: "month", dir: "asc" }, { by: "region", dir: "asc" }] }));
      const oct = rows.filter((r) => new Date(r["month"] as unknown as Date).getUTCMonth() === 9);
      expect(oct.map((r) => [r["region"], Number(r["mrr"])])).toEqual([["APAC", 6], ["EU", 10], ["US", 21]]);
    });
    it("no dimensions: the last day of the filtered range", async () => {
      const f = [{ field: "date", op: "between", value: ["2026-10-01", "2026-10-31"] }];
      expect(nums(await run(Q({ filters: f })))).toEqual([38]);
      expect(nums(await run(Q()))).toEqual([44]);
    });
    it("order and limit apply to the result", async () => {
      expect(nums(await run(monthly({ orderBy: [{ by: "mrr", dir: "desc" }], limit: 2 })))).toEqual([44, 38]);
    });
  });
}

const pgAdapter = createPostgresAdapter();
suite(
  "postgres",
  pgAdapter as never,
  () => pgAdapter.connect({ url: READER_URL(), schema: "fx" }),
  async (table, rows) => {
    await adminQuery(`DROP TABLE IF EXISTS fx.${table}`);
    await adminQuery(`CREATE TABLE fx.${table} (date date, region text NOT NULL, mrr numeric(12,2) NOT NULL)`);
    for (const r of rows) await adminQuery(`INSERT INTO fx.${table} VALUES ($1, $2, $3)`, r);
    await adminQuery("GRANT SELECT ON ALL TABLES IN SCHEMA fx TO fx_reader");
  },
  async () => {
    await adminQuery("DROP TABLE IF EXISTS fx.metrics, fx.metrics_gap");
  },
);

const myAdapter = createMysqlAdapter();
for (const server of servers)
  suite(
    server.label,
    myAdapter as never,
    () => myAdapter.connect({ url: READER(server), schema: "fx" }),
    async (table, rows) => {
      if (table === "metrics") await seedFixture(server);
      const a = await adminConnection(server);
      try {
        await a.query(`CREATE TABLE \`fx\`.\`${table}\` (\`date\` date, \`region\` varchar(16) NOT NULL, \`mrr\` decimal(12,2) NOT NULL)`);
        for (const r of rows) await a.execute(`INSERT INTO \`fx\`.\`${table}\` VALUES (?, ?, ?)`, r);
      } finally {
        await a.end();
      }
    },
    async () => {
      const a = await adminConnection(server);
      try {
        await a.query("DROP TABLE IF EXISTS `fx`.`metrics`, `fx`.`metrics_gap`");
      } finally {
        await a.end();
      }
    },
  );

describe("sum_last without window functions", () => {
  it("is unsupported_capability", () => {
    const off = createPostgresAdapter({ capabilities: { ...pgAdapter.capabilities, features: { ...pgAdapter.capabilities.features, windowFunctions: false } } });
    const schema: Schema = { namespace: "fx", truncated: false, tables: [{ name: "metrics", kind: "table", columns: [
      { name: "date", type: "date", nativeType: "date", nullable: true }, { name: "mrr", type: "number", nativeType: "numeric", nullable: false },
    ] }] };
    expect(() => off.compile(Q(), schema)).toThrowError(expect.objectContaining({ code: "unsupported_capability", path: "/measures/0/agg" }));
  });
});
