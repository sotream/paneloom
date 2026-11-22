// The pinned check of the AdventureWorks dataset. Run through the loader only: `pnpm --filter @paneloom/evals test:aw`
// (`gen:adventureworks` runs the static-schema test with PANELOOM_AW_WRITE=1, which writes the file instead of comparing it).
import { writeFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPostgresAdapter, type Schema } from "@paneloom/data";
import { adventureworksFile } from "../src/schemas.js";
import { loadSeed } from "../src/index.js";

const url = process.env["PANELOOM_EVAL_DATABASE_URL"] ?? "";
const write = process.env["PANELOOM_AW_WRITE"] === "1";
const loader = "../scripts/adventureworks.mjs";
const { PINS } = (await import(loader)) as { PINS: unknown };

/** The introspection as the static file keeps it: the dataset name as namespace, and the category values sorted. */
function normalise(schema: Schema): Schema {
  return { ...schema, namespace: "adventureworks", tables: schema.tables.map((t) => ({ ...t, columns: t.columns.map((c) => (c.values ? { ...c, values: [...c.values].sort() } : c)) })) };
}

const client = new pg.Client({ connectionString: url });
const one = async (sql: string) => Object.values((await client.query(sql)).rows[0] as Record<string, unknown>)[0];

beforeAll(async () => {
  if (!url) throw new Error("the AdventureWorks suite must be started with pnpm --filter @paneloom/evals test:aw (it loads the database)");
  await client.connect();
});
afterAll(async () => {
  await client.end().catch(() => undefined);
});

describe("the static schema", () => {
  it("has the loader's pins", () => {
    if (!write) expect(adventureworksFile.pins).toEqual(PINS);
  });
  it("is what introspection as the read-only role gives", async () => {
    const adapter = createPostgresAdapter();
    const conn = await adapter.connect({ url, schema: "eval_adventureworks" });
    const fresh = normalise(await adapter.introspect(conn, { relations: true, values: true, distinct: true, signals: true }));
    await conn.close();
    if (write) writeFileSync(new URL("../seeds/adventureworks.schema.json", import.meta.url), `${JSON.stringify({ pins: PINS, schema: fresh }, null, 1)}\n`);
    else expect(fresh).toEqual(adventureworksFile.schema);
  });
});

describe("the loaded database", () => {
  it("is flattened into eval_adventureworks with its relations intact", async () => {
    const kinds = (await client.query("SELECT relkind::text AS k, count(*)::int AS n FROM pg_class WHERE relnamespace = 'eval_adventureworks'::regnamespace AND relkind IN ('r', 'v', 'm') GROUP BY 1 ORDER BY 1")).rows;
    expect(kinds).toEqual([{ k: "m", n: 2 }, { k: "r", n: 68 }, { k: "v", n: 19 }]);
    expect(await one("SELECT count(*)::int FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid WHERE c.contype = 'f' AND t.relnamespace = 'eval_adventureworks'::regnamespace")).toBe(90);
    expect(await one("SELECT count(*)::int FROM pg_namespace WHERE nspname IN ('pe', 'hr', 'pr', 'pu', 'sa')")).toBe(0);
    expect(await one("SELECT count(*)::int FROM eval_adventureworks.salesorderheader")).toBe(31465);
    expect(await one("SELECT count(*)::int FROM eval_adventureworks.vemployeedepartment")).toBe(290);
  });
  it("is only checked by loadSeed, which the read-only role may call", async () => {
    await expect(loadSeed(url, "adventureworks")).resolves.toBeUndefined();
  });
});

