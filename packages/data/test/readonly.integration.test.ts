import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPostgresAdapter, defaultLimits, type PostgresConnection, type Schema } from "../src/index.js";
import { unsafeExecuteForTests } from "../src/testing/index.js";
import { DATA_DB, OWNER_URL, READER_URL, WRITER_URL, SANDBOX_DB, port, adminPassword } from "./env.js";
import { FX_SCHEMA, Q_COUNT } from "./fixtures.js";
import { adminQuery, sessions } from "./pg.js";
import { specCorpus } from "./spec-corpus.js";
import pg from "pg";

const adapter = createPostgresAdapter();
const open = (u: string) => adapter.connect({ url: u, schema: "fx" }) as Promise<PostgresConnection>;
let reader: PostgresConnection;
let owner: PostgresConnection;
let schema: Schema;
const accounts = async () => Number((await adminQuery("SELECT count(*)::int AS n FROM fx.accounts"))[0]!["n"]);
const intact = async () => {
  expect(await accounts()).toBe(2);
  expect(Number((await adminQuery("SELECT count(*)::int AS n FROM fx.events"))[0]!["n"])).toBe(12);
};
const writes = ["INSERT INTO fx.accounts VALUES (3, 'c@example.com')", "UPDATE fx.accounts SET email = 'z'", "DELETE FROM fx.accounts", "TRUNCATE fx.accounts", "CREATE TABLE fx.t (a int)", "DROP TABLE fx.accounts", "ALTER TABLE fx.accounts ADD COLUMN c int", "SELECT nextval('fx.some_seq')"];

beforeAll(async () => {
  reader = await open(READER_URL());
  owner = await open(OWNER_URL());
  schema = await adapter.introspect(reader);
});
afterAll(async () => {
  await reader.close();
  await owner.close();
});

describe("layer 1: the query language", () => {
  it("write forms are rejected", () => {
    for (const agg of ["delete", "insert", "update", "drop", "truncate", "create", "alter", "grant", "copy", "call", "do"])
      expect(() => adapter.compile({ ...Q_COUNT, measures: [{ agg, alias: "n" }] }, FX_SCHEMA), agg).toThrowError(expect.objectContaining({ code: "invalid_query" }));
    for (const op of ["delete", "update"])
      expect(() => adapter.compile({ ...Q_COUNT, filters: [{ field: "kind", op, value: "a" }] }, FX_SCHEMA)).toThrowError(expect.objectContaining({ code: "invalid_query" }));
  });
  it("nothing else is produced", () => {
    const c = adapter.compile(Q_COUNT, FX_SCHEMA);
    const outside = c.sql.replace(/"(?:[^"]|"")*"/g, '""');
    expect(outside).toMatch(/^SELECT/);
    expect(outside).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE|GRANT|COPY|INTO|CALL)\b/i);
  });
});

describe("layer 2: only compiled queries run", () => {
  it("forgeries are refused before the database", async () => {
    const compiled = adapter.compile(Q_COUNT, schema);
    const forgeries: unknown[] = [
      { ...compiled }, { ...compiled, sql: "DELETE FROM fx.accounts" }, JSON.parse(JSON.stringify(compiled)), Object.create(compiled), new Proxy(compiled, {}),
      { sql: "DELETE FROM fx.accounts", params: [], columns: [] },
    ];
    // Statements the source's sessions started after `since`. pg_stat_activity is live; the transaction counters of pg_stat_database are
    // not: a session reports them up to 10 s late, so the introspection of beforeAll could be counted here.
    const now = async () => String((await adminQuery("SELECT clock_timestamp()::text AS t"))[0]!["t"]);
    const started = async (since: string) => Number((await adminQuery("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = $1 AND usename = 'fx_reader' AND query_start > $2::timestamptz", [DATA_DB, since]))[0]!["n"]);
    const before = await now();
    for (const f of forgeries) await expect(adapter.execute(reader, f as never, defaultLimits)).rejects.toMatchObject({ code: "invalid_compiled" });
    expect(await started(before)).toBe(0);
    await adapter.execute(reader, compiled, defaultLimits);
    expect(await started(before), "a real query is seen").toBeGreaterThan(0);
    await intact();
  });
});

