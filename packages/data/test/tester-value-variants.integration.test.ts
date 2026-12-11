import mysql from "mysql2/promise";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMysqlAdapter, createPostgresAdapter, type Connection } from "../src/index.js";
import { DATA_DB, READER_URL, adminUrl } from "./env.js";
import { servers, urlFor, type Server } from "./mysql-env.js";

/*
 * Black-box tests of the ADDED requirement "Value variants" of openspec/changes/value-variants (value-variants capability) and of the
 * unchanged data checks next to it, written by the tester from the spec only. One fixture per engine (PostgreSQL always, MySQL/MariaDB when
 * MYSQL_TEST_URL / MARIADB_TEST_URL are set), the same expectations. Everything created is named `pt_var*` and dropped.
 * Not testable black-box here: "no query read a hidden column" and "no variants query is sent when off" (needs the server's query log; only the
 * effect, no field, is checked), and the 10 second total budget (needs a minute-long fixture).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const BIG = 250_000;
const NBSP = " ";
type Target = {
  label: string;
  adapter: Any;
  open: () => Promise<Connection>;
  exec: (sql: string) => Promise<void>;
  setup: () => Promise<void>;
  lock: () => Promise<{ release(): Promise<void> }>;
  cleanup: () => Promise<void>;
};
const lit = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "''")}'`;
const tableOf = (s: Any, n: string) => s.tables.find((t: Any) => t.name === n);
const colOf = (s: Any, t: string, c: string) => tableOf(s, t).columns.find((x: Any) => x.name === c);
const bytes = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));
const rep = (v: string, n: number): string[] => Array.from({ length: n }, () => v);

/** The rows of every small table, as [table, text-column values] (the first column is `id`, a serial number). */
const cities = [...rep("Kyiv", 5), ...rep("kyiv", 3), ...rep("KYIV", 2), "Kyiv ", ...rep("Kiev", 4), ...rep("Київ", 6), "Lviv", "Odesa", "Kharkiv", "Dnipro", "Poltava", "Sumy", "Lutsk"];
const firstNames = cities.map((_, i) => (i === 0 || i === 1 ? "Anna" : i === 2 ? "anna" : `u${i}`));
const hints = cities.map((_, i) => (i % 2 ? "Kyiv" : "kyiv"));
const small: Record<string, (string | null)[]> = {
  ties: [...rep("Lviv", 3), ...rep("lviv", 3)],
  spaces: ["New York", "New  York", `New${NBSP}York`],
  ligature: ["ﬁnance", "Finance"],
  blanks: ["", " ", NBSP],
  plain: ["Anna", "anna"],
  // value-merge-rules: "A tie prefers a clean spelling", "More rows wins over a clean spelling", "The rows read"
  tie_clean: [...rep("New  York", 3), ...rep("New York", 3), ...rep("Lviv ", 2), ...rep("Lviv", 2)],
  more_rows: [...rep("New  York", 4), ...rep("New York", 3)],
  nulls: [...rep("Kyiv", 3), ...rep("kyiv", 2), null, null, null, null, null],
  coll: ["Kyiv", "kyiv", "Kyiv "],
  // 21 raw values of one key ("kyiv" and 0..20 trailing spaces), the value with n spaces on 21 - n rows
  many_values: Array.from({ length: 21 }, (_, n) => rep(`kyiv${" ".repeat(n)}`, 21 - n)).flat(),
  // 51 groups: 'gK' x2 + 'GK' x1 for K 1..50 (3 rows each), group 51 has 2 rows only
  many_groups: [...Array.from({ length: 50 }, (_, k) => [`g${k + 1}`, `g${k + 1}`, `G${k + 1}`]).flat(), "g51", "G51"],
};
const capsRows = Array.from({ length: 1001 }, (_, i) => {
  const id = i + 1;
  return {
    many: id === 1001 ? "V1" : `v${id}`, // 1 001 distinct raw values, one pair V1 / v1
    edge: id === 1000 ? "V1" : id === 1001 ? "v1" : `v${id}`, // exactly 1 000 distinct raw values (v1 twice), the same pair
    long101: id === 1 ? "x".repeat(101) : id % 2 ? "Kyiv" : "kyiv",
    long100: id === 1 ? "x".repeat(100) : id % 2 ? "Kyiv" : "kyiv",
  };
});
const insert = (table: string, cols: string[], rows: string[][]) => {
  const out: string[] = [];
  for (let i = 0; i < rows.length; i += 400)
    out.push(`INSERT INTO pt_var.${table} (${cols.join(",")}) VALUES ${rows.slice(i, i + 400).map((r) => `(${r.join(",")})`).join(",")};`);
  return out.join("\n");
};
const smallInserts = () =>
  Object.entries(small).map(([t, vs]) => insert(t, ["id", "c"], vs.map((v, i) => [String(i + 1), v === null ? "NULL" : lit(v)]))).join("\n") +
  "\n" + insert("cities", ["id", "city", "first_name", "password_hint", "n"], cities.map((c, i) => [String(i + 1), lit(c), lit(firstNames[i]!), lit(hints[i]!), String(i)])) +
  "\n" + insert("caps", ["id", "many", "edge", "long101", "long100"], capsRows.map((r, i) => [String(i + 1), lit(r.many), lit(r.edge), lit(r.long101), lit(r.long100)])) +
  "\n" + insert("keyed", ["code", "n"], [[lit("Kyiv"), "1"], [lit("kyiv"), "2"]]);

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
    open: () => adapter.connect({ url: READER_URL(), schema: "pt_var" }),
    exec: run,
    setup: async () => {
      const t = Object.keys(small).map((n) => `CREATE TABLE pt_var.${n} (id integer PRIMARY KEY, c text);`).join("\n");
      await run(`DROP SCHEMA IF EXISTS pt_var CASCADE; CREATE SCHEMA pt_var;
        ${t}
        CREATE TABLE pt_var.cities (id integer PRIMARY KEY, city text, first_name text, password_hint text, n integer);
        CREATE TABLE pt_var.caps (id integer PRIMARY KEY, many text, edge text, long101 text, long100 text);
        CREATE TABLE pt_var.keyed (code text PRIMARY KEY, n integer);
        ${smallInserts()}
        CREATE VIEW pt_var.v_cities AS SELECT id, city FROM pt_var.cities;
        CREATE TABLE pt_var.big (id integer PRIMARY KEY, c text);
        INSERT INTO pt_var.big SELECT g, CASE WHEN g % 2 = 0 THEN 'Kyiv' ELSE 'kyiv' END FROM generate_series(1, ${BIG}) g;
        CREATE TABLE pt_var.slow (id integer PRIMARY KEY, c text, other text);
        INSERT INTO pt_var.slow VALUES (1, 'Kyiv', 'Anna'), (2, 'kyiv', 'anna');
        GRANT USAGE ON SCHEMA pt_var TO fx_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_var TO fx_reader;`);
    },
    lock: async () => {
      const c = new pg.Client({ connectionString: adminUrl(DATA_DB) });
      await c.connect();
      await c.query("BEGIN; LOCK TABLE pt_var.slow IN ACCESS EXCLUSIVE MODE");
      return { release: async () => { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); } };
    },
    cleanup: () => run("DROP SCHEMA IF EXISTS pt_var CASCADE"),
  };
};

