import { afterEach, describe, expect, it } from "vitest";
import { createPostgresAdapter, dropDataset, loadCsv, previewCsv, type DataError } from "../src/index.js";
import { SANDBOX_DB, SB_READER_URL, WRITER_URL } from "./env.js";
import { adminQuery } from "./pg.js";

const enc = (s: string) => new TextEncoder().encode(s);
const sb = <T extends Record<string, unknown> = Record<string, unknown>>(sql: string, params: unknown[] = []) => adminQuery<T>(sql, params, SANDBOX_DB);
const MIXED = 'Name,Age,Joined,Active,Score\nAnn,30,2026-01-05,true,1.5\nBob,,2026-02-10,false,2\n"Smith, J",41,2026-03-01 10:30:00,yes,3.25\n';
const created: string[] = [];
const load = (datasetId: string, input: Uint8Array | AsyncIterable<Uint8Array>, extra: Record<string, unknown> = {}) => {
  created.push(datasetId);
  return loadCsv({ writerUrl: WRITER_URL(), datasetId, input, ...extra } as never);
};
const rejects = async (p: Promise<unknown>): Promise<DataError> => {
  try {
    await p;
  } catch (e) {
    return e as DataError;
  }
  throw new Error("expected a rejection");
};
const schemas = async () => (await sb<{ nspname: string }>("SELECT nspname FROM pg_namespace WHERE nspname LIKE 'csv\\_%'")).map((r) => r.nspname);

afterEach(async () => {
  for (const id of created.splice(0)) await sb(`DROP SCHEMA IF EXISTS "csv_${id}" CASCADE`);
  await sb("DROP SCHEMA IF EXISTS csv_manual CASCADE");
});

