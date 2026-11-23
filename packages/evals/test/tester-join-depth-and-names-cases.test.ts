// Black-box tests of join-depth-and-names (eval-harness: "Wrong answers of join depth and names", "Over the depth limit", "Lints of the cases" allowlist of two),
// offline, from the case and scripted data files and the public exports. The execute-mode test of the shop wrong answer is in the .integration file.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ModelError, createScriptedProvider } from "@paneloom/model";
import { evalCases, lintCases, runEvals, scriptedProviderFromResponses, scriptedProviderForCase, type EvalCase } from "../src/index.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Obj = Record<string, any>;
const byId = (id: string) => evalCases.find((c) => c.id === id)! as unknown as Obj;
const file = (rel: string) => JSON.parse(readFileSync(new URL(`../${rel}`, import.meta.url), "utf8")) as Obj[];
const ID = "aw-units-by-category-too-deep";
const mentionsFailed = (v: unknown): boolean => (Array.isArray(v) ? v.some(mentionsFailed) : v && typeof v === "object" ? Object.entries(v).some(([, x]) => mentionsFailed(x)) : v === "failed");

describe("aw-units-by-category-too-deep accepts no failure", () => {
  it("no check holds the value failed, and the first branch is a clarification alone", () => {
    const c = byId(ID);
    expect(mentionsFailed(c.checks)).toBe(false);
    const any = c.checks.find((k: Obj) => k.type === "any_of");
    expect(any.of[0]).toEqual([{ type: "status", equals: "clarification" }]);
    expect(any.of).toHaveLength(3);
  });
  it("the rule keeps quote and names, has no gap; the title says nothing of failing", () => {
    const c = byId(ID);
    expect(c.rule.quote).toBe("cannot be given without a choice from the user");
    expect(c.rule.names).toEqual(["productsubcategory.name", "transactionhistory"]);
    expect(c.rule.gap).toBeUndefined();
    expect(c.title).not.toContain("fail, ");
    expect(c.prompt).toBe("Units sold by product category.");
  });
  it("a run that ends failed does not pass the case", async () => {
    const r = await runEvals({ cases: [evalCases.find((c) => c.id === ID)!], provider: () => createScriptedProvider({ responses: [new ModelError("provider_unreachable", "down")], onExhausted: "repeat-last" }) });
    expect(r.cases[0]).toMatchObject({ outcome: "failed", result: "failed" });
  });
  it("no failure is an accepted answer for any case", async () => {
    const r = await runEvals({ cases: evalCases, provider: createScriptedProvider({ responses: [new ModelError("provider_unreachable", "down")], onExhausted: "repeat-last" }) });
    expect(r.summary.failed).toBe(evalCases.length);
    for (const c of r.cases) expect(c, c.id).toMatchObject({ outcome: "failed", result: "failed" });
  });
  it("the scripted answer of the case still passes offline", async () => {
    const r = await runEvals({ cases: [evalCases.find((c) => c.id === ID)!], provider: scriptedProviderForCase });
    expect(r.cases[0]).toMatchObject({ outcome: "passed" });
  });
});

describe("the allowlist of the lints is two entries", () => {
  it("without an allowlist exactly two findings remain, and none is no-failed", () => {
    const f = lintCases(evalCases, []);
    expect(f.map((x) => x.split(":").slice(0, 2).join(":")).sort()).toEqual(["chat-refuse-scoped-add: category-word", "hd-direction-resolution-time: category-word"]);
    expect(f.some((x) => x.includes("no-failed"))).toBe(false);
    expect(f.some((x) => x.includes(ID))).toBe(false);
  });
  it("a stale entry for the removed one is itself a finding", () => {
    const f = lintCases(evalCases, [{ case: ID, lint: "no-failed", reason: "stale entry, must be reported" }]);
    expect(f.length).toBeGreaterThan(2);
    expect(f.some((x) => x.includes(ID))).toBe(true);
  });
});

describe("wrong answers of join depth and names", () => {
  it("aw-units-by-category-too-deep.wrong.json has 'four joins to category': a selection answer, then four joins from salesorderdetail", () => {
    const e = file(`scripted/${ID}.wrong.json`).find((x) => x.what === "four joins to category")!;
    expect(e).toBeDefined();
    expect(JSON.parse(e.responses[0])).toEqual({ tables: ["salesorderdetail", "productcategory"] });
    const d = JSON.parse(e.responses[1]);
    const q = d.widgets[0].query;
    expect(q.table).toBe("salesorderdetail");
    expect(q.joins.map((j: Obj) => j.table)).toEqual(["specialofferproduct", "product", "productsubcategory", "productcategory"]);
  });
  it("it fails offline: the run ends failed and the case fails (join_limit itself is the validator's, see the spec scenario)", async () => {
    const e = file(`scripted/${ID}.wrong.json`).find((x) => x.what === "four joins to category")!;
    const c = evalCases.find((x) => x.id === ID) as EvalCase;
    const r = await runEvals({ cases: [c], provider: () => scriptedProviderFromResponses(e.responses as never) });
    expect(r.cases[0]).toMatchObject({ outcome: "failed", result: "failed" });
    expect(JSON.stringify(r.cases[0])).toContain("status is failed");
  });
  it("shop-headcount-per-manager.wrong.json has 'by manager id, no name': a BarChart of count by employees.manager_id, no join", () => {
    const e = file("scripted/shop-headcount-per-manager.wrong.json").find((x) => x.what === "by manager id, no name")!;
    expect(e).toBeDefined();
    const w = JSON.parse(e.responses.at(-1)).widgets[0];
    expect(w.component).toBe("BarChart");
    expect(w.query.table).toBe("employees");
    expect(w.query.joins ?? []).toEqual([]);
    expect(w.query.measures.map((m: Obj) => m.agg)).toEqual(["count"]);
    expect(w.query.dimensions.map((d: Obj) => d.field)).toEqual(["manager_id"]);
  });
  it("it fails offline on the checks of the join", async () => {
    const e = file("scripted/shop-headcount-per-manager.wrong.json").find((x) => x.what === "by manager id, no name")!;
    const c = evalCases.find((x) => x.id === "shop-headcount-per-manager") as EvalCase;
    const r = await runEvals({ cases: [c], provider: () => scriptedProviderFromResponses(e.responses as never) });
    expect(r.cases[0]).toMatchObject({ outcome: "failed" });
    const k = (r.cases[0] as Obj).checks.find((x: Obj) => x.type === "uses_join");
    expect(k?.status ?? "failed").toBe("failed");
  });
});
