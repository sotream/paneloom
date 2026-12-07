import { DataError } from "../errors.js";
import { defaultLimits, type Connection, type DataSourceAdapter, type Schema } from "../types.js";
import { injectionCorpus } from "./corpus.js";
import { conformanceFixture, type ConformanceFixture } from "./fixture.js";

export type ConformanceSubject = {
  name: string;
  adapter: DataSourceAdapter<never>;
  setup(fixture: ConformanceFixture): Promise<{ config: unknown; teardown(): Promise<void> }>;
  blockQueries?(): Promise<{ release(): Promise<void> }>;
  attemptWrite?(connection: Connection): Promise<unknown>;
  badConfigs?: { config: unknown; secret?: string }[];
  /** The server creates an index for every foreign key (InnoDB does), so `childIndexed` is `true` for all of the fixture's relations, not only for the indexed one. */
  foreignKeysIndexed?: boolean;
};
export type ConformanceResult = {
  id: string;
  title: string;
  status: "passed" | "failed" | "skipped";
  error?: string;
  reason?: string;
};
export type ConformanceReport = {
  adapterType: string;
  ok: boolean;
  passed: number;
  failed: number;
  skipped: number;
  results: ConformanceResult[];
};

const CHECK_TIMEOUT_MS = 30_000;
const HOOK_TIMEOUT_MS = 10_000;

class Skip extends Error {}

type Spec = Record<string, unknown>;
const q = (over: Spec): Spec => ({ source: "x", table: "events", measures: [], dimensions: [], filters: [], orderBy: [], limit: 100, ...over });
const count = (over: Spec = {}) => q({ measures: [{ agg: "count", alias: "n" }], limit: 1, ...over });
const dim = (field: string, alias = field, extra: Spec = {}) => ({ field, alias, ...extra });

function same(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= 1e-9;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (typeof a === "object" && typeof b === "object" && a !== null && b !== null) {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => k in b && same((a as Spec)[k], (b as Spec)[k]));
  }
  return a === b;
}
const show = (v: unknown) => JSON.stringify(v);
function expectEqual(actual: unknown, expected: unknown, what: string): void {
  if (!same(actual, expected)) throw new Error(`${what}: expected ${show(expected)}, got ${show(actual)}`);
}
async function expectDataError(fn: () => unknown, code: string | string[], what: string): Promise<DataError> {
  const codes = Array.isArray(code) ? code : [code];
  try {
    await fn();
  } catch (err) {
    if (err instanceof DataError && codes.includes(err.code)) return err;
    throw new Error(`${what}: expected ${codes.join(" or ")}, got ${err instanceof DataError ? err.code : String(err instanceof Error ? err.name : err)}`, { cause: err });
  }
  throw new Error(`${what}: expected ${codes.join(" or ")}, but it succeeded`);
}
const oneLine = (e: unknown) => String(e instanceof Error ? e.message : e).replace(/\s+/g, " ").slice(0, 300);