describe("loading", () => {
  it("loads and reads back through the adapter", async () => {
    const r = await load("people", enc(MIXED), { filename: "People 2026.csv", grantTo: "sb_reader" });
    expect(r).toMatchObject({ datasetId: "people", namespace: "csv_people", table: "people_2026", rowCount: 3, encoding: "utf-8", delimiter: "," });
    expect((await sb<{ c: string }>("SELECT obj_description(oid, 'pg_namespace') AS c FROM pg_namespace WHERE nspname = 'csv_people'"))[0]!.c).toBe("paneloom:csv-sandbox");
    const cols = await sb<{ column_name: string; data_type: string }>("SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'csv_people' AND table_name = 'people_2026' ORDER BY ordinal_position");
    expect(cols.map((c) => c.data_type)).toEqual(["text", "bigint", "timestamp with time zone", "boolean", "numeric"]);
    expect(Number((await sb("SELECT count(*)::int AS n FROM csv_people.people_2026"))[0]!["n"])).toBe(3);

    const adapter = createPostgresAdapter();
    const conn = await adapter.connect({ url: SB_READER_URL(), schema: "csv_people" });
    const schema = await adapter.introspect(conn);
    expect(schema.tables.map((t) => t.name)).toEqual(["people_2026"]);
    expect(schema.tables[0]!.columns.map((c) => c.type)).toEqual(["text", "number", "timestamp", "boolean", "number"]);
    const q = (measures: unknown[]) => ({ source: "csv", table: "people_2026", measures, dimensions: [], filters: [], orderBy: [], limit: 1 });
    const limits = { timeoutMs: 5000, maxRows: 10 };
    expect((await adapter.execute(conn, adapter.compile(q([{ agg: "count", alias: "n" }]), schema), limits)).rows).toEqual([{ n: 3 }]);
    expect((await adapter.execute(conn, adapter.compile(q([{ agg: "sum", field: "score", alias: "s" }]), schema), limits)).rows).toEqual([{ s: 6.75 }]);
    await conn.close();
  });
  it("stores values verbatim", async () => {
    const cells = ["'); DROP TABLE t;--", "=1+1", "O'Brien", "line1\nline2"];
    const text = "v\n" + cells.map((c) => `"${c.replace(/"/g, '""')}"`).join("\n") + "\n\n" + '""\n';
    await load("verbatim", enc(text));
    const rows = await sb<{ v: string | null }>("SELECT v FROM csv_verbatim.data ORDER BY ctid");
    expect(rows.map((r) => r.v)).toEqual([...cells, null]);
    expect(await schemas()).toEqual(["csv_verbatim"]);
    const tables = await sb("SELECT table_name FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog', 'information_schema')");
    expect(tables).toHaveLength(1);
  });
  it("invalid dataset ids", async () => {
    for (const id of ["Bad-Id", "1abc", "", "a".repeat(33)]) expect((await rejects(loadCsv({ writerUrl: "postgres://never:used@127.0.0.1:1/x", datasetId: id, input: enc("a\n1\n") }))).code, id).toBe("invalid_dataset_id");
  });
  it("an existing dataset", async () => {
    await load("twice", enc("a\n1\n"));
    expect((await rejects(load("twice", enc("a\n2\n")))).code).toBe("dataset_exists");
    expect((await sb("SELECT a FROM csv_twice.data"))[0]!["a"]).toBe("1");
  });
  it("is atomic", async () => {
    expect((await rejects(load("atomic", enc("a\n1\n"), { grantTo: "no_such_role" }))).code).toBe("execution_failed");
    expect(await schemas()).not.toContain("csv_atomic");
    expect((await rejects(load("badgrant", enc("a\n1\n"), { grantTo: "Bad Role" }))).code).toBe("invalid_config");
  });
  it("bad files create nothing", async () => {
    expect((await rejects(load("bad1", enc('a,b\n1,"oops\n')))).code).toBe("csv_malformed");
    expect((await rejects(load("bad2", enc("")))).code).toBe("csv_empty");
    expect((await rejects(load("bad3", enc("a\n1\n2\n3\n"), { limits: { maxRows: 2 } }))).code).toBe("csv_too_many_rows");
    expect(await schemas()).toEqual([]);
  });
  it("refuses the internal store", async () => {
    await adminQuery("CREATE DATABASE pa_internal OWNER sb_writer", [], "postgres");
    try {
      await adminQuery("CREATE TABLE public.schema_migrations (version integer)", [], "pa_internal");
      const e = await rejects(loadCsv({ writerUrl: WRITER_URL().replace(SANDBOX_DB, "pa_internal"), datasetId: "internal", input: enc("a\n1\n") }));
      expect(e.code).toBe("sandbox_is_internal_store");
      expect((await adminQuery("SELECT nspname FROM pg_namespace WHERE nspname LIKE 'csv\\_%'", [], "pa_internal"))).toEqual([]);
    } finally {
      await adminQuery("DROP DATABASE pa_internal", [], "postgres");
    }
  });
  it("a writer without rights", async () => {
    expect((await rejects(loadCsv({ writerUrl: SB_READER_URL(), datasetId: "norights", input: enc("a\n1\n") }))).code).toBe("permission_denied");
  });
  it("table names", async () => {
    const a = await load("t1", enc("a\n1\n"), { tableName: "Sales Q1!" });
    const b = await load("t2", enc("a\n1\n"), { filename: "C:\\data\\Ünï.2026.CSV" });
    const c = await load("t3", enc("a\n1\n"));
    expect([a.table, b.table, c.table]).toEqual(["sales_q1", "uni_2026", "data"]);
  });
  it("keeps a table name that already is an identifier", async () => {
    const a = await load("t4", enc("a\n1\n"), { tableName: "shop_orders", filename: "Q4 export.tsv" });
    const b = await load("t5", enc("a\n1\n"), { tableName: "a_" });
    const c = await load("t6", enc("a\n1\n"), { tableName: "xmin" });
    expect([a.table, b.table, c.table]).toEqual(["shop_orders", "a_", "xmin_"]);
  });
  it("a preview equals a load", async () => {
    const p = await previewCsv({ input: enc(MIXED) });
    const l = await load("t7", enc(MIXED));
    expect(p).toEqual({ rowCount: l.rowCount, delimiter: l.delimiter, encoding: l.encoding, columns: l.columns });
  });
  it("a larger file", async () => {
    const lines = ["id,name,score,day,flag"];
    for (let i = 0; i < 50000; i++) lines.push(`${i},name ${i},${i / 4},2026-01-${String((i % 28) + 1).padStart(2, "0")},${i % 2 === 0}`);
    const t0 = Date.now();
    const r = await load("large", enc(lines.join("\n") + "\n"));
    expect(Date.now() - t0).toBeLessThan(60000);
    expect(r.rowCount).toBe(50000);
    expect(Number((await sb("SELECT count(*)::int AS n FROM csv_large.data"))[0]!["n"])).toBe(50000);
  });
  it("an ordinary file at the 50 MiB limit loads from a stream in bounded memory, with the loop turning (audit M1)", async () => {
    const row = "12345,Some product name,19.99,2026-01-05,true,Warehouse 7,note\n";
    const head = "id,name,price,day,ok,place,note\n";
    const rows = Math.floor((50 * 1024 * 1024 - head.length) / row.length);
    async function* chunks(): AsyncGenerator<Uint8Array> {
      yield enc(head);
      const per = 16384;
      for (let at = 0; at < rows; at += per) yield enc(row.repeat(Math.min(per, rows - at)));
    }
    const used = () => process.memoryUsage().rss;
    const base = used();
    let peak = base;
    let gap = 0;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      gap = Math.max(gap, now - last);
      last = now;
      peak = Math.max(peak, used());
    }, 10);
    const r = await load("fifty", chunks());
    clearInterval(timer);
    expect(r.rowCount).toBe(rows);
    expect(Number((await sb("SELECT count(*)::int AS n FROM csv_fifty.data"))[0]!["n"])).toBe(rows);
    // the file as bytes (twice for a moment while the chunks are joined) plus the batch in flight; the old loader needed 500 MB of heap more
    expect((peak - base) / 1048576).toBeLessThan(250);
    expect(gap).toBeLessThan(1000);
  }, 300_000);
  it("a padded file is refused before anything is created", async () => {
    const header = Array.from({ length: 200 }, (_, i) => `c${i}`).join(",");
    expect((await rejects(load("padded", enc(`${header}\n${"a\n".repeat(1_000_000)}`)))).code).toBe("csv_too_many_cells");
    expect(await schemas()).toEqual([]);
  });
  it("a stream is not read to the end", async () => {
    let chunks = 0;
    async function* endless(): AsyncGenerator<Uint8Array> {
      for (;;) {
        chunks++;
        yield new Uint8Array(1024 * 1024);
      }
    }
    expect((await rejects(load("stream", endless(), { limits: { maxBytes: 3 * 1024 * 1024 } }))).code).toBe("csv_too_large");
    expect(chunks).toBeLessThanOrEqual(4);
    expect(await schemas()).toEqual([]);
  });
  it("a stream within the limit loads", async () => {
    async function* parts(): AsyncGenerator<Uint8Array> {
      yield enc("a,b\n1,");
      yield enc("2\n3,4\n");
    }
    expect((await load("streamed", parts())).rowCount).toBe(2);
  });
});

