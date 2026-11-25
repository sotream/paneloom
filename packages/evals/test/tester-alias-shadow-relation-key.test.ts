import { readdirSync } from "node:fs";
import { validateDashboard, validateWidget } from "@paneloom/catalog";
import { createScriptedProvider } from "@paneloom/model";
import { describe, expect, it } from "vitest";
import { evalCases, runEvals, type Dataset } from "../src/index.js";
import { read, sourceSchemaFor } from "./helpers.js";

// Black-box tests from openspec/changes/alias-shadow-relation-key tasks 2.2 and 2.3. Offline, no debug-raw.jsonl.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const WRONG_HITS = [
  "erp-spend-by-supplier-country.wrong.json",
  "infra-readings-per-cluster.wrong.json",
  "shop-orders-by-city-ambiguous.wrong.json",
];
const caseId = (f: string) => f.replace(/\.(alternatives|wrong)\.json$/, "").replace(/\.json$/, "");
const datasetOf = (f: string): Dataset => JSON.parse(read(`cases/${caseId(f)}.json`)).dataset;
const widgetsIn = (v: Any, out: Any[] = []): Any[] => {
  if (Array.isArray(v)) v.forEach((x) => widgetsIn(x, out));
  else if (v && typeof v === "object") {
    if (v.query && typeof v.query === "object" && typeof v.query.table === "string") out.push(v);
    for (const x of Object.values(v)) widgetsIn(x, out);
  }
  return out;
};
const responsesOf = (f: string): string[] => {
  const j = JSON.parse(read(`scripted/${f}`));
  const lists: unknown[][] = Array.isArray(j) ? j.map((e: Any) => e.responses) : [j.responses];
  return lists.flat().filter((s): s is string => typeof s === "string");
};
const errorsOf = (f: string): Any[] => {
  const schema = sourceSchemaFor(datasetOf(f));
  const out: Any[] = [];
  for (const s of responsesOf(f)) {
    let parsed: Any;
    try {
      parsed = JSON.parse(s);
    } catch {
      continue;
    }
    for (const w of widgetsIn(parsed)) {
      const r = validateWidget(w, { schema, requireReason: true }) as Any;
      if (!r.ok) out.push(...r.errors);
    }
  }
  return out;
};

describe("the three known-wrong answers keep the old message", () => {
  it.each(WRONG_HITS)("%s: alias_shadows_column offers to rename the alias", (f) => {
    const hits = errorsOf(f).filter((e) => e.code === "alias_shadows_column");
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) {
      expect(h.message).toContain("pick an alias");
      expect(h.message).not.toContain("For the ");
    }
  });
  it("the sweep of committed answers still gives none", () => {
    const files = readdirSync(new URL("../scripted/", import.meta.url)).filter(
      (f) => f.endsWith(".json") && !WRONG_HITS.includes(f),
    );
    for (const f of files)
      expect(
        errorsOf(f).map((e) => e.code),
        f,
      ).not.toContain("alias_shadows_column");
  });
});

// ---- replay of shop-customer-order-totals, run 1 (design 4) ---------------------------------------------------------------------------------
const totals = evalCases.find((c) => c.id === "shop-customer-order-totals")!;
const committed = JSON.parse(
  JSON.parse(read("scripted/shop-customer-order-totals.json")).responses[0],
);
const build = (idDim: Record<string, unknown>, columnField?: string) => {
  const d = structuredClone(committed);
  const w = d.widgets[0];
  const alias = columnField ?? (idDim["alias"] as string);
  w.query = {
    ...w.query,
    dimensions: [idDim, { table: "customers", field: "name", alias: "name" }],
    measures: [{ agg: "sum", field: "amount", alias: "total_orders" }],
    orderBy: [{ by: "total_orders", dir: "desc" }],
  };
  w.props = {
    ...w.props,
    columns: [
      { field: alias, label: "Id", type: "number", priority: 1 },
      { field: "name", label: "Name", type: "text", priority: 1 },
      { field: "total_orders", label: "Total", type: "currency", priority: 1 },
    ],
    sort: { field: "total_orders", direction: "desc" },
  };
  return d;
};
const RUN1 = build({ field: "id", alias: "customer_id" });
const RENAMED = build({ field: "id", alias: "cust_id" }, "customer_id");
const FIXED = build({ table: "customers", field: "id", alias: "customer_id" });
const strict = (d: unknown) =>
  validateDashboard(d, { schema: sourceSchemaFor("shop"), requireReason: true }) as Any;
const KEY_MSG =
  'This groups by orders.id. For the customer use "field": "customer_id", or "table": "customers", "field": "id".';

describe("replay of shop-customer-order-totals, run 1", () => {
  it("attempt 1 gives alias_shadows_column only, with the relation-key message", () => {
    const r = strict(RUN1);
    expect(r.ok).toBe(false);
    expect(r.errors.map((e: Any) => e.code)).toEqual(["alias_shadows_column"]);
    expect(r.errors[0].message).toBe(KEY_MSG);
  });
  it("the corrected answer validates", () => {
    expect(strict(FIXED).ok).toBe(true);
  });
  it("the message does not lead to cust_id: no 'alias' wording", () => {
    expect(strict(RUN1).errors[0].message.toLowerCase()).not.toContain("alias");
  });
  it("scripted run: repair carries the message, outcome passed", async () => {
    const provider = createScriptedProvider({
      responses: [JSON.stringify(RUN1), JSON.stringify(FIXED)],
    });
    const run = await runEvals({ cases: [totals], provider });
    expect(provider.calls).toHaveLength(2);
    const repair = provider.calls[1]!.messages.map((m) => m.content).join("\n");
    expect(repair).toContain(JSON.stringify(KEY_MSG).slice(1, -1)); // JSON in the prompt
    expect(repair).not.toContain("pick an alias");
    expect((run.cases[0] as Any).outcome).toBe("passed");
  });
  it("a repair that only renames the alias to cust_id is refused", () => {
    expect(strict(RENAMED).ok).toBe(false);
  });
});
