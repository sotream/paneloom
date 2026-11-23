// loadSeed(url, "adventureworks") is check-only: on an empty sandbox it rejects with seed_not_loaded, creates nothing, and the message names the loader.
// Runs through test:integration (own empty Postgres container).
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadSeed } from "../src/index.js";
import { DB, adminUrl, writerUrl } from "./env.js";

const admin = new pg.Client({ connectionString: adminUrl(DB) });
beforeAll(async () => { await admin.connect(); });
afterAll(async () => { await admin.end(); });

describe("loadSeed adventureworks, check only", () => {
  it("rejects with seed_not_loaded on an empty sandbox, naming scripts/adventureworks.mjs, and creates nothing", async () => {
    const before = (await admin.query("SELECT nspname FROM pg_namespace WHERE nspname NOT LIKE 'pg_%' AND nspname <> 'information_schema' ORDER BY 1")).rows;
    const err = await loadSeed(writerUrl(), "adventureworks" as never).then(() => null, (e: unknown) => e as { code?: string; message: string });
    expect(err, "must reject").not.toBeNull();
    expect(`${err!.code ?? ""} ${err!.message}`).toContain("seed_not_loaded");
    expect(err!.message).toContain("adventureworks.mjs");
    const after = (await admin.query("SELECT nspname FROM pg_namespace WHERE nspname NOT LIKE 'pg_%' AND nspname <> 'information_schema' ORDER BY 1")).rows;
    expect(after).toEqual(before);
    expect(after.map((r: { nspname: string }) => r.nspname)).not.toContain("eval_adventureworks");
  });
  it("an eval_adventureworks schema without the marker comment is also seed_not_loaded; with the marker but wrong size it is unexpected_shape", async () => {
    await admin.query("CREATE SCHEMA eval_adventureworks");
    try {
      const e1 = await loadSeed(writerUrl(), "adventureworks" as never).then(() => null, (e: unknown) => e as { code?: string; message: string });
      expect(`${e1?.code ?? ""} ${e1?.message}`).toContain("seed_not_loaded");
      await admin.query("COMMENT ON SCHEMA eval_adventureworks IS 'paneloom:eval-seed'");
      const e2 = await loadSeed(writerUrl(), "adventureworks" as never).then(() => null, (e: unknown) => e as { code?: string; message: string });
      expect(`${e2?.code ?? ""} ${e2?.message}`).toContain("unexpected_shape");
    } finally { await admin.query("DROP SCHEMA eval_adventureworks CASCADE"); }
  });
});
