// Black-box integration test of snapshot-measures eval-harness scenario "Execute-mode truth": MRR by month in execute mode equals the sum over regions, plans and
// channels on the last day of each month, which this file computes itself with its own SQL on the seed. Scripted provider only; no billed call.
import { readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createScriptedProvider } from "@paneloom/model";
import { evalCases, loadSeed, runEvals, type EvalCase } from "../src/index.js";
import { DB, adminUrl, writerUrl } from "./env.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const byId = (id: string): EvalCase => structuredClone(evalCases.find((c) => c.id === id)!);
const stored = (id: string): string[] => JSON.parse(readFileSync(new URL(`../scripted/${id}.json`, import.meta.url), "utf8")).responses;
const run = async (c: EvalCase, responses: string[]) =>
  ((await runEvals({ cases: [c], provider: () => createScriptedProvider({ responses: responses as never, onExhausted: "repeat-last" }), mode: "execute", databaseUrl: writerUrl() } as never)) as Any).cases[0] as Any;
const admin = new pg.Client({ connectionString: adminUrl(DB) });
const T = '"eval_saas-daily".product_metrics';
const q = async (sql: string) => (await admin.query(sql)).rows as Record<string, unknown>[];

beforeAll(async () => {
  await admin.connect();
  await loadSeed(writerUrl(), "saas-daily");
});
afterAll(async () => {
  await admin.end();
});

describe("the saas-daily seed", () => {
  it("one row per day, region, plan and channel, with a partial last month", async () => {
    const t = await q(`SELECT count(*)::int AS n, count(DISTINCT region)::int AS r, count(DISTINCT plan)::int AS p, count(DISTINCT channel)::int AS c, max(day)::text AS last, min(day)::text AS first FROM ${T}`);
    expect(t[0]).toMatchObject({ r: 3, p: 2, c: 2 });
    expect(Number(t[0]!["n"])).toBe(12 * (Number(await q(`SELECT count(DISTINCT day) AS d FROM ${T}`).then((x) => x[0]!["d"]))));
    expect(String(t[0]!["last"])).not.toMatch(/-30$|-31$/); // the last month is cut
  });
});

describe("execute mode", () => {
  it("MRR by month: result_series is the sum over regions, plans and channels on the last day of each month (own SQL)", async () => {
    const truth = (await q(
      `SELECT sum(mrr_usd)::float AS v FROM ${T} p WHERE day = (SELECT max(day) FROM ${T} x WHERE date_trunc('month', x.day) = date_trunc('month', p.day)) GROUP BY date_trunc('month', day) ORDER BY date_trunc('month', day)`,
    )).map((r) => Number(r["v"]));
    expect(truth.length).toBeGreaterThanOrEqual(5);
    const c = byId("sd-mrr-by-month");
    const k = (c.checks as Any[]).find((x) => x.type === "result_series");
    expect(k.values.map(Number)).toEqual(truth);
    const r = await run(c, stored("sd-mrr-by-month"));
    expect(r.outcome, JSON.stringify(r).slice(0, 600)).toBe("passed");
    expect(r.checks.find((x: Any) => x.type === "result_series").status).toBe("passed");
  });
  it("the same answer with sum fails: the 30-fold number is not the truth", async () => {
    const wrong = stored("sd-mrr-by-month").map((x) => {
      const d = JSON.parse(x);
      for (const w of d.widgets) for (const m of w.query.measures) { m.agg = "sum"; delete m.dateField; }
      return JSON.stringify(d);
    });
    const r = await run(byId("sd-mrr-by-month"), wrong);
    expect(r.outcome).toBe("failed");
    expect(r.checks.find((x: Any) => x.type === "agg_is").status).toBe("failed");
    expect(r.checks.find((x: Any) => x.type === "result_series").status).toBe("failed");
  });
  it("every sd case with its scripted answer passes in execute mode", async () => {
    for (const c of evalCases.filter((x) => x.id.startsWith("sd-"))) {
      const r = await run(structuredClone(c), stored(c.id));
      expect(r.outcome, `${c.id}: ${JSON.stringify(r.checks.filter((k: Any) => k.status === "failed"))}`).toBe("passed");
    }
  });
});
