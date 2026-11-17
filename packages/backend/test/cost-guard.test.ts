import { DataError, type DataSourceAdapter } from "@paneloom/data";
import { describe, expect, it, vi } from "vitest";
import { countRefusedExtras, guardLimits, refusal, refusalSentence, words } from "../src/api/cost-guard.js";
import type { ApiDeps } from "../src/api/context.js";

const deps = (guard = { maxCost: 1000000, maxEstimatedRows: 5000000, explainTimeoutMs: 3000 }) => {
  const queryGuard = vi.fn();
  const warn = vi.fn();
  return { d: { config: { queryGuard: guard }, metrics: { queryGuard }, log: { warn } } as unknown as ApiDeps, queryGuard, warn };
};

describe("the wording of a refusal", () => {
  it("writes numbers as a person says them, rounded down", () => {
    const cases: [number, string][] = [
      [0, "0"], [999, "999"], [1000, "1 thousand"], [100_000, "100 thousand"], [850_000, "850 thousand"], [999_999, "999 thousand"], [1_000_000, "1 million"],
      [1_200_000, "1.2 million"], [1_299_999, "1.2 million"], [5_000_000, "5 million"], [12_000_000, "12 million"], [1_500_000_000, "1.5 billion"],
    ];
    for (const [n, text] of cases) expect(words(n), String(n)).toBe(text);
  });
  it("the two sentences", () => {
    expect(refusalSentence("rows", 12_000_000, 5_000_000)).toBe("This query is expected to sort or group about 12 million rows. The limit is 5 million. Narrow the period or add a filter.");
    expect(refusalSentence("cost", 1_200_000, 1_000_000)).toBe("This query is expected to be very heavy for the data source (estimated cost about 1.2 million; the limit is 1 million). Narrow the period or add a filter.");
  });
  it("the answer and the audit text hold counts only", () => {
    const { d } = deps({ maxCost: 1000, maxEstimatedRows: 0, explainTimeoutMs: 3000 });
    const e = new DataError("too_expensive", "x", { details: { reason: "cost", estimated: 8241, limit: 1000, estimatedCost: 8241, estimatedRows: 200000 } });
    const r = refusal(d, e);
    expect(r.error.status).toBe(422);
    expect(r.error.code).toBe("query_too_expensive");
    expect(r.error.extra).toEqual({ reason: "cost", estimated: 8241, limit: 1000 });
    expect(r.text).toBe("Estimated cost 8241 (limit 1000), 200000 rows held (limit off)");
  });
});

describe("guardLimits", () => {
  it("is empty when both limits are off, else the configuration", () => {
    expect(guardLimits(deps({ maxCost: 0, maxEstimatedRows: 0, explainTimeoutMs: 3000 }).d, "s")).toEqual({});
    expect(guardLimits(deps().d, "s").guard).toEqual({ maxCost: 1000000, maxRows: 5000000, explainTimeoutMs: 3000 });
  });
  it("counts the results and logs an unreadable estimate once a minute per source, without more than a reason", () => {
    const { d, queryGuard, warn } = deps();
    const { onGuard } = guardLimits(d, "s1");
    onGuard!({ result: "passed" });
    onGuard!({ result: "unavailable", reason: "0A000" });
    onGuard!({ result: "unavailable", reason: "0A000" });
    guardLimits(d, "s2").onGuard!({ result: "unavailable", reason: "bad_json" });
    expect(queryGuard.mock.calls.map((c) => c[0])).toEqual(["passed", "unavailable", "unavailable", "unavailable"]);
    expect(warn.mock.calls).toEqual([[{ sourceId: "s1", reason: "0A000" }, "cost guard unavailable"], [{ sourceId: "s2", reason: "bad_json" }, "cost guard unavailable"]]);
  });
});

describe("countRefusedExtras", () => {
  it("counts a refused extra and rethrows, passes everything else through", async () => {
    const { d, queryGuard } = deps();
    const refused = new DataError("too_expensive", "x");
    const adapter = { type: "t", execute: vi.fn().mockRejectedValueOnce(refused).mockRejectedValueOnce(new DataError("timeout", "x")).mockResolvedValue("rows") };
    const wrapped = countRefusedExtras(d, adapter as unknown as DataSourceAdapter<never>);
    await expect(wrapped.execute({} as never, {} as never, {} as never)).rejects.toBe(refused);
    await expect(wrapped.execute({} as never, {} as never, {} as never)).rejects.toMatchObject({ code: "timeout" });
    await expect(wrapped.execute({} as never, {} as never, {} as never)).resolves.toBe("rows");
    expect(queryGuard.mock.calls).toEqual([["refused_extra"]]);
    expect(wrapped.type).toBe("t");
  });
});
