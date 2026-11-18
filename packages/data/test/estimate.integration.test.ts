import pg from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { DataError, createPostgresAdapter, defaultLimits, type Connection, type GuardEvent, type Limits, type Schema } from "../src/index.js";
import { DATA_DB, READER_URL, adminUrl } from "./env.js";
import { adminQuery, lockEvents, sleep } from "./pg.js";
import { Q_COUNT, FX_SCHEMA } from "./fixtures.js";

const adapter = createPostgresAdapter();
let conn: Connection;
let schema: Schema;
const spec = (over: Record<string, unknown>) => ({ source: "x", table: "big", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10, ...over });
const dim = (field: string) => ({ field, alias: field });
const sorted = spec({ dimensions: [dim("id"), dim("note")], orderBy: [{ by: "note", dir: "asc" }] });
const streamed = spec({ dimensions: [dim("id"), dim("note")] });
const compile = (s: unknown) => adapter.compile(s, schema);
const guard = (maxCost: number, maxRows: number, explainTimeoutMs = 3000): Limits => ({ ...defaultLimits, guard: { maxCost, maxRows, explainTimeoutMs } });
const rejects = async (p: Promise<unknown>): Promise<DataError> => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(DataError);
    return e as DataError;
  }
  throw new Error("expected a rejection");
};

type Seen = { text: string; values: unknown; client: object };
/** Records every statement sent through the driver; `replace` can swap the text of one (to make an EXPLAIN fail). */
function record(replace?: (text: string) => string | undefined): Seen[] {
  const seen: Seen[] = [];
  const original = pg.Client.prototype.query as (...a: unknown[]) => unknown;
  vi.spyOn(pg.Client.prototype, "query").mockImplementation(function (this: object, ...args: unknown[]) {
    const first = args[0] as string | { text: string };
    const text = typeof first === "string" ? first : first.text;
    if (/^(EXPLAIN|DECLARE|SAVEPOINT|BEGIN|ROLLBACK|RELEASE|SELECT set_config)/.test(text)) seen.push({ text, values: args[1], client: this });
    const swapped = replace?.(text);
    return original.apply(this, swapped === undefined ? args : [swapped]);
  } as never);
  return seen;
}

beforeAll(async () => {
  await adminQuery("DROP SCHEMA IF EXISTS qcg CASCADE");
  await adminQuery("CREATE SCHEMA qcg");
  await adminQuery("CREATE TABLE qcg.big AS SELECT g AS id, (g % 1000) AS grp, md5(g::text) AS note FROM generate_series(1, 200000) g");
  await adminQuery("ALTER TABLE qcg.big ADD PRIMARY KEY (id)");
  await adminQuery("CREATE TABLE qcg.secret AS SELECT 1 AS id");
  await adminQuery("ANALYZE qcg.big");
  await adminQuery("GRANT USAGE ON SCHEMA qcg TO fx_reader");
  await adminQuery("GRANT SELECT ON qcg.big TO fx_reader");
  conn = await adapter.connect({ url: READER_URL(), schema: "qcg" });
  schema = await adapter.introspect(conn);
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await conn.close();
  await adminQuery("DROP SCHEMA IF EXISTS qcg CASCADE");
});

