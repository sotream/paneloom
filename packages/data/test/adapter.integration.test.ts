import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DataError, createPostgresAdapter, defaultLimits, type Connection, type PostgresConnection, type Schema } from "../src/index.js";
import { OWNER_URL, READER_URL, DATA_DB, PASSWORDS, adminUrl, port, url } from "./env.js";
import { FX_SCHEMA, Q_COUNT, Q_RAW, clone } from "./fixtures.js";
import { adminQuery, lockEvents, sessions, sleep, until } from "./pg.js";
import { readFileSync } from "node:fs";
import { createServer, type Socket } from "node:net";
import pg from "pg";

const adapter = createPostgresAdapter();
let conn: PostgresConnection;
let schema: Schema;
const open = (u = READER_URL()) => adapter.connect({ url: u, schema: "fx" }) as Promise<PostgresConnection>;
const run = (c: Connection, spec: unknown, limits: Parameters<typeof adapter.execute>[2] = defaultLimits, s: Schema = schema) =>
  adapter.execute(c, adapter.compile(spec, s), limits);
const rejects = async (p: Promise<unknown>): Promise<DataError> => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(DataError);
    return e as DataError;
  }
  throw new Error("expected a rejection");
};

beforeAll(async () => {
  conn = await open();
  schema = await adapter.introspect(conn);
});
afterAll(async () => {
  await conn.close();
});

describe("connect", () => {
  it("connects", async () => {
    const c = await open();
    expect(c.adapterType).toBe("postgres");
    await c.close();
  });
  it("invalid configuration", async () => {
    const bad: unknown[] = [{}, { url: "mysql://u:p@h/db" }, { url: "not a url" }, { url: READER_URL(), schema: "" }, { url: READER_URL(), schema: "a".repeat(64) }, { url: READER_URL(), extra: 1 }, { url: 5 }, null, { url: READER_URL(), schema: "fx", writerUrl: "x" }, { url: READER_URL(), maxConnections: 0 }, { url: READER_URL(), maxConnections: 101 }, { url: READER_URL(), maxConnections: 1.5 }, { url: READER_URL(), maxConnections: "4" }];
    for (const c of bad) expect((await rejects(adapter.connect(c as never))).code, JSON.stringify(c)).toBe("invalid_config");
  });
  it("unknown schema", async () => {
    expect((await rejects(adapter.connect({ url: READER_URL(), schema: "nope" }))).code).toBe("invalid_config");
  });
  it("nothing listens", async () => {
    const t0 = Date.now();
    const e = await rejects(adapter.connect({ url: "postgres://u:pw-canary-1@127.0.0.1:1/db" }));
    expect(e.code).toBe("connection_failed");
    expect(Date.now() - t0).toBeLessThan(15000);
    for (const text of [e.message, JSON.stringify(e)]) for (const s of ["pw-canary-1", "127.0.0.1", "postgres://"]) expect(text).not.toContain(s);
  });
  it("wrong password", async () => {
    const e = await rejects(adapter.connect({ url: `postgres://fx_reader:pw-canary-2@127.0.0.1:${port()}/${DATA_DB}`, schema: "fx" }));
    expect(e.code).toBe("connection_failed");
    expect(JSON.stringify(e) + e.message).not.toContain("pw-canary-2");
  });
  it("four concurrent queries", async () => {
    const results = await Promise.all([1, 2, 3, 4].map(() => run(conn, Q_COUNT)));
    for (const r of results) expect(r.rows).toEqual([{ n: 12 }]);
  });
});

describe("read-only session", () => {
  it("session settings", async () => {
    const s = await conn.describeSession();
    expect(s).toMatchObject({ defaultTransactionReadOnly: true, transactionReadOnly: true, timezone: "UTC", searchPath: "pg_catalog", applicationName: "paneloom-source", role: "fx_reader", roleWritable: false });
    expect(s.serverVersion.startsWith("19")).toBe(true);
  });
  it("owner is reported as writable", async () => {
    const c = await open(OWNER_URL());
    const s = await c.describeSession();
    expect(s).toMatchObject({ roleWritable: true, defaultTransactionReadOnly: true, transactionReadOnly: true });
    await c.close();
  });
  it("server sees the application name and close releases sessions", async () => {
    const c = await open();
    await run(c, Q_COUNT, defaultLimits, FX_SCHEMA);
    const names = await adminQuery<{ application_name: string }>("SELECT DISTINCT application_name FROM pg_stat_activity WHERE datname = $1", [DATA_DB]);
    expect(names.map((r) => r.application_name)).toContain("paneloom-source");
    await c.close();
    await conn.close();
    expect(await until(async () => (await sessions("paneloom-source")).length === 0)).toBe(true);
    conn = await open();
  });
});

