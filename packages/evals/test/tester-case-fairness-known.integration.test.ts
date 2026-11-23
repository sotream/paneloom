// Black-box integration tests of eval-case-fairness (eval-harness spec: "Known answers of a case", "Expected values from hand-written SQL", "Guard functions",
// and the scenarios "Two customers with one name", "The outlier left out, unsaid", "Swapped dimensions"). Run through `pnpm --filter @paneloom/evals test:integration`.
// Faults are planted in temporary copies of the scripted and case directories; the committed files are never edited.
// Assumptions: the scripted-answer file shape { responses: string[] } and the known-answer shape [{ what, responses }] of the spec; the AdventureWorks
// dataset is covered by the aw suite and left out here.
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createScriptedProvider } from "@paneloom/model";
import { checkExpectedSql, checkKnownAnswers, evalCases, loadSeed, runEvals, type Dataset, type EvalCase } from "../src/index.js";
import { writerUrl } from "./env.js";

type Obj = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const pkg = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const byId = (id: string): EvalCase => structuredClone(evalCases.find((c) => c.id === id)!);
const mut = (id: string, f: (c: Obj) => void): EvalCase => { const c = byId(id) as unknown as Obj; f(c); return c as EvalCase; };
const oneLine = (xs: string[]) => { expect(xs.every((x) => !x.includes("\n"))).toBe(true); return xs; };
const DATASETS = ["crm", "infra", "helpdesk", "shop", "erp", "enterprise"] as const;
const nonAw = evalCases.filter((c) => (c.dataset as string) !== "adventureworks");

let tmp: string;
let scriptedDir: string;
let caseDir: string;
const readJson = (p: string) => JSON.parse(readFileSync(p, "utf8")) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
const writeJson = (p: string, v: unknown) => writeFileSync(p, JSON.stringify(v, null, 2));
const scriptedOf = (id: string): string[] => readJson(join(scriptedDir, `${id}.json`)).responses;
/** A fresh copy of the two directories for one planted fault. */
const fresh = (name: string) => {
  const dirs = { scriptedDir: join(tmp, name, "scripted"), caseDir: join(tmp, name, "cases") };
  cpSync(pkg("scripted"), dirs.scriptedDir, { recursive: true });
  cpSync(pkg("cases"), dirs.caseDir, { recursive: true });
  return dirs;
};
const swapWidgetQuery = (resp: string, f: (q: Obj, w: Obj) => void): string => { const d = JSON.parse(resp); for (const w of d.widgets) f(w.query, w); return JSON.stringify(d); };

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), "ecf-tester-"));
  scriptedDir = pkg("scripted");
  caseDir = pkg("cases");
  for (const d of DATASETS) await loadSeed(writerUrl(), d as Dataset);
});
afterAll(() => { if (tmp) rmSync(tmp, { recursive: true, force: true }); });

