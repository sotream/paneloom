// Black-box tests of repeated-names-signal, eval-harness "The merged-names signal" and "Merged names in the report", from the spec only.
// Run through `pnpm --filter @paneloom/evals test:integration`. Scripted answers only: no billed run.
import { beforeAll, describe, expect, it } from "vitest";
import { createScriptedProvider } from "@paneloom/model";
import { evalCases, loadSeed, runEvals, scriptedProviderForCase, seedSchemas, toMarkdown, type EvalCase } from "../src/index.js";
import { writerUrl } from "./env.js";
import { byId, scriptedOf, wrongOf, type Obj } from "./tester-group-by-identifier-shared.js";

const TOTALS = "shop-customer-order-totals";
const STAGE = "crm-funnel-by-stage";
const HEADING = "## Merged names";

const run = async (c: EvalCase, responses: string[], opts: { mode?: "execute" | "static"; repeat?: number } = {}) => {
  const mode = opts.mode ?? "execute";
  const rep = (await runEvals({
    cases: [c], repeat: opts.repeat,
    provider: () => createScriptedProvider({ responses: responses as never, onExhausted: "repeat-last" }),
    ...(mode === "execute" ? { mode, databaseUrl: writerUrl() } : {}),
  } as never)) as unknown as Obj;
  return { rep, c: rep.cases[0] as Obj, json: JSON.stringify(rep), md: toMarkdown(rep as never) };
};
const wrong = () => wrongOf(TOTALS)[0]!.responses;

beforeAll(async () => { await loadSeed(writerUrl(), "shop"); await loadSeed(writerUrl(), "crm"); });

describe("The merged-names signal", () => {
  it("Two customers with one name: the wrong answer has a merged name", async () => {
    const r = await run(byId(TOTALS), wrong());
    expect(r.c.mergedNames, JSON.stringify(r.c)).toBe(1);
    expect(r.c.runs).toBe(1);
    expect(r.md.trimEnd().split("\n").at(-1)).toBe(`- \`${TOTALS}\`: 1 of 1 runs merge rows that share a label`);
    // the signal changes no outcome and no check: the same verdict with the signal and, for the outcome, a run never errors
    expect(r.c.outcome ?? r.c.result ?? r.c.status).not.toBe("error");
    expect(r.rep.summary.erroredRuns ?? 0).toBe(0);
  });
  it("Grouped by the id: the scripted answer has no merged name and passes", async () => {
    const r = await run(byId(TOTALS), scriptedOf(TOTALS));
    expect(r.c).not.toHaveProperty("mergedNames");
    expect(r.c.passedRuns).toBe(1);
    expect(r.md).not.toContain(HEADING);
    expect(r.json).not.toContain("mergedNames");
  });
  it("A category is not a name: a BarChart of count by stage has no merged name", async () => {
    const r = await run(byId(STAGE), scriptedOf(STAGE));
    expect(r.c).not.toHaveProperty("mergedNames");
    expect(r.c.passedRuns, JSON.stringify(r.c)).toBe(1);
    expect(r.md).not.toContain(HEADING);
  });
  it("A BarChart grouped by the name alone over two entities sharing a name has a merged name", async () => {
    const chart = JSON.parse(wrong()[0]!) as Obj;
    chart.widgets[0].component = "BarChart";
    chart.widgets[0].props = { title: "Totals", summable: true };
    chart.widgets[0].query.limit = 20;
    const r = await run(byId(TOTALS), [JSON.stringify(chart)]);
    expect(r.c.mergedNames, JSON.stringify(r.c)).toBe(1);
  });
  it("Static mode: the wrong answer runs no extra query and has no merged name", async () => {
    const r = await run(byId(TOTALS), wrong(), { mode: "static" });
    expect(r.c).not.toHaveProperty("mergedNames");
    expect(r.md).not.toContain(HEADING);
    expect(r.json).not.toContain("mergedNames");
  });
  it("A failing extra query: the widget has no merged name and the run is judged as before, never error", async () => {
    const base = await run(byId(TOTALS), wrong());
    const shop = seedSchemas.shop as Obj;
    const saved = shop.relations;
    // a copied schema whose relation names a key that the seed does not have, so that the extra query cannot compile or run
    shop.relations = [...(saved as Obj[]).filter((x) => x.to !== "customers" && !String(x.to).startsWith("customers.")), { name: "ghost_fk", from: "orders.customer_id", to: "customers.ghost_key" }];
    try {
      const r = await run(byId(TOTALS), wrong());
      expect(r.c.outcome ?? r.c.result ?? r.c.status).not.toBe("error");
      expect(r.c.erroredRuns ?? 0).toBe(0);
      expect(r.c).not.toHaveProperty("mergedNames");
      expect(r.c.passedRuns).toBe(base.c.passedRuns);
    } finally { shop.relations = saved; }
  });
});