describe("estimate", () => {
  it("accounts for a limit and reports what a step holds", async () => {
    const cheap = await adapter.estimate!(conn, compile(streamed), { timeoutMs: 3000 });
    expect(cheap.totalCost).toBeLessThan(10);
    expect(cheap.heldRows).toBe(0);
    const heavy = await adapter.estimate!(conn, compile(sorted), { timeoutMs: 3000 });
    expect(heavy.totalCost).toBeGreaterThanOrEqual(5000);
    expect(heavy.heldRows).toBeGreaterThanOrEqual(190_000);
    expect(heavy.nodes).toBeUndefined();
  });
  it("nodes: an index read and a sequential scan", async () => {
    const eq = (field: string, value: number | string) => spec({ dimensions: [dim("id")], filters: [{ field, op: "eq", value }] });
    const byKey = (await adapter.estimate!(conn, compile(eq("id", 5)), { timeoutMs: 3000, nodes: true })).nodes!;
    expect(byKey.some((n) => ["Index Scan", "Index Only Scan", "Bitmap Heap Scan"].includes(n.type) && n.relation === "big")).toBe(true);
    expect(byKey.some((n) => n.index === "big_pkey")).toBe(true);
    const scan = (await adapter.estimate!(conn, compile(eq("note", "x")), { timeoutMs: 3000, nodes: true })).nodes!;
    expect(scan.some((n) => n.type === "Seq Scan" && n.relation === "big")).toBe(true);
  });
  it("permission is the run's permission, and the connection stays usable", async () => {
    const admin = await adapter.connect({ url: adminUrl(DATA_DB), schema: "qcg" });
    const withSecret = await adapter.introspect(admin);
    await admin.close();
    const e = await rejects(adapter.estimate!(conn, adapter.compile(spec({ table: "secret", dimensions: [dim("id")] }), withSecret), { timeoutMs: 3000 }));
    expect(e.code).toBe("permission_denied");
    expect((await adapter.execute(conn, compile(streamed), { ...defaultLimits })).rowCount).toBe(10);
  });
  it("a forged query is refused and nothing is sent", async () => {
    const seen = record();
    const e = await rejects(adapter.estimate!(conn, { sql: "SELECT 1", params: [], columns: [] }, { timeoutMs: 3000 }));
    expect(e.code).toBe("invalid_compiled");
    expect(seen).toEqual([]);
  });
  it("a lock that blocks planning ends as timeout, and the connection is usable afterwards", async () => {
    const owner = await adapter.connect({ url: READER_URL(), schema: "fx" });
    const fx = await adapter.introspect(owner);
    const lock = await lockEvents();
    try {
      const t0 = Date.now();
      const e = await rejects(adapter.estimate!(owner, adapter.compile(Q_COUNT, fx), { timeoutMs: 500 }));
      expect(e.code).toBe("timeout");
      expect(Date.now() - t0).toBeLessThan(3000);
    } finally {
      await lock.release();
    }
    expect((await adapter.execute(owner, adapter.compile(Q_COUNT, FX_SCHEMA), { ...defaultLimits })).rows).toEqual([{ n: 12 }]);
    await owner.close();
  });
});