describe("execute", () => {
  it("a simple query", async () => {
    const r = await run(conn, Q_COUNT);
    expect(r).toMatchObject({ columns: [{ alias: "n", kind: "measure", type: "number" }], rows: [{ n: 12 }], rowCount: 1, truncated: false });
    expect(r.durationMs).toBeGreaterThanOrEqual(0);
  });
  it("row cap", async () => {
    const r = await run(conn, Q_RAW, { timeoutMs: 5000, maxRows: 3 });
    expect(r).toMatchObject({ rows: [{ id: 1 }, { id: 2 }, { id: 3 }], rowCount: 3, truncated: true });
  });
  it("cap not reached", async () => {
    const a = await run(conn, Q_RAW, { timeoutMs: 5000, maxRows: 12 });
    expect([a.rows.length, a.truncated]).toEqual([12, false]);
    const b = await run(conn, { ...clone(Q_RAW), limit: 5 }, { timeoutMs: 5000, maxRows: 12 });
    expect([b.rows.length, b.truncated]).toEqual([5, false]);
  });
  it("invalid limits", async () => {
    const c = adapter.compile(Q_COUNT, schema);
    const bad: unknown[] = [{ timeoutMs: 5000, maxRows: 0 }, { timeoutMs: 5000, maxRows: 100001 }, { timeoutMs: 5000, maxRows: 1.5 }, { timeoutMs: 5000, maxRows: "10" }, { timeoutMs: 0, maxRows: 10 }, { timeoutMs: 600001, maxRows: 10 }, {}, undefined];
    for (const l of bad) expect((await rejects(adapter.execute(conn, c, l as never))).code, JSON.stringify(l)).toBe("invalid_limits");
  });
  it("statement timeout", async () => {
    const lock = await lockEvents();
    try {
      const t0 = Date.now();
      const e = await rejects(run(conn, Q_COUNT, { timeoutMs: 500, maxRows: 10 }));
      const dt = Date.now() - t0;
      expect(e).toMatchObject({ code: "timeout", sqlState: "57014" });
      expect(dt).toBeGreaterThanOrEqual(400);
      expect(dt).toBeLessThan(3000);
    } finally {
      await lock.release();
    }
  });
  it("cancel, already aborted, usable afterwards", async () => {
    const lock = await lockEvents();
    try {
      const ac = new AbortController();
      const p = rejects(run(conn, Q_COUNT, { timeoutMs: 60000, maxRows: 10, signal: ac.signal }));
      await sleep(300);
      const t0 = Date.now();
      ac.abort();
      expect((await p).code).toBe("cancelled");
      expect(Date.now() - t0).toBeLessThan(3000);
      await sleep(2000);
      const active = (await sessions("paneloom-source")).filter((s) => s.state === "active" && s.query.startsWith("DECLARE"));
      expect(active).toEqual([]);
      const done = AbortSignal.abort();
      expect((await rejects(run(conn, Q_COUNT, { ...defaultLimits, signal: done }))).code).toBe("cancelled");
    } finally {
      await lock.release();
    }
    expect((await run(conn, Q_COUNT)).rows).toEqual([{ n: 12 }]);
  });
  it("a cancel is isolated", async () => {
    const lock = await lockEvents();
    const ac = new AbortController();
    const first = rejects(run(conn, Q_COUNT, { timeoutMs: 60000, maxRows: 10, signal: ac.signal }));
    const second = run(conn, Q_COUNT, { timeoutMs: 30000, maxRows: 10 });
    await sleep(400);
    ac.abort();
    expect((await first).code).toBe("cancelled");
    await lock.release();
    expect((await second).rows).toEqual([{ n: 12 }]);
  });
  it("permission", async () => {
    await adminQuery("CREATE ROLE fx_noacc LOGIN PASSWORD 'test-only-noacc'");
    try {
      await adminQuery("GRANT USAGE ON SCHEMA fx TO fx_noacc; GRANT SELECT ON fx.events TO fx_noacc");
      const owner = await open(OWNER_URL());
      const full = await adapter.introspect(owner);
      await owner.close();
      expect(full.tables.map((t) => t.name)).toContain("accounts");
      const c = await adapter.connect({ url: url("fx_reader", DATA_DB).replace("fx_reader:" + PASSWORDS.fx_reader, "fx_noacc:test-only-noacc"), schema: "fx" });
      const e = await rejects(run(c, { ...clone(Q_COUNT), table: "accounts" }, defaultLimits, full));
      expect(e).toMatchObject({ code: "permission_denied", sqlState: "42501" });
      await c.close();
    } finally {
      await adminQuery("DROP OWNED BY fx_noacc; DROP ROLE fx_noacc");
    }
  });
  it("other database errors", async () => {
    const spec = { ...clone(Q_COUNT), filters: [{ field: "id", op: "eq", value: 1.5 }] };
    const e = await rejects(run(conn, spec));
    expect(e.code).toBe("execution_failed");
    expect(e.sqlState).toMatch(/^[0-9A-Z]{5}$/);
    expect(e.message).not.toContain("1.5");
    expect(e.message).not.toContain("events");
  });
  it("forged and foreign queries", async () => {
    const compiled = adapter.compile(Q_COUNT, schema);
    expect((await rejects(adapter.execute(conn, { sql: "SELECT 1", params: [], columns: [] }, defaultLimits))).code).toBe("invalid_compiled");
    expect((await rejects(adapter.execute(conn, { ...compiled }, defaultLimits))).code).toBe("invalid_compiled");
    const other = createPostgresAdapter().compile(Q_COUNT, schema);
    expect((await adapter.execute(conn, other, defaultLimits)).rows).toEqual([{ n: 12 }]);
  });
  it("transactions never stay open", async () => {
    const lock = await lockEvents();
    const jobs: Promise<unknown>[] = [];
    for (let i = 0; i < 6; i++) jobs.push(run(conn, Q_COUNT, { timeoutMs: 300, maxRows: 5 }).catch(() => undefined));
    await Promise.all(jobs);
    await lock.release();
    for (let i = 0; i < 44; i++) await run(conn, i % 5 === 0 ? { ...clone(Q_COUNT), filters: [{ field: "id", op: "eq", value: 1.5 }] } : Q_COUNT).catch(() => undefined);
    const s = await sessions("paneloom-source");
    expect(s.filter((x) => x.state === "idle in transaction")).toEqual([]);
    expect(s.length).toBeLessThanOrEqual(4);
  });
});