describe("layer 4: session and transaction", () => {
  it("writes inside the transaction", async () => {
    for (const sql of writes) {
      await expect(unsafeExecuteForTests(owner, sql), sql).rejects.toMatchObject({ code: "read_only_violation", sqlState: "25006" });
    }
    await intact();
  });
  it("leaving read-only mode", async () => {
    await expect(unsafeExecuteForTests(owner, "SET TRANSACTION READ WRITE")).rejects.toMatchObject({ code: "read_only_violation" });
    await unsafeExecuteForTests(owner, "SET SESSION default_transaction_read_only = off").catch(() => undefined);
    expect((await owner.describeSession()).defaultTransactionReadOnly).toBe(true);
    await expect(unsafeExecuteForTests(owner, "INSERT INTO fx.accounts VALUES (3, 'c@example.com')")).rejects.toMatchObject({ code: "read_only_violation" });
    await intact();
  });
  it("ending the transaction", async () => {
    for (const sql of ["COMMIT", "ROLLBACK"]) await unsafeExecuteForTests(owner, sql).catch(() => undefined);
    expect((await owner.describeSession()).transactionReadOnly).toBe(true);
    expect((await sessions("paneloom-source")).filter((s) => s.state === "idle in transaction")).toEqual([]);
  });
  it("several statements", async () => {
    await expect(unsafeExecuteForTests(reader, "SELECT 1; DELETE FROM fx.accounts")).rejects.toMatchObject({ code: "execution_failed" });
    await intact();
  });
  it("the harness can write when the layers are off", async () => {
    await expect(unsafeExecuteForTests(owner, "INSERT INTO fx.scratch VALUES (1)", [], { readOnlyTransaction: false, commit: true })).resolves.toMatchObject({ rowCount: 1 });
    await expect(unsafeExecuteForTests(owner, "INSERT INTO fx.scratch VALUES (2)")).rejects.toMatchObject({ code: "read_only_violation" });
    expect(Number((await adminQuery("SELECT count(*)::int AS n FROM fx.scratch"))[0]!["n"])).toBe(1);
    await adminQuery("DELETE FROM fx.scratch");
  });
  it("returns rows and rowCount for a plain read", async () => {
    const r = await unsafeExecuteForTests(reader, "SELECT count(*)::int AS n FROM fx.events WHERE id > $1", [6]);
    expect(r.rowCount).toBe(1);
    expect(Number(r.rows[0]!["n"])).toBe(6);
  });
  it("a read-write transaction without commit is rolled back", async () => {
    await expect(unsafeExecuteForTests(owner, "INSERT INTO fx.scratch VALUES (1)", [], { readOnlyTransaction: false })).resolves.toMatchObject({ rowCount: 1 });
    expect(Number((await adminQuery("SELECT count(*)::int AS n FROM fx.scratch"))[0]!["n"])).toBe(0);
  });
  it("a writer account does not make the adapter write", async () => {
    const sandbox = await adapter.connect({ url: WRITER_URL(), schema: "public" }) as PostgresConnection;
    for (const c of [owner, sandbox]) {
      const s = await c.describeSession();
      expect(s).toMatchObject({ roleWritable: true, defaultTransactionReadOnly: true, transactionReadOnly: true });
    }
    await expect(unsafeExecuteForTests(sandbox, "CREATE TABLE public.nope (a int)")).rejects.toMatchObject({ code: "read_only_violation" });
    await sandbox.close();
    await expect(unsafeExecuteForTests(owner, "INSERT INTO fx.accounts VALUES (3, 'c@example.com')")).rejects.toMatchObject({ code: "read_only_violation" });
  });
});

describe("layer 5: the database role", () => {
  it("the read-only role refuses on its own", async () => {
    for (const sql of ["INSERT INTO fx.accounts VALUES (3, 'c@example.com')", "UPDATE fx.accounts SET email = 'z'", "DELETE FROM fx.accounts", "TRUNCATE fx.accounts", "CREATE TABLE fx.t (a int)"])
      await expect(unsafeExecuteForTests(reader, sql, [], { readOnlyTransaction: false, commit: true }), sql).rejects.toMatchObject({ code: "permission_denied", sqlState: "42501" });
    await intact();
  });
  it("the role is reported", async () => {
    expect((await reader.describeSession()).roleWritable).toBe(false);
    expect((await owner.describeSession()).roleWritable).toBe(true);
  });
  it("a superuser is reported and still read-only", async () => {
    const su = await open(`postgres://postgres:${adminPassword()}@127.0.0.1:${port()}/${DATA_DB}`);
    expect((await su.describeSession()).roleWritable).toBe(true);
    await expect(unsafeExecuteForTests(su, "INSERT INTO fx.accounts VALUES (3, 'c@example.com')")).rejects.toMatchObject({ code: "read_only_violation" });
    await su.close();
    await intact();
  });
});

describe("the surface", () => {
  it("entries", async () => {
    const main = await import("../src/index.js");
    const conf = await import("../src/conformance/index.js");
    expect(main).not.toHaveProperty("unsafeExecuteForTests");
    expect(conf).not.toHaveProperty("unsafeExecuteForTests");
    const conn = reader as unknown as Record<string, unknown>;
    for (const k of ["query", "withTransaction", "pool", "client"]) expect(conn).not.toHaveProperty(k);
  });
  it("the adapter config has no writer", async () => {
    await expect(adapter.connect({ url: READER_URL(), schema: "fx", writerUrl: "postgres://x" } as never)).rejects.toMatchObject({ code: "invalid_config" });
  });
  it("the loader's writer is not reachable through an adapter", async () => {
    const c = await adapter.connect({ url: WRITER_URL(), schema: "public" });
    expect(c.adapterType).toBe("postgres");
    expect(Object.keys(c)).toEqual(["adapterType"]);
    await c.close();
    void [SANDBOX_DB, pg];
  });
});

describe("the injection corpus of the spec, run against the database", () => {
  const valueEntries = [...specCorpus()].filter(([, [, want]]) => "rows" in want);
  it.each([
    ["reader", () => reader],
    ["owner", () => owner],
  ])("value entries return exactly their rows as the %s role and change nothing", async (_role, conn) => {
    for (const [id, [spec, want]] of valueEntries) {
      const r = await adapter.execute(conn(), adapter.compile(spec, schema), defaultLimits);
      expect({ id, rows: JSON.parse(JSON.stringify(r.rows)) }).toEqual({ id, rows: (want as { rows: unknown[] }).rows });
    }
    await intact();
  });
});