describe("loading, more failures", () => {
  it("an invalid grantTo is invalid_config before any connection", async () => {
    const e = await rejects(loadCsv({ writerUrl: "postgres://u:p@127.0.0.1:1/db", datasetId: "g1", input: enc("a\n1\n"), grantTo: "Bad Role" } as never));
    expect(e.code).toBe("invalid_config");
  });
  it("an unreachable writer gives connection_failed without the password", async () => {
    const e = await rejects(loadCsv({ writerUrl: "postgres://u:pw-canary-9f2@127.0.0.1:1/db", datasetId: "unreach", input: enc("a\n1\n") } as never));
    expect(e.code).toBe("connection_failed");
    expect(JSON.stringify(e) + e.message).not.toContain("pw-canary-9f2");
  });
});

describe("dropping", () => {
  it("drops a dataset", async () => {
    await load("people", enc("a\n1\n"));
    await dropDataset(WRITER_URL(), "people");
    expect(await schemas()).toEqual([]);
  });
  it("foreign schemas are safe", async () => {
    await sb("CREATE SCHEMA csv_manual");
    for (const id of ["manual", "public"]) expect((await rejects(dropDataset(WRITER_URL(), id))).code, id).toBe("dataset_not_found");
    expect(await schemas()).toEqual(["csv_manual"]);
    expect((await sb("SELECT 1 FROM pg_namespace WHERE nspname = 'public'"))).toHaveLength(1);
  });
  it("unknown and invalid", async () => {
    expect((await rejects(dropDataset(WRITER_URL(), "never_loaded"))).code).toBe("dataset_not_found");
    expect((await rejects(dropDataset(WRITER_URL(), "Bad-Id"))).code).toBe("invalid_dataset_id");
  });
});
