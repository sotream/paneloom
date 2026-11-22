import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { evalCases, runCli, runEvals, scriptedProviderForCase } from "../src/index.js";
import { evaluateCheck } from "../src/checks.js";

const sel = { via: "filter", tables: ["wh_shipments", "wh_carriers"], total: 200 };
const ok = { status: "ok" as const, selection: sel };

describe("selection checks", () => {
  it("selection_includes and selection_via", async () => {
    expect((await evaluateCheck({ type: "selection_includes", tables: ["wh_carriers"] }, ok, {})).status).toBe("passed");
    expect((await evaluateCheck({ type: "selection_includes", tables: ["web_orders"] }, ok, {})).status).toBe("failed");
    expect((await evaluateCheck({ type: "selection_via", equals: "model" }, ok, {})).status).toBe("failed");
    expect((await evaluateCheck({ type: "selection_via", equals: ["model", "filter"] }, ok, {})).status).toBe("passed");
  });
  it("the runner gives selection_chosen_includes the names of the model's own answer: a table the code added as a neighbour is not one", async () => {
    const { createScriptedProvider } = await import("@paneloom/model");
    const c = evalCases.find((x) => x.id === "ent-shipments-by-carrier")!;
    const answer = (JSON.parse(readFileSync(new URL("../scripted/ent-shipments-by-carrier.json", import.meta.url), "utf8")) as { responses: string[] }).responses[1]!;
    const check = (tables: string[]) => ({ ...c, id: c.id, checks: [{ type: "selection_includes", tables: ["wh_shipments", "wh_carriers"] }, { type: "selection_chosen_includes", tables }] });
    const run = (tables: string[]) => runEvals({ cases: [check(tables)], provider: createScriptedProvider({ responses: ['{"tables":["wh_carriers"]}', answer] }) });
    const missing = await run(["wh_shipments"]);
    expect(missing.cases[0]!.checks.map((k) => k.status)).toEqual(["passed", "failed"]);
    const chosen = await run(["wh_carriers"]);
    expect(chosen.cases[0]!.checks.map((k) => k.status)).toEqual(["passed", "passed"]);
  });
  it("a result without selection fails both", async () => {
    for (const check of [{ type: "selection_includes", tables: ["a"] }, { type: "selection_via", equals: "model" }]) expect((await evaluateCheck(check, { status: "ok" }, {})).status).toBe("failed");
  });
});

describe("the medium and heavy tiers, offline", () => {
  const cases = evalCases.filter((c) => c.dataset === "erp" || c.dataset === "enterprise");
  it("13 cases pass, start with select@1, the fallback cases use the filter, and the report holds counts only", async () => {
    const r = await runEvals({ cases, provider: scriptedProviderForCase });
    expect(r.summary).toMatchObject({ total: 13, passed: 13 });
    expect(r.summary.byTier!.simple).toEqual({ total: 0, passed: 0 });
    for (const t of ["medium", "heavy"] as const) {
      const row = r.summary.byTier![t];
      expect(row.maxCatalogTokensEst! + 256, t).toBeLessThanOrEqual(8192);
      expect(row).not.toHaveProperty("medianSelectionMs");
    }
    const by = Object.fromEntries(r.cases.map((c) => [c.id, c.selection!]));
    expect(by["erp-fallback-filter"]!.via.filter).toBe(1);
    expect(by["ent-fallback-timeout"]!.via.filter).toBe(1);
    expect(by["erp-unanswerable-satisfaction"]!.via.clarification).toBe(1);
    for (const s of Object.values(by)) {
      expect(s.catalogTokensEst).toBe(Math.ceil(s.catalogChars / 3));
      expect(s).not.toHaveProperty("medianSelectionMs");
    }
    expect(JSON.stringify(r)).not.toMatch(/work_orders|wh_shipments|no_such_table/); // no table name outside the case ids
  });
  it("two runs give byte-identical reports", async () => {
    const [a, b] = [await runEvals({ cases, provider: scriptedProviderForCase }), await runEvals({ cases, provider: scriptedProviderForCase })];
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe("offlineOnly", () => {
  it("is skipped, not failed, with a provider that is not scripted, and listed in the report", async () => {
    const cases = evalCases.filter((c) => c.dataset === "erp" || c.dataset === "enterprise");
    const live = (c: (typeof cases)[number]) => ({ ...scriptedProviderForCase(c), id: "live" });
    const r = await runEvals({ cases, provider: live });
    expect(r.skipped).toEqual(["erp-fallback-filter", "ent-fallback-timeout"]);
    expect(r.cases.map((c) => c.id)).not.toContain("erp-fallback-filter");
    expect(r.summary.total).toBe(11);
    expect(evalCases.filter((c) => c.offlineOnly).map((c) => c.id).sort()).toEqual(["ent-fallback-timeout", "erp-fallback-filter"]);
  });
});

describe("--dataset", () => {
  it("is repeatable and combines with --case", async () => {
    const run = async (...args: string[]) => {
      const dir = mkdtempSync(join(tmpdir(), "pa-eval-ds-"));
      let err = "";
      const code = await runCli(["run", "--provider", "scripted", "--out", dir, ...args], {}, { out: () => undefined, err: (t) => (err += t) });
      return { code, err, report: code === 2 ? null : JSON.parse(readFileSync(join(dir, "report.json"), "utf8")) };
    };
    expect((await run("--dataset", "enterprise")).report.summary.byTier).toMatchObject({ simple: { total: 0 }, medium: { total: 0 }, heavy: { total: 7, passed: 7 } });
    expect((await run("--dataset", "erp", "--dataset", "enterprise")).report.summary.total).toBe(13);
    expect((await run("--dataset", "erp", "--case", "crm-total-leads")).report.summary.total).toBe(7);
    expect((await run("--dataset", "nope")).code).toBe(2);
  });
});