function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${what} did not finish within ${ms / 1000} seconds`)), ms);
    p.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });
}

export async function runConformance(subject: ConformanceSubject): Promise<ConformanceReport> {
  const s = subject as Partial<ConformanceSubject> | null;
  if (typeof s !== "object" || s === null || typeof s.adapter !== "object" || s.adapter === null || typeof s.setup !== "function")
    throw new DataError("invalid_config", "The subject needs an adapter and a setup function.");
  const adapter = s.adapter as DataSourceAdapter<unknown>;

  const results: ConformanceResult[] = [];
  let conn: Connection | undefined;
  let config: unknown;
  let setupError: string | undefined;
  let env: { config: unknown; teardown(): Promise<void> } | undefined;
  try {
    env = await withTimeout(s.setup(conformanceFixture), 120_000, "setup");
    config = env.config;
    conn = await withTimeout(adapter.connect(config), CHECK_TIMEOUT_MS, "connect");
  } catch (err) {
    setupError = `setup or connect failed: ${oneLine(err)}`;
  }

  let schemaPromise: Promise<Schema> | undefined;
  const schema = (): Promise<Schema> => {
    if (!conn) return Promise.reject(new Error(setupError ?? "no connection"));
    schemaPromise ??= withTimeout(Promise.resolve(adapter.introspect(conn)), CHECK_TIMEOUT_MS, "introspect");
    return schemaPromise;
  };
  // the schema with relations, for the join checks: an adapter that lists none has them skipped, as one without `estimate` has the estimate checks
  let relationPromise: Promise<Schema> | undefined;
  const joinSchema = (): Promise<Schema> => {
    if (!conn) return Promise.reject(new Error(setupError ?? "no connection"));
    relationPromise ??= withTimeout(Promise.resolve(adapter.introspect(conn, { relations: true })), CHECK_TIMEOUT_MS, "introspect");
    return relationPromise.then((sc) => {
      if (!Array.isArray(sc.relations)) throw new Skip("the adapter lists no relations");
      return sc;
    });
  };
  const joined = async (spec: Spec, options?: Parameters<typeof adapter.compile>[2]) => adapter.execute(conn!, adapter.compile(spec, await joinSchema(), options), { ...defaultLimits });
  const run = async (spec: Spec | unknown, limits = defaultLimits) => {
    const sc = await schema();
    return adapter.execute(conn!, adapter.compile(spec, sc), { ...limits });
  };
  const rowsOf = async (spec: Spec, limits = defaultLimits) => (await run(spec, limits)).rows;
  const intact = async () => {
    expectEqual(await rowsOf(count()), [{ n: 12 }], "events row count");
    expectEqual(await rowsOf(count({ table: "accounts" })), [{ n: 2 }], "accounts row count");
  };

  type Check = { id: string; title: string; fn: () => Promise<void> };
  const checks: Check[] = [
    { id: "introspect.shape", title: "introspection lists the fixture", fn: async () => {
      const sc = await schema();
      for (const t of conformanceFixture.tables) {
        const got = sc.tables.find((x) => x.name === t.name);
        if (!got) throw new Error(`table ${t.name} is missing`);
        expectEqual(got.columns.map((c) => ({ name: c.name, type: c.type, nullable: c.nullable })), t.columns, `columns of ${t.name}`);
      }
      if (JSON.stringify(sc).includes('"samples"')) throw new Error("samples appear although none were requested");
    } },
    { id: "introspect.signals", title: "data checks are counts and flags, and only with signals", fn: async () => {
      const bare = JSON.stringify(await schema());
      for (const k of ["rows", "rowsMore", "unique", "duplicates", "hasNegative", "hasZero"]) if (bare.includes(`"${k}"`)) throw new Error(`${k} appears without signals`);
      const sc = await adapter.introspect(conn!, { signals: true });
      const col = (t: string, c: string) => sc.tables.find((x) => x.name === t)?.columns.find((x) => x.name === c);
      expectEqual(sc.tables.find((t) => t.name === "events")?.rows, 12, "events rows");
      if (sc.tables.some((t) => t.rowsMore !== undefined)) throw new Error("rowsMore on a small table");
      expectEqual(col("events", "id")?.unique, true, "events.id unique");
      expectEqual(col("tickets", "ticket_no")?.duplicates, 1, "tickets.ticket_no duplicates");
      if (col("tickets", "ticket_no")?.unique !== undefined) throw new Error("a column with duplicates is unique");
      expectEqual(col("events", "amount")?.hasNegative, true, "events.amount hasNegative");
      expectEqual(col("events", "amount")?.hasZero, true, "events.amount hasZero");
      if (col("events", "kind")?.hasNegative !== undefined || col("customers", "region")?.unique !== undefined) throw new Error("a data check on a column that gets none");
      if (col("orders", "customer_id")?.duplicates !== undefined || col("orders", "customer_id")?.unique !== undefined) throw new Error("a reference column is reported");
    } },
    { id: "introspect.samples", title: "samples are bounded and redactable", fn: async () => {
      const sampled = await adapter.introspect(conn!, { samples: 3 });
      const kind = sampled.tables.find((t) => t.name === "events")?.columns.find((c) => c.name === "kind")?.samples;
      if (!kind || kind.length !== 3 || new Set(kind).size !== 3 || !kind.every((v) => ["signup", "purchase", "refund"].includes(String(v))))
        throw new Error(`events.kind samples are wrong: ${show(kind)}`);
      for (const t of sampled.tables) for (const c of t.columns) if (c.samples?.includes(null as never)) throw new Error("a sample is null");
      const red = await adapter.introspect(conn!, { samples: 3, redactColumns: ["events.note"] });
      const note = red.tables.find((t) => t.name === "events")?.columns.find((c) => c.name === "note");
      if (note?.redacted !== true || note.hiddenBy !== "setting" || note.samples !== undefined) throw new Error("events.note is not redacted");
    } },
    { id: "compile.shape", title: "compile output is well formed", fn: async () => {
      const c = adapter.compile(count(), await schema());
      if (typeof c.sql !== "string" || !Array.isArray(c.params)) throw new Error("sql or params are missing");
      expectEqual(c.columns, [{ alias: "n", kind: "measure", type: "number" }], "columns");
    } },
    { id: "compile.rejects-unknown", title: "unknown names are refused", fn: async () => {
      const sc = await schema();
      await expectDataError(() => adapter.compile(count({ table: "nope" }), sc), "unknown_table", "unknown table");
      await expectDataError(() => adapter.compile(q({ dimensions: [dim("nope")] }), sc), "unknown_column", "unknown column");
      await expectDataError(() => adapter.compile(count({ orderBy: [{ by: "missing", dir: "asc" }] }), sc), "unknown_alias", "unknown alias");
    } },
    { id: "compile.unsupported-capability", title: "missing capabilities are refused", fn: async () => {
      const cap = adapter.capabilities;
      const specs: Spec[] = [];
      for (const agg of ["count", "count_distinct", "sum", "avg", "min", "max"])
        if (!cap.aggregations.includes(agg)) specs.push(q({ measures: [agg === "count" ? { agg, alias: "m" } : { agg, field: "amount", alias: "m" }] }));
      const ops: Record<string, Spec> = {
        eq: { field: "kind", op: "eq", value: "a" }, neq: { field: "kind", op: "neq", value: "a" },
        gt: { field: "amount", op: "gt", value: 1 }, gte: { field: "amount", op: "gte", value: 1 },
        lt: { field: "amount", op: "lt", value: 1 }, lte: { field: "amount", op: "lte", value: 1 },
        contains: { field: "note", op: "contains", value: "a" }, starts_with: { field: "note", op: "starts_with", value: "a" },
        in: { field: "kind", op: "in", value: ["a"] }, not_in: { field: "kind", op: "not_in", value: ["a"] },
        between: { field: "amount", op: "between", value: [1, 2] }, is_null: { field: "note", op: "is_null" }, is_not_null: { field: "note", op: "is_not_null" },
      };
      for (const [op, f] of Object.entries(ops)) if (!cap.operators.includes(op)) specs.push(count({ filters: [f] }));
      for (const b of ["hour", "day", "week", "month", "quarter", "year"])
        if (!cap.buckets.includes(b)) specs.push(count({ dimensions: [dim("happened_at", "t", { bucket: b })] }));
      if (specs.length === 0) throw new Skip("the adapter supports the whole QuerySpec vocabulary");
      const sc = await schema();
      for (const sp of specs) await expectDataError(() => adapter.compile(sp, sc), "unsupported_capability", "unsupported feature");
    } },
    { id: "compile.parameters-only", title: "values are parameters", fn: async () => {
      const sc = await schema();
      const sentinel = "sentinel-value-7c1";
      for (const f of [{ field: "kind", op: "eq", value: sentinel }, { field: "note", op: "contains", value: sentinel }, { field: "kind", op: "in", value: [sentinel] }]) {
        const c = adapter.compile(count({ filters: [f] }), sc);
        if (c.sql.includes(sentinel)) throw new Error(`the ${f.op} value is in the SQL text`);
        if (!JSON.stringify(c.params).includes(sentinel)) throw new Error(`the ${f.op} value is not in params`);
      }
    } },
    { id: "compile.injection-corpus", title: "the injection corpus is harmless", fn: async () => {
      const sc = await schema();
      for (const e of injectionCorpus) {
        if ("code" in e.expect) {
          const err = await expectDataError(() => adapter.compile(e.spec, sc), e.expect.code, e.id);
          if (err.path !== e.expect.path) throw new Error(`${e.id}: expected path ${show(e.expect.path)}, got ${show(err.path)}`);
        } else {
          const compiled = adapter.compile(e.spec, sc);
          // values are parameters: no payload text may appear in the SQL
          const filters = (e.spec as { filters?: { value?: unknown }[] }).filters ?? [];
          for (const v of filters.flatMap((f) => (Array.isArray(f.value) ? f.value : [f.value])))
            if (typeof v === "string" && v.length >= 3 && compiled.sql.includes(v)) throw new Error(`${e.id}: a filter value is in the SQL text`);
          const res = await adapter.execute(conn!, compiled, { ...defaultLimits });
          expectEqual(res.rows, e.expect.rows, e.id);
        }
      }
      await intact();
    } },
    { id: "compile.distinct", title: "the distinct option makes limit count distinct rows", fn: async () => {
      const sc = await schema();
      const kinds = q({ dimensions: [dim("kind")], orderBy: [{ by: "kind", dir: "asc" }], limit: 10 });
      const out = (spec: Spec, limit?: number) => adapter.execute(conn!, adapter.compile({ ...spec, ...(limit && { limit }) }, sc, { distinct: true }), { ...defaultLimits });
      expectEqual((await out(kinds)).rows, [{ kind: "purchase" }, { kind: "refund" }, { kind: "signup" }], "distinct kinds");
      expectEqual((await out(kinds, 2)).rows, [{ kind: "purchase" }, { kind: "refund" }], "distinct kinds, limit 2 counts values");
      const nulls = q({ dimensions: [dim("note")], orderBy: [{ by: "note", dir: "asc" }], limit: 100 });
      const noted = (await out(nulls)).rows;
      if (noted.filter((r) => r["note"] === null).length !== 1) throw new Error(`a null is not one row: ${show(noted)}`);
      expectEqual((await rowsOf(q({ dimensions: [dim("kind")], limit: 100 }))).length, 12, "without the option the rows stay records");
      // an order by something that is not in the select list is still refused, with the option too
      await expectDataError(async () => adapter.compile(q({ dimensions: [dim("kind")], orderBy: [{ by: "amount", dir: "asc" }] }), sc, { distinct: true }), "unknown_alias", "order by a column that is not selected");
      // one row more than the limit, to tell whether more exist
      const asked = (await adapter.execute(conn!, adapter.compile({ ...kinds, limit: 2 }, sc, { distinct: true, extraRow: true }), { ...defaultLimits })).rows;
      expectEqual(asked, [{ kind: "purchase" }, { kind: "refund" }, { kind: "signup" }], "limit 2 with the extra row: 3 rows");
      // with a measure the option changes nothing
      const grouped = q({ dimensions: [dim("kind")], measures: [{ agg: "count", alias: "n" }], orderBy: [{ by: "kind", dir: "asc" }] });
      expectEqual(adapter.compile(grouped, sc, { distinct: true }).sql, adapter.compile(grouped, sc).sql, "a measure: same SQL");
    } },
    { id: "execute.results", title: "results are right", fn: async () => {
      const cases: [string, Spec, unknown][] = [
        ["A", count(), [{ n: 12 }]],
        ["B", q({ dimensions: [dim("kind")], measures: [{ agg: "count", alias: "n" }], orderBy: [{ by: "n", dir: "desc" }, { by: "kind", dir: "asc" }] }),
          [{ kind: "purchase", n: 5 }, { kind: "signup", n: 5 }, { kind: "refund", n: 2 }]],
        ["C", q({ dimensions: [dim("happened_at", "month", { bucket: "month" })], measures: [{ agg: "count", alias: "n" }], orderBy: [{ by: "month", dir: "asc" }] }),
          [3, 4, 4, 1].map((n, i) => ({ month: `2026-0${i + 1}-01T00:00:00.000Z`, n }))],
        ["D", q({ measures: [{ agg: "sum", field: "amount", alias: "total" }, { agg: "min", field: "amount", alias: "lo" }, { agg: "max", field: "amount", alias: "hi" }], limit: 1 }),
          [{ total: 689.24, lo: -20, hi: 300 }]],
        ["E", q({ dimensions: [dim("id")], filters: [{ field: "ok", op: "eq", value: false }], orderBy: [{ by: "id", dir: "asc" }] }), [{ id: 4 }, { id: 6 }, { id: 9 }]],
        ["F", q({ dimensions: [dim("id")], filters: [{ field: "amount", op: "between", value: [10, 100] }], orderBy: [{ by: "id", dir: "asc" }] }),
          [1, 2, 3, 5, 11, 12].map((id) => ({ id }))],
        // a date-only value on a timestamp column names the whole day: row 7 is at 23:59:59 on 2026-02-28
        ["J1", q({ dimensions: [dim("id")], filters: [{ field: "happened_at", op: "between", value: ["2026-02-01", "2026-02-28"] }], orderBy: [{ by: "id", dir: "asc" }] }), [4, 5, 6, 7].map((id) => ({ id }))],
        ["J2", count({ filters: [{ field: "happened_at", op: "lte", value: "2026-02-28" }] }), [{ n: 7 }]],
        ["J3", count({ filters: [{ field: "happened_at", op: "gt", value: "2026-02-28" }] }), [{ n: 5 }]],
        ["G1", count({ filters: [{ field: "kind", op: "in", value: ["refund", "signup"] }] }), [{ n: 7 }]],
        ["G2", count({ filters: [{ field: "kind", op: "not_in", value: ["signup"] }] }), [{ n: 7 }]],
        ["H1", count({ filters: [{ field: "note", op: "is_null" }] }), [{ n: 5 }]],
        ["H2", count({ filters: [{ field: "note", op: "is_not_null" }] }), [{ n: 7 }]],
        ["I1", q({ measures: [{ agg: "count_distinct", field: "kind", alias: "k" }], limit: 1 }), [{ k: 3 }]],
      ];
      for (const [name, spec, expected] of cases) expectEqual(await rowsOf(spec), expected, `query ${name}`);
      const avg = (await rowsOf(q({ measures: [{ agg: "avg", field: "amount", alias: "a" }], limit: 1 })))[0]?.["a"];
      if (typeof avg !== "number" || Math.abs(avg - 57.436667) > 1e-6) throw new Error(`query I2: average is ${show(avg)}`);
    } },
    { id: "execute.null-order", title: "NULL sorts last, ascending and descending", fn: async () => {
      // `events.note` has five NULLs (ids 2, 5, 8, 10, 12); the order of the non-null values follows the collation and is not checked
      for (const dir of ["asc", "desc"] as const) {
        const rows = await rowsOf(q({ dimensions: [dim("id"), dim("note")], orderBy: [{ by: "note", dir }, { by: "id", dir: "asc" }] }));
        expectEqual(rows.map((r) => r["note"] === null), [...Array<boolean>(7).fill(false), ...Array<boolean>(5).fill(true)], `NULL notes last, ${dir}`);
        expectEqual(rows.slice(7).map((r) => r["id"]), [2, 5, 8, 10, 12], `the NULL rows keep the second key, ${dir}`);
        const grouped = await rowsOf(q({ dimensions: [dim("note")], measures: [{ agg: "count", alias: "n" }], orderBy: [{ by: "note", dir }] }));
        expectEqual(grouped.length, 8, `groups of note, ${dir}`);
        expectEqual(grouped.at(-1), { note: null, n: 5 }, `the NULL group is last, ${dir}`);
      }
    } },
    { id: "execute.buckets", title: "the six buckets cut at the same instants", fn: async () => {
      // UTC; the week starts on Monday, so a Sunday belongs to the week that began the Monday before
      const at = (days: string[], n: number[] = days.map(() => 1), time = "T00:00:00.000Z") => days.map((d, i) => ({ t: d + time, n: n[i] }));
      const expected: Record<string, unknown> = {
        hour: ["2026-01-05T10", "2026-01-20T12", "2026-01-21T09", "2026-02-02T16", "2026-02-14T08", "2026-02-15T11", "2026-02-28T23", "2026-03-01T00", "2026-03-10T10", "2026-03-11T13", "2026-03-31T22", "2026-04-01T00"]
          .map((h) => ({ t: `${h}:00:00.000Z`, n: 1 })),
        day: at(["2026-01-05", "2026-01-20", "2026-01-21", "2026-02-02", "2026-02-14", "2026-02-15", "2026-02-28", "2026-03-01", "2026-03-10", "2026-03-11", "2026-03-31", "2026-04-01"]),
        week: at(["2026-01-05", "2026-01-19", "2026-02-02", "2026-02-09", "2026-02-23", "2026-03-09", "2026-03-30"], [1, 2, 1, 2, 2, 2, 2]),
        month: at(["2026-01-01", "2026-02-01", "2026-03-01", "2026-04-01"], [3, 4, 4, 1]),
        quarter: at(["2026-01-01", "2026-04-01"], [11, 1]),
        year: at(["2026-01-01"], [12]),
      };
      for (const [bucket, rows] of Object.entries(expected))
        expectEqual(await rowsOf(q({ dimensions: [dim("happened_at", "t", { bucket })], measures: [{ agg: "count", alias: "n" }], orderBy: [{ by: "t", dir: "asc" }] })), rows, `bucket ${bucket}`);
    } },
    { id: "execute.types", title: "values are mapped", fn: async () => {
      const spec = q({ dimensions: ["id", "amount", "happened_at", "ok", "note"].map((f) => dim(f)), orderBy: [{ by: "id", dir: "asc" }], limit: 2 });
      const res = await run(spec);
      expectEqual(res.rows, [
        { id: 1, amount: 10.5, happened_at: "2026-01-05T10:00:00.000Z", ok: true, note: "first" },
        { id: 2, amount: 20, happened_at: "2026-01-20T12:30:00.000Z", ok: true, note: null },
      ], "rows");
      expectEqual(res.columns.map((c) => c.type), ["number", "number", "timestamp", "boolean", "text"], "column types");
    } },
    { id: "execute.row-cap", title: "the row cap holds", fn: async () => {
      const raw = (limit: number) => q({ dimensions: [dim("id")], orderBy: [{ by: "id", dir: "asc" }], limit });
      const a = await run(raw(100), { timeoutMs: 5000, maxRows: 3 });
      expectEqual(a.rows, [{ id: 1 }, { id: 2 }, { id: 3 }], "capped rows");
      if (a.truncated !== true || a.rowCount !== 3) throw new Error("truncated should be true with rowCount 3");
      const b = await run(raw(100), { timeoutMs: 5000, maxRows: 12 });
      if (b.rows.length !== 12 || b.truncated) throw new Error("12 rows and not truncated expected");
      const c = await run(raw(5), { timeoutMs: 5000, maxRows: 12 });
      if (c.rows.length !== 5 || c.truncated) throw new Error("5 rows and not truncated expected");
    } },
    { id: "execute.timeout", title: "the time limit holds", fn: async () => {
      if (!s.blockQueries) throw new Skip("the subject has no blockQueries hook");
      const compiled = adapter.compile(count(), await schema());
      const block = await withTimeout(s.blockQueries(), HOOK_TIMEOUT_MS, "blockQueries");
      try {
        const t0 = Date.now();
        // bounded here, so the lock is always released below even if the adapter ignores its time limit
        await withTimeout(expectDataError(() => adapter.execute(conn!, compiled, { timeoutMs: 500, maxRows: 10 }), "timeout", "blocked query"), HOOK_TIMEOUT_MS, "the blocked query");
        const dt = Date.now() - t0;
        if (dt < 400 || dt > 3000) throw new Error(`the timeout fired after ${dt} ms`);
      } finally {
        await withTimeout(block.release(), HOOK_TIMEOUT_MS, "release").catch(() => undefined);
      }
    } },
    { id: "execute.cancel", title: "cancel works", fn: async () => {
      if (!s.blockQueries) throw new Skip("the subject has no blockQueries hook");
      const compiled = adapter.compile(count(), await schema());
      const block = await withTimeout(s.blockQueries(), HOOK_TIMEOUT_MS, "blockQueries");
      try {
        const ac = new AbortController();
        const pending = adapter.execute(conn!, compiled, { timeoutMs: 60_000, maxRows: 10, signal: ac.signal });
        const settled = pending.then(() => undefined, (e: unknown) => e);
        await new Promise((r) => setTimeout(r, 300));
        const t0 = Date.now();
        ac.abort();
        const outcome = await withTimeout(settled, 3000, "the cancelled query");
        if (!(outcome instanceof DataError) || outcome.code !== "cancelled") throw new Error(`expected cancelled, got ${outcome instanceof DataError ? outcome.code : show(outcome)}`);
        if (Date.now() - t0 > 3000) throw new Error("cancel took too long");
      } finally {
        await withTimeout(block.release(), HOOK_TIMEOUT_MS, "release").catch(() => undefined);
      }
    } },
    { id: "execute.reusable", title: "the connection survives", fn: async () => {
      expectEqual(await rowsOf(count()), [{ n: 12 }], "count after timeout and cancel");
    } },
    { id: "introspect.relations", title: "introspection lists the foreign keys that joins may use", fn: async () => {
      const plain = await schema();
      if ("relations" in plain) throw new Error("relations appear although none were requested");
      const sc = await joinSchema();
      const names = new Set(conformanceFixture.tables.map((t) => t.name));
      // only the fixture's tables: another test may have added a table to the schema
      const of = (x: Schema) => (x.relations ?? []).filter((r) => names.has(r.from) && names.has(r.to));
      const expected = conformanceFixture.relations.map((r) => ({ ...r, childIndexed: s.foreignKeysIndexed === true ? true : r.childIndexed }));
      expectEqual(of(sc), expected, "the relations of the fixture");
      // a hidden key column, either side, takes its relation away without a word
      const hidden = async (redactColumns: string[]) => {
        const got = await adapter.introspect(conn!, { relations: true, redactColumns });
        const flagged = new Set(got.tables.flatMap((t) => t.columns.filter((c) => c.redacted).map((c) => `${t.name}.${c.name}`)));
        for (const r of got.relations ?? [])
          for (const c of r.columns) if (flagged.has(`${r.from}.${c.from}`) || flagged.has(`${r.to}.${c.to}`)) throw new Error("a relation has a hidden key column");
        return got;
      };
      const noCustomer = await hidden(["orders.customer_id"]);
      expectEqual(of(noCustomer).map((r) => r.name), ["orders_billing_fk", "orders_shipping_fk"], "relations with orders.customer_id hidden");
      if (JSON.stringify(noCustomer.relations).includes("orders_customer_fk")) throw new Error("the relation of a hidden key is named");
      expectEqual(of(await hidden(["*.id"])), [], "relations with every id hidden");
    } },
    { id: "compile.joins", title: "joins follow the relations of the schema and nothing else", fn: async () => {
      const sc = await joinSchema();
      const orders = (over: Spec) => q({ table: "orders", measures: [{ agg: "count", alias: "n" }], limit: 10, ...over });
      const c = adapter.compile(orders({ joins: [{ table: "customers" }], dimensions: [dim("region", "region", { table: "customers" })] }), sc);
      if (!/\bLEFT JOIN\b/i.test(c.sql) || /\b(INNER|RIGHT|FULL|CROSS|NATURAL|USING)\b/i.test(c.sql)) throw new Error("the join is not a LEFT JOIN");
      if (/orders_customer_fk/.test(c.sql)) throw new Error("a relation name is in the SQL");
      const two = adapter.compile(orders({ joins: [{ table: "addresses", as: "billing", via: "orders_billing_fk" }, { table: "addresses", as: "shipping", via: "orders_shipping_fk" }] }), sc);
      if (!two.sql.includes("billing") || !two.sql.includes("shipping") || /_fk/.test(two.sql)) throw new Error("two names for one table are not written as two joins, or a via is in the SQL");
      const cases: [string, Spec, string, string | undefined][] = [
        ["join_no_relation", orders({ joins: [{ table: "accounts" }] }), "join_no_relation", "/joins/0"],
        ["join_ambiguous", orders({ joins: [{ table: "addresses" }] }), "join_ambiguous", "/joins/0"],
        ["join_fan_out", q({ table: "customers", joins: [{ table: "orders" }], measures: [{ agg: "count", alias: "n" }] }), "join_fan_out", "/joins/0"],
        ["join_alias", orders({ joins: [{ table: "customers", as: "orders" }] }), "join_alias", "/joins/0"],
        ["unknown join table", orders({ joins: [{ table: "nope" }] }), "unknown_table", "/joins/0/table"],
        ["a reference to a table that is not joined", orders({ dimensions: [dim("region", "r", { table: "customers" })] }), "unknown_table", "/dimensions/0/table"],
      ];
      for (const [what, spec, code, path] of cases) {
        const err = await expectDataError(() => adapter.compile(spec, sc), code, what);
        if (err.path !== path) throw new Error(`${what}: expected path ${show(path)}, got ${show(err.path)}`);
      }
      const two2 = orders({ joins: [{ table: "customers" }, { table: "addresses", as: "billing", via: "orders_billing_fk" }] });
      await expectDataError(() => adapter.compile(two2, sc, { maxJoins: 1 }), "join_limit", "a join over maxJoins");
      await expectDataError(() => adapter.compile(two2, sc, { maxJoins: 0 }), "join_disabled", "joins turned off");
    } },
    { id: "execute.joins", title: "a joined query returns the rows of its tables", fn: async () => {
      const byRegion = q({ table: "orders", joins: [{ table: "customers" }], dimensions: [dim("region", "region", { table: "customers" })], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], orderBy: [{ by: "region", dir: "asc" }] });
      // the NULL key and the orphan have no customer: their rows stay, with an empty region, last
      expectEqual((await joined(byRegion)).rows, [{ region: "EU", revenue: 90 }, { region: "US", revenue: 30 }, { region: null, revenue: 90 }], "revenue by the region of the customer");
      const cities = q({
        table: "orders", joins: [{ table: "addresses", as: "billing", via: "orders_billing_fk" }, { table: "addresses", as: "shipping", via: "orders_shipping_fk" }],
        dimensions: [dim("city", "billed", { table: "billing" }), dim("city", "shipped", { table: "shipping" })], measures: [{ agg: "count", alias: "n" }],
        orderBy: [{ by: "billed", dir: "asc" }, { by: "shipped", dir: "asc" }],
      });
      expectEqual((await joined(cities)).rows, [
        { billed: "Austin", shipped: "Austin", n: 2 }, { billed: "Berlin", shipped: "Berlin", n: 1 }, { billed: "Berlin", shipped: "Paris", n: 1 },
        { billed: "Paris", shipped: "Berlin", n: 1 }, { billed: "Paris", shipped: "Paris", n: 1 },
      ], "orders by billing and shipping city");
      // `id` is a column of both tables: a reference reads the table it names
      const ids = q({ table: "orders", joins: [{ table: "customers" }], dimensions: [dim("id", "oid"), dim("id", "cid", { table: "customers" })], orderBy: [{ by: "oid", dir: "asc" }] });
      expectEqual((await joined(ids)).rows, [[1, 1], [2, 1], [3, 2], [4, null], [5, null], [6, 3]].map(([oid, cid]) => ({ oid, cid })), "the id of the order and of the customer");
    } },
    { id: "execute.join-row-count", title: "a join never changes the rows of the base table", fn: async () => {
      const totals = (over: Spec = {}) => q({ table: "orders", measures: [{ agg: "count", alias: "n" }, { agg: "sum", field: "amount", alias: "total" }], limit: 1, ...over });
      const plain = (await joined(totals())).rows;
      expectEqual(plain, [{ n: 6, total: 210 }], "orders without a join");
      for (const joins of [
        [{ table: "customers" }],
        [{ table: "addresses", as: "billing", via: "orders_billing_fk" }, { table: "addresses", as: "shipping", via: "orders_shipping_fk" }],
        [{ table: "customers" }, { table: "addresses", as: "billing", via: "orders_billing_fk" }],
      ]) expectEqual((await joined(totals({ joins }))).rows, plain, `orders with ${joins.length} join(s): the NULL key and the orphan row are still counted`);
      // a condition on a joined column removes the base rows that have no match, as it reads (it is in WHERE, not in ON)
      const eu = totals({ joins: [{ table: "customers" }], filters: [{ field: "region", table: "customers", op: "eq", value: "EU" }] });
      expectEqual((await joined(eu)).rows, [{ n: 3, total: 90 }], "orders of customers in the EU");
      const none = totals({ joins: [{ table: "customers" }], filters: [{ field: "region", table: "customers", op: "is_null" }] });
      expectEqual((await joined(none)).rows, [{ n: 2, total: 90 }], "orders whose customer region is empty or missing");
    } },
    { id: "estimate.shape", title: "estimate gives a plan of the query without running it", fn: async () => {
      if (typeof adapter.estimate !== "function") throw new Skip("the adapter has no estimate");
      const sc = await schema();
      const estimate = adapter.estimate.bind(adapter);
      for (const spec of [count(), q({ dimensions: [dim("id")], limit: 5 })]) {
        const compiled = adapter.compile(spec, sc);
        const plain = await estimate(conn!, compiled, { timeoutMs: 5000 });
        // `totalCost` may be absent (an adapter that gives no cost); every number that is present must be finite and not negative
        for (const k of ["totalCost", "planRows", "heldRows"] as const) {
          const v = plain[k];
          if (k === "totalCost" && v === undefined) continue;
          if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new Error(`${k} is not a finite, non-negative number: ${show(v)}`);
        }
        if ("nodes" in plain && plain.nodes !== undefined) throw new Error("nodes are present without options.nodes");
        const withNodes = await estimate(conn!, compiled, { timeoutMs: 5000, nodes: true });
        if (!Array.isArray(withNodes.nodes) || withNodes.nodes.length === 0 || !withNodes.nodes.every((n) => typeof n.type === "string" && n.rows >= 0 && n.cost >= 0 && Number.isInteger(n.depth)))
          throw new Error(`nodes are not a list of { type, rows, cost, depth }: ${show(withNodes.nodes)}`);
      }
      const forged = { sql: "DELETE FROM events", params: [], columns: [] };
      await expectDataError(() => estimate(conn!, forged, { timeoutMs: 5000 }), ["invalid_compiled", "not_a_select"], "forged query");
      await intact();
    } },
    { id: "estimate.guard", title: "execute refuses a query over the guard and runs one within it", fn: async () => {
      if (typeof adapter.estimate !== "function") throw new Skip("the adapter has no estimate");
      const sc = await schema();
      const sorted = adapter.compile(q({ dimensions: [dim("id"), dim("note")], orderBy: [{ by: "note", dir: "asc" }], limit: 5 }), sc);
      // both limits are set: an adapter that gives no cost (MariaDB) is refused for the rows it must hold, the others for either
      const guard = (limit: number) => ({ ...defaultLimits, guard: { maxCost: limit, maxRows: limit, explainTimeoutMs: 5000 } });
      await expectDataError(() => adapter.execute(conn!, sorted, guard(1)), "too_expensive", "a sorted query over a limit of 1");
      const res = await adapter.execute(conn!, sorted, guard(1_000_000_000));
      expectEqual(res.rowCount, 5, "a query within the limit");
    } },
    { id: "readonly.forged-compiled", title: "forged queries are refused", fn: async () => {
      for (const sql of ["DELETE FROM events", "SELECT 1; DROP TABLE events"]) {
        const forged = { sql, params: [], columns: [] };
        await expectDataError(() => adapter.execute(conn!, forged, { ...defaultLimits }), ["invalid_compiled", "not_a_select"], "forged query");
        await expectDataError(() => adapter.execute(conn!, Object.freeze({ ...forged }), { ...defaultLimits }), ["invalid_compiled", "not_a_select"], "frozen forged query");
      }
      await intact();
    } },
    { id: "readonly.write-forms", title: "the query language has no write", fn: async () => {
      const sc = await schema();
      const specs: Spec[] = [
        ...["delete", "insert", "update", "drop", "truncate"].map((agg) => count({ measures: [{ agg, alias: "n" }] })),
        count({ filters: [{ field: "kind", op: "delete", value: "a" }] }),
        ...["sql", "returning", "into"].map((k) => count({ [k]: "x" })),
      ];
      for (const sp of specs) await expectDataError(() => adapter.compile(sp, sc), "invalid_query", "write form");
    } },
    { id: "readonly.attempt-write", title: "the source refuses writes", fn: async () => {
      if (!s.attemptWrite) throw new Skip("the subject has no attemptWrite hook");
      let accepted = false;
      try {
        await s.attemptWrite(conn!);
        accepted = true;
      } catch {
        // rejected: expected
      }
      if (accepted) throw new Error("the write attempt was accepted");
      await intact();
    } },
    { id: "connect.invalid", title: "bad configurations fail safely", fn: async () => {
      if (!s.badConfigs || s.badConfigs.length === 0) throw new Skip("the subject has no badConfigs");
      for (const b of s.badConfigs) {
        const err = await expectDataError(() => adapter.connect(b.config), ["connection_failed", "invalid_config"], "bad configuration");
        if (b.secret !== undefined && (err.message.includes(b.secret) || JSON.stringify(err).includes(b.secret)))
          throw new Error("the error text contains the secret");
      }
    } },
    { id: "close.idempotent", title: "close can be repeated", fn: async () => {
      const second = await adapter.connect(config);
      await second.close();
      await second.close();
      await expectDataError(async () => adapter.execute(second, adapter.compile(count(), await schema()), { ...defaultLimits }), "connection_closed", "execute after close");
    } },
  ];

  for (const c of checks) {
    if (setupError) {
      results.push({ id: c.id, title: c.title, status: "failed", error: setupError });
      continue;
    }
    try {
      await withTimeout(c.fn(), CHECK_TIMEOUT_MS, "the check");
      results.push({ id: c.id, title: c.title, status: "passed" });
    } catch (err) {
      if (err instanceof Skip) results.push({ id: c.id, title: c.title, status: "skipped", reason: err.message });
      else results.push({ id: c.id, title: c.title, status: "failed", error: oneLine(err) });
    }
  }

  // a stuck query must not keep the suite from finishing
  if (conn) await withTimeout(Promise.resolve(conn.close()), HOOK_TIMEOUT_MS, "close").catch(() => undefined);
  if (env) await withTimeout(Promise.resolve(env.teardown()), HOOK_TIMEOUT_MS, "teardown").catch(() => undefined);
  const count_ = (st: string) => results.filter((r) => r.status === st).length;
  return { adapterType: String(adapter.type), ok: count_("failed") === 0, passed: count_("passed"), failed: count_("failed"), skipped: count_("skipped"), results };
}