describe("value mapping", () => {
  it("a fixture row", async () => {
    const dims = ["id", "amount", "happened_at", "ok", "note"].map((f) => ({ field: f, alias: f }));
    const r = await run(conn, { ...clone(Q_RAW), dimensions: dims, limit: 2 });
    expect(r.rows).toEqual([
      { id: 1, amount: 10.5, happened_at: "2026-01-05T10:00:00.000Z", ok: true, note: "first" },
      { id: 2, amount: 20, happened_at: "2026-01-20T12:30:00.000Z", ok: true, note: null },
    ]);
  });
  it("a wide table", async () => {
    const sink = schema.tables.find((t) => t.name === "kitchen_sink")!;
    const names = sink.columns.map((c) => c.name);
    const rows = [];
    for (const part of [names.slice(0, 11), names.slice(11)]) {
      const spec = { source: "x", table: "kitchen_sink", measures: [], dimensions: part.map((n) => ({ field: n, alias: n })), filters: [], orderBy: [], limit: 1 };
      rows.push((await run(conn, spec)).rows[0]!);
    }
    const row = Object.assign({}, ...rows) as Record<string, unknown>;
    expect(row).toMatchObject({
      c_smallint: 7, c_numeric: 1.25, c_real: null, c_double: 1.5, c_date: "2026-02-03", c_ts: "2026-02-03T04:05:06.789Z",
      c_tstz: "2026-02-03T02:05:06.000Z", c_uuid: "123e4567-e89b-12d3-a456-426614174000", c_jsonb: '{"a": 1}', c_arr: "{a,b}",
      c_bytea: "\\xdeadbeef", c_bool: true, c_mood: "ok", c_posint: 5,
    });
    expect(typeof row["c_bigint"]).toBe("number");
  });
  it("the role's time zone does not leak", async () => {
    await adminQuery("ALTER ROLE fx_reader SET timezone = 'Asia/Tokyo'");
    try {
      const c = await open();
      const r = await run(c, { ...clone(Q_RAW), dimensions: [{ field: "happened_at", alias: "t" }], orderBy: [], limit: 1 });
      expect(r.rows[0]).toEqual({ t: "2026-01-05T10:00:00.000Z" });
      await c.close();
    } finally {
      await adminQuery("ALTER ROLE fx_reader RESET timezone");
    }
  });
});