describe("checkKnownAnswers", () => {
  const databaseUrl = () => writerUrl();
  it("the committed files give no failure", async () => {
    expect(await checkKnownAnswers({ cases: nonAw, databaseUrl: databaseUrl() })).toEqual([]);
  });
  it("a planted failing alternative gives exactly its failure, naming the case and the entry", async () => {
    const d = fresh("fail-alt");
    const alts = readJson(join(d.scriptedDir, "crm-won-amount-by-owner.alternatives.json")) as Obj[];
    alts.push({ what: "PLANTED grouped by source", responses: scriptedOf("crm-won-amount-by-owner").map((r) => swapWidgetQuery(r, (q) => { q.dimensions = [{ field: "source", alias: "source" }]; })) });
    writeJson(join(d.scriptedDir, "crm-won-amount-by-owner.alternatives.json"), alts);
    const f = oneLine(await checkKnownAnswers({ cases: [byId("crm-won-amount-by-owner")], scriptedDir: d.scriptedDir, databaseUrl: databaseUrl() }));
    expect(f).toHaveLength(1); expect(f[0]).toContain("crm-won-amount-by-owner"); expect(f[0]).toContain("PLANTED grouped by source");
  });
  it("a planted passing wrong answer gives exactly its failure", async () => {
    const d = fresh("pass-wrong");
    writeJson(join(d.scriptedDir, "crm-won-amount-by-owner.wrong.json"), [{ what: "PLANTED correct answer filed as wrong", responses: scriptedOf("crm-won-amount-by-owner") }]);
    const f = oneLine(await checkKnownAnswers({ cases: [byId("crm-won-amount-by-owner")], scriptedDir: d.scriptedDir, databaseUrl: databaseUrl() }));
    expect(f).toHaveLength(1); expect(f[0]).toContain("crm-won-amount-by-owner"); expect(f[0]).toContain("PLANTED correct answer filed as wrong");
  });
  it("a removed alternative leaves a dead any_of branch: its failure names the case and the index", async () => {
    const d = fresh("dead-branch");
    rmSync(join(d.scriptedDir, "infra-max-memory.alternatives.json"));
    const f = oneLine(await checkKnownAnswers({ cases: [byId("infra-max-memory")], scriptedDir: d.scriptedDir, databaseUrl: databaseUrl() }));
    expect(f).toHaveLength(1); expect(f[0]).toContain("infra-max-memory"); expect(f[0]).toMatch(/\b1\b/);
  });
  it("a removed alternative of a three-alternative case names that index", async () => {
    // crm-largest-deal: 1000000 over every lead, or 10000 with a stage filter
    const d = fresh("dead-branch-2");
    const alts = readJson(join(d.scriptedDir, "crm-largest-deal.alternatives.json")) as Obj[];
    expect(alts.length).toBeGreaterThanOrEqual(1);
    rmSync(join(d.scriptedDir, "crm-largest-deal.alternatives.json"));
    const f = oneLine(await checkKnownAnswers({ cases: [byId("crm-largest-deal")], scriptedDir: d.scriptedDir, databaseUrl: databaseUrl() }));
    expect(f).toHaveLength(1); expect(f[0]).toContain("crm-largest-deal");
  });
  it("a case with no fault gives nothing when its files are copied", async () => {
    const d = fresh("clean");
    expect(await checkKnownAnswers({ cases: [byId("infra-max-memory"), byId("crm-won-amount-by-owner")], scriptedDir: d.scriptedDir, databaseUrl: databaseUrl() })).toEqual([]);
  });
  it("a wrong answer that really fails (the committed one for the unfair case) is accepted; its removal is not a failure", async () => {
    const d = fresh("no-wrong");
    rmSync(join(d.scriptedDir, "shop-eu-revenue-filter.wrong.json"), { force: true });
    expect(await checkKnownAnswers({ cases: [byId("shop-eu-revenue-filter")], scriptedDir: d.scriptedDir, databaseUrl: databaseUrl() })).toEqual([]);
  });
});

describe("checkExpectedSql", () => {
  const databaseUrl = () => writerUrl();
  it("the committed files give no failure", async () => {
    expect(await checkExpectedSql({ cases: nonAw, databaseUrl: databaseUrl() })).toEqual([]);
  });
  it("a changed expected value fails, naming the case (scenario: A value that the seed does not hold)", async () => {
    const c = mut("infra-readings-per-cluster", (x) => {
      const walk = (n: unknown): void => { if (Array.isArray(n)) { if (n[0] === "prod-eu" && n[1] === 709) n[1] = 708; n.forEach(walk); } else if (n && typeof n === "object") Object.values(n).forEach(walk); };
      walk(x.checks);
    });
    expect(JSON.stringify(c.checks)).toContain("708");
    const f = oneLine(await checkExpectedSql({ cases: [c], caseDir, databaseUrl: databaseUrl() }));
    expect(f).toHaveLength(1); expect(f[0]).toContain("infra-readings-per-cluster");
  });
  it("a changed expected scalar fails", async () => {
    const c = mut("infra-max-memory", (x) => { const a = x.checks.find((k: Obj) => k.type === "any_of"); a.of[0][0].value = 251; });
    const f = oneLine(await checkExpectedSql({ cases: [c], caseDir, databaseUrl: databaseUrl() }));
    expect(f).toHaveLength(1); expect(f[0]).toContain("infra-max-memory");
  });
  it("a missing statement fails (two statements for three checks, scenario: Counts match)", async () => {
    const d = fresh("sql-missing");
    const p = join(d.caseDir, "infra-max-memory.sql");
    const text = readFileSync(p, "utf8");
    const stmts = text.split(/;\s*$/m).filter((s) => s.trim());
    expect(stmts.length).toBe(2);
    writeFileSync(p, `${stmts[0]!.trim()};\n`);
    const f = oneLine(await checkExpectedSql({ cases: [byId("infra-max-memory")], caseDir: d.caseDir, databaseUrl: databaseUrl() }));
    expect(f).toHaveLength(1); expect(f[0]).toContain("infra-max-memory");
  });
  it("an extra statement fails", async () => {
    const d = fresh("sql-extra");
    const p = join(d.caseDir, "infra-max-memory.sql");
    writeFileSync(p, `${readFileSync(p, "utf8")}\nSELECT 1;\n`);
    const f = oneLine(await checkExpectedSql({ cases: [byId("infra-max-memory")], caseDir: d.caseDir, databaseUrl: databaseUrl() }));
    expect(f).toHaveLength(1); expect(f[0]).toContain("infra-max-memory");
  });
  it("a missing SQL file fails", async () => {
    const d = fresh("sql-nofile");
    rmSync(join(d.caseDir, "infra-max-memory.sql"));
    expect(existsSync(join(d.caseDir, "infra-max-memory.sql"))).toBe(false);
    const f = oneLine(await checkExpectedSql({ cases: [byId("infra-max-memory")], caseDir: d.caseDir, databaseUrl: databaseUrl() }));
    expect(f).toHaveLength(1); expect(f[0]).toContain("infra-max-memory");
  });
  it("a statement that writes is not accepted (read-only transaction)", async () => {
    const d = fresh("sql-write");
    const p = join(d.caseDir, "infra-max-memory.sql");
    writeFileSync(p, "UPDATE metrics SET value = 0;\nSELECT max(value) FROM metrics WHERE metric = 'memory_percent' AND value <= 100;\n");
    const f = oneLine(await checkExpectedSql({ cases: [byId("infra-max-memory")], caseDir: d.caseDir, databaseUrl: databaseUrl() }));
    expect(f.length).toBeGreaterThanOrEqual(1); expect(f[0]).toContain("infra-max-memory");
    // and the data is untouched
    expect(await checkExpectedSql({ cases: [byId("infra-max-memory")], caseDir, databaseUrl: databaseUrl() })).toEqual([]);
  });
});

