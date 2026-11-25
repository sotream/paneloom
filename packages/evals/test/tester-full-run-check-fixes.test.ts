import { readdirSync } from "node:fs";
import { validateDashboard } from "@paneloom/catalog";
import { describe, expect, it } from "vitest";
import { checkShape, evalCases, evaluateCheck, lintCases, type EvalOutcome } from "../src/index.js";
import { clone, read, sourceSchemaFor } from "./helpers.js";

/* Black-box tests from openspec/changes/full-run-check-fixes (eval-harness): result_values extraColumns, uses_table without Filters,
 * and the four cases after the full run of 25 November. Fixtures rebuilt from the scenario text. No database, no model. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const byId = (id: string) => evalCases.find((c) => c.id === id)! as Any;
const status = async (check: Any, outcome: EvalOutcome, ctx: Any = {}) =>
  (await evaluateCheck(check, outcome, ctx)).status;

const dataTable = (rowsOfCells: unknown[][]) => {
  const columns = (rowsOfCells[0] ?? []).map((_, i) => ({ alias: `c${i}` }));
  return {
    outcome: {
      status: "ok",
      dashboard: {
        version: 2,
        title: "T",
        widgets: [
          {
            id: "t",
            component: "DataTable",
            props: { columns: [] },
            query: {
              source: "x",
              table: "t",
              measures: [],
              dimensions: [],
              filters: [],
              orderBy: [],
              limit: 10,
            },
            layout: { col: 0, row: 0, w: 8, h: 4 },
            confidence: 0.9,
          },
        ],
      },
    } as Any as EvalOutcome,
    ctx: {
      execute: async () => ({
        columns,
        rows: rowsOfCells.map((r) => Object.fromEntries(r.map((v, i) => [`c${i}`, v]))),
      }),
    },
  };
};
const rv = async (check: Any, rows: unknown[][]) => {
  const { outcome, ctx } = dataTable(rows);
  return status({ type: "result_values", component: "DataTable", ...check }, outcome, ctx);
};

describe("result_values extraColumns", () => {
  const values = [[1576, "Superior Bicycles", 4555897.5]];
  const on = { values, anyColumnOrder: true, extraColumns: true };
  it("an extra count column passes with extraColumns, a changed value fails; without it both fail", async () => {
    expect(await rv(on, [[1576, "Superior Bicycles", 4555897.5, 51]])).toBe("passed");
    expect(await rv(on, [[1576, "Superior Bicycles", 4555897]])).toBe("failed");
    const off = { values, anyColumnOrder: true };
    expect(await rv(off, [[1576, "Superior Bicycles", 4555897.5, 51]])).toBe("failed");
    expect(await rv(off, [[1576, "Superior Bicycles", 4555897]])).toBe("failed");
    expect(
      await rv({ ...off, extraColumns: false }, [[1576, "Superior Bicycles", 4555897.5, 51]]),
    ).toBe("failed");
  });
  it("extra cells may come in any position, and the tolerance applies", async () => {
    expect(await rv(on, [[51, 4555897.5, "Superior Bicycles", 1576]])).toBe("passed");
    expect(await rv({ ...on, tolerance: 1 }, [[1576, "Superior Bicycles", 4555897, 51]])).toBe(
      "passed",
    );
  });
  it("rows still count: one more row, or a row missing an expected cell, fails", async () => {
    expect(
      await rv(on, [
        [1576, "Superior Bicycles", 4555897.5, 51],
        [1, "Other", 2, 3],
      ]),
    ).toBe("failed");
    expect(await rv(on, [[1576, "Superior Bicycles", 51]])).toBe("failed");
    expect(await rv(on, [[1576, "Other", 4555897.5, 51]])).toBe("failed");
  });
  it("several rows match as a multiset, a cell of the expected row is not shared by two rows", async () => {
    const two = {
      values: [
        ["a", 1],
        ["b", 2],
      ],
      anyColumnOrder: true,
      extraColumns: true,
    };
    expect(
      await rv(two, [
        ["b", 2, 9],
        ["a", 1, 8],
      ]),
    ).toBe("passed");
    expect(
      await rv(two, [
        ["a", 1, 9],
        ["a", 1, 8],
      ]),
    ).toBe("failed");
  });
  const withCheck = (check: Any) => ({
    ...byId("crm-total-leads"),
    id: "frc-lint",
    checks: [{ type: "status", equals: "ok" }, check],
  });
  const lintNames = (check: Any) => {
    const c = withCheck(check);
    let shape = "";
    try {
      checkShape(c);
    } catch (e) {
      shape = String((e as Error).message);
    }
    return [shape, ...lintCases([c as never], [])].join("\n");
  };
  it("the case lint rejects extraColumns without anyColumnOrder and names the case", () => {
    const bad = lintNames({
      type: "result_values",
      component: "DataTable",
      values: [["a", 1]],
      extraColumns: true,
    });
    expect(bad).toContain("frc-lint");
    expect(bad).toContain("extraColumns");
    expect(
      lintNames({
        type: "result_values",
        component: "DataTable",
        values: [["a", 1]],
        extraColumns: true,
        anyColumnOrder: false,
      }),
    ).toContain("extraColumns");
  });
  it("with anyColumnOrder the lint has nothing to say about extraColumns", () => {
    expect(
      lintNames({
        type: "result_values",
        component: "DataTable",
        values: [["a", 1]],
        extraColumns: true,
        anyColumnOrder: true,
      }),
    ).not.toContain("extraColumns");
  });
  it("the committed cases lint clean apart from the allowlist, and have a valid shape", () => {
    for (const c of evalCases) expect(() => checkShape(c), c.id).not.toThrow();
    const f = lintCases(evalCases, [
      { case: "hd-direction-resolution-time", lint: "category-word", reason: "unit" },
      { case: "chat-refuse-scoped-add", lint: "category-word", reason: "new chart" },
    ]);
    expect(f).toEqual([]);
  });
});

describe("uses_table leaves Filter widgets out", () => {
  const q = (table: string, extra: Any = {}) => ({
    source: "shop",
    table,
    measures: [],
    dimensions: [],
    filters: [],
    orderBy: [],
    limit: 20,
    ...extra,
  });
  const filter = {
    id: "f",
    component: "Filter",
    props: { label: "Segment", control: "select" },
    query: q("customers", { dimensions: [{ field: "segment", alias: "segment" }] }),
    layout: { col: 0, row: 0, w: 3, h: 1 },
    confidence: 0.9,
  };
  const matrix = {
    id: "m",
    component: "DataTable",
    props: { columns: [] },
    query: q("order_items", {
      joins: [
        { table: "orders" },
        { table: "customers" },
        { table: "products" },
        { table: "categories" },
      ],
      measures: [{ agg: "sum", field: "line_total", alias: "total" }],
      dimensions: [
        { table: "customers", field: "segment", alias: "segment" },
        { table: "categories", field: "name", alias: "category" },
      ],
    }),
    layout: { col: 0, row: 1, w: 8, h: 6 },
    confidence: 0.9,
  };
  const dash = (...widgets: Any[]): EvalOutcome =>
    ({ status: "ok", dashboard: { version: 2, title: "T", widgets } }) as Any;
  const uses = (table: string, o: EvalOutcome) => status({ type: "uses_table", table }, o);
  it("a Filter on customers and a DataTable on order_items passes uses_table order_items", async () => {
    expect(await uses("order_items", dash(filter, matrix))).toBe("passed");
    expect(await uses("order_items", dash(matrix, filter))).toBe("passed");
  });
  it("a second data widget on orders fails", async () => {
    const other = {
      ...clone(matrix),
      id: "o",
      query: q("orders", { measures: [{ agg: "count", alias: "n" }] }),
    };
    expect(await uses("order_items", dash(filter, matrix, other))).toBe("failed");
  });
  it("a dashboard of Filters only fails, also a Filter on the named table", async () => {
    expect(await uses("order_items", dash(filter))).toBe("failed");
    expect(await uses("customers", dash(filter))).toBe("failed");
  });
  it("without Filters it behaves as before", async () => {
    expect(await uses("order_items", dash(matrix))).toBe("passed");
    expect(await uses("orders", dash(matrix))).toBe("failed");
  });
});

// ---- the four cases ------------------------------------------------------------------------------------------------------------------
const flat = (checks: Any[]): Any[] =>
  checks.flatMap((c) => (c.type === "any_of" ? c.of.flatMap((alt: Any[]) => flat(alt)) : [c]));
const resultChecks = (id: string) =>
  flat(byId(id).checks).filter((c) => c.type === "result_values");
/** True when every check of the case passes (evaluateCheck handles any_of). */
const judge = async (id: string, outcome: EvalOutcome, ctx: Any = {}) =>
  (await Promise.all(byId(id).checks.map((c: Any) => status(c, outcome, ctx)))).every(
    (s) => s === "passed",
  );