describe("role guidance", () => {
  const script = (/```sql\n([\s\S]*?)```/.exec(readFileSync(new URL("../../../docs/data-sources.md", import.meta.url), "utf8")) ?? [])[1]!;
  it("the documented script gives a read-only role", async () => {
    const sql = script.replaceAll("paneloom_ro", "fx_doc_reader").replace("<password>", "test-only-doc").replaceAll("<database>", DATA_DB).replaceAll("<schema>", "fx");
    const a = new pg.Client({ connectionString: url("fx_owner", DATA_DB).replace(/\/\/[^@]*@/, `//postgres:${process.env["PA_DATA_ADMIN_PASSWORD"]}@`) });
    await a.connect();
    try {
      await a.query(sql);
      const c = await adapter.connect({ url: `postgres://fx_doc_reader:test-only-doc@127.0.0.1:${port()}/${DATA_DB}`, schema: "fx" });
      const s = await adapter.introspect(c);
      expect((await (c as PostgresConnection).describeSession()).roleWritable).toBe(false);
      expect((await run(c, Q_COUNT, defaultLimits, s)).rows).toEqual([{ n: 12 }]);
      await c.close();
      const w = new pg.Client({ connectionString: `postgres://fx_doc_reader:test-only-doc@127.0.0.1:${port()}/${DATA_DB}` });
      await w.connect();
      await expect(w.query("INSERT INTO fx.accounts VALUES (3, 'c@example.com')")).rejects.toThrow(/read-only|permission denied/);
      await expect(w.query("CREATE TABLE fx.t (a int)")).rejects.toThrow(/read-only|permission denied/);
      await w.end();
    } finally {
      await a.query("DROP OWNED BY fx_doc_reader").catch(() => undefined);
      await a.query("DROP ROLE IF EXISTS fx_doc_reader");
      await a.end();
    }
  });
});

describe("silence", () => {
  it("writes nothing to stdout or stderr", async () => {
    const out = vi.spyOn(process.stdout, "write");
    const err = vi.spyOn(process.stderr, "write");
    const c = await open();
    await run(c, Q_COUNT, defaultLimits, schema);
    await adapter.connect({ url: "postgres://u:p@127.0.0.1:1/db" }).catch(() => undefined);
    await c.close();
    expect(out).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
    out.mockRestore();
    err.mockRestore();
  });
});