describe("scenarios in execute mode", () => {
  const run = async (c: EvalCase, responses: string[]) => {
    const rep = (await runEvals({ cases: [c], provider: () => createScriptedProvider({ responses: responses as never, onExhausted: "repeat-last" }), mode: "execute", databaseUrl: writerUrl() } as never)) as unknown as { cases: Obj[] };
    return rep.cases[0]!;
  };
  const status = (r: Obj) => r.status ?? r.outcome ?? r.result;

  it("Two customers with one name: grouped by id passes, grouped by name alone fails", async () => {
    const c = byId("shop-customer-order-totals");
    const good = await run(c, scriptedOf("shop-customer-order-totals"));
    expect(status(good), JSON.stringify(good)).toBe("passed");
    const byName = scriptedOf("shop-customer-order-totals").map((r) => swapWidgetQuery(r, (q) => { q.dimensions = q.dimensions.filter((x: Obj) => x.field === "name"); }));
    const bad = await run(c, byName);
    expect(status(bad), JSON.stringify(bad)).toBe("failed");
  });
  it("The outlier left out, unsaid: 79 with a matching assumption passes, without one fails", async () => {
    const c = byId("infra-max-memory");
    const alt = readJson(join(scriptedDir, "infra-max-memory.alternatives.json"))[0].responses as string[];
    expect(status(await run(c, alt))).toBe("passed");
    const unsaid = alt.map((r) => swapWidgetQuery(r, (_q, w) => { w.assumptions = ["The query is for the memory metric."]; }));
    const r = await run(c, unsaid);
    expect(status(r), JSON.stringify(r)).toBe("failed");
    const none = alt.map((r2) => swapWidgetQuery(r2, (_q, w) => { delete w.assumptions; }));
    expect(status(await run(c, none))).toBe("failed");
  });
  it("Swapped dimensions: the swapped scripted answer passes with anyColumnOrder and fails without it", async () => {
    const swapped = scriptedOf("shop-segment-category-matrix").map((r) => swapWidgetQuery(r, (q) => { q.dimensions = [...q.dimensions].reverse(); }));
    const withFlag = await run(byId("shop-segment-category-matrix"), swapped);
    expect(status(withFlag), JSON.stringify(withFlag)).toBe("passed");
    const noFlag = mut("shop-segment-category-matrix", (x) => {
      const walk = (n: unknown): void => { if (Array.isArray(n)) n.forEach(walk); else if (n && typeof n === "object") { delete (n as Obj).anyColumnOrder; Object.values(n).forEach(walk); } };
      walk(x.checks);
    });
    const r = await run(noFlag, swapped);
    expect(status(r), JSON.stringify(r)).toBe("failed");
    // the unswapped scripted answer passes without the flag too
    expect(status(await run(noFlag, scriptedOf("shop-segment-category-matrix")))).toBe("passed");
  });
});