const tableOutcome = (source: string, query: Any): EvalOutcome =>
  ({
    status: "ok",
    dashboard: {
      version: 2,
      title: "T",
      widgets: [
        {
          id: "w",
          component: "DataTable",
          props: { columns: [] },
          query: { source, filters: [], orderBy: [], ...query },
          layout: { col: 0, row: 0, w: 8, h: 6 },
          confidence: 0.9,
        },
      ],
    },
    widgets: [{ status: "ok" }],
    selection: {
      via: "model",
      tables: [],
      total: 0,
      chosen: [query.table, ...(query.joins ?? []).map((j: Any) => j.table)],
    },
  }) as Any;
const execCtx = (rows: unknown[][]) => dataTable(rows).ctx;

describe("aw-top-vendors-by-spend", () => {
  const rows = (extra: boolean) =>
    [
      [1576, "Superior Bicycles", 4555897.5],
      [1684, "Professional Athletic Consultants", 3058774.95],
      [1696, "Chicago City Saddles", 3029108.775],
      [1680, "Jackson Authority", 2553243],
      [1578, "Vision Cycles, Inc.", 2513742],
    ].map((r, i) => (extra ? [...r, 10 + i] : r));
  const answer = (dims: Any[]) =>
    tableOutcome("adventureworks", {
      table: "purchaseorderheader",
      joins: [{ table: "vendor" }],
      measures: [
        { agg: "sum", field: "subtotal", alias: "spend" },
        { agg: "count", field: "purchaseorderid", alias: "order_count" },
      ],
      dimensions: dims,
      limit: 5,
    });
  const right = answer([
    { table: "vendor", field: "businessentityid", alias: "id" },
    { table: "vendor", field: "name", alias: "vendor" },
  ]);
  it("the DataTable alternative of result_values has extraColumns", () => {
    const dt = resultChecks("aw-top-vendors-by-spend").filter((c) => c.component === "DataTable");
    expect(dt).toHaveLength(1);
    expect(dt[0]).toMatchObject({ anyColumnOrder: true, extraColumns: true });
    expect(resultChecks("aw-top-vendors-by-spend").filter((c) => c.extraColumns)).toHaveLength(1);
  });
  it("the answer of the billed run (id, name, spend, order_count) passes in execute mode", async () => {
    expect(await judge("aw-top-vendors-by-spend", right, execCtx(rows(true)))).toBe(true);
  });
  it("a DataTable grouped by vendor.name only, with an extra column, fails", async () => {
    const wrong = answer([{ table: "vendor", field: "name", alias: "vendor" }]);
    expect(
      await judge(
        "aw-top-vendors-by-spend",
        wrong,
        execCtx(rows(true).map((r) => [r[1], r[2], r[3]])),
      ),
    ).toBe(false);
  });
});