describe("more connection, limits and value cases", () => {
  it("accepts the postgresql:// scheme", async () => {
    const c = await open(READER_URL().replace(/^postgres:/, "postgresql:"));
    expect(c.adapterType).toBe("postgres");
    await c.close();
  });

  it("a schema without USAGE for the role is invalid_config", async () => {
    await adminQuery("CREATE SCHEMA IF NOT EXISTS hidden; CREATE TABLE IF NOT EXISTS hidden.h (a int)");
    try {
      expect((await rejects(adapter.connect({ url: READER_URL(), schema: "hidden" }))).code).toBe("invalid_config");
    } finally {
      await adminQuery("DROP SCHEMA hidden CASCADE");
    }
  });

  it("the default schema is public", async () => {
    const c = await adapter.connect({ url: adminUrl(DATA_DB) });
    try {
      expect((await adapter.introspect(c)).namespace).toBe("public");
    } finally {
      await c.close();
    }
  });

  it("a port that accepts but never answers fails with connection_failed within 15 s, without the password", async () => {
    const socks = new Set<Socket>();
    const server = createServer((c) => {
      c.on("error", () => {}); // the client drops the connection: an ECONNRESET on this fake socket is expected, not unhandled
      socks.add(c);
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const p = (server.address() as { port: number }).port;
    try {
      const t0 = Date.now();
      const e = await rejects(adapter.connect({ url: `postgres://u:pw-canary-5@127.0.0.1:${p}/db` }));
      expect(e.code).toBe("connection_failed");
      expect(Date.now() - t0).toBeLessThan(15_000);
      expect(JSON.stringify(e)).not.toContain("pw-canary-5");
    } finally {
      for (const c of socks) c.destroy();
      server.close();
    }
  }, 30_000);

  describe("roleWritable", () => {
    const roles = ["fx_creator", "db_creator", "fx_updater"];
    afterAll(async () => {
      for (const r of roles) await adminQuery(`DROP OWNED BY ${r}; DROP ROLE IF EXISTS ${r}`);
    });
    const asRole = (role: string) => {
      const u = new URL(READER_URL());
      u.username = role;
      u.password = `test-only-${role}`;
      return u.toString();
    };
    const connectAs = async (role: string) => {
      const c = await adapter.connect({ url: asRole(role), schema: "fx" });
      try {
        return (await (c as PostgresConnection).describeSession()).roleWritable;
      } finally {
        await c.close();
      }
    };
    it("is true for CREATE on the schema, CREATE on the database, and UPDATE on one table", async () => {
      await adminQuery("CREATE ROLE fx_creator LOGIN PASSWORD 'test-only-fx_creator'; GRANT USAGE, CREATE ON SCHEMA fx TO fx_creator");
      await adminQuery(`CREATE ROLE db_creator LOGIN PASSWORD 'test-only-db_creator'; GRANT USAGE ON SCHEMA fx TO db_creator; GRANT CREATE ON DATABASE ${DATA_DB} TO db_creator`);
      await adminQuery("CREATE ROLE fx_updater LOGIN PASSWORD 'test-only-fx_updater'; GRANT USAGE ON SCHEMA fx TO fx_updater; GRANT SELECT, UPDATE ON fx.accounts TO fx_updater");
      for (const r of roles) expect(await connectAs(r), r).toBe(true);
    });
  });

  // audit L4: what the role can change (refused by the service) is told apart from what it can only create (a warning)
  describe("roleCanChangeData and roleCanCreate", () => {
    const logins = ["fx_cc_create", "fx_cc_dbcreate", "fx_cc_insert", "fx_cc_update", "fx_cc_delete", "fx_cc_truncate", "fx_cc_filegroup_member", "fx_cc_noinherit"];
    afterAll(async () => {
      for (const r of [...logins, "fx_cc_group"]) await adminQuery(`DROP OWNED BY ${r}; DROP ROLE IF EXISTS ${r}`);
    });
    const asRole = (role: string) => {
      const u = new URL(READER_URL());
      u.username = role;
      u.password = `test-only-${role}`;
      return u.toString();
    };
    const flags = async (urlText: string) => {
      const c = await adapter.connect({ url: urlText, schema: "fx" });
      try {
        const s = await (c as PostgresConnection).describeSession();
        return { change: s.roleCanChangeData, create: s.roleCanCreate, writable: s.roleWritable };
      } finally {
        await c.close();
      }
    };
    it("tells create-only from change, for write privileges, server-file roles and a superuser", async () => {
      const login = (r: string, extra = "") => adminQuery(`CREATE ROLE ${r} LOGIN PASSWORD 'test-only-${r}' ${extra}; GRANT USAGE ON SCHEMA fx TO ${r}; GRANT SELECT ON fx.accounts TO ${r}`);
      await login("fx_cc_create");
      await adminQuery("GRANT CREATE ON SCHEMA fx TO fx_cc_create");
      await login("fx_cc_dbcreate");
      await adminQuery(`GRANT CREATE ON DATABASE ${DATA_DB} TO fx_cc_dbcreate`);
      for (const [r, priv] of [["fx_cc_insert", "INSERT"], ["fx_cc_update", "UPDATE"], ["fx_cc_delete", "DELETE"], ["fx_cc_truncate", "TRUNCATE"]] as const) {
        await login(r);
        await adminQuery(`GRANT ${priv} ON fx.accounts TO ${r}`);
      }
      // a member through a group it inherits from, and a NOINHERIT member: both can reach the server files
      await adminQuery("CREATE ROLE fx_cc_group NOLOGIN; GRANT pg_read_server_files TO fx_cc_group");
      await login("fx_cc_filegroup_member");
      await adminQuery("GRANT fx_cc_group TO fx_cc_filegroup_member");
      await login("fx_cc_noinherit", "NOINHERIT");
      await adminQuery("GRANT pg_write_server_files TO fx_cc_noinherit");

      expect(await flags(READER_URL())).toEqual({ change: false, create: false, writable: false });
      expect(await flags(asRole("fx_cc_create"))).toEqual({ change: false, create: true, writable: true });
      expect(await flags(asRole("fx_cc_dbcreate"))).toEqual({ change: false, create: true, writable: true });
      for (const r of ["fx_cc_insert", "fx_cc_update", "fx_cc_delete", "fx_cc_truncate", "fx_cc_filegroup_member", "fx_cc_noinherit"])
        expect((await flags(asRole(r))).change, r).toBe(true);
      expect((await flags(adminUrl(DATA_DB))).change).toBe(true);
    });
  });

  it("close() twice resolves both times; execute afterwards is connection_closed", async () => {
    const c = await open();
    const compiled = adapter.compile(Q_COUNT, schema);
    await c.close();
    await c.close();
    expect((await rejects(adapter.execute(c, compiled, defaultLimits))).code).toBe("connection_closed");
  });

  it("accepts the boundary limits 1 and 600000 / 1 and 100000", async () => {
    expect((await run(conn, Q_RAW, { timeoutMs: 600000, maxRows: 1 })).rows).toHaveLength(1);
    expect((await run(conn, Q_RAW, { timeoutMs: 5000, maxRows: 100000 })).rows).toHaveLength(12);
  });

  it("rows are keyed by alias in the order of compiled.columns", async () => {
    const r = await run(conn, {
      ...clone(Q_RAW),
      measures: [{ agg: "count", alias: "zz" }],
      dimensions: [{ field: "ok", alias: "b_ok" }, { field: "kind", alias: "a_kind" }],
      orderBy: [{ by: "a_kind", dir: "asc" }, { by: "b_ok", dir: "asc" }],
    });
    expect(Object.keys(r.rows[0]!)).toEqual(["b_ok", "a_kind", "zz"]);
    expect(r.columns.map((c) => c.alias)).toEqual(["b_ok", "a_kind", "zz"]);
  });

  it("execute settles within timeoutMs + 5000 ms even when the server is blocked", async () => {
    const lock = await lockEvents();
    try {
      const t0 = Date.now();
      await rejects(run(conn, Q_COUNT, { timeoutMs: 1000, maxRows: 10 }));
      expect(Date.now() - t0).toBeLessThanOrEqual(6000);
    } finally {
      await lock.release();
    }
  }, 20_000);

  it("aggregates are numbers: count, sum of numeric, avg, max of a timestamp", async () => {
    const r = await run(conn, {
      ...clone(Q_COUNT),
      measures: [{ agg: "count", alias: "n" }, { agg: "sum", field: "amount", alias: "s" }, { agg: "avg", field: "amount", alias: "a" }, { agg: "max", field: "happened_at", alias: "m" }],
    });
    const row = r.rows[0] as { n: number; s: number; a: number; m: string };
    expect(row.n).toBe(12);
    expect(row.s).toBeCloseTo(689.24, 9);
    expect(row.a).toBeCloseTo(57.436667, 6);
    expect(row.m).toBe("2026-04-01T00:00:00.000Z");
  });

  it("a time bucket is returned as an ISO timestamp", async () => {
    const r = await run(conn, { ...clone(Q_COUNT), dimensions: [{ field: "happened_at", bucket: "month", alias: "month" }], orderBy: [{ by: "month", dir: "asc" }], limit: 12 });
    expect(JSON.parse(JSON.stringify(r.rows))).toEqual([
      { month: "2026-01-01T00:00:00.000Z", n: 3 },
      { month: "2026-02-01T00:00:00.000Z", n: 4 },
      { month: "2026-03-01T00:00:00.000Z", n: 4 },
      { month: "2026-04-01T00:00:00.000Z", n: 1 },
    ]);
  });

  it("no returned value or error contains the connection password", async () => {
    const pw = PASSWORDS.fx_reader;
    const values = [await conn.describeSession(), await adapter.introspect(conn), await run(conn, Q_COUNT), conn];
    for (const v of values) expect(JSON.stringify(v)).not.toContain(pw);
    expect(String(conn)).not.toContain(pw);
  });
});
