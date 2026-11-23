import { describe, expect, it } from "vitest";
import { validateDashboard } from "@paneloom/catalog";
import { buildPrompt, buildSelectionPrompt } from "@paneloom/model";
import { evalCases, runEvals, schemaForCase, scriptedProviderForCase, seedSchemas, tierOf } from "../src/index.js";
import { sourceSchemaFor } from "./helpers.js";

// The real tier offline: everything here reads seeds/adventureworks.schema.json, with no database and no download.
const aw = evalCases.filter((c) => c.dataset === "adventureworks");
const schema = seedSchemas.adventureworks;

describe("the AdventureWorks static schema", () => {
  it("holds 68 tables, 19 views and 2 materialized views, and offers 88 relations", () => {
    const kinds = Object.fromEntries(["table", "view", "materialized_view"].map((k) => [k, schema.tables.filter((t) => t.kind === k).length]));
    expect(kinds).toEqual({ table: 68, view: 19, materialized_view: 2 });
    expect(schema.tables).toHaveLength(89);
    expect(schema.relations).toHaveLength(88);
    expect(tierOf("adventureworks")).toBe("real");
  });
  it("does not fit the generate prompt, so selection runs", () => {
    const p = buildPrompt({ kind: "generate", request: "How many sales orders do we have?", schema: schemaForCase({ dataset: "adventureworks" }), source: "adventureworks" });
    expect(p.stats.tablesOmitted).toBeGreaterThan(0); // 72 of 89 when measured, 65 after prompt-diet
  });
  it("its catalog fits: every selection prompt lists all 89 relations within 8192 estimated tokens, 256 to spare", () => {
    expect(aw).toHaveLength(12);
    for (const c of aw) {
      const p = buildSelectionPrompt({ request: c.prompt, schema: schemaForCase(c), source: c.dataset });
      expect([p.stats.tablesIncluded, p.stats.tablesOmitted], c.id).toEqual([89, 0]);
      expect(Math.ceil(p.stats.chars / 3) + 256, c.id).toBeLessThanOrEqual(8192);
    }
  });
});

describe("the aw cases offline", () => {
  it("pass with the scripted provider, each starting with select@2 (by the model, or a question for the two that ask)", async () => {
    const r = await runEvals({ cases: aw, provider: scriptedProviderForCase });
    expect(r.summary).toMatchObject({ total: 12, passed: 12 });
    expect(r.summary.byTier).toMatchObject({ simple: { total: 0, passed: 0 }, medium: { total: 0, passed: 0 }, heavy: { total: 0, passed: 0 }, real: { total: 12, passed: 12 } });
    expect(r.summary.byTier!.real.maxCatalogTokensEst).toBeLessThanOrEqual(8192 - 256);
    expect(r.promptVersions).toContain("select@2");
    const asking = ["aw-orders-by-status-ambiguous", "aw-unanswerable-web-traffic"];
    for (const c of r.cases) {
      expect(c.selection?.via, c.id).toMatchObject(asking.includes(c.id) ? { clarification: 1 } : { model: 1 });
      for (const k of c.checks) if (k.type === "result_scalar" || k.type === "result_values") expect(k.status, c.id).toBe("skipped");
    }
  });
  it("over the depth limit: product category is four joins from an order line", () => {
    const d = {
      version: 2, title: "Units by category",
      widgets: [{
        id: "w", component: "BarChart", props: { title: "Units by category" }, layout: { col: 0, row: 0, w: 8, h: 4 }, confidence: 0.9,
        query: {
          source: "adventureworks", table: "salesorderdetail",
          joins: [{ table: "specialofferproduct" }, { table: "product", via: "FK_SpecialOfferProduct_Product_ProductID" }, { table: "productsubcategory" }, { table: "productcategory" }],
          measures: [{ agg: "sum", field: "orderqty", alias: "units" }], dimensions: [{ table: "productcategory", field: "name", alias: "category" }], filters: [], orderBy: [], limit: 10,
        },
      }],
    };
    const r = validateDashboard(d, { schema: sourceSchemaFor("adventureworks") });
    expect(r.ok).toBe(false);
    expect(r.ok ? [] : r.errors.map((e) => [e.code, e.path])).toContainEqual(["join_limit", "/widgets/0/query/joins/3"]);
  });
});