describe("shop-customer-order-totals", () => {
  it("both result_values alternatives have extraColumns with anyColumnOrder", () => {
    const rvs = resultChecks("shop-customer-order-totals");
    expect(rvs).toHaveLength(2);
    for (const c of rvs) expect(c).toMatchObject({ anyColumnOrder: true, extraColumns: true });
  });
  it("the answer of the billed run (id, name, sum, count) passes in either alternative", async () => {
    const answer = tableOutcome("shop", {
      table: "orders",
      joins: [{ table: "customers" }],
      measures: [
        { agg: "sum", field: "amount", alias: "total" },
        { agg: "count", field: "id", alias: "n" },
      ],
      dimensions: [
        { table: "customers", field: "id", alias: "id" },
        { table: "customers", field: "name", alias: "name" },
      ],
      limit: 1000,
    });
    for (const c of resultChecks("shop-customer-order-totals")) {
      const values: unknown[][] = c.values;
      expect(
        await judge("shop-customer-order-totals", answer, execCtx(values.map((r) => [...r, 3]))),
      ).toBe(true);
    }
  });
  it("a missing customer row still fails", async () => {
    const answer = tableOutcome("shop", {
      table: "orders",
      joins: [{ table: "customers" }],
      measures: [{ agg: "sum", field: "amount", alias: "total" }],
      dimensions: [],
      limit: 1000,
    });
    const values: unknown[][] = resultChecks("shop-customer-order-totals")[1].values;
    expect(
      await judge(
        "shop-customer-order-totals",
        answer,
        execCtx(values.slice(1).map((r) => [...r, 3])),
      ),
    ).toBe(false);
  });
});