// ---- MySQL / MariaDB ----
const mysqlTarget = (server: Server): Target => {
  const A = new URL(server.admin);
  const adapter = createMysqlAdapter();
  const root = async () => mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password), multipleStatements: true, charset: "utf8mb4" });
  const exec = async (sql: string) => { const c = await root(); try { await c.query(sql); } finally { await c.end(); } };
  const T = "varchar(150)";
  return {
    label: `mysql(${A.pathname})`, adapter,
    open: () => adapter.connect({ url: urlFor(server, "pt_varr", "test-only-var", "pt_var", "?sslmode=disable") }),
    exec,
    setup: async () => {
      const seq = (t: string, n: number) => `CREATE TABLE pt_var.${t} (g int PRIMARY KEY); INSERT INTO pt_var.${t} VALUES (1),(2),(3),(4),(5),(6),(7),(8),(9),(10);` +
        Array.from({ length: Math.ceil(Math.log2(n / 10)) }, () => `INSERT INTO pt_var.${t} SELECT g + (SELECT m FROM (SELECT max(g) AS m FROM pt_var.${t}) q) FROM pt_var.${t};`).join("");
      const t = Object.keys(small).map((n) => `CREATE TABLE pt_var.${n} (id int PRIMARY KEY, c ${T}) DEFAULT CHARSET utf8mb4;`).join("\n");
      await exec(`DROP DATABASE IF EXISTS pt_var; CREATE DATABASE pt_var CHARACTER SET utf8mb4; DROP USER IF EXISTS 'pt_varr'@'%'; CREATE USER 'pt_varr'@'%' IDENTIFIED BY 'test-only-var';
        ${t}
        ALTER TABLE pt_var.coll MODIFY c ${T} CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
        CREATE TABLE pt_var.cities (id int PRIMARY KEY, city ${T}, first_name ${T}, password_hint ${T}, n int) DEFAULT CHARSET utf8mb4;
        CREATE TABLE pt_var.caps (id int PRIMARY KEY, many ${T}, edge ${T}, long101 ${T}, long100 ${T}) DEFAULT CHARSET utf8mb4;
        CREATE TABLE pt_var.keyed (code ${T} COLLATE utf8mb4_bin PRIMARY KEY, n int) DEFAULT CHARSET utf8mb4;
        ${smallInserts()}
        CREATE VIEW pt_var.v_cities AS SELECT id, city FROM pt_var.cities;
        ${seq("sbig", BIG)} DELETE FROM pt_var.sbig WHERE g > ${BIG};
        CREATE TABLE pt_var.big (id int PRIMARY KEY, c ${T}) DEFAULT CHARSET utf8mb4;
        INSERT INTO pt_var.big SELECT g, IF(g % 2 = 0, 'Kyiv', 'kyiv') FROM pt_var.sbig;
        DROP TABLE pt_var.sbig;
        CREATE TABLE pt_var.slow (id int PRIMARY KEY, c ${T}, other ${T}) DEFAULT CHARSET utf8mb4;
        INSERT INTO pt_var.slow VALUES (1, 'Kyiv', 'Anna'), (2, 'kyiv', 'anna');
        GRANT SELECT ON pt_var.* TO 'pt_varr'@'%';`);
    },
    lock: async () => {
      const c = await root();
      await c.query("LOCK TABLES pt_var.slow WRITE");
      return { release: async () => { await c.query("UNLOCK TABLES").catch(() => undefined); await c.end().catch(() => undefined); } };
    },
    cleanup: () => exec("DROP DATABASE IF EXISTS pt_var; DROP USER IF EXISTS 'pt_varr'@'%'"),
  };
};

