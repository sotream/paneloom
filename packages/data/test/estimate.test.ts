import { describe, expect, it } from "vitest";
import { DataError, createPostgresAdapter, defaultLimits, type Compiled } from "../src/index.js";
import { PostgresConnection } from "../src/postgres/connection.js";
import { MAX_PLAN_CHARS, parsePlan } from "../src/postgres/plan.js";

// recorded shapes of EXPLAIN (FORMAT JSON); 14 has fewer keys than 16 to 18
const scan = { "Node Type": "Seq Scan", "Relation Name": "events", "Plan Rows": 200000, "Total Cost": 3088.5 };
const sort = { "Node Type": "Sort", "Plan Rows": 200000, "Total Cost": 11232.1, Plans: [scan] };
const limitOverSort = [{ Plan: { "Node Type": "Limit", "Plan Rows": 10, "Total Cost": 11232.2, Plans: [sort] } }];
const limitOverScan = [{ Plan: { "Node Type": "Limit", "Plan Rows": 100, "Total Cost": 1.54, Plans: [scan] } }];
const hashedGroup = [{ Plan: { "Node Type": "Limit", "Plan Rows": 5, "Total Cost": 4000, Plans: [{ "Node Type": "Aggregate", Strategy: "Hashed", "Plan Rows": 7, "Total Cost": 3900, Plans: [scan] }] } }];
const plainGroup = [{ Plan: { "Node Type": "Aggregate", Strategy: "Plain", "Plan Rows": 1, "Total Cost": 3500, Plans: [scan] } }];
const pg14 = [{ Plan: { "Node Type": "Index Scan", "Index Name": "events_pkey", "Relation Name": "events", "Plan Rows": 1, "Total Cost": 8.3 } }];

describe("parsePlan", () => {
  it("top node cost and rows, and what a step must hold", () => {
    expect(parsePlan(JSON.stringify(limitOverSort))).toEqual({ totalCost: 11232.2, planRows: 10, heldRows: 200000 });
    // the limit is in the top cost, and a scan under it holds nothing
    expect(parsePlan(JSON.stringify(limitOverScan))).toEqual({ totalCost: 1.54, planRows: 100, heldRows: 0 });
    expect(parsePlan(hashedGroup).heldRows).toBe(7);
    expect(parsePlan(plainGroup).heldRows).toBe(0);
  });
  it("nodes in plan order, only when asked", () => {
    expect(parsePlan(limitOverSort).nodes).toBeUndefined();
    expect(parsePlan(limitOverSort, true).nodes).toEqual([
      { type: "Limit", rows: 10, cost: 11232.2, depth: 0 },
      { type: "Sort", rows: 200000, cost: 11232.1, depth: 1 },
      { type: "Seq Scan", relation: "events", rows: 200000, cost: 3088.5, depth: 2, fullScan: true },
    ]);
    expect(parsePlan(pg14, true).nodes).toEqual([{ type: "Index Scan", relation: "events", index: "events_pkey", rows: 1, cost: 8.3, depth: 0 }]);
  });
  it("a step that reads a table in full is marked, and no other is", () => {
    const nodes = parsePlan(limitOverSort, true).nodes!;
    expect(nodes.filter((n) => n.fullScan).map((n) => n.type)).toEqual(["Seq Scan"]);
    expect(parsePlan(pg14, true).nodes![0]).not.toHaveProperty("fullScan");
    expect(parsePlan(limitOverSort).nodes).toBeUndefined();
  });
  it("an answer that cannot be read is estimate_unavailable with a reason", () => {
    const why = (v: unknown) => {
      try {
        parsePlan(v);
      } catch (e) {
        expect(e).toBeInstanceOf(DataError);
        expect((e as DataError).code).toBe("estimate_unavailable");
        return (e as DataError).details?.["reason"];
      }
      throw new Error("expected a rejection");
    };
    expect(why("not json")).toBe("bad_json");
    expect(why("{}")).toBe("bad_json");
    expect(why("[]")).toBe("bad_json");
    expect(why(JSON.stringify([{ Plan: { "Plan Rows": 1 } }]))).toBe("missing_number");
    expect(why([{ Plan: { "Total Cost": "5", "Plan Rows": 1 } }])).toBe("missing_number");
    expect(why([{ Plan: { "Total Cost": -1, "Plan Rows": 1 } }])).toBe("missing_number");
    expect(why([{ Plan: { "Total Cost": 1, "Plan Rows": Infinity } }])).toBe("missing_number");
    expect(why(" ".repeat(MAX_PLAN_CHARS + 1))).toBe("too_large");
  });
});

describe("the guard of Limits", () => {
  const adapter = createPostgresAdapter();
  const conn = new PostgresConnection({ end: async () => undefined } as never, "x", {});
  const compiled: Compiled = { sql: "SELECT 1", params: [], columns: [] };
  it("an invalid guard is invalid_limits before anything is sent", async () => {
    const bad: unknown[] = [
      { maxCost: -1, maxRows: 0, explainTimeoutMs: 1000 }, { maxCost: 1.5, maxRows: 0, explainTimeoutMs: 1000 }, { maxCost: "5", maxRows: 0, explainTimeoutMs: 1000 },
      { maxCost: 0, maxRows: 0, explainTimeoutMs: 0 }, { maxCost: 0, maxRows: 0, explainTimeoutMs: 10001 }, { maxCost: 1e12 + 1, maxRows: 0, explainTimeoutMs: 1000 },
      5, null, "x", { maxCost: 0, maxRows: 0 },
    ];
    for (const guard of bad)
      await expect(adapter.execute(conn, compiled, { ...defaultLimits, guard } as never), JSON.stringify(guard)).rejects.toMatchObject({ code: "invalid_limits" });
    await expect(adapter.execute(conn, compiled, { ...defaultLimits, onGuard: 1 } as never)).rejects.toMatchObject({ code: "invalid_limits" });
  });
  it("defaultLimits has no guard, estimate checks its options", async () => {
    expect(defaultLimits).toEqual({ timeoutMs: 15000, maxRows: 10000 });
    for (const o of [{ timeoutMs: 0 }, { timeoutMs: 600001 }, { timeoutMs: 1.5 }, null])
      await expect(adapter.estimate!(conn, compiled, o as never)).rejects.toMatchObject({ code: "invalid_limits" });
    await expect(adapter.estimate!(conn, compiled, { timeoutMs: 1000 })).rejects.toMatchObject({ code: "invalid_compiled" });
  });
});
