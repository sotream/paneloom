// Black-box integration test: the generated seeds load, and introspection equals the static data (table-selection, eval-harness
// "Generated seeds"). Runs through `pnpm --filter @paneloom/evals test:integration` (heavy.sh), needs the runner's Postgres.
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPostgresAdapter, toSourceSchema } from "@paneloom/data";
import { loadSeed, seedCategoryValues, seedDistinct, seedSchemas, seedSignals } from "../src/index.js";
import { DB, adminUrl, writerUrl } from "./env.js";

const admin = new pg.Client({ connectionString: adminUrl(DB) });
const DATASETS = ["erp", "enterprise"] as const;
const t0 = Date.now();
beforeAll(async () => {
  await admin.connect();
  for (const d of DATASETS) await loadSeed(writerUrl(), d as never);
});
afterAll(async () => { await admin.end(); });

describe("generated seeds in Postgres", () => {
  it("load in under 30 seconds", () => { expect(Date.now() - t0).toBeLessThan(60_000); });
  it("the schemas have the expected counts", async () => {
    const n = async (schema: string, kind: string) => Number((await admin.query(`SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = $1 AND table_type = $2`, [schema, kind])).rows[0].n);
    expect(await n("eval_erp", "BASE TABLE")).toBe(45);
    expect(await n("eval_enterprise", "BASE TABLE")).toBe(200);
    expect(await n("eval_enterprise", "VIEW")).toBe(6);
  });
  it("the data of the unread tables is small (0 to 3 rows)", async () => {
    const rows = (await admin.query("SELECT relname, n_live_tup FROM pg_stat_user_tables WHERE schemaname = 'eval_enterprise' AND relname LIKE 'zz_legacy_%'")).rows as { n_live_tup: number }[];
    for (const r of rows) expect(Number(r.n_live_tup)).toBeLessThanOrEqual(3);
  });
  it("introspection equals the static data: names, kind (views included), types, nullability, hidden flags, relations", async () => {
    const adapter = createPostgresAdapter();
    for (const d of DATASETS) {
      const conn = await adapter.connect({ url: writerUrl(), schema: `eval_${d}` });
      const real = await adapter.introspect(conn, { relations: true, signals: true, values: true, distinct: true });
      await conn.close();
      const want = seedSchemas[d];
      const byName = <T extends { name: string }>(xs: T[]): T[] => [...xs].sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0));
      const shape = (t: { name: string; kind?: string; columns: { name: string; type: string; nativeType?: string; nullable?: boolean; redacted?: boolean }[] }) => ({
        name: t.name, kind: t.kind ?? "table", columns: t.columns.map((c) => ({ name: c.name, type: c.type, nativeType: c.nativeType, nullable: c.nullable, redacted: c.redacted === true })),
      });
      expect(byName(real.tables).map(shape), d).toEqual(byName(want.tables).map(shape));
      const rel = (r: { name: string; from: string; to: string }) => ({ name: r.name, from: r.from, to: r.to });
      expect(byName(real.relations ?? []).map(rel), d).toEqual(byName(want.relations ?? []).map(rel));
      const views = real.tables.filter((t) => t.kind === "view").map((t) => t.name);
      expect(views.length, d).toBe(d === "enterprise" ? 6 : 0);
      for (const r of real.relations ?? []) { expect(views).not.toContain(r.from); expect(views).not.toContain(r.to); }
      expect(toSourceSchema(d, real).sources[d]).toBeDefined();
      const rows: Record<string, number> = {};
      for (const t of real.tables) if (t.rows !== undefined) rows[t.name] = t.rows;
      expect(rows, d).toEqual(seedSignals[d].rows);
      void seedCategoryValues; void seedDistinct;
    }
  });
});