describe("the guard inside execute", () => {
  it("SECURITY: the statement is EXPLAIN (FORMAT JSON) of the DECLARE, same text and parameters, same READ ONLY transaction, never ANALYZE, and the query does not run", async () => {
    const q = (): Promise<{ seq_scan: string; seq_tup_read: string }[]> => adminQuery("SELECT seq_scan::text, seq_tup_read::text FROM pg_stat_user_tables WHERE relname = 'big'");
    const filtered = spec({ dimensions: [dim("id")], filters: [{ field: "note", op: "eq", value: "zzz" }], orderBy: [{ by: "id", dir: "asc" }] });
    const compiled = compile(filtered);
    await sleep(1500);
    const before = await q();
    const seen = record();
    // too expensive: only the EXPLAIN goes out, never the DECLARE
    expect((await rejects(adapter.execute(conn, compiled, guard(1, 0)))).code).toBe("too_expensive");
    expect(seen.some((s) => s.text.startsWith("DECLARE"))).toBe(false);
    const explain = seen.find((s) => s.text.startsWith("EXPLAIN"))!;
    expect(explain.text).toBe(`EXPLAIN (FORMAT JSON) DECLARE paneloom_cursor NO SCROLL CURSOR FOR ${compiled.sql}`);
    expect(explain.values).toEqual([...compiled.params]);
    // within the limits: EXPLAIN then DECLARE, one session, one READ ONLY transaction
    seen.length = 0;
    await adapter.execute(conn, compiled, guard(1e9, 0));
    const begin = seen.findIndex((s) => s.text === "BEGIN READ ONLY");
    const ex = seen.findIndex((s) => s.text.startsWith("EXPLAIN"));
    const decl = seen.findIndex((s) => s.text.startsWith("DECLARE"));
    expect(begin).toBeGreaterThanOrEqual(0);
    expect(begin).toBeLessThan(ex);
    expect(ex).toBeLessThan(decl);
    expect(seen[decl]!.text).toBe(`DECLARE paneloom_cursor NO SCROLL CURSOR FOR ${compiled.sql}`);
    expect(seen[decl]!.values).toEqual(seen[ex]!.values);
    expect(new Set(seen.slice(begin, decl + 1).map((s) => s.client)).size).toBe(1);
    for (const s of seen) expect(s.text.toUpperCase()).not.toContain("ANALYZE");
    expect(seen.filter((s) => s.text === "ROLLBACK").length).toBeGreaterThan(0);
    // the refused query read nothing: one run (the passed one) scanned the table, the refused one did not
    await sleep(1500);
    const after = await q();
    expect(Number(after[0]!.seq_scan) - Number(before[0]!.seq_scan)).toBe(1);
    // the estimate alone never scans
    vi.restoreAllMocks();
    await adapter.estimate!(conn, compiled, { timeoutMs: 3000 });
    await sleep(1500);
    expect((await q())[0]!.seq_scan).toBe(after[0]!.seq_scan);
    // and creates no cursor
    const c = new pg.Client({ connectionString: adminUrl(DATA_DB) });
    await c.connect();
    await c.query("BEGIN READ ONLY");
    await c.query(`EXPLAIN (FORMAT JSON) DECLARE paneloom_cursor NO SCROLL CURSOR FOR SELECT 1`);
    expect((await c.query("SELECT count(*)::int AS n FROM pg_cursors")).rows[0].n).toBe(0);
    await c.end();
  });
  it("refuses by cost and by rows, passes a limit that makes a cheap plan, off sends no EXPLAIN", async () => {
    const byCost = await rejects(adapter.execute(conn, compile(sorted), guard(1000, 0)));
    expect(byCost.details).toMatchObject({ reason: "cost", limit: 1000 });
    expect(Number(byCost.details!["estimated"])).toBeGreaterThan(1000);
    const byRows = await rejects(adapter.execute(conn, compile(sorted), guard(0, 100_000)));
    expect(byRows.details).toMatchObject({ reason: "rows", limit: 100_000 });
    expect(Number(byRows.details!["estimated"])).toBeGreaterThanOrEqual(100_000);
    for (const v of [byCost, byRows]) for (const text of [v.message, JSON.stringify(v), JSON.stringify(v.details)]) expect(text).not.toMatch(/big|Seq Scan|Sort|SELECT/);
    expect((await adapter.execute(conn, compile(streamed), guard(1000, 100_000))).rowCount).toBe(10);
    const seen = record();
    expect((await adapter.execute(conn, compile(sorted), guard(0, 0))).rowCount).toBe(10);
    expect((await adapter.execute(conn, compile(sorted), { ...defaultLimits })).rowCount).toBe(10);
    expect(seen.some((s) => s.text.startsWith("EXPLAIN") || s.text.startsWith("SAVEPOINT"))).toBe(false);
  });
  it("an estimate that cannot be read opens, and the DECLARE after the failed EXPLAIN works (the savepoint)", async () => {
    const events: GuardEvent[] = [];
    const onGuard = (e: GuardEvent) => events.push(e);
    record((t) => (t.startsWith("EXPLAIN") ? "SELECT 1/0" : undefined));
    expect((await adapter.execute(conn, compile(sorted), { ...guard(1, 0), onGuard })).rowCount).toBe(10);
    vi.restoreAllMocks();
    record((t) => (t.startsWith("EXPLAIN") ? "SELECT 'nope' AS \"QUERY PLAN\"" : undefined));
    expect((await adapter.execute(conn, compile(sorted), { ...guard(1, 0), onGuard: () => { throw new Error("boom"); } })).rowCount).toBe(10);
    vi.restoreAllMocks();
    record((t) => (t.startsWith("EXPLAIN") ? "SELECT 'nope' AS \"QUERY PLAN\"" : undefined));
    await adapter.execute(conn, compile(sorted), { ...guard(1, 0), onGuard });
    expect(events).toEqual([{ result: "unavailable", reason: "22012" }, { result: "unavailable", reason: "bad_json" }]);
  });
  it("the estimate times out as timeout, the query is not sent, and the connection is usable", async () => {
    const owner = await adapter.connect({ url: READER_URL(), schema: "fx" });
    const compiled = adapter.compile(Q_COUNT, await adapter.introspect(owner));
    const lock = await lockEvents();
    const seen = record();
    try {
      const t0 = Date.now();
      const e = await rejects(adapter.execute(owner, compiled, guard(1, 0, 500)));
      expect(e.code).toBe("timeout");
      expect(Date.now() - t0).toBeGreaterThanOrEqual(400);
      expect(Date.now() - t0).toBeLessThan(3000);
      expect(seen.some((s) => s.text.startsWith("DECLARE"))).toBe(false);
    } finally {
      await lock.release();
    }
    expect((await adapter.execute(owner, compiled, guard(1e9, 0))).rows).toEqual([{ n: 12 }]);
    await owner.close();
  });
  it("reports passed", async () => {
    const events: GuardEvent[] = [];
    await adapter.execute(conn, compile(streamed), { ...guard(1e6, 1e6), onGuard: (e) => events.push(e) });
    expect(events).toEqual([{ result: "passed" }]);
  });

  describe("guard.nodes", () => {
    const withNodes = (maxCost: number, maxRows: number): Limits => ({ ...defaultLimits, guard: { maxCost, maxRows, explainTimeoutMs: 3000, nodes: true } });
    it("the passed event carries the nodes of the one estimate, a full scan marked, and no second EXPLAIN is sent", async () => {
      const events: GuardEvent[] = [];
      const seen = record();
      await adapter.execute(conn, compile(streamed), { ...withNodes(1e9, 1e9), onGuard: (e) => events.push(e) });
      expect(seen.filter((x) => /^EXPLAIN/i.test(x.text))).toHaveLength(1);
      const nodes = (events[0] as { nodes?: { type: string; relation?: string; fullScan?: true }[] }).nodes!;
      expect(nodes.find((n) => n.relation === "big")).toMatchObject({ type: "Seq Scan", fullScan: true });
    });
    it("a refusal carries the nodes in its details, with the numbers unchanged", async () => {
      const without = await rejects(adapter.execute(conn, compile(sorted), guard(1, 0)));
      const err = await rejects(adapter.execute(conn, compile(sorted), withNodes(1, 0)));
      expect(err.code).toBe("too_expensive");
      const { nodes, ...rest } = err.details as Record<string, unknown>;
      expect(rest).toEqual(without.details);
      expect(Array.isArray(nodes) && nodes.length > 0).toBe(true);
      expect(without.details).not.toHaveProperty("nodes");
    });
    it("without nodes the event and the details are exactly what they were; a non-boolean is invalid_limits", async () => {
      const events: GuardEvent[] = [];
      await adapter.execute(conn, compile(streamed), { ...guard(1e9, 1e9), onGuard: (e) => events.push(e) });
      expect(events).toEqual([{ result: "passed" }]);
      const bad = { ...defaultLimits, guard: { maxCost: 1, maxRows: 0, explainTimeoutMs: 3000, nodes: "yes" } } as unknown as Limits;
      expect((await rejects(adapter.execute(conn, compile(streamed), bad))).code).toBe("invalid_limits");
    });
  });
});
