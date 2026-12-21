import { describe, expect, it } from "vitest";
import * as catalog from "../src/index.js";
import { humanField, queryDetails } from "../src/index.js";

/*
 * Black-box tests of openspec/changes/readable-data-notes (#1106 item 3), from its specs only (readable-names, query-details).
 * `readableQueryDetails` is reached by name; the missing-values note itself is tested in the browser
 * (packages/backend/test/tester-readable-data-notes-ui.integration.test.ts).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const readable = (w: Any): Any => (catalog as Any).readableQueryDetails(w);
const Q = (o: Record<string, unknown> = {}): Any => ({ source: "crm", table: "orders", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10, ...o });
const W = (query: Any, component = "BarChart", props: Any = { title: "T" }): Any => ({ id: "w1", component, props, query, layout: { col: 0, row: 0, w: 6, h: 3 }, confidence: 0.9 });

describe("humanField: business acronyms (readable-names)", () => {
  it("mrr_usd, arr, kpi_name, roi_pct", () => {
    expect(["mrr_usd", "arr", "kpi_name", "roi_pct"].map(humanField)).toEqual(["MRR usd", "ARR", "KPI name", "ROI pct"]);
  });
  it("a whole word in any case is upper-cased", () => {
    expect(["MRR", "Arr", "total_mrr", "kpi"].map(humanField)).toEqual(["MRR", "ARR", "Total MRR", "KPI"]);
  });
  it("only a whole word: a longer word keeps its case", () => {
    expect(humanField("marriage_rate")).toBe("Marriage rate");
    expect(humanField("mrrs")).toBe("Mrrs");
    expect(humanField("kpis_total")).toBe("Kpis total");
  });
  it("the earlier acronyms stay", () => {
    expect(["customer_id", "video_url", "id", "user_ids"].map(humanField)).toEqual(["Customer ID", "Video URL", "ID", "User ids"]);
  });
});

describe("readableQueryDetails: Aggregation names the measure by its label", () => {
  it("a KPI with a title: 'Sum of MRR, $', not 'Sum of MRR usd'", () => {
    const w = W(Q({ measures: [{ agg: "sum", field: "mrr_usd", alias: "mrr" }], limit: 1 }), "KpiCard", { title: "MRR, $" });
    expect(readable(w).aggregation).toBe("Sum of MRR, $");
  });
  it("every aggregation word takes the KPI's title", () => {
    for (const [agg, word] of [["avg", "Average of"], ["min", "Smallest of"], ["max", "Largest of"], ["count", "Count of"], ["count_distinct", "Distinct count of"]] as const) {
      const w = W(Q({ measures: [{ agg, field: "mrr_usd", alias: "m" }], limit: 1 }), "KpiCard", { title: "MRR, $" });
      expect(readable(w).aggregation, agg).toBe(`${word} MRR, $`);
    }
  });
  it("a DataTable column's label, found by the measure's alias, as written", () => {
    const w = W(Q({ measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [{ field: "lead_source", alias: "lead_source" }] }), "DataTable", {
      title: "T", columns: [{ field: "lead_source", label: "Source", type: "text", priority: 1 }, { field: "total", label: "Amount, $", type: "number", priority: 2 }],
    });
    expect(readable(w).aggregation).toBe("Sum of Amount, $");
  });
  it("no stored label: the human name of the field (BarChart)", () => {
    const q = Q({ measures: [{ agg: "sum", field: "amount", alias: "total" }] });
    expect(readable(W(q)).aggregation).toBe("Sum of Amount");
    expect(queryDetails(q).aggregation).toBe("sum of amount as total");
  });
  // it.fails until data-note-stacking is merged (query-details: humanColumn)
  it.fails("a LineChart with mrr_usd and no label: 'Sum of MRR, $'", () => {
    const w = W(Q({ measures: [{ agg: "sum", field: "mrr_usd", alias: "mrr" }] }), "LineChart");
    expect(readable(w).aggregation).toBe("Sum of MRR, $");
  });
  it("count of rows has no label to take", () => {
    expect(readable(W(Q({ measures: [{ agg: "count", alias: "n" }] }))).aggregation).toBe("Count of rows");
  });
});
