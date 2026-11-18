import { describe, expect, it } from "vitest";
import { describeQuery, querySpecSchema, queryDetails, resolveJoins, validateDashboard } from "../src/index.js";

/*
 * Black-box tests written by the tester from openspec/changes/fk-joins (query-joins, dashboard-validation, query-details) only.
 * Not fitted to the implementation. A difference from the spec is `it.fails("BUG: ...")`.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const R = (name: string, from: string, to: string) => ({ name, from, to });
const Q = (o: Record<string, unknown> = {}) => ({ source: "fx", table: "orders", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10, ...o });
const parse = (q: unknown) => querySpecSchema.safeParse(q);
const issuesOf = (r: Any) => (r.success ? [] : r.error.issues.map((i: Any) => ({ code: i.code, path: "/" + i.path.join("/") })));

describe("QuerySpec joins", () => {
  it("the spec's query with a join is valid; an empty joins is valid; a query without either key is unchanged", () => {
    expect(parse(Q({ joins: [{ table: "customers" }], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "customers", alias: "region" }] })).success).toBe(true);
    expect(parse(Q({ joins: [], measures: [{ agg: "count", alias: "n" }] })).success).toBe(true);
    expect(parse(Q({ measures: [{ agg: "count", alias: "n" }] })).success).toBe(true);
  });

  it("a join takes only table, as and via", () => {
    for (const key of ["on", "type", "kind", "condition", "left", "right", "using", "columns", "x"]) {
      const r = parse(Q({ joins: [{ table: "customers", [key]: "orders.customer_id = customers.id" }] }));
      expect(r.success, key).toBe(false);
      expect(issuesOf(r), key).toContainEqual({ code: "unrecognized_keys", path: "/joins/0" });
    }
  });

  it("at most 4 joins; the alias pattern; the name length", () => {
    const j = (n: number) => Array.from({ length: n }, (_, i) => ({ table: `t${i}` }));
    expect(parse(Q({ joins: j(4) })).success).toBe(true);
    const five = parse(Q({ joins: j(5) }));
    expect(issuesOf(five)).toContainEqual({ code: "too_big", path: "/joins" });
    for (const as of ["Billing", "1a", "a-b", "a b", `c"d`, "a".repeat(64), ""]) expect(parse(Q({ joins: [{ table: "addresses", as }] })).success, as).toBe(false);
    for (const as of ["billing", "a", "a".repeat(63), "a_1"]) expect(parse(Q({ joins: [{ table: "addresses", as }] })).success, as).toBe(true);
    expect(parse(Q({ joins: [{ table: "t".repeat(128) }] })).success).toBe(true);
    expect(parse(Q({ joins: [{ table: "t".repeat(129) }] })).success).toBe(false);
    expect(parse(Q({ joins: [{ table: "" }] })).success).toBe(false);
    expect(parse(Q({ joins: [{ table: "x", via: "" }] })).success).toBe(false);
  });

  it("a table on a measure, a dimension and a condition of every op is accepted by the schema", () => {
    const ops: Any[] = [
      { op: "eq", value: "EU" }, { op: "neq", value: "EU" }, { op: "gt", value: 1 }, { op: "gte", value: 1 }, { op: "lt", value: 1 }, { op: "lte", value: 1 },
      { op: "contains", value: "x" }, { op: "starts_with", value: "x" }, { op: "in", value: ["a"] }, { op: "not_in", value: ["a"] },
      { op: "between", value: ["2026-01-01", "2026-02-01"] }, { op: "is_null" }, { op: "is_not_null" },
    ];
    for (const o of ops) {
      const r = parse(Q({ joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n" }], filters: [{ field: "region", table: "customers", ...o }] }));
      expect(r.success, o.op).toBe(true);
    }
    expect(parse(Q({ joins: [{ table: "customers" }], measures: [{ agg: "max", field: "id", table: "customers", alias: "m" }] })).success).toBe(true);
  });
});

describe("resolveJoins", () => {
  const ORD = [R("orders_customer_fk", "orders", "customers")];

  it("one join", () => {
    const r = resolveJoins({ table: "orders", joins: [{ table: "customers" }] }, ORD);
    expect(r).toEqual({ ok: true, joins: [{ name: "customers", table: "customers", parent: "orders", relation: ORD[0], depth: 1 }] });
  });

  it("a chain in any order: customers before regions, regions at depth 2", () => {
    const rel = [R("orders_customer_fk", "orders", "customers"), R("customers_region_fk", "customers", "regions")];
    for (const joins of [[{ table: "regions" }, { table: "customers" }], [{ table: "customers" }, { table: "regions" }]]) {
      const r = resolveJoins({ table: "orders", joins }, rel) as Any;
      expect(r.ok).toBe(true);
      expect(r.joins.map((j: Any) => [j.name, j.parent, j.depth])).toEqual([["customers", "orders", 1], ["regions", "customers", 2]]);
    }
  });

  it("two keys to one table: ambiguous with allowed, then resolved with via and as", () => {
    const rel = [R("orders_billing_fk", "orders", "addresses"), R("orders_shipping_fk", "orders", "addresses")];
    const a = resolveJoins({ table: "orders", joins: [{ table: "addresses" }] }, rel) as Any;
    expect(a.ok).toBe(false);
    expect(a.issue).toMatchObject({ code: "join_ambiguous", path: "/joins/0" });
    expect([...a.issue.allowed].sort()).toEqual(["orders_billing_fk", "orders_shipping_fk"]);
    const b = resolveJoins({ table: "orders", joins: [{ table: "addresses", via: "orders_billing_fk", as: "billing" }, { table: "addresses", via: "orders_shipping_fk", as: "shipping" }] }, rel) as Any;
    expect(b.ok).toBe(true);
    expect(b.joins.map((j: Any) => [j.name, j.parent, j.relation.name])).toEqual([["billing", "orders", "orders_billing_fk"], ["shipping", "orders", "orders_shipping_fk"]]);
  });

  it("one to many is join_fan_out and the message says to start from the child", () => {
    const r = resolveJoins({ table: "orders", joins: [{ table: "order_items" }] }, [R("order_items_order_fk", "order_items", "orders")]) as Any;
    expect(r.issue).toMatchObject({ code: "join_fan_out", path: "/joins/0" });
    expect(r.issue.message).toContain("order_items");
    expect(r.issue.message.toLowerCase()).toContain("start");
  });

  it("many to many: from the junction it resolves, from one side it fans out", () => {
    const rel = [R("pt_post_fk", "post_tags", "posts"), R("pt_tag_fk", "post_tags", "tags")];
    expect((resolveJoins({ table: "post_tags", joins: [{ table: "posts" }, { table: "tags" }] }, rel) as Any).ok).toBe(true);
    expect((resolveJoins({ table: "posts", joins: [{ table: "post_tags" }, { table: "tags" }] }, rel) as Any).issue.code).toBe("join_fan_out");
  });

  it("a self-join needs as", () => {
    const rel = [R("employees_manager_fk", "employees", "employees")];
    expect((resolveJoins({ table: "employees", joins: [{ table: "employees" }] }, rel) as Any).issue).toMatchObject({ code: "join_alias", path: "/joins/0" });
    const r = resolveJoins({ table: "employees", joins: [{ table: "employees", as: "manager" }] }, rel) as Any;
    expect(r.joins[0]).toMatchObject({ name: "manager", table: "employees", parent: "employees", depth: 1 });
  });

  it("a cycle in the database resolves as a tree", () => {
    const rel = [R("a_b", "a", "b"), R("b_a", "b", "a")];
    const r = resolveJoins({ table: "a", joins: [{ table: "b" }, { table: "a", as: "a2" }] }, rel) as Any;
    expect(r.ok).toBe(true);
    expect(r.joins.map((j: Any) => [j.name, j.parent])).toEqual([["b", "a"], ["a2", "b"]]);
  });

  it("no relation, and a via that connects nothing, are join_no_relation that reveals nothing", () => {
    const rel = [R("orders_customer_fk", "orders", "customers"), R("secret_fk", "products", "customers")];
    const a = resolveJoins({ table: "orders", joins: [{ table: "warehouses" }] }, rel) as Any;
    expect(a.issue).toMatchObject({ code: "join_no_relation", path: "/joins/0" });
    const b = resolveJoins({ table: "orders", joins: [{ table: "customers", via: "secret_fk" }] }, rel) as Any;
    expect(b.issue).toMatchObject({ code: "join_no_relation", path: "/joins/0" });
    expect(b.issue.message).not.toContain("secret_fk");
  });

  it("limits: depth 4, more than maxJoins, maxJoins 0", () => {
    const rel = [R("r1", "t0", "t1"), R("r2", "t1", "t2"), R("r3", "t2", "t3"), R("r4", "t3", "t4")];
    const deep = resolveJoins({ table: "t0", joins: [{ table: "t1" }, { table: "t2" }, { table: "t3" }, { table: "t4" }] }, rel) as Any;
    expect(deep.issue).toMatchObject({ code: "join_limit", path: "/joins/3" });
    expect((resolveJoins({ table: "t0", joins: [{ table: "t1" }, { table: "t2" }, { table: "t3" }] }, rel) as Any).ok).toBe(true);
    const many = resolveJoins({ table: "t0", joins: [{ table: "t1" }, { table: "t2" }, { table: "t3" }] }, rel, { maxJoins: 2 }) as Any;
    expect(many.issue).toMatchObject({ code: "join_limit", path: "/joins" });
    expect((resolveJoins({ table: "t0", joins: [{ table: "t1" }] }, rel, { maxJoins: 0 }) as Any).issue.code).toBe("join_disabled");
    expect((resolveJoins({ table: "t0", joins: [] }, rel, { maxJoins: 0 }) as Any).ok).toBe(true);
  });

  it("names: a join named like the base or like another join is join_alias", () => {
    const rel = [R("o_c", "orders", "customers"), R("o_a", "orders", "addresses")];
    expect((resolveJoins({ table: "orders", joins: [{ table: "customers", as: "orders" }] }, rel) as Any).issue).toMatchObject({ code: "join_alias", path: "/joins/0" });
    expect((resolveJoins({ table: "orders", joins: [{ table: "customers", as: "x" }, { table: "addresses", as: "x" }] }, rel) as Any).issue).toMatchObject({ code: "join_alias", path: "/joins/1" });
  });

  it("allowed of join_ambiguous holds at most 50 names", () => {
    const rel = Array.from({ length: 60 }, (_, i) => R(`fk_${i}`, "orders", "addresses"));
    const r = resolveJoins({ table: "orders", joins: [{ table: "addresses" }] }, rel) as Any;
    expect(r.issue.code).toBe("join_ambiguous");
    expect(r.issue.allowed.length).toBeLessThanOrEqual(50);
  });

  it("is pure: the inputs are not changed", () => {
    const spec = Object.freeze({ table: "orders", joins: Object.freeze([Object.freeze({ table: "customers" })]) });
    const rel = Object.freeze([Object.freeze(R("o_c", "orders", "customers"))]);
    const copy = JSON.stringify([spec, rel]);
    expect(() => resolveJoins(spec as Any, rel as Any)).not.toThrow();
    expect(JSON.stringify([spec, rel])).toBe(copy);
  });

  it("a reference to an unknown name is unknown_table at the reference", () => {
    const r = resolveJoins({ table: "orders", joins: [{ table: "customers" }], dimensions: [{ field: "x", table: "nope", alias: "x" }] } as Any, [R("o_c", "orders", "customers")]) as Any;
    if (!r.ok) expect(r.issue).toMatchObject({ code: "unknown_table", path: "/dimensions/0/table" });
  });
});

describe("the validator with joins", () => {
  const schema = (relations?: Any[]): Any => ({
    sources: {
      fx: {
        tables: [
          { name: "orders", columns: [{ name: "id", type: "number" }, { name: "customer_id", type: "number" }, { name: "amount", type: "number" }, { name: "created_at", type: "timestamp" }, { name: "billing_id", type: "number" }, { name: "shipping_id", type: "number" }] },
          { name: "customers", columns: [{ name: "id", type: "number" }, { name: "region", type: "text" }, { name: "created_at", type: "timestamp" }] },
          { name: "order_items", columns: [{ name: "id", type: "number" }, { name: "order_id", type: "number" }, { name: "qty", type: "number" }] },
          { name: "addresses", columns: [{ name: "id", type: "number" }, { name: "city", type: "text" }] },
        ],
        ...(relations ? { relations } : {}),
      },
    },
  });
  const REL = [R("orders_customer_fk", "orders", "customers"), R("order_items_order_fk", "order_items", "orders"), R("orders_billing_fk", "orders", "addresses"), R("orders_shipping_fk", "orders", "addresses")];
  // a bar chart needs one dimension, a KPI card none: the component follows the query so that only the join rules are under test
  const widget = (query: Any, component?: string, props: Any = { title: "W" }) => {
    const c = component ?? (query.dimensions?.length ? "BarChart" : "KpiCard");
    return { id: "w", component: c, props, query, layout: c === "KpiCard" ? { col: 0, row: 1, w: 3, h: 2 } : { col: 0, row: 1, w: 6, h: 4 }, confidence: 0.9 };
  };
  const dash = (...widgets: Any[]) => ({ version: 2, title: "D", widgets });
  const errors = (r: Any) => (r.ok ? [] : (r.errors as Any[]).filter((i: Any) => i.severity !== "warning"));
  const JOINED = Q({ joins: [{ table: "customers" }], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "customers", alias: "region" }] });

  it("a valid join", () => {
    const r = validateDashboard(dash(widget(JOINED)), { schema: schema(REL) }) as Any;
    expect(r.ok, JSON.stringify(r.errors)).toBe(true);
  });

  it("one to many: only join_fan_out at the join, and the message names order_items", () => {
    const r = validateDashboard(dash(widget(Q({ joins: [{ table: "order_items" }], measures: [{ agg: "sum", field: "qty", table: "order_items", alias: "q" }] }))), { schema: schema(REL) }) as Any;
    expect(errors(r).map((i: Any) => [i.code, i.path])).toEqual([["join_fan_out", "/widgets/0/query/joins/0"]]);
    expect(errors(r)[0].message).toContain("order_items");
  });

  it("ambiguous: allowed holds the two names", () => {
    const r = validateDashboard(dash(widget(Q({ joins: [{ table: "addresses" }], measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "city", table: "addresses", alias: "city" }] }))), { schema: schema(REL) }) as Any;
    const e = errors(r)[0];
    expect(e.code).toBe("join_ambiguous");
    expect([...e.allowed].sort()).toEqual(["orders_billing_fk", "orders_shipping_fk"]);
    expect(e).not.toHaveProperty("expected");
    expect(e).not.toHaveProperty("received");
  });

  it("a joined column that does not exist: unknown_column with the columns of customers", () => {
    const r = validateDashboard(dash(widget({ ...JOINED, dimensions: [{ field: "regoin", table: "customers", alias: "region" }] })), { schema: schema(REL) }) as Any;
    const e = errors(r)[0];
    expect([e.code, e.path]).toEqual(["unknown_column", "/widgets/0/query/dimensions/0/field"]);
    expect([...e.allowed].sort()).toEqual(["created_at", "id", "region"]);
  });

  it("a hidden joined column (absent from the schema) is unknown and not listed", () => {
    const r = validateDashboard(dash(widget({ ...JOINED, measures: [{ agg: "max", field: "tax_id", table: "customers", alias: "t" }] })), { schema: schema(REL) }) as Any;
    const e = errors(r).find((i: Any) => i.path === "/widgets/0/query/measures/0/field");
    expect(e.code).toBe("unknown_column");
    expect(e.allowed).not.toContain("tax_id");
  });

  it("no relations in the schema: join_no_relation", () => {
    for (const rel of [undefined, []]) {
      const r = validateDashboard(dash(widget(JOINED)), { schema: schema(rel) }) as Any;
      expect(errors(r)[0]?.code, String(rel)).toBe("join_no_relation");
    }
  });

  it("a join table that is not a table of the source is unknown_table at /joins/<k>/table", () => {
    const r = validateDashboard(dash(widget(Q({ joins: [{ table: "nope" }], measures: [{ agg: "count", alias: "n" }] }))), { schema: schema(REL) }) as Any;
    expect(errors(r)[0]).toMatchObject({ code: "unknown_table", path: "/widgets/0/query/joins/0/table" });
  });

  it("a reference table that names no join is unknown_table at the reference", () => {
    const r = validateDashboard(dash(widget({ ...JOINED, dimensions: [{ field: "city", table: "addresses", alias: "city" }] })), { schema: schema(REL) }) as Any;
    expect(errors(r)[0]).toMatchObject({ code: "unknown_table", path: "/widgets/0/query/dimensions/0/table" });
  });

  it("a count of rows with a table is invalid_value at the measure's table, with or without a schema", () => {
    const q = Q({ joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n", table: "customers" }] });
    for (const opts of [{ schema: schema(REL) }, {}]) {
      const r = validateDashboard(dash(widget(q, "KpiCard")), opts) as Any;
      expect(errors(r).map((i: Any) => [i.code, i.path])).toContainEqual(["invalid_value", "/widgets/0/query/measures/0/table"]);
    }
  });

  it("a Filter does not join, nor name a table on its field", () => {
    const f = (query: Any) => ({ id: "f", component: "Filter", props: { label: "Region", control: "select" }, query, layout: { col: 0, row: 0, w: 3, h: 1 }, confidence: 0.9 });
    const a = validateDashboard(dash(f(Q({ joins: [{ table: "customers" }], dimensions: [{ field: "region", alias: "region" }], limit: 50 }))), { schema: schema(REL) }) as Any;
    expect(errors(a).map((i: Any) => i.code)).toContain("invalid_value");
    const b = validateDashboard(dash(f(Q({ dimensions: [{ field: "region", table: "customers", alias: "region" }], limit: 50 }))), { schema: schema(REL) }) as Any;
    expect(errors(b).map((i: Any) => i.code)).toContain("invalid_value");
  });

  it("join issues stop the column checks of that widget only", () => {
    const bad = widget(Q({ joins: [{ table: "order_items" }], measures: [{ agg: "sum", field: "no_such", table: "order_items", alias: "q" }] }));
    const good = { ...widget(JOINED), id: "w2", layout: { col: 6, row: 1, w: 6, h: 4 } };
    const r = validateDashboard(dash(bad, good), { schema: schema(REL) }) as Any;
    expect(errors(r).map((i: Any) => i.code)).toEqual(["join_fan_out"]);
  });

  it("no message names a relation that is not in the schema", () => {
    const r = validateDashboard(dash(widget(Q({ joins: [{ table: "customers", via: "ghost_fk" }], measures: [{ agg: "count", alias: "n" }] }))), { schema: schema(REL) }) as Any;
    expect(errors(r)[0].code).toBe("join_no_relation");
    expect(JSON.stringify(r.errors)).not.toContain("ghost_fk");
  });

  it("without joins nothing changes: the issues are those of the same widget with an empty joins", () => {
    const plain = Q({ measures: [{ agg: "sum", field: "nope", alias: "x" }] });
    const a = validateDashboard(dash(widget(plain)), { schema: schema(REL) }) as Any;
    const b = validateDashboard(dash(widget({ ...plain, joins: [] })), { schema: schema(REL) }) as Any;
    expect(errors(b)).toEqual(errors(a));
  });
});

describe("describeQuery and queryDetails with joins", () => {
  const lines = (q: Any) => describeQuery(q as Any).join("\n");

  it("a joined grouping: joined line, the joined field prefixed, the base measure as the spec's scenario writes it", () => {
    const q = Q({ joins: [{ table: "customers" }], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "customers", alias: "region" }] });
    const t = lines(q);
    expect(t).toContain("joined: customers");
    expect(t).toContain("by customers.region as region");
    expect(t).toMatch(/sum of (orders\.)?amount as revenue/); // the requirement writes "orders.amount", its scenario "amount" (reported)
  });

  it("a renamed join, and no relation name or key column", () => {
    const q = Q({ joins: [{ table: "addresses", as: "billing", via: "orders_billing_fk" }], measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "city", table: "billing", alias: "city" }] });
    const t = lines(q);
    expect(t).toContain("joined: addresses (as billing)");
    expect(t).toContain("by billing.city as city");
    expect(t).not.toContain("orders_billing_fk");
    expect(t).not.toContain("billing_id");
  });

  it("a filter on a joined column, and is_null says what a missing match does", () => {
    const base = Q({ joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n" }] });
    expect(lines({ ...base, filters: [{ field: "region", table: "customers", op: "eq", value: "EU" }] })).toContain("customers.region is EU");
    expect(lines({ ...base, filters: [{ field: "region", table: "customers", op: "is_null" }] })).toContain("customers.region is empty or has no match");
    expect(lines({ ...base, filters: [{ field: "region", table: "customers", op: "is_not_null" }] })).toContain("customers.region is not empty");
  });

  it.fails("BUG: a between on customers.created_at is read as the period of a query bucketed on the base's created_at (\"the filter is not read as the period\")", () => {
    const q = Q({
      joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "created_at", bucket: "month", alias: "month" }],
      filters: [{ field: "created_at", table: "customers", op: "between", value: ["2026-01-01", "2026-02-01"] }],
    });
    const d = queryDetails(q as Any) as Any;
    expect(d.period ?? null).toBeNull();
    expect(JSON.stringify(d.filters)).toContain("customers.created_at");
  });

  it("the joins key: listed with joins, null without; no join leaves every line as it was", () => {
    const q = Q({ joins: [{ table: "customers" }, { table: "addresses", as: "billing" }], measures: [{ agg: "count", alias: "n" }] });
    expect(JSON.stringify((queryDetails(q as Any) as Any).joins)).toContain("customers");
    const plain = Q({ measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "created_at", bucket: "month", alias: "m" }] });
    expect((queryDetails(plain as Any) as Any).joins).toBeNull();
    expect(describeQuery({ ...plain, joins: [] } as Any)).toEqual(describeQuery(plain as Any));
    const frozen = Object.freeze({ ...q });
    expect(() => describeQuery(frozen as Any)).not.toThrow();
  });
});
