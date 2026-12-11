import { describe, expect, it } from "vitest";
import { DataError, assertSingleSelect, createMysqlAdapter, createPostgresAdapter, createAdapterRegistry, mysqlCapabilities, postgresCapabilities } from "../src/index.js";
import { injectionCorpus } from "../src/conformance/index.js";
import { dateValue } from "../src/mysql/dialect.js";
import { mapValue } from "../src/mysql/values.js";
import { poolOptions } from "../src/mysql/connection.js";
import { parseMysqlUrl } from "../src/mysql/tls.js";
import { displaySql } from "../src/display-sql.js";
import { FX_SCHEMA, Q_COUNT, Q_RAW } from "./fixtures.js";

const adapter = createMysqlAdapter();
const compile = (spec: unknown, options?: { distinct?: boolean; extraRow?: boolean }, schema = FX_SCHEMA) => adapter.compile(spec, schema, options);
const spec = (over: object) => ({ source: "x", table: "events", measures: [], dimensions: [], filters: [], orderBy: [], limit: 100, ...over });

describe("MySQL SQL", () => {
  it("count", () => {
    expect(compile(Q_COUNT)).toEqual({ sql: "SELECT count(*) AS `n` FROM `fx`.`events` LIMIT 1", params: [], columns: [{ alias: "n", kind: "measure", type: "number" }] });
  });
  it("a time bucket", () => {
    const c = compile(spec({ measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "happened_at", bucket: "month", alias: "month" }], orderBy: [{ by: "month", dir: "asc" }], limit: 120 }));
    expect(c.sql).toBe("SELECT CAST(DATE_SUB(DATE(`happened_at`), INTERVAL DAYOFMONTH(`happened_at`) - 1 DAY) AS DATETIME) AS `month`, count(*) AS `n` FROM `fx`.`events` GROUP BY 1 ORDER BY ISNULL(`month`), `month` ASC LIMIT 120");
    expect(c.params).toEqual([]);
    expect(c.columns).toEqual([{ alias: "month", kind: "dimension", type: "timestamp" }, { alias: "n", kind: "measure", type: "number" }]);
  });
  it("every bucket", () => {
    const sql = (bucket: string) => compile(spec({ measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "happened_at", bucket, alias: "t" }] })).sql.split(" AS `t`")[0]!.slice("SELECT ".length);
    expect(sql("hour")).toBe("DATE_ADD(CAST(DATE(`happened_at`) AS DATETIME), INTERVAL HOUR(`happened_at`) HOUR)");
    expect(sql("day")).toBe("CAST(DATE(`happened_at`) AS DATETIME)");
    expect(sql("week")).toBe("CAST(DATE_SUB(DATE(`happened_at`), INTERVAL WEEKDAY(`happened_at`) DAY) AS DATETIME)");
    expect(sql("quarter")).toBe("CAST(DATE_ADD(MAKEDATE(YEAR(`happened_at`), 1), INTERVAL (QUARTER(`happened_at`) - 1) * 3 MONTH) AS DATETIME)");
    expect(sql("year")).toBe("CAST(MAKEDATE(YEAR(`happened_at`), 1) AS DATETIME)");
  });
  it("group, filters and order", () => {
    const c = compile(spec({
      dimensions: [{ field: "kind", alias: "kind" }], measures: [{ agg: "sum", field: "amount", alias: "total" }],
      filters: [{ field: "happened_at", op: "gte", value: "2026-02-01" }, { field: "ok", op: "eq", value: true }], orderBy: [{ by: "total", dir: "desc" }], limit: 20,
    }));
    expect(c.sql).toBe("SELECT `kind` AS `kind`, sum(`amount`) AS `total` FROM `fx`.`events` WHERE `happened_at` >= ? AND `ok` = ? GROUP BY 1 ORDER BY `total` DESC LIMIT 20");
    expect(c.params).toEqual(["2026-02-01", true]);
  });
  it("plain rows, the null flag, and the limit as a literal", () => {
    expect(compile(Q_RAW).sql).toBe("SELECT `id` AS `id` FROM `fx`.`events` ORDER BY ISNULL(`id`), `id` ASC LIMIT 100");
    expect(compile(Q_RAW).params).toEqual([]);
  });
  it("the operators and the escaped LIKE parameters", () => {
    const c = compile({ ...Q_RAW, orderBy: [], filters: [
      { field: "kind", op: "in", value: ["signup", "refund"] }, { field: "kind", op: "not_in", value: ["refund"] }, { field: "amount", op: "between", value: [10, 100] },
      { field: "note", op: "is_null" }, { field: "note", op: "is_not_null" }, { field: "note", op: "contains", value: "50%_\\" }, { field: "note", op: "starts_with", value: "a_b" }, { field: "id", op: "neq", value: 3 },
    ] });
    expect(c.sql).toContain("WHERE `kind` IN (?, ?) AND `kind` NOT IN (?) AND `amount` BETWEEN ? AND ? AND `note` IS NULL AND `note` IS NOT NULL AND LOWER(`note`) LIKE LOWER(?) AND LOWER(`note`) LIKE LOWER(?) AND `id` <> ?");
    expect(c.params).toEqual(["signup", "refund", "refund", 10, 100, "%50\\%\\_\\\\%", "a\\_b%", 3]);
  });
  it("the distinct option groups, and a measure changes nothing", () => {
    const kinds = spec({ dimensions: [{ field: "kind", alias: "kind" }], orderBy: [{ by: "kind", dir: "asc" }], limit: 10 });
    expect(compile(kinds, { distinct: true }).sql).toBe("SELECT `kind` AS `kind` FROM `fx`.`events` GROUP BY 1 ORDER BY ISNULL(`kind`), `kind` ASC LIMIT 10");
    expect(compile({ ...kinds, limit: 2 }, { distinct: true, extraRow: true }).sql).toMatch(/LIMIT 3$/);
    const grouped = { ...kinds, measures: [{ agg: "count", alias: "n" }] };
    expect(compile(grouped, { distinct: true }).sql).toBe(compile(grouped).sql);
  });
  it("a whole day on a timestamp column", () => {
    const c = compile(spec({ dimensions: [{ field: "id", alias: "id" }], filters: [{ field: "happened_at", op: "between", value: ["2026-02-01", "2026-02-28"] }] }));
    expect(c.sql).toContain("`happened_at` >= ? AND `happened_at` < ?");
    expect(c.params).toEqual(["2026-02-01", "2026-03-01"]);
  });
  it("timestamps are written for the server", () => {
    expect(["2026-02-01T10:30:00Z", "2026-02-01T10:30:00+02:00", "2026-02-01T10:30:00.250Z", "2026-02-01T10:30", "2026-02-01", "2026-02-01T23:30:00-02:00"].map(dateValue))
      .toEqual(["2026-02-01 10:30:00", "2026-02-01 08:30:00", "2026-02-01 10:30:00.250", "2026-02-01 10:30:00", "2026-02-01", "2026-02-02 01:30:00"]);
  });
  it("values never appear in the SQL", () => {
    const c = compile(spec({ dimensions: [{ field: "id", alias: "id" }], filters: [{ field: "kind", op: "eq", value: "sentinel-value-7c1" }] }));
    expect(c.sql).not.toContain("sentinel");
    expect(c.params).toEqual(["sentinel-value-7c1"]);
  });
  it("identifiers are quoted from the schema, backticks doubled, and the checker accepts the result", () => {
    const weird = { namespace: "na`me", truncated: false, tables: [{ name: "we`ird; DROP TABLE x; name", kind: "table" as const, columns: [{ name: "col`; DROP TABLE x; --", type: "text" as const, nativeType: "text", nullable: true }] }] };
    const c = adapter.compile(spec({ table: "we`ird; DROP TABLE x; name", dimensions: [{ field: "col`; DROP TABLE x; --", alias: "ab" }] }), weird);
    expect(c.sql).toContain("`na``me`.`we``ird; DROP TABLE x; name`");
    expect(c.sql).toContain("`col``; DROP TABLE x; --`");
    expect(() => assertSingleSelect(c.sql, "mysql")).not.toThrow();
  });
  it("aliases that look like keywords or like a column", () => {
    const c = compile(spec({ measures: [{ agg: "count", alias: "select" }, { agg: "sum", field: "id", alias: "amount" }], dimensions: [{ field: "kind", alias: "from" }], orderBy: [{ by: "amount", dir: "asc" }] }));
    expect(c.sql).toContain("AS `select`");
    expect(c.sql).toContain("AS `from`");
    expect(c.sql).toContain("ORDER BY ISNULL(`amount`), `amount` ASC");
    expect(() => assertSingleSelect(c.sql, "mysql")).not.toThrow();
  });
  it("everything the compiler writes is accepted by the checker, and nothing else is in it", () => {
    for (const e of injectionCorpus) {
      if (!("rows" in e.expect)) continue;
      const c = adapter.compile(e.spec, FX_SCHEMA);
      expect(() => assertSingleSelect(c.sql, "mysql")).not.toThrow();
      expect(c.sql.replace(/`(?:[^`]|``)*`/g, "")).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE|GRANT|LOAD|INTO|CALL|OUTFILE|DUMPFILE|LOCK|FOR)\b/i);
    }
  });
  it("the write forms of the corpus are rejected as in Postgres, with the same code and path", () => {
    const pg = createPostgresAdapter();
    for (const e of injectionCorpus) {
      if (!("code" in e.expect)) continue;
      const code = (a: { compile: (s: unknown, sc: typeof FX_SCHEMA) => unknown }) => {
        try { a.compile(e.spec, FX_SCHEMA); } catch (err) { return err instanceof DataError ? [err.code, err.path] : String(err); }
        return "no error";
      };
      expect(code(adapter), e.id).toEqual(code(pg));
    }
  });
});

describe("registry, capabilities and the prompt", () => {
  it("the registry has both adapters", () => {
    expect(createAdapterRegistry().types()).toEqual(["postgres", "mysql"]);
  });
  it("the lists equal those of Postgres and the capabilities are frozen", () => {
    expect({ ...mysqlCapabilities, features: undefined }).toEqual({ ...postgresCapabilities, features: undefined });
    expect(mysqlCapabilities.features).toEqual({ ilike: true, percentile: false, windowFunctions: true });
    expect(Object.isFrozen(mysqlCapabilities)).toBe(true);
    expect(Object.isFrozen(mysqlCapabilities.aggregations)).toBe(true);
  });
});

describe("the driver's options", () => {
  it("are explicit: no uri, no infile factory, no socket, LOCAL_FILES removed", () => {
    const o = poolOptions("mysql://u:pw-canary@h:3307/shop?sslmode=no-verify", undefined, 4) as Record<string, unknown>;
    expect(o).toMatchObject({ host: "h", port: 3307, user: "u", database: "shop", ssl: { rejectUnauthorized: false }, multipleStatements: false, namedPlaceholders: false, charset: "utf8mb4", connectTimeout: 10000, dateStrings: true, supportBigNumbers: true, bigNumberStrings: true, timezone: "Z", connectionLimit: 4 });
    expect(o["flags"]).toContain("-LOCAL_FILES");
    for (const k of ["uri", "infileStreamFactory", "socketPath", "localInfile", "stream"]) expect(o, k).not.toHaveProperty(k);
  });
  it("allowPublicKeyRetrieval only with sslmode disable (or none) on a loopback host", () => {
    for (const h of ["localhost", "127.0.0.1", "[::1]"]) {
      expect(poolOptions(`mysql://u:p@${h}/db?sslmode=disable`, undefined, 1)).toMatchObject({ allowPublicKeyRetrieval: true });
      expect(poolOptions(`mysql://u:p@${h}/db`, undefined, 1)).toMatchObject({ allowPublicKeyRetrieval: true });
      for (const m of ["no-verify", "verify-full"]) expect(poolOptions(`mysql://u:p@${h}/db?sslmode=${m}`, undefined, 1)).not.toHaveProperty("allowPublicKeyRetrieval");
    }
    for (const h of ["db.example.com", "10.0.0.5", "127.0.0.2", "localhost.example.com"]) {
      expect(poolOptions(`mysql://u:p@${h}/db?sslmode=disable`, undefined, 1)).not.toHaveProperty("allowPublicKeyRetrieval");
      expect(poolOptions(`mysql://u:p@${h}/db`, undefined, 1)).not.toHaveProperty("allowPublicKeyRetrieval");
    }
  });
  it("no ssl without a sslmode, verification with verify-full and a CA only with verify-full", () => {
    expect(poolOptions("mysql://u:p@h/db", undefined, 1)).not.toHaveProperty("ssl");
    expect(poolOptions("mysql://u:p@h/db?sslmode=disable", undefined, 1)).not.toHaveProperty("ssl");
    expect((poolOptions("mysql://u:p@h/db?sslmode=verify-full", undefined, 1) as { ssl: unknown }).ssl).toEqual({ rejectUnauthorized: true });
  });
  it("the URL parts: percent escapes, defaults and refusals", () => {
    const escaped = new URL("mysql://h/db"); // built at runtime from parts: the user and the password carry characters that need a percent escape
    escaped.username = "us@er";
    escaped.password = "p:w/d";
    expect(parseMysqlUrl(escaped.toString())).toMatchObject({ user: "us@er", password: "p:w/d", host: "h", port: 3306, database: "db", sslmode: undefined });
    expect(parseMysqlUrl("mysql://u:p@[::1]:3307/db").host).toBe("::1");
  });
});

