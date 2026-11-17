import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPostgresAdapter, defaultLimits, dropDataset, loadCsv, type Connection } from "@paneloom/data";
import { createFixtures, SANDBOX_READER, SANDBOX_WRITER } from "./api-harness.js";

// The default limits of the cost guard never refuse a CSV source: a file of 1 000 000 rows and about 45 MiB, the heaviest queries a widget can ask.
const ROWS = 1_000_000;
const guard = { maxCost: 1_000_000, maxRows: 5_000_000, explainTimeoutMs: 3000 };
const adapter = createPostgresAdapter();
let conn: Connection;

async function* file(): AsyncGenerator<Uint8Array> {
  yield Buffer.from("id,grp,amount,note\n");
  for (let i = 1; i <= ROWS; i += 20_000) {
    let chunk = "";
    for (let j = i; j < i + 20_000 && j <= ROWS; j++) chunk += `${j},user-${String(j % 400_000).padStart(8, "0")},${j % 997},${"note-".padEnd(12, "x")}${j}\n`;
    yield Buffer.from(chunk);
  }
}

beforeAll(async () => {
  await createFixtures();
  const r = await loadCsv({ writerUrl: SANDBOX_WRITER, datasetId: "guardbig", input: file(), tableName: "data", grantTo: "pa_sbr" });
  expect(r.rowCount).toBe(ROWS);
  conn = await adapter.connect({ url: SANDBOX_READER, schema: r.namespace });
}, 300_000);
afterAll(async () => {
  await conn?.close();
  await dropDataset(SANDBOX_WRITER, "guardbig").catch(() => undefined);
});

const spec = (over: Record<string, unknown>) => ({ source: "csv", table: "data", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10_000, ...over });
const run = async (s: object) => {
  const schema = await adapter.introspect(conn);
  return adapter.execute(conn, adapter.compile(s, schema), { ...defaultLimits, guard });
};

describe("the default limits and a CSV source of 1 000 000 rows", () => {
  it("a sorted raw table is not refused", async () => {
    const r = await run(spec({ dimensions: [{ field: "id", alias: "id" }, { field: "note", alias: "note" }], orderBy: [{ by: "note", dir: "desc" }] }));
    expect(r.rowCount).toBe(10_000);
  }, 120_000);
  it("a count_distinct grouped by a high-cardinality column is not refused", async () => {
    const r = await run(spec({ dimensions: [{ field: "grp", alias: "grp" }], measures: [{ agg: "count_distinct", field: "id", alias: "n" }], orderBy: [{ by: "n", dir: "desc" }] }));
    expect(r.rowCount).toBe(10_000);
  }, 120_000);
});
