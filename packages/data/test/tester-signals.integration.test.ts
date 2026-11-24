import mysql from "mysql2/promise";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMysqlAdapter, createPostgresAdapter, type Connection } from "../src/index.js";
import { DATA_DB, READER_URL, adminUrl } from "./env.js";
import { servers, urlFor, type Server } from "./mysql-env.js";

/*
 * Black-box tests of schema-quality-signals "Data checks in introspection" (quality-signals), written by the tester from the spec only.
 * One fixture per engine (PostgreSQL always, MySQL/MariaDB when MYSQL_TEST_URL / MARIADB_TEST_URL are set), the same expectations.
 * Everything created is named `pt_sig*` and dropped. The seed-shaped table `tickets` has 400 rows as in the helpdesk scenario.
 * Not covered here: "no pg_class.reltuples / TABLE_ROWS read" (needs the query log, only the effect is checked: no estimate in the result).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const BIG = 250_000;
type Target = {
  label: string;
  adapter: Any;
  open: () => Promise<Connection>;
  exec: (sql: string) => Promise<void>;
  setup: () => Promise<void>;
  lock: () => Promise<{ release(): Promise<void> }>;
  cleanup: () => Promise<void>;
};
const tableOf = (s: Any, n: string) => s.tables.find((t: Any) => t.name === n);
const colOf = (s: Any, t: string, c: string) => tableOf(s, t).columns.find((x: Any) => x.name === c);
const FIELDS = ["rows", "rowsMore", "unique", "duplicates", "hasNegative", "hasZero"];
const anyField = (s: Any) => s.tables.some((t: Any) => FIELDS.some((f) => f in t) || t.columns.some((c: Any) => FIELDS.some((f) => f in c)));

// ---- PostgreSQL ----
const pgTarget = (): Target => {
  const adapter = createPostgresAdapter();
  const run = async (sql: string) => {
    const c = new pg.Client({ connectionString: adminUrl(DATA_DB) });
    await c.connect();
    try { await c.query(sql); } finally { await c.end(); }
  };
  return {
    label: "postgres", adapter,
    open: () => adapter.connect({ url: READER_URL(), schema: "pt_sig" }),
    exec: run,
    setup: async () => {
      await run(`DROP SCHEMA IF EXISTS pt_sig CASCADE; CREATE SCHEMA pt_sig;
        CREATE TABLE pt_sig.tickets (id integer PRIMARY KEY, ticket_no integer NOT NULL, resolution_minutes integer, subject text);
        INSERT INTO pt_sig.tickets SELECT g, CASE WHEN g % 20 = 0 THEN g - 1 ELSE g END, CASE WHEN g <= 23 THEN -1 ELSE 10 + g END, 's' || g FROM generate_series(1, 400) g;
        CREATE TABLE pt_sig.orders (id integer PRIMARY KEY, customer_id integer NOT NULL, amount integer, salary integer, secret_amount integer);
        INSERT INTO pt_sig.orders SELECT g, 1 + g % 200, -g, -g, -g FROM generate_series(1, 1000) g;
        CREATE TABLE pt_sig.zeros (id integer PRIMARY KEY, qty integer, note text);
        INSERT INTO pt_sig.zeros SELECT g, g % 3, 'n' FROM generate_series(1, 30) g;
        CREATE TABLE pt_sig.big (id integer PRIMARY KEY, ref integer, amount integer);
        INSERT INTO pt_sig.big SELECT g, CASE WHEN g <= 200000 THEN g ELSE 1 END, CASE WHEN g = 5 THEN -5 ELSE g END FROM generate_series(1, ${BIG}) g;
        CREATE UNIQUE INDEX big_ref_partial ON pt_sig.big (ref) WHERE ref > 10;
        CREATE TABLE pt_sig.keys (id integer, a integer NOT NULL, b integer NOT NULL, c integer NOT NULL, d integer NOT NULL, e integer NOT NULL, PRIMARY KEY (id));
        INSERT INTO pt_sig.keys SELECT g, g, g % 2, g, g, g FROM generate_series(1, 10) g;
        CREATE UNIQUE INDEX keys_a ON pt_sig.keys (a);
        CREATE UNIQUE INDEX keys_bc ON pt_sig.keys (b, c);
        CREATE UNIQUE INDEX keys_partial ON pt_sig.keys (d) WHERE d > 5;
        CREATE UNIQUE INDEX keys_expr ON pt_sig.keys ((e + 1));
        CREATE TABLE pt_sig.slow (id integer PRIMARY KEY, v integer);
        INSERT INTO pt_sig.slow SELECT g, g FROM generate_series(1, 10) g;
        CREATE VIEW pt_sig.v_tickets AS SELECT id, resolution_minutes FROM pt_sig.tickets;
        GRANT USAGE ON SCHEMA pt_sig TO fx_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_sig TO fx_reader; ANALYZE pt_sig.big;`);
    },
    lock: async () => {
      const c = new pg.Client({ connectionString: adminUrl(DATA_DB) });
      await c.connect();
      await c.query("BEGIN; LOCK TABLE pt_sig.slow IN ACCESS EXCLUSIVE MODE");
      return { release: async () => { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); } };
    },
    cleanup: () => run("DROP SCHEMA IF EXISTS pt_sig CASCADE"),
  };
};

// ---- MySQL / MariaDB ----
const mysqlTarget = (server: Server): Target => {
  const admin = server.admin;
  const adapter = createMysqlAdapter();
  const A = new URL(admin);
  const root = async () => mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password), multipleStatements: true });
  const exec = async (sql: string) => { const c = await root(); try { await c.query(sql); } finally { await c.end(); } };
  return {
    label: `mysql(${A.pathname})`, adapter,
    open: () => adapter.connect({ url: urlFor(server, "pt_sigr", "test-only-sig", "pt_sig", "?sslmode=disable") }),
    exec,
    setup: async () => {
      const seq = (t: string, n: number) => `CREATE TABLE pt_sig.${t} (g int PRIMARY KEY); INSERT INTO pt_sig.${t} VALUES (1),(2),(3),(4),(5),(6),(7),(8),(9),(10);` +
        Array.from({ length: Math.ceil(Math.log2(n / 10)) }, () => `INSERT INTO pt_sig.${t} SELECT g + (SELECT m FROM (SELECT max(g) AS m FROM pt_sig.${t}) q) FROM pt_sig.${t};`).join("");
      await exec(`DROP DATABASE IF EXISTS pt_sig; CREATE DATABASE pt_sig; DROP USER IF EXISTS 'pt_sigr'@'%'; CREATE USER 'pt_sigr'@'%' IDENTIFIED BY 'test-only-sig';
        ${seq("s400", 400)} DELETE FROM pt_sig.s400 WHERE g > 400; ${seq("s1000", 1000)} DELETE FROM pt_sig.s1000 WHERE g > 1000; ${seq("s30", 30)} DELETE FROM pt_sig.s30 WHERE g > 30;
        ${seq("sbig", BIG)} DELETE FROM pt_sig.sbig WHERE g > ${BIG};
        CREATE TABLE pt_sig.tickets (id int PRIMARY KEY, ticket_no int NOT NULL, resolution_minutes int, subject text);
        INSERT INTO pt_sig.tickets SELECT g, CASE WHEN g % 20 = 0 THEN g - 1 ELSE g END, CASE WHEN g <= 23 THEN -1 ELSE 10 + g END, CONCAT('s', g) FROM pt_sig.s400;
        CREATE TABLE pt_sig.orders (id int PRIMARY KEY, customer_id int NOT NULL, amount int, salary int, secret_amount int);
        INSERT INTO pt_sig.orders SELECT g, 1 + g % 200, -g, -g, -g FROM pt_sig.s1000;
        CREATE TABLE pt_sig.zeros (id int PRIMARY KEY, qty int, note text);
        INSERT INTO pt_sig.zeros SELECT g, g % 3, 'n' FROM pt_sig.s30;
        CREATE TABLE pt_sig.bigt (id int PRIMARY KEY, ref int, amount int);
        INSERT INTO pt_sig.bigt SELECT g, CASE WHEN g <= 200000 THEN g ELSE 1 END, CASE WHEN g = 5 THEN -5 ELSE g END FROM pt_sig.sbig;
        CREATE TABLE pt_sig.keys (id int, a int NOT NULL, b int NOT NULL, c int NOT NULL, d int NOT NULL, e int NOT NULL, PRIMARY KEY (id), UNIQUE KEY keys_a (a), UNIQUE KEY keys_bc (b, c));
        INSERT INTO pt_sig.keys SELECT g, g, g % 2, g, g, 1 FROM pt_sig.s30 WHERE g <= 10;
        CREATE TABLE pt_sig.slow (id int PRIMARY KEY, v int); INSERT INTO pt_sig.slow SELECT g, g FROM pt_sig.s30 WHERE g <= 10;
        CREATE VIEW pt_sig.v_tickets AS SELECT id, resolution_minutes FROM pt_sig.tickets;
        DROP TABLE pt_sig.s400, pt_sig.s1000, pt_sig.s30, pt_sig.sbig;
        GRANT SELECT ON pt_sig.* TO 'pt_sigr'@'%'; ANALYZE TABLE pt_sig.bigt;`);
    },
    lock: async () => {
      const c = await root();
      await c.query("LOCK TABLES pt_sig.slow WRITE");
      return { release: async () => { await c.query("UNLOCK TABLES").catch(() => undefined); await c.end().catch(() => undefined); } };
    },
    cleanup: () => exec("DROP DATABASE IF EXISTS pt_sig; DROP USER IF EXISTS 'pt_sigr'@'%'"),
  };
};

const targets: [string, () => Target][] = [["postgres", pgTarget], ...servers.map((s) => [s.label, () => mysqlTarget(s)] as [string, () => Target])];
const bigName = (label: string) => (label.startsWith("postgres") ? "big" : "bigt");

describe.each(targets)("data checks in introspection (%s)", (_name, make) => {
  const T = make();
  let conn: Connection;
  let s: Any; // signals: true, nothing hidden but the default redaction
  beforeAll(async () => {
    await T.setup();
    conn = await T.open();
    s = await T.adapter.introspect(conn, { signals: true });
  }, 180_000);
  afterAll(async () => {
    await conn?.close();
    await T.cleanup();
  });
  const big = bigName(T.label);

  it("the helpdesk-shaped table", () => {
    const t = tableOf(s, "tickets");
    expect(t.rows).toBe(400);
    expect("rowsMore" in t).toBe(false);
    expect(colOf(s, "tickets", "id").unique).toBe(true);
    expect(colOf(s, "tickets", "ticket_no")).toMatchObject({ duplicates: 20 });
    expect("unique" in colOf(s, "tickets", "ticket_no")).toBe(false);
    const rm = colOf(s, "tickets", "resolution_minutes");
    expect(rm.hasNegative).toBe(true);
    expect("hasZero" in rm).toBe(false);
    expect(JSON.stringify(s)).not.toMatch(/\b(s123|s399)\b/);
  });
  it("a flag that is not found is absent, never false", () => {
    for (const t of s.tables) for (const c of t.columns) for (const f of ["unique", "hasNegative", "hasZero"]) if (f in c) expect(c[f], `${t.name}.${c.name}.${f}`).toBe(true);
    for (const t of s.tables) if ("rowsMore" in t) expect(t.rowsMore).toBe(true);
  });
  it("hasZero is found, and hasNegative is not when no value is below 0", () => {
    const q = colOf(s, "zeros", "qty");
    expect(q.hasZero).toBe(true);
    expect("hasNegative" in q).toBe(false);
  });
  it("a reference column is reported neither unique nor with duplicates", () => {
    const c = colOf(s, "orders", "customer_id");
    expect(tableOf(s, "orders").rows).toBe(1000);
    expect("unique" in c).toBe(false);
    expect("duplicates" in c).toBe(false);
  });
  it("a big table: capped count, no estimate, catalog uniqueness only, flags over the first 100 000 rows", () => {
    const t = tableOf(s, big);
    expect(t.rows).toBe(100000);
    expect(t.rowsMore).toBe(true);
    expect(JSON.stringify(s)).not.toContain(String(BIG));
    expect(colOf(s, big, "id").unique).toBe(true);
    expect("unique" in colOf(s, big, "ref")).toBe(false);
    expect("duplicates" in colOf(s, big, "ref")).toBe(false);
    expect(colOf(s, big, "amount").hasNegative).toBe(true);
  });
  it("catalog keys: a single-column key only, not composite, partial or expression indexes", () => {
    expect(colOf(s, "keys", "id").unique).toBe(true);
    expect(colOf(s, "keys", "a").unique).toBe(true);
    for (const c of ["b", "c"]) expect("unique" in colOf(s, "keys", c), c).toBe(false);
    if (T.label === "postgres") for (const c of ["d", "e"]) expect("unique" in colOf(s, "keys", c), c).toBe(false);
  });
  it("hidden, personal and views get no data check; a view has no rows", async () => {
    const h = await T.adapter.introspect(conn, { signals: true, redactColumns: ["orders.secret_amount"] });
    for (const c of ["secret_amount", "salary"]) {
      const col = colOf(h, "orders", c);
      for (const f of FIELDS) expect(f in col, `${c}.${f}`).toBe(false);
    }
    expect(colOf(h, "orders", "amount").hasNegative).toBe(true);
    const v = tableOf(h, "v_tickets");
    expect(v.kind).toBe("view");
    expect("rows" in v).toBe(false);
    for (const c of v.columns) for (const f of FIELDS) expect(f in c, `${c.name}.${f}`).toBe(false);
  });
  it("a hidden primary key gets no unique", async () => {
    const h = await T.adapter.introspect(conn, { signals: true, redactColumns: ["tickets.id"] });
    for (const f of FIELDS) expect(f in colOf(h, "tickets", "id")).toBe(false);
  });
  it("off: no field and the default is off", async () => {
    for (const opts of [undefined, {}, { signals: false }]) {
      expect(anyField(await T.adapter.introspect(conn, opts)), JSON.stringify(opts)).toBe(false);
    }
  });
  it.each([["yes"], [1], [{}]])("signals %j must be a boolean (invalid_config)", async (bad) => {
    await expect(T.adapter.introspect(conn, { signals: bad } as Any)).rejects.toMatchObject({ code: "invalid_config" });
  });
  it("signals null is not given, as for the other options: no error, no field", async () => {
    expect(anyField(await T.adapter.introspect(conn, { signals: null } as Any))).toBe(false);
  });
  it("only counts and booleans: every new field has the right type", () => {
    for (const t of s.tables) {
      if ("rows" in t) expect(Number.isInteger(t.rows)).toBe(true);
      for (const c of t.columns) if ("duplicates" in c) expect(Number.isInteger(c.duplicates) && c.duplicates >= 1).toBe(true);
    }
  });
  it("a slow table keeps its catalog facts and the introspection succeeds", async () => {
    const l = await T.lock();
    const t0 = Date.now();
    try {
      const r = await T.adapter.introspect(conn, { signals: true });
      expect(Date.now() - t0).toBeLessThan(30_000);
      expect("rows" in tableOf(r, "slow")).toBe(false);
      expect(colOf(r, "slow", "id").unique).toBe(true);
      expect(tableOf(r, "tickets").rows).toBe(400);
    } finally {
      await l.release();
    }
  }, 60_000);
});
