import { readdirSync } from "node:fs";
import { validateDashboard, validateWidget } from "@paneloom/catalog";
import { createScriptedProvider } from "@paneloom/model";
import { describe, expect, it } from "vitest";
import { evalCases, runEvals, type Dataset } from "../src/index.js";
import { read, sourceSchemaFor } from "./helpers.js";

// Black-box tests from openspec/changes/alias-shadow-guard tasks 3.2 and 3.3: the sweep over the committed answers and the offline replay.
// Written from the spec and the committed scripted/ and cases/ files only.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const scriptedDir = new URL("../scripted/", import.meta.url);
const files = readdirSync(scriptedDir).filter((f) => f.endsWith(".json"));
const caseId = (f: string) => f.replace(/\.(alternatives|wrong)\.json$/, "").replace(/\.json$/, "");
const datasetOf = (f: string): Dataset => JSON.parse(read(`cases/${caseId(f)}.json`)).dataset;

/** Every response of a file as a string, whether the file is { responses } or a list of { what, responses }. */
const responsesOf = (f: string): string[] => {
  const j = JSON.parse(read(`scripted/${f}`));
  const lists: unknown[][] = Array.isArray(j) ? j.map((e: Any) => e.responses) : [j.responses];
  return lists.flat().filter((s): s is string => typeof s === "string");
};
/** Every widget-like object (a query with a table) found anywhere in a parsed answer. */
const widgetsIn = (v: Any, out: Any[] = []): Any[] => {
  if (Array.isArray(v)) v.forEach((x) => widgetsIn(x, out));
  else if (v && typeof v === "object") {
    if (v.query && typeof v.query === "object" && typeof v.query.table === "string") out.push(v);
    for (const x of Object.values(v)) widgetsIn(x, out);
  }
  return out;
};
/** Codes the strict validator gives to the answers of a file. */
const codesOf = (f: string): string[] => {
  const schema = sourceSchemaFor(datasetOf(f));
  const codes: string[] = [];
  for (const s of responsesOf(f)) {
    let parsed: Any;
    try {
      parsed = JSON.parse(s);
    } catch {
      continue;
    }
    for (const w of widgetsIn(parsed)) {
      const r = validateWidget(w, { schema, requireReason: true }) as Any;
      if (!r.ok) codes.push(...r.errors.map((e: Any) => e.code));
    }
  }
  return codes;
};

const WRONG_HITS = [
  "erp-spend-by-supplier-country.wrong.json",
  "infra-readings-per-cluster.wrong.json",
  "shop-orders-by-city-ambiguous.wrong.json",
];

describe("sweep of the committed scripted answers", () => {
  it("there are answer, alternatives and wrong files to sweep", () => {
    expect(files.filter((f) => !/\.(alternatives|wrong)\.json$/.test(f)).length).toBeGreaterThan(
      50,
    );
    expect(files.filter((f) => f.endsWith(".alternatives.json")).length).toBeGreaterThan(5);
    expect(files.filter((f) => f.endsWith(".wrong.json")).length).toBeGreaterThan(20);
  });

  it.each(files.filter((f) => !f.endsWith(".wrong.json")))(
    "%s gives no alias_shadows_column",
    (f) => {
      expect(codesOf(f)).not.toContain("alias_shadows_column");
    },
  );

  it.each(files.filter((f) => f.endsWith(".wrong.json") && !WRONG_HITS.includes(f)))(
    "%s gives no alias_shadows_column (not one of the three)",
    (f) => {
      expect(codesOf(f)).not.toContain("alias_shadows_column");
    },
  );

  it.each(WRONG_HITS)("%s gives alias_shadows_column", (f) => {
    expect(codesOf(f)).toContain("alias_shadows_column");
  });
});

// ---- replay of shop-top-customers-table (the RCA, run 3) -----------------------------------------------------------------------------------------
const shopCase = evalCases.find((c) => c.id === "shop-top-customers-table")!;
const committed = JSON.parse(
  JSON.parse(read("scripted/shop-top-customers-table.json")).responses[0],
);
const withDimension = (dimension: Record<string, unknown>) => {
  const d = structuredClone(committed);
  d.widgets[0].query = { ...d.widgets[0].query, dimensions: [dimension] };
  for (const c of d.widgets[0].props.columns)
    if (c.field === "customer") c.field = dimension["alias"]; // the table columns name the alias
  return d;
};
const RUN3 = withDimension({ field: "id", alias: "customer_id" });
const FIXED = withDimension({ table: "customers", field: "id", alias: "customer_id" });

describe("replay of shop-top-customers-table", () => {
  it("the run-3 answer (orders joined to customers, id as customer_id) gives alias_shadows_column only", () => {
    expect(RUN3.widgets[0].query.table).toBe("orders");
    const r = validateDashboard(RUN3, {
      schema: sourceSchemaFor("shop"),
      requireReason: true,
    }) as Any;
    expect(r.ok).toBe(false);
    expect(r.errors.map((e: Any) => e.code)).toEqual(["alias_shadows_column"]);
    expect(r.errors[0].path).toBe("/widgets/0/query/dimensions/0/alias");
    expect(r.errors[0].received).toBe("customer_id");
  });

  it("the committed answer and the customers.id answer validate", () => {
    for (const d of [committed, FIXED])
      expect(
        validateDashboard(d, { schema: sourceSchemaFor("shop"), requireReason: true }).ok,
      ).toBe(true);
  });

  it("scripted run: attempt 1 is rejected, the repair carries the message, the outcome is accepted", async () => {
    const provider = createScriptedProvider({
      responses: [JSON.stringify(RUN3), JSON.stringify(FIXED)],
    });
    const run = await runEvals({ cases: [shopCase], provider });
    const c = run.cases[0] as Any;
    expect(provider.calls).toHaveLength(2);
    const repair = provider.calls[1]!.messages.map((m) => m.content).join("\n");
    expect(repair).toContain("alias_shadows_column");
    expect(repair).toContain("orders.id");
    // checks that need a database (result_values) are not run offline; with --execute the integration run covers them
    expect(c.outcome).toBe("passed");
  });

  it("scripted run with the run-3 answer twice: the case fails", async () => {
    const provider = createScriptedProvider({
      responses: [JSON.stringify(RUN3), JSON.stringify(RUN3), JSON.stringify(RUN3)],
    });
    const run = await runEvals({ cases: [shopCase], provider });
    expect((run.cases[0] as Any).outcome).toBe("failed");
  });
});