describe("values are mapped by the logical type", () => {
  it("numbers", () => {
    expect([mapValue("12", "number"), mapValue(12, "number"), mapValue("10.50", "number"), mapValue("abc", "number"), mapValue("Infinity", "number"), mapValue(5n, "number"), mapValue(null, "number")]).toEqual([12, 12, 10.5, null, null, 5, null]);
  });
  it("booleans", () => {
    expect([mapValue(1, "boolean"), mapValue(0, "boolean"), mapValue(5, "boolean"), mapValue(Buffer.from([1]), "boolean"), mapValue(Buffer.from([0]), "boolean"), mapValue("0", "boolean"), mapValue(null, "boolean")]).toEqual([true, false, true, true, false, false, null]);
  });
  it("dates and timestamps are ISO in UTC; the zero date is null", () => {
    expect([mapValue("2026-01-05", "date"), mapValue("0000-00-00", "date"), mapValue("2026-00-10", "date")]).toEqual(["2026-01-05", null, null]);
    expect([mapValue("2026-01-05 10:00:00", "timestamp"), mapValue("2026-01-05 10:00:00.5", "timestamp"), mapValue("2026-01-05 10:00:00.123456", "timestamp"), mapValue("2026-01-05", "timestamp"), mapValue("0000-00-00 00:00:00", "timestamp")])
      .toEqual(["2026-01-05T10:00:00.000Z", "2026-01-05T10:00:00.500Z", "2026-01-05T10:00:00.123Z", "2026-01-05T00:00:00.000Z", null]);
    expect(mapValue(new Date("2026-01-05T10:00:00Z"), "timestamp")).toBe("2026-01-05T10:00:00.000Z");
  });
  it("text, binary, JSON text and anything else", () => {
    expect([mapValue("a", "text"), mapValue(Buffer.from("AB"), "other"), mapValue(Buffer.alloc(100, 1), "other"), mapValue('{"a":1}', "other"), mapValue({ a: 1 }, "other"), mapValue("12:00:00", "other")])
      .toEqual(["a", "0x4142", `0x${"01".repeat(64)}`, '{"a":1}', '{"a":1}', "12:00:00"]);
  });
});

describe("reading SQL", () => {
  it("lays a MySQL statement out one clause per line", () => {
    const sql = "SELECT `kind` AS `kind`, sum(`amount`) AS `total` FROM `fx`.`events` WHERE `happened_at` >= ? AND `ok` = ? GROUP BY 1 ORDER BY `total` DESC LIMIT 20";
    expect(displaySql(sql).split("\n")).toEqual(["SELECT", "  `kind` AS `kind`,", "  sum(`amount`) AS `total`", "FROM `fx`.`events`", "WHERE `happened_at` >= ?", "  AND `ok` = ?", "GROUP BY 1", "ORDER BY `total` DESC", "LIMIT 20"]);
  });
});
