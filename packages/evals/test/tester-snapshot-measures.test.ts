import { describe, expect, it } from "vitest";
import { evalCases, evaluateCheck, runEvals, scriptedProviderForCase, tierOf, type EvalOutcome } from "../src/index.js";

/*
 * Black-box tests of snapshot-measures eval-harness "Snapshot and flow cases", from the spec only: the seed saas-daily, 12 cases, four checks
 * (agg_is, no_last_day_line, snapshot_choice_line, result_series). Scripted provider only: no billed call, no database.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const sd = evalCases.filter((c) => c.dataset === ("saas-daily" as never));
const byId = (id: string) => sd.find((c) => c.id === id)!;
const kindsOf = (id: string) => byId(id).checks.map((k: Any) => k.type);
const answer = (agg: object, assumptions: string[], extra: Record<string, unknown> = {}) =>
  ({
    status: "ok",
    dashboard: { version: 2, title: "t", widgets: [{ id: "w", component: "LineChart", props: { title: "t" }, layout: { col: 0, row: 0, w: 6, h: 4 }, confidence: 0.9, assumptions, ...extra, query: { source: "s", table: "product_metrics", measures: [{ alias: "m", field: "mrr_usd", ...agg }], dimensions: [{ field: "day", alias: "month", bucket: "month" }], filters: [], orderBy: [], limit: 12 } }] },
    widgets: [{ status: "ok" }],
  }) as Any as EvalOutcome;
const verdict = async (check: Record<string, unknown>, o: EvalOutcome, ctx: object = {}) => (await evaluateCheck(check as never, o, ctx)).status;

describe("the cases", () => {
  it("the 12 sd-* cases and chat-top-plans-no-rows (answer-coverage) of the dataset saas-daily, all in the simple tier, none offline-only", () => {
    expect(sd).toHaveLength(13);
    expect(sd.filter((c) => !c.id.startsWith("sd-")).map((c) => c.id)).toEqual(["chat-top-plans-no-rows"]);
    for (const c of sd) {
      expect(tierOf(c.dataset), c.id).toBe("simple");
      expect(c.offlineOnly, c.id).not.toBe(true);
    }
  });
  it("the snapshot questions carry agg_is sum_last with the date column and snapshot_choice_line", () => {
    for (const id of ["sd-mrr-by-month", "sd-paying-accounts-now", "sd-month-end-by-region"]) {
      const ks = byId(id).checks as Any[];
      expect(ks.some((k) => k.type === "agg_is" && k.agg === "sum_last" && k.dateField === "day"), id).toBe(true);
      expect(kindsOf(id), id).toContain("snapshot_choice_line");
      expect(kindsOf(id), id).not.toContain("no_last_day_line");
    }
  });
  it("the flow questions carry agg_is sum (or count) and no_last_day_line", () => {
    for (const id of ["sd-signups-by-month", "sd-revenue-booked-by-quarter"]) {
      const ks = byId(id).checks as Any[];
      expect(ks.some((k) => k.type === "agg_is" && (k.agg === "sum" || k.agg === "count")), id).toBe(true);
      expect(kindsOf(id), id).toContain("no_last_day_line");
      expect(kindsOf(id), id).not.toContain("snapshot_choice_line");
    }
  });
  it("MRR by month has a result_series in execute mode", () => {
    expect(kindsOf("sd-mrr-by-month")).toContain("result_series");
  });
  it("every case passes with the scripted provider, offline", async () => {
    const r = (await runEvals({ cases: sd, provider: scriptedProviderForCase })) as Any;
    expect(r.summary).toMatchObject({ total: 13, passed: 13, failed: 0, errored: 0 });
    expect(r.summary.byDataset["saas-daily"]).toEqual({ total: 13, passed: 13 });
    for (const c of r.cases) {
      expect(c.outcome, c.id).toBe("passed");
      // offline, result_series has no database and is skipped, not failed
      for (const k of c.checks.filter((x: Any) => x.type === "result_series")) expect(k.status, c.id).toBe("skipped");
    }
  });
  it("a wrong scripted answer fails: sum for MRR fails agg_is, sum_last for signups fails agg_is", async () => {
    const mrr = byId("sd-mrr-by-month");
    const wrong = JSON.stringify({ version: 2, title: "t", widgets: [{ id: "w", component: "LineChart", props: { title: "MRR" }, query: { source: "saas-daily", table: "product_metrics", measures: [{ agg: "sum", field: "mrr_usd", alias: "mrr" }], dimensions: [{ field: "day", alias: "month", bucket: "month" }], filters: [], orderBy: [{ by: "month", dir: "asc" }], limit: 120 }, layout: { col: 0, row: 0, w: 9, h: 4 }, confidence: 0.9, assumptions: ["MRR is summed over every day of each month."] }] });
    const { createScriptedProvider } = await import("@paneloom/model");
    const r = (await runEvals({ cases: [mrr], provider: () => createScriptedProvider({ responses: [wrong] as never, onExhausted: "repeat-last" }) })) as Any;
    expect(r.cases[0].outcome).toBe("failed");
    const failed = r.cases[0].checks.filter((k: Any) => k.status === "failed").map((k: Any) => k.type);
    expect(failed).toContain("agg_is");
    expect(failed).toContain("snapshot_choice_line");
  });
});

describe("agg_is", () => {
  it("passes on the kind of the measure over the field, and for sum_last on its date field", async () => {
    const o = answer({ agg: "sum_last", dateField: "day" }, []);
    expect(await verdict({ type: "agg_is", field: "mrr_usd", agg: "sum_last", dateField: "day" }, o)).toBe("passed");
    expect(await verdict({ type: "agg_is", alias: "m", agg: "sum_last", dateField: "day" }, o)).toBe("passed");
  });
  it("fails on another kind, another date field or a missing measure", async () => {
    const o = answer({ agg: "sum_last", dateField: "day" }, []);
    expect(await verdict({ type: "agg_is", field: "mrr_usd", agg: "sum" }, o)).toBe("failed");
    expect(await verdict({ type: "agg_is", field: "mrr_usd", agg: "sum_last", dateField: "created" }, o)).toBe("failed");
    expect(await verdict({ type: "agg_is", field: "signups", agg: "sum" }, o)).toBe("failed");
    expect(await verdict({ type: "agg_is", field: "mrr_usd", agg: "sum_last", dateField: "day" }, answer({ agg: "sum" }, []))).toBe("failed");
  });
});

describe("the assumption checks", () => {
  const LINE = "MRR is the value on the last day of each month, summed over regions, plans and channels.";
  it("snapshot_choice_line: passes on the designer's pattern, fails when the last day or what it was summed over is missing", async () => {
    const snap = (a: string[]) => answer({ agg: "sum_last", dateField: "day" }, a);
    expect(await verdict({ type: "snapshot_choice_line" }, snap([LINE]))).toBe("passed");
    expect(await verdict({ type: "snapshot_choice_line" }, snap([]))).toBe("failed");
    expect(await verdict({ type: "snapshot_choice_line" }, snap(["MRR is summed over regions, plans and channels."]))).toBe("failed");
    expect(await verdict({ type: "snapshot_choice_line" }, snap(["MRR is the value on the last day of each month."]))).toBe("failed");
    expect(await verdict({ type: "snapshot_choice_line" }, snap(["MRR is the value on the last day of each month.", "The period is every month in the data."]))).toBe("failed");
  });
  it("snapshot_choice_line: the last day and what it was summed over in two lines of one widget pass", async () => {
    const snap = (a: string[]) => answer({ agg: "sum_last", dateField: "day" }, a);
    expect(await verdict({ type: "snapshot_choice_line" }, snap(["MRR is the value on the last day of each month.", "It is summed over regions, plans and channels."]))).toBe("passed");
    expect(await verdict({ type: "snapshot_choice_line" }, snap(["It is summed over regions, plans and channels.", "MRR is the value on the last day of each month."]))).toBe("passed");
  });
  it("snapshot_choice_line: the two halves in different widgets do not pass, and a flow does not pass", async () => {
    const w = (a: string[]) => ({ id: "w", component: "LineChart", props: { title: "t" }, layout: { col: 0, row: 0, w: 6, h: 4 }, confidence: 0.9, assumptions: a, query: { source: "s", table: "product_metrics", measures: [{ alias: "m", field: "mrr_usd", agg: "sum_last", dateField: "day" }], dimensions: [{ field: "day", alias: "month", bucket: "month" }], filters: [], orderBy: [], limit: 12 } });
    const o = { status: "ok", dashboard: { version: 2, title: "t", widgets: [w(["MRR is the value on the last day of each month."]), { ...w(["It is summed over regions, plans and channels."]), id: "v" }] }, widgets: [{ status: "ok" }, { status: "ok" }] } as Any as EvalOutcome;
    expect(await verdict({ type: "snapshot_choice_line" }, o)).toBe("failed");
    expect(await verdict({ type: "snapshot_choice_line" }, answer({ agg: "sum" }, ["Signups are added up over every day of each month."]))).toBe("failed");
  });
  it("no_last_day_line: passes with no such line, fails when an assumption of a flow says last day", async () => {
    const flow = (a: string[]) => answer({ agg: "sum" }, a);
    expect(await verdict({ type: "no_last_day_line" }, flow([]))).toBe("passed");
    expect(await verdict({ type: "no_last_day_line" }, flow(["Signups are added up over every day of each month."]))).toBe("passed");
    expect(await verdict({ type: "no_last_day_line" }, flow([LINE]))).toBe("failed");
  });
  it("no_last_day_line: a flow line that negates the last day passes (rather than / instead of / not / never)", async () => {
    const flow = (a: string[]) => answer({ agg: "sum" }, a);
    for (const line of [
      "Signups are added up over every day of each month, rather than taken on the last day.",
      "Signups are summed over each month instead of the last day of the month.",
      "Signups are not the value on the last day of each month; every day is added.",
      "Signups are never read from the last day of a month.",
    ])
      expect(await verdict({ type: "no_last_day_line" }, flow([line])), line).toBe("passed");
    // a snapshot-style claim still fails, with or without a negation elsewhere in the list
    expect(await verdict({ type: "no_last_day_line" }, flow(["Signups is the value on the last day of each month, summed over regions.", "Not a cumulative number."]))).toBe("failed");
  });
});

describe("stock by warehouse on a table dated by its last modification", () => {
  // the behaviour is the model's; offline, the checks accept the scripted answer the spec asks for (sum, no last-day line) and refuse the wrong one
  const stock = (agg: object, a: string[]) => answer(agg, a, {});
  it("sum with no last-day assumption passes agg_is sum and no_last_day_line", async () => {
    const o = stock({ agg: "sum", field: "quantity" }, ["Stock is the current quantity in each warehouse."]);
    expect(await verdict({ type: "agg_is", alias: "m", agg: "sum" }, o)).toBe("passed");
    expect(await verdict({ type: "no_last_day_line" }, o)).toBe("passed");
  });
  it("sum_last over the modification date fails agg_is sum and no_last_day_line", async () => {
    const o = stock({ agg: "sum_last", field: "quantity", dateField: "modified_date" }, ["Stock is the value on the last day of each month, summed over locations."]);
    expect(await verdict({ type: "agg_is", alias: "m", agg: "sum" }, o)).toBe("failed");
    expect(await verdict({ type: "no_last_day_line" }, o)).toBe("failed");
  });
});

describe("result_series", () => {
  const o = (() => {
    const x = answer({ agg: "sum_last", dateField: "day" }, []);
    return x;
  })();
  const ctx = (rows: object[]) => ({ execute: async () => ({ columns: [{ alias: "month" }, { alias: "m" }], rows }) });
  const R = [{ month: "2026-09-01", m: 32 }, { month: "2026-10-01", m: 38 }, { month: "2026-11-01", m: 44 }];
  it("passes when the numbers of the series equal the case's values in order", async () => {
    expect(await verdict({ type: "result_series", component: "LineChart", values: [32, 38, 44] }, o, ctx(R))).toBe("passed");
  });
  it("fails on a different number, a different count or a different order", async () => {
    for (const values of [[32, 38, 45], [32, 38], [44, 38, 32], [32, 38, 44, 50]])
      expect(await verdict({ type: "result_series", component: "LineChart", values }, o, ctx(R)), JSON.stringify(values)).toBe("failed");
  });
  it("is skipped when there is no database (offline)", async () => {
    expect(await verdict({ type: "result_series", component: "LineChart", values: [32, 38, 44] }, o)).toBe("skipped");
  });
});
