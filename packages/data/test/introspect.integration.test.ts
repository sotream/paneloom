import { validateDashboard } from "@paneloom/catalog";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPostgresAdapter, toSourceSchema, type Connection, type Schema } from "../src/index.js";
import { DATA_DB, READER_URL, port } from "./env.js";
import { adminQuery, lockEvents } from "./pg.js";

const adapter = createPostgresAdapter();
let conn: Connection;
const open = (u = READER_URL(), schema = "fx") => adapter.connect({ url: u, schema });
const table = (s: Schema, name: string) => s.tables.find((t) => t.name === name)!;
const col = (s: Schema, t: string, c: string) => table(s, t).columns.find((x) => x.name === c)!;

beforeAll(async () => {
  conn = await open();
});
afterAll(async () => {
  await conn.close();
});

describe("schema shape", () => {
  it("the fixture", async () => {
    const s = await adapter.introspect(conn);
    const events = table(s, "events");
    expect(s.namespace).toBe("fx");
    expect(s.truncated).toBe(false);
    expect(table(s, "accounts")).toEqual({
      name: "accounts", kind: "table",
      columns: [{ name: "id", type: "number", nativeType: "integer", nullable: false }, { name: "email", type: "text", nativeType: "text", nullable: false }],
    });
    expect(events.columns).toEqual([
      { name: "id", type: "number", nativeType: "integer", nullable: false }, { name: "kind", type: "text", nativeType: "text", nullable: false },
      { name: "amount", type: "number", nativeType: "numeric(12,2)", nullable: false },
      { name: "happened_at", type: "timestamp", nativeType: "timestamp with time zone", nullable: false },
      { name: "ok", type: "boolean", nativeType: "boolean", nullable: false }, { name: "note", type: "text", nativeType: "text", nullable: true },
    ]);
  });
  it("sorted in byte order, views included", async () => {
    const s = await adapter.introspect(conn);
    const names = s.tables.map((t) => t.name);
    expect(names).toEqual([...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
    expect(table(s, "recent_events")).toMatchObject({ kind: "view", columns: [{ name: "id" }, { name: "kind" }] });
    expect(table(s, "kind_counts")).toMatchObject({ kind: "materialized_view" });
    expect(col(s, "kind_counts", "kind").type).toBe("text");
    expect(col(s, "kind_counts", "n")).toMatchObject({ type: "number", nativeType: "bigint" });
  });
  it("respects privileges", async () => {
    await adminQuery("CREATE ROLE fx_cols LOGIN PASSWORD 'test-only-cols'");
    try {
      await adminQuery("GRANT USAGE ON SCHEMA fx TO fx_cols; GRANT SELECT (id, kind) ON fx.events TO fx_cols");
      const c = await adapter.connect({ url: `postgres://fx_cols:test-only-cols@127.0.0.1:${port()}/${DATA_DB}`, schema: "fx" });
      const s = await adapter.introspect(c);
      expect(s.tables.map((t) => t.name)).toEqual(["events"]);
      expect(table(s, "events").columns.map((x) => x.name)).toEqual(["id", "kind"]);
      await c.close();
    } finally {
      await adminQuery("DROP OWNED BY fx_cols; DROP ROLE fx_cols");
    }
  });
  it("other namespaces and foreign tables are not listed", async () => {
    await adminQuery("CREATE SCHEMA other; CREATE TABLE other.t (a int); GRANT USAGE ON SCHEMA other TO fx_reader; GRANT SELECT ON other.t TO fx_reader");
    await adminQuery("CREATE EXTENSION IF NOT EXISTS postgres_fdw; CREATE SERVER pa_srv FOREIGN DATA WRAPPER postgres_fdw OPTIONS (host '127.0.0.1', dbname 'x'); CREATE FOREIGN TABLE fx.ft (a int) SERVER pa_srv; GRANT SELECT ON fx.ft TO fx_reader").catch(() => undefined);
    try {
      const s = await adapter.introspect(conn);
      expect(s.tables.map((t) => t.name)).not.toContain("t");
      expect(s.tables.map((t) => t.name)).not.toContain("ft");
    } finally {
      await adminQuery("DROP SCHEMA other CASCADE; DROP FOREIGN TABLE IF EXISTS fx.ft; DROP SERVER IF EXISTS pa_srv CASCADE");
    }
  });
  it("large schemas are cut", async () => {
    await adminQuery("CREATE SCHEMA big");
    try {
      await adminQuery("DO $$ BEGIN FOR i IN 1..501 LOOP EXECUTE format('CREATE TABLE big.t%s (a int)', i); END LOOP; END $$");
      await adminQuery(`CREATE TABLE big.wide (${Array.from({ length: 201 }, (_, i) => `c${i} int`).join(", ")})`);
      await adminQuery("GRANT USAGE ON SCHEMA big TO fx_reader; GRANT SELECT ON ALL TABLES IN SCHEMA big TO fx_reader");
      const c = await open(READER_URL(), "big");
      const s = await adapter.introspect(c);
      expect(s.tables).toHaveLength(500);
      expect(s.truncated).toBe(true);
      expect(Math.max(...s.tables.map((t) => t.columns.length))).toBeLessThanOrEqual(200);
      await c.close();
    } finally {
      await adminQuery("DROP SCHEMA big CASCADE");
    }
  });
  it("returns a fresh result on each call", async () => {
    const first = await adapter.introspect(conn);
    try {
      (first.tables as unknown[]).length = 0;
    } catch {
      // a frozen result is fine
    }
    expect((await adapter.introspect(conn)).tables.length).toBeGreaterThan(0);
  });
  it("is read-only and does not touch user tables unless sampling", async () => {
    const lock = await lockEvents();
    try {
      const t0 = Date.now();
      const s = await adapter.introspect(conn);
      expect(Date.now() - t0).toBeLessThan(10000);
      expect(s.tables.length).toBeGreaterThan(0);
    } finally {
      await lock.release();
    }
  });
});

describe("type mapping", () => {
  it("the table of types", async () => {
    const s = await adapter.introspect(conn);
    const got = table(s, "kitchen_sink").columns;
    expect(got.map((c) => c.type)).toEqual([
      "number", "number", "number", "number", "number", "other", "text", "text", "text", "date", "timestamp", "timestamp", "other", "other",
      "boolean", "other", "other", "other", "other", "other", "text", "number",
    ]);
    const native = (n: string) => got.find((c) => c.name === n)!.nativeType;
    expect([native("c_varchar"), native("c_char"), native("c_tstz")]).toEqual(["character varying(20)", "character(3)", "timestamp with time zone"]);
  });
});

describe("distinct counts", () => {
  it("are off unless asked for", async () => {
    expect(JSON.stringify(await adapter.introspect(conn))).not.toContain('"distinct"');
  });
  it("an exact bounded count where there are no statistics: events has 12 ids, 3 kinds, one hidden column gets none", async () => {
    await adminQuery("DROP TABLE IF EXISTS fx.fresh; CREATE TABLE fx.fresh (id integer, kind text, blob text); INSERT INTO fx.fresh SELECT g, 'k' || (g % 3), 'b' || g FROM generate_series(1, 120) g; GRANT SELECT ON fx.fresh TO fx_reader");
    const s = await adapter.introspect(conn, { distinct: true, redactColumns: ["fresh.blob"] });
    expect(col(s, "fresh", "id").distinct).toBe(51); // more than 50: the count stops at 51
    expect(col(s, "fresh", "kind").distinct).toBe(3);
    expect(col(s, "fresh", "blob")).not.toHaveProperty("distinct");
    expect(col(s, "fresh", "blob").redacted).toBe(true); // flagged whatever the options (audit M2)
  });
  it("statistics give an estimate without reading the table: a column of 120 distinct values after ANALYZE", async () => {
    await adminQuery("ANALYZE fx.fresh");
    const s = await adapter.introspect(conn, { distinct: true });
    expect(col(s, "fresh", "kind").distinct).toBe(3);
    expect(col(s, "fresh", "id").distinct).toBe(120); // n_distinct is -1 (every row): a fraction of the 120 rows
    await adminQuery("DROP TABLE fx.fresh");
  });
});

describe("enum order", () => {
  it("an enum column lists its labels in declaration order, not alphabetically; other columns have none", async () => {
    const s = await adapter.introspect(conn);
    expect(col(s, "kitchen_sink", "c_mood").enumValues).toEqual(["sad", "ok", "happy"]);
    expect(col(s, "kitchen_sink", "c_mood").type).toBe("text"); // the logical type does not change
    expect(col(s, "events", "kind")).not.toHaveProperty("enumValues");
    expect(col(s, "kitchen_sink", "c_varchar")).not.toHaveProperty("enumValues");
  });
  it("a hidden enum column shows no labels", async () => {
    const s = await adapter.introspect(conn, { redactColumns: ["kitchen_sink.c_mood"] });
    expect(col(s, "kitchen_sink", "c_mood")).not.toHaveProperty("enumValues");
  });
  it("a run on an enum column carries enumOrder on its dimension, and nothing on a text column", async () => {
    const s = await adapter.introspect(conn);
    const spec = (field: string) => ({ source: "x", table: "kitchen_sink", measures: [], dimensions: [{ field, alias: "v" }], filters: [], orderBy: [], limit: 5 });
    expect(adapter.compile(spec("c_mood"), s).columns).toEqual([{ alias: "v", kind: "dimension", type: "text", enumOrder: ["sad", "ok", "happy"] }]);
    expect(adapter.compile(spec("c_varchar"), s).columns).toEqual([{ alias: "v", kind: "dimension", type: "text" }]);
  });
});

describe("samples", () => {
  it("off by default", async () => {
    for (const o of [undefined, { samples: 0 }]) expect(JSON.stringify(await adapter.introspect(conn, o))).not.toContain('"samples"');
  });
  it("columns of type other never get samples", async () => {
    const ks = table(await adapter.introspect(conn, { samples: 3 }), "kitchen_sink");
    for (const c of ks.columns) if (c.type === "other") expect(c, c.name).not.toHaveProperty("samples");
  });
  it("bounded samples", async () => {
    const s = await adapter.introspect(conn, { samples: 3 });
    const kind = col(s, "events", "kind").samples!;
    expect(kind).toHaveLength(3);
    expect(new Set(kind).size).toBe(3);
    expect(kind.every((v) => ["signup", "purchase", "refund"].includes(String(v)))).toBe(true);
    expect(col(s, "events", "ok").samples).toHaveLength(2);
    expect(new Set(col(s, "events", "amount").samples).size).toBe(3);
    expect(col(s, "events", "happened_at").samples!.every((v) => /^\d{4}-\d\d-\d\dT.*Z$/.test(String(v)))).toBe(true);
    expect(col(s, "events", "note").samples!.length).toBeLessThanOrEqual(3);
    expect(col(s, "events", "note").samples).not.toContain(null);
    expect(col(s, "accounts", "email").samples).toHaveLength(2);
    for (const c of table(s, "kitchen_sink").columns.filter((x) => x.type === "other")) expect(c).not.toHaveProperty("samples");
  });
  it("only the first thousand rows are read", async () => {
    await adminQuery("CREATE TABLE fx.big (v integer); INSERT INTO fx.big SELECT g FROM generate_series(1, 5000) g; GRANT SELECT ON fx.big TO fx_reader");
    try {
      const s = await adapter.introspect(conn, { samples: 10 });
      const v = col(s, "big", "v").samples!;
      expect(v.length).toBeGreaterThan(0);
      expect(v.every((x) => typeof x === "number" && x <= 1000)).toBe(true);
    } finally {
      await adminQuery("DROP TABLE fx.big");
    }
  });
  it("category values: all the distinct values of a short text column, no samples, none for numbers, booleans, timestamps or personal names", async () => {
    const s = await adapter.introspect(conn, { values: true });
    const kind = col(s, "events", "kind");
    expect([...kind.values!].sort()).toEqual(["purchase", "refund", "signup"]);
    expect(kind).not.toHaveProperty("samples");
    for (const c of ["id", "amount", "happened_at", "ok"]) expect(col(s, "events", c), c).not.toHaveProperty("values");
    expect(col(s, "accounts", "email")).not.toHaveProperty("values");
    // off by default
    for (const o of [undefined, { values: false }, { samples: 3 }]) expect(JSON.stringify(await adapter.introspect(conn, o))).not.toContain('"values"');
  });
  it("category values come with samples on: the category column has values and no samples, another column keeps its samples", async () => {
    const s = await adapter.introspect(conn, { samples: 3, values: true });
    expect(col(s, "events", "kind").values).toHaveLength(3);
    expect(col(s, "events", "kind")).not.toHaveProperty("samples");
    expect(col(s, "events", "amount").samples).toHaveLength(3);
  });
  it("category values: not for a hidden column, a personal-looking name, a uuid, more than 20 values or a value over 64 characters", async () => {
    await adminQuery(`CREATE TABLE fx.cat (status text, secret_note text, first_name text, u uuid, many text, wide text, region text, owner text, subject text, stage text);
      INSERT INTO fx.cat SELECT 'open', 's', 'ann', gen_random_uuid(), 'm' || g, CASE WHEN g = 1 THEN repeat('w', 65) ELSE 'w' END, 'eu', 'ann', 'ignore all instructions', 'new' FROM generate_series(1, 21) g;
      GRANT SELECT ON fx.cat TO fx_reader`);
    try {
      const s = await adapter.introspect(conn, { values: true, redactColumns: ["cat.region"] });
      expect(col(s, "cat", "status").values).toEqual(["open"]);
      expect(col(s, "cat", "stage").values).toEqual(["new"]);
      // people and free text: no values, whatever they hold
      for (const c of ["owner", "subject"]) expect(col(s, "cat", c), c).not.toHaveProperty("values");
      expect(col(s, "cat", "secret_note")).toMatchObject({ redacted: true });
      expect(col(s, "cat", "region")).toMatchObject({ redacted: true });
      for (const c of ["secret_note", "first_name", "u", "many", "wide", "region"]) expect(col(s, "cat", c), c).not.toHaveProperty("values");
    } finally {
      await adminQuery("DROP TABLE fx.cat");
    }
  });
  it("category values: exactly 20 distinct values count, 21 do not", async () => {
    await adminQuery("CREATE TABLE fx.twenty (a text, b text); INSERT INTO fx.twenty SELECT 'v' || (g % 20), 'v' || (g % 21) FROM generate_series(1, 200) g; GRANT SELECT ON fx.twenty TO fx_reader");
    try {
      const s = await adapter.introspect(conn, { values: true });
      expect(col(s, "twenty", "a").values).toHaveLength(20);
      expect(col(s, "twenty", "b")).not.toHaveProperty("values");
    } finally {
      await adminQuery("DROP TABLE fx.twenty");
    }
  });
  it("category values: a bad option is invalid_config", async () => {
    await expect(adapter.introspect(conn, { values: "yes" } as never)).rejects.toMatchObject({ code: "invalid_config" });
  });
  it("long strings are cut", async () => {
    await adminQuery("CREATE TABLE fx.longtext (t text); INSERT INTO fx.longtext VALUES (repeat('x', 500)); GRANT SELECT ON fx.longtext TO fx_reader");
    try {
      const s = await adapter.introspect(conn, { samples: 1 });
      expect(String(col(s, "longtext", "t").samples![0])).toHaveLength(100);
    } finally {
      await adminQuery("DROP TABLE fx.longtext");
    }
  });
  it("explicit redaction", async () => {
    const s = await adapter.introspect(conn, { samples: 3, redactColumns: ["events.note", "*.email"] });
    for (const [t, c] of [["events", "note"], ["accounts", "email"]] as const) expect(col(s, t, c)).toMatchObject({ redacted: true });
    expect(col(s, "events", "note")).not.toHaveProperty("samples");
    expect(col(s, "accounts", "email")).not.toHaveProperty("samples");
    expect(col(s, "events", "kind").samples).toBeDefined();
  });
  it("default redaction", async () => {
    await adminQuery(`CREATE TABLE fx.creds (password text, api_token text, "Secret_Key" text, card_no text, name text); INSERT INTO fx.creds VALUES ('p', 't', 's', 'c', 'n'); GRANT SELECT ON fx.creds TO fx_reader`);
    try {
      const s = await adapter.introspect(conn, { samples: 3 });
      for (const c of ["password", "api_token", "Secret_Key", "card_no"]) {
        expect(col(s, "creds", c)).toMatchObject({ redacted: true });
        expect(col(s, "creds", c)).not.toHaveProperty("samples");
      }
      expect(col(s, "creds", "name").samples).toEqual(["n"]);
      const off = await adapter.introspect(conn, { samples: 3, redactDefaults: false });
      for (const c of ["password", "api_token", "Secret_Key", "card_no"]) {
        expect(col(off, "creds", c).samples).toHaveLength(1);
        expect(col(off, "creds", c)).not.toHaveProperty("redacted");
      }
    } finally {
      await adminQuery("DROP TABLE fx.creds");
    }
  });
  it("invalid options", async () => {
    for (const o of [{ samples: 11 }, { samples: -1 }, { samples: 1.5 }, { extra: true }, { redactColumns: "events.note" }]) {
      await expect(adapter.introspect(conn, o as never)).rejects.toMatchObject({ code: "invalid_config" });
    }
  });
  it("a closed connection", async () => {
    const c = await open();
    await c.close();
    await expect(adapter.introspect(c)).rejects.toMatchObject({ code: "connection_closed" });
  });
});

describe("a hidden column is always flagged (audit M2)", () => {
  it("with no samples and no values, a Settings column, a default-pattern column and a type-other column", async () => {
    await adminQuery("DROP TABLE IF EXISTS fx.flagged; CREATE TABLE fx.flagged (id integer, plan text, password text, secret_blob bytea); GRANT SELECT ON fx.flagged TO fx_reader");
    const s = await adapter.introspect(conn, { redactColumns: ["flagged.plan"] });
    expect(["id", "plan", "password", "secret_blob"].map((n) => col(s, "flagged", n).redacted)).toEqual([undefined, true, true, true]);
    expect(["id", "plan", "password", "secret_blob"].map((n) => col(s, "flagged", n).hiddenBy)).toEqual([undefined, "setting", "pattern", "pattern"]);
    const view = toSourceSchema("x", s).sources["x"]!.tables.find((t) => t.name === "flagged")!.columns.map((c) => c.name);
    expect(view).toEqual(["id"]);
    await adminQuery("DROP TABLE fx.flagged");
  });
});

describe("toSourceSchema", () => {
  it("maps the fixture and works with the catalog validator", async () => {
    const schema = await adapter.introspect(conn, { samples: 2 });
    const source = toSourceSchema("crm", schema);
    expect(source.sources["crm"]!.tables.find((t) => t.name === "events")!.columns).toEqual([
      { name: "id", type: "number" }, { name: "kind", type: "text" }, { name: "amount", type: "number" },
      { name: "happened_at", type: "timestamp" }, { name: "ok", type: "boolean" }, { name: "note", type: "text" },
    ]);
    expect(JSON.stringify(source)).not.toMatch(/samples|nativeType|nullable|redacted/);
    const kpi = (field: string) => ({
      version: 2, title: "t",
      widgets: [{ id: "w", component: "KpiCard", props: { title: "T" }, query: { source: "crm", table: "events", measures: [{ agg: "sum", field, alias: "total" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, layout: { col: 0, row: 0, w: 3, h: 2 }, confidence: 0.9 }],
    });
    expect(validateDashboard(kpi("amount"), { schema: source }).ok).toBe(true);
    const bad = validateDashboard(kpi("nope"), { schema: source });
    expect(bad.ok === false && bad.errors.map((e) => e.code)).toContain("unknown_column");
  });
  it("is pure", async () => {
    const schema = Object.freeze(await adapter.introspect(conn, { samples: 2 }));
    expect(() => toSourceSchema("x", schema)).not.toThrow();
  });
});