const targets: [string, () => Target][] = [["postgres", pgTarget], ...servers.map((s) => [s.label, () => mysqlTarget(s)] as [string, () => Target])];

describe.each(targets)("value variants in introspection (%s)", (_name, make) => {
  const T = make();
  let conn: Connection;
  let s: Any; // variants: true, the default redaction only
  const v = (t: string, c = "c") => colOf(s, t, c).variants;
  beforeAll(async () => {
    await T.setup();
    conn = await T.open();
    s = await T.adapter.introspect(conn, { variants: true });
  }, 240_000);
  afterAll(async () => {
    await conn?.close();
    await T.cleanup();
  });

  it("the dirty cities: one group, Kiev and Київ in none", () => {
    const c = colOf(s, "cities", "city");
    expect(c.variants.groups).toEqual([
      { name: "Kyiv", rows: 11, values: [{ value: "Kyiv", rows: 5 }, { value: "kyiv", rows: 3 }, { value: "KYIV", rows: 2 }, { value: "Kyiv ", rows: 1 }] },
    ]);
    expect("more" in c.variants).toBe(false);
    expect("partial" in c.variants).toBe(false);
    const all = JSON.stringify(c.variants);
    expect(all).not.toContain("Kiev");
    expect(all).not.toContain("Київ");
  });
  it("a tie names the first in byte order", () => {
    expect(v("ties").groups).toEqual([{ name: "Lviv", rows: 6, values: [{ value: "Lviv", rows: 3 }, { value: "lviv", rows: 3 }] }]);
  });
  it("non-breaking and double spaces are one group of three values, each as stored", () => {
    const g = v("spaces").groups;
    expect(g).toHaveLength(1);
    expect(g[0].rows).toBe(3);
    expect(g[0].values.map((x: Any) => x.value).sort(bytes)).toEqual(["New York", "New  York", `New${NBSP}York`].sort(bytes));
    for (const x of g[0].values) expect(x.rows).toBe(1);
    expect(g[0].name).toBe("New York"); // a 3-way tie: the clean spelling (single-spaced, trimmed) wins over the double-space and the NBSP ones (value-merge-rules)
  });
  it("a tie prefers a clean spelling: New  York / New York and Lviv  / Lviv", () => {
    const g = v("tie_clean").groups;
    expect(g.map((x: Any) => x.name).sort(bytes)).toEqual(["Lviv", "New York"]);
    expect(g.find((x: Any) => x.name === "New York").values.map((x: Any) => x.value).sort(bytes)).toEqual(["New  York", "New York"]);
    expect(g.find((x: Any) => x.name === "Lviv").values.map((x: Any) => x.value).sort(bytes)).toEqual(["Lviv", "Lviv "]);
  });
  it("more rows wins over a clean spelling", () => {
    expect(v("more_rows").groups).toEqual([{ name: "New  York", rows: 7, values: [{ value: "New  York", rows: 4 }, { value: "New York", rows: 3 }] }]);
  });
  it("variants.rows is the number of non-null rows read", () => {
    expect(v("nulls").rows).toBe(5);
    expect(v("nulls").groups).toEqual([{ name: "Kyiv", rows: 5, values: [{ value: "Kyiv", rows: 3 }, { value: "kyiv", rows: 2 }] }]);
    expect(colOf(s, "cities", "city").variants.rows).toBe(cities.length);
    expect(v("ties").rows).toBe(6);
  });
  it("a different Unicode form: the ligature and Finance are one group", () => {
    const g = v("ligature").groups;
    expect(g).toHaveLength(1);
    expect(g[0].values.map((x: Any) => x.value).sort(bytes)).toEqual(["Finance", "ﬁnance"].sort(bytes));
    expect(g[0].rows).toBe(2);
  });
  it("blank values are in no group, and a column with nothing else has no variants", () => {
    expect("variants" in colOf(s, "blanks", "c")).toBe(false);
  });
  it("a column named like personal data is read: city and first_name", () => {
    expect(colOf(s, "cities", "first_name").variants.groups).toEqual([{ name: "Anna", rows: 3, values: [{ value: "Anna", rows: 2 }, { value: "anna", rows: 1 }] }]);
    expect(v("plain").groups).toEqual([{ name: "Anna", rows: 2, values: [{ value: "Anna", rows: 1 }, { value: "anna", rows: 1 }] }]);
  });
  it("a hidden column: redactColumns (table.column and bare name) and the default pattern", async () => {
    expect(colOf(s, "cities", "password_hint")).toMatchObject({ redacted: true });
    expect("variants" in colOf(s, "cities", "password_hint")).toBe(false);
    for (const hide of ["cities.city", "city"]) {
      const h = await T.adapter.introspect(conn, { variants: true, redactColumns: [hide] });
      expect(colOf(h, "cities", "city"), hide).toMatchObject({ redacted: true });
      expect("variants" in colOf(h, "cities", "city"), hide).toBe(false);
      expect(colOf(h, "cities", "first_name").variants, hide).toBeDefined();
    }
  });
  it("over the distinct cap: 1 001 distinct raw values, or one of 101 characters, gives no variants; the others keep theirs", () => {
    expect("variants" in colOf(s, "caps", "many")).toBe(false);
    expect("variants" in colOf(s, "caps", "long101")).toBe(false);
    // at the bound: 1 000 distinct values and a 100 character value are read
    const e = colOf(s, "caps", "edge").variants.groups;
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ name: "v1", rows: 3 });
    expect(e[0].values).toEqual([{ value: "v1", rows: 2 }, { value: "V1", rows: 1 }]);
    expect(colOf(s, "caps", "long100").variants.groups.map((g: Any) => g.name)).toEqual(["Kyiv"]);
  });
  it("not a text column, a view column, a unique text column", () => {
    expect("variants" in colOf(s, "cities", "n")).toBe(false);
    expect("variants" in colOf(s, "cities", "id")).toBe(false);
    const view = tableOf(s, "v_cities");
    expect(view.kind).toBe("view");
    for (const c of view.columns) expect("variants" in c, c.name).toBe(false);
    expect("variants" in colOf(s, "keyed", "code")).toBe(false);
  });
  it("caps: 51 groups give 50 with more on variants; 21 raw values give 20 with more on the group and rows of all 21", () => {
    const g = v("many_groups");
    expect(g.groups).toHaveLength(50);
    expect(g.more).toBe(true);
    const names = g.groups.map((x: Any) => x.name);
    expect(names).toEqual(Array.from({ length: 50 }, (_, k) => `g${k + 1}`).sort(bytes)); // rows tie: byte order
    expect(names).not.toContain("g51");
    for (const x of g.groups) expect([x.rows, x.values.length, "more" in x]).toEqual([3, 2, false]);
    const m = v("many_values");
    expect(m.groups).toHaveLength(1);
    expect("more" in m).toBe(false);
    const grp = m.groups[0];
    expect(grp.more).toBe(true);
    expect(grp.rows).toBe(231); // all 21 raw values: 21 + 20 + ... + 1
    expect(grp.name).toBe("kyiv");
    expect(grp.values).toHaveLength(20);
    expect(grp.values.map((x: Any) => x.rows)).toEqual(Array.from({ length: 20 }, (_, n) => 21 - n)); // largest first, the 21st (1 row, 20 spaces) is cut
    expect(grp.values.map((x: Any) => x.value)).toEqual(Array.from({ length: 20 }, (_, n) => `kyiv${" ".repeat(n)}`));
  });
  it("groups are ordered by rows, then name in byte order", () => {
    const g = v("many_groups").groups;
    for (let i = 1; i < g.length; i++) expect(g[i - 1].rows > g[i].rows || (g[i - 1].rows === g[i].rows && bytes(g[i - 1].name, g[i].name) < 0)).toBe(true);
  });
  it("a big table: partial, the counts are over at most 100 001 rows", () => {
    const b = v("big");
    expect(b.partial).toBe(true);
    expect(b.groups).toHaveLength(1);
    expect(b.groups[0].name).toMatch(/^[Kk]yiv$/);
    const total = b.groups[0].values.reduce((a: number, x: Any) => a + x.rows, 0);
    expect(total).toBe(b.groups[0].rows);
    expect(total).toBeLessThanOrEqual(100_001);
    expect(total).toBeGreaterThan(100_000);
    expect(JSON.stringify(s)).not.toContain(String(BIG));
    for (const t of ["cities", "ties", "caps"]) for (const c of tableOf(s, t).columns) expect("partial" in (c.variants ?? {}), `${t}.${c.name}`).toBe(false);
  });
  it("a column with no group has no variants key at all, and groups are never empty", () => {
    for (const t of s.tables) for (const c of t.columns) if ("variants" in c) expect(c.variants.groups.length, `${t.name}.${c.name}`).toBeGreaterThan(0);
    expect("variants" in colOf(s, "cities", "n")).toBe(false);
  });
  it("raw values and counts only: the shape of every group", () => {
    for (const t of s.tables)
      for (const c of t.columns)
        for (const g of c.variants?.groups ?? []) {
          expect(Object.keys(g).sort().filter((k) => k !== "more")).toEqual(["name", "rows", "values"]);
          expect(g.values.length).toBeGreaterThanOrEqual(2);
          for (const x of g.values) expect(Object.keys(x).sort()).toEqual(["rows", "value"]);
          expect(g.values.map((x: Any) => x.value)).toContain(g.name);
        }
  });
  it("the same raw values are the same value: grouping is by the exact stored string", () => {
    const g = colOf(s, "cities", "city").variants.groups[0];
    expect(new Set(g.values.map((x: Any) => x.value)).size).toBe(g.values.length);
  });
  it("off: no field, whatever the way it is off, and the default is off", async () => {
    for (const opts of [undefined, {}, { variants: false }]) {
      const o = await T.adapter.introspect(conn, opts);
      expect(JSON.stringify(o), JSON.stringify(opts)).not.toContain('"variants"');
    }
  });
  it.each([["yes"], [1], [{}], [[]]])("variants %j must be a boolean (invalid_config)", async (bad) => {
    await expect(T.adapter.introspect(conn, { variants: bad } as Any)).rejects.toMatchObject({ code: "invalid_config" });
  });
  it("variants does not change the data checks, nor the data checks the variants", async () => {
    const both = await T.adapter.introspect(conn, { variants: true, signals: true });
    const sig = await T.adapter.introspect(conn, { signals: true });
    expect(tableOf(both, "cities").rows).toBe(tableOf(sig, "cities").rows);
    expect(colOf(both, "cities", "city").variants).toEqual(colOf(s, "cities", "city").variants);
    expect(JSON.stringify(sig)).not.toContain('"variants"');
  });
  it("a slow column: the introspection succeeds, that table has no variants, the others have theirs", async () => {
    const l = await T.lock();
    const t0 = Date.now();
    try {
      const r = await T.adapter.introspect(conn, { variants: true });
      expect(Date.now() - t0).toBeLessThan(30_000);
      for (const c of ["c", "other"]) expect("variants" in colOf(r, "slow", c), c).toBe(false);
      expect(colOf(r, "cities", "city").variants.groups[0].name).toBe("Kyiv");
    } finally {
      await l.release();
    }
  }, 60_000);
});

describe.each(servers.map((x) => [x.label, x] as [string, Server]))("MySQL collation (%s)", (_n, server) => {
  const T = mysqlTarget(server);
  let conn: Connection;
  beforeAll(async () => {
    await T.setup();
    conn = await T.open();
  }, 240_000);
  afterAll(async () => {
    await conn?.close();
    await T.cleanup();
  });
  it("a case-insensitive, pad-space column: Kyiv, kyiv and 'Kyiv ' are three values of one group with their own counts", async () => {
    const s = await T.adapter.introspect(conn, { variants: true });
    expect(colOf(s, "coll", "c").variants.groups).toEqual([
      { name: "Kyiv", rows: 3, values: [{ value: "Kyiv", rows: 1 }, { value: "Kyiv ", rows: 1 }, { value: "kyiv", rows: 1 }] },
    ]);
  });
});