describe("Merged names in the report", () => {
  it("One merged run of five: mergedNames is 1 and the markdown ends with the line", async () => {
    const ok = scriptedOf(TOTALS)[0]!;
    const r = await run(byId(TOTALS), [ok, ok, wrong()[0]!, ok, ok], { repeat: 5 });
    expect(r.c.runs).toBe(5);
    expect(r.c.mergedNames, JSON.stringify(r.c)).toBe(1);
    expect(r.md.trimEnd().split("\n").at(-1)).toBe(`- \`${TOTALS}\`: 1 of 5 runs merge rows that share a label`);
    const tail = r.md.trimEnd().split("\n").slice(0, -1).filter((l, i, a) => i >= a.length - 2);
    expect(tail.includes(HEADING)).toBe(true);
    expect(r.md.split("\n\n" + HEADING).length).toBe(2); // a blank line before the heading, once
  });
  it("The signal moves no pass rate: the same passedRuns and summary with and without a merged run", async () => {
    const ok = scriptedOf(TOTALS)[0]!;
    const r = await run(byId(TOTALS), [ok, ok, wrong()[0]!, ok, ok], { repeat: 5 });
    expect(r.rep.summary.passedRuns).toBe(4); // the wrong run fails its values check as it did before the signal
    expect(r.rep.summary.passRate).toBeCloseTo(0.8, 5);
    expect(r.c.erroredRuns ?? 0).toBe(0);
    expect(r.rep.summary.runs).toBe(5);
  });
  it("No merged names: the committed scripted static run has no mergedNames, no section and no key in report.json", async () => {
    const r = (await runEvals({ cases: evalCases.filter((c) => c.dataset !== "adventureworks"), provider: scriptedProviderForCase } as never)) as unknown as Obj;
    expect((r.cases as Obj[]).some((c) => "mergedNames" in c)).toBe(false);
    expect(toMarkdown(r as never)).not.toContain(HEADING);
    expect(JSON.stringify(r)).not.toContain("mergedNames");
  });
  it("Counts only: no name, value, table or column of the case in the new report parts", async () => {
    const ok = scriptedOf(TOTALS)[0]!;
    const r = await run(byId(TOTALS), [ok, wrong()[0]!], { repeat: 2 });
    expect(r.c.mergedNames).toBe(1);
    expect(typeof r.c.mergedNames).toBe("number");
    const section = r.md.slice(r.md.indexOf(HEADING));
    expect(section.split("\n").filter((l) => l !== "")).toEqual([HEADING, `- \`${TOTALS}\`: 1 of 2 runs merge rows that share a label`]);
    for (const s of ["Dana", "Smith", "Customer 0", "orders", "customers", "amount", "region"]) expect(section.replace(TOTALS, ""), s).not.toContain(s);
    for (const out of [r.json, r.md]) for (const s of ["Dana Smith", "Customer 01"]) expect(out).not.toContain(s);
  });
});