describe("shop-orders-by-city-ambiguous", () => {
  const ask = (options: string[]): EvalOutcome =>
    ({
      status: "clarification",
      clarification: {
        question:
          "Orders have both a billing address and a shipping address, each with its own city. Which city should orders be grouped by?",
        options,
      },
    }) as Any;
  it("the question alternative's options_among is billing, shipping, both", () => {
    const among = flat(byId("shop-orders-by-city-ambiguous").checks).filter(
      (c) => c.type === "options_among",
    );
    expect(among).toHaveLength(1);
    expect(among[0].values).toEqual(["billing", "shipping", "both"]);
  });
  it("the clarification of the billed run passes", async () => {
    expect(
      await judge(
        "shop-orders-by-city-ambiguous",
        ask(["Shipping address city", "Billing address city", "Both, side by side"]),
      ),
    ).toBe(true);
  });
  it("the option Country fails", async () => {
    expect(
      await judge(
        "shop-orders-by-city-ambiguous",
        ask(["Shipping address city", "Billing address city", "Country"]),
      ),
    ).toBe(false);
    expect(await judge("shop-orders-by-city-ambiguous", ask(["Country", "Region"]))).toBe(false);
  });
});

describe("ent-chat-add-tickets-by-priority", () => {
  const before = byId("ent-chat-add-tickets-by-priority").chat.dashboard;
  const turn = (query: Any, chosen: string[]): EvalOutcome => {
    const added = {
      id: "tickets-by-priority",
      component: "BarChart",
      props: { title: "Support tickets by priority" },
      query: {
        source: "enterprise",
        measures: [{ agg: "count", field: "id", alias: "n" }],
        filters: [],
        orderBy: [],
        limit: 20,
        ...query,
      },
      layout: { col: 0, row: 2, w: 8, h: 4 },
      confidence: 0.9,
    };
    return {
      status: "ok",
      dashboard: { ...clone(before), widgets: [...clone(before.widgets), added] },
      widgets: [{ status: "ok" }, { status: "ok" }],
      selection: { via: "model", tables: ["crm_accounts", ...chosen], total: 300, chosen },
      chat: {
        outcome: "changes",
        changes: [{ id: "tickets-by-priority", action: "added" }],
        widgetIds: [],
        before,
      },
    } as Any;
  };
  const priority = { table: "sup_tickets", dimensions: [{ field: "priority", alias: "priority" }] };
  it("alternative 1 is only added_groups_by priority of sup_tickets; alternative 2 keeps the view and its selection checks", () => {
    const anyOf = byId("ent-chat-add-tickets-by-priority").checks.find(
      (c: Any) => c.type === "any_of",
    );
    expect(anyOf.of).toHaveLength(2);
    expect(anyOf.of[0]).toEqual([
      { type: "added_groups_by", table: "sup_tickets", field: "priority" },
    ]);
    expect(anyOf.of[1]).toEqual([
      { type: "added_groups_by", table: "rpt_ticket_priority", field: "priority" },
      { type: "selection_includes", tables: ["crm_accounts", "rpt_ticket_priority"] },
      { type: "selection_chosen_includes", tables: ["rpt_ticket_priority"] },
    ]);
  });
  it("sup_tickets by priority passes with a selection that chose only the view", async () => {
    expect(
      await judge("ent-chat-add-tickets-by-priority", turn(priority, ["rpt_ticket_priority"])),
    ).toBe(true);
  });
  it("the view answer with its own selection still passes", async () => {
    expect(
      await judge(
        "ent-chat-add-tickets-by-priority",
        turn({ ...priority, table: "rpt_ticket_priority" }, ["rpt_ticket_priority"]),
      ),
    ).toBe(true);
  });
  it("grouping by sup_tickets.status fails", async () => {
    expect(
      await judge(
        "ent-chat-add-tickets-by-priority",
        turn({ table: "sup_tickets", dimensions: [{ field: "status", alias: "status" }] }, [
          "sup_tickets",
        ]),
      ),
    ).toBe(false);
  });
  it("the view answer without the view in the selection still fails", async () => {
    expect(
      await judge(
        "ent-chat-add-tickets-by-priority",
        turn({ ...priority, table: "rpt_ticket_priority" }, ["sup_tickets"]),
      ),
    ).toBe(false);
  });
});

describe("only the four cases changed their checks as listed; the selection checks of others are untouched", () => {
  it("another chat case keeps its selection checks", () => {
    expect(
      flat(byId("erp-chat-add-work-orders").checks).some((c) => c.type === "selection_includes"),
    ).toBe(true);
  });
});

// ---- committed scripted answers -------------------------------------------------------------------------------------------------------
const scripted = readdirSync(new URL("../scripted/", import.meta.url)).filter((f) =>
  f.endsWith(".json"),
);
const WRONG_HITS = [
  "erp-spend-by-supplier-country.wrong.json",
  "infra-readings-per-cluster.wrong.json",
  "shop-orders-by-city-ambiguous.wrong.json",
];
const caseOf = (f: string) => f.replace(/\.(alternatives|wrong)\.json$/, "").replace(/\.json$/, "");
const answers = (f: string): string[] => {
  const j = JSON.parse(read(`scripted/${f}`));
  const lists: unknown[][] = Array.isArray(j) ? j.map((e: Any) => e.responses) : [j.responses];
  return lists.flat().filter((s): s is string => typeof s === "string");
};
const shadowCodes = (f: string) => {
  const schema = sourceSchemaFor(byId(caseOf(f)).dataset);
  const codes: string[] = [];
  for (const s of answers(f)) {
    let p: Any;
    try {
      p = JSON.parse(s);
    } catch {
      continue;
    }
    if (!p || p.version !== 2) continue;
    const r = validateDashboard(p, { schema, requireReason: true }) as Any;
    if (!r.ok) codes.push(...r.errors.map((e: Any) => e.code));
  }
  return codes;
};
describe("the sweep of the committed scripted answers", () => {
  it.each(scripted.filter((f) => !f.endsWith(".wrong.json") || !WRONG_HITS.includes(f)))(
    "%s gives no alias_shadows_column",
    (f) => {
      expect(shadowCodes(f)).not.toContain("alias_shadows_column");
    },
  );
  it.each(WRONG_HITS)("%s still gives alias_shadows_column", (f) => {
    expect(shadowCodes(f)).toContain("alias_shadows_column");
  });
  it("the self-join answer of shop-headcount-per-manager is committed and valid", () => {
    expect(shadowCodes("shop-headcount-per-manager.json")).toEqual([]);
  });
});
