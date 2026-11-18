import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import { MAX_JOINS, dashboardSchema, querySpecSchema, resolveJoins, validateWidget, type Join, type Relation, type SourceSchema } from "../src/index.js";
import { EXAMPLE, clone, mutate, read } from "./helpers.js";

const rel = (name: string, from: string, to: string): Relation => ({ name, from, to });
const R = {
  customer: rel("orders_customer_fk", "orders", "customers"),
  region: rel("customers_region_fk", "customers", "regions"),
  billing: rel("orders_billing_fk", "orders", "addresses"),
  shipping: rel("orders_shipping_fk", "orders", "addresses"),
  items: rel("order_items_order_fk", "order_items", "orders"),
};
const run = (table: string, joins: Join[], relations: Relation[], maxJoins?: number) =>
  resolveJoins({ table, joins }, relations, maxJoins === undefined ? {} : { maxJoins });
const issueOf = (r: ReturnType<typeof run>) => (r.ok ? undefined : r.issue);

describe("resolveJoins", () => {
  it("one join", () => {
    expect(run("orders", [{ table: "customers" }], [R.customer])).toEqual({
      ok: true,
      joins: [{ name: "customers", table: "customers", parent: "orders", relation: R.customer, depth: 1 }],
    });
  });
  it("no joins is an empty list", () => expect(resolveJoins({ table: "orders" }, [])).toEqual({ ok: true, joins: [] }));
  it("a chain resolves in any order, parent first", () => {
    for (const joins of [[{ table: "regions" }, { table: "customers" }], [{ table: "customers" }, { table: "regions" }]]) {
      const r = run("orders", joins, [R.customer, R.region]);
      expect(r.ok && r.joins.map((j) => [j.name, j.depth, j.parent])).toEqual([["customers", 1, "orders"], ["regions", 2, "customers"]]);
    }
  });
  it("the order of the relation list does not matter", () => {
    const rels = [R.customer, R.region, R.billing, R.shipping];
    const joins = [{ table: "regions" }, { table: "customers" }, { table: "addresses", via: "orders_billing_fk", as: "billing" }];
    expect(run("orders", joins, rels)).toEqual(run("orders", joins, [...rels].reverse()));
    const amb = [{ table: "addresses" }];
    expect(run("orders", amb, rels)).toEqual(run("orders", amb, [...rels].reverse()));
  });
  it("two keys to one table are ambiguous until via and as say which", () => {
    expect(issueOf(run("orders", [{ table: "addresses" }], [R.shipping, R.billing]))).toMatchObject({
      code: "join_ambiguous",
      path: "/joins/0",
      allowed: ["orders_billing_fk", "orders_shipping_fk"],
    });
    const r = run("orders", [{ table: "addresses", via: "orders_billing_fk", as: "billing" }, { table: "addresses", via: "orders_shipping_fk", as: "shipping" }], [R.billing, R.shipping]);
    expect(r.ok && r.joins.map((j) => [j.name, j.parent, j.relation.name])).toEqual([
      ["billing", "orders", "orders_billing_fk"],
      ["shipping", "orders", "orders_shipping_fk"],
    ]);
  });
  it("an earlier-attached table does not make a join ambiguous by order", () => {
    // regions hangs on orders and on customers; both listings give the same answer
    const rels = [R.customer, R.region, rel("orders_region_fk", "orders", "regions")];
    const a = run("orders", [{ table: "customers" }, { table: "regions" }], rels);
    const b = run("orders", [{ table: "regions" }, { table: "customers" }], rels);
    expect(a.ok && a.joins.find((j) => j.name === "regions")?.parent).toBe("orders");
    expect(b.ok && b.joins.find((j) => j.name === "regions")?.parent).toBe("orders");
  });
  it("one to many is fan-out and says where to start", () => {
    const i = issueOf(run("orders", [{ table: "order_items" }], [R.items]));
    expect(i).toMatchObject({ code: "join_fan_out", path: "/joins/0" });
    expect(i?.message).toContain("start from order_items");
  });
  it("many to many: from the junction it resolves, from a side it is fan-out", () => {
    const rels = [rel("pt_post", "post_tags", "posts"), rel("pt_tag", "post_tags", "tags")];
    expect(run("post_tags", [{ table: "posts" }, { table: "tags" }], rels).ok).toBe(true);
    expect(issueOf(run("posts", [{ table: "post_tags" }, { table: "tags" }], rels))?.code).toBe("join_fan_out");
  });
  it("a self-join needs as", () => {
    const m = rel("employees_manager_fk", "employees", "employees");
    expect(issueOf(run("employees", [{ table: "employees" }], [m]))).toMatchObject({ code: "join_alias", path: "/joins/0" });
    expect(run("employees", [{ table: "employees", as: "manager" }], [m])).toEqual({
      ok: true,
      joins: [{ name: "manager", table: "employees", parent: "employees", relation: m, depth: 1 }],
    });
  });
  it("a name used twice is join_alias", () => {
    expect(issueOf(run("orders", [{ table: "customers" }, { table: "regions", as: "customers" }], [R.customer, R.region]))).toMatchObject({ code: "join_alias", path: "/joins/1" });
  });
  it("a cycle in the database is a tree of joins", () => {
    const r = run("a", [{ table: "b" }, { table: "a", as: "a2" }], [rel("a_b", "a", "b"), rel("b_a", "b", "a")]);
    expect(r.ok && r.joins.map((j) => [j.name, j.parent, j.depth])).toEqual([["b", "a", 1], ["a2", "b", 2]]);
  });
  it("no relation, and a via that connects nothing", () => {
    expect(issueOf(run("orders", [{ table: "tags" }], [R.customer]))).toMatchObject({ code: "join_no_relation", path: "/joins/0" });
    expect(issueOf(run("orders", [{ table: "customers", via: "nope" }], [R.customer]))?.code).toBe("join_no_relation");
    expect(issueOf(run("orders", [{ table: "customers" }], []))?.code).toBe("join_no_relation");
  });
  it("a left-out relation (a hidden key) is not mentioned", () => {
    const i = issueOf(run("orders", [{ table: "cards" }], [R.customer]));
    expect(i?.code).toBe("join_no_relation");
    expect(JSON.stringify(i)).not.toMatch(/card_id|_fk|exist|hidden/);
  });
  it("limits: depth 4, count over maxJoins, joins off", () => {
    const chain = ["a", "b", "c", "d", "e"].slice(0, 4).map((t, k, all) => rel(`${all[k]}_${["b", "c", "d", "e"][k]}`, t, ["b", "c", "d", "e"][k]!));
    expect(issueOf(run("a", ["b", "c", "d", "e"].map((table) => ({ table })), chain))).toMatchObject({ code: "join_limit", path: "/joins/3" });
    expect(run("a", ["b", "c", "d"].map((table) => ({ table })), chain).ok).toBe(true);
    expect(issueOf(run("a", ["b", "c", "d"].map((table) => ({ table })), chain, 2))).toMatchObject({ code: "join_limit", path: "/joins" });
    expect(issueOf(run("a", [{ table: "b" }], chain, 0))).toMatchObject({ code: "join_disabled", path: "/joins" });
    expect(run("a", [], chain, 0).ok).toBe(true);
  });
  it("a reference to an unknown table", () => {
    const r = resolveJoins({ table: "orders", joins: [{ table: "customers" }], dimensions: [{ table: "custmers" }] }, [R.customer]);
    expect(issueOf(r)).toMatchObject({ code: "unknown_table", path: "/dimensions/0/table", allowed: ["customers", "orders"] });
    expect(resolveJoins({ table: "orders", joins: [{ table: "customers", as: "c" }], filters: [{ table: "c" }, { table: "orders" }, {}] }, [R.customer]).ok).toBe(true);
  });
  it("a composite key is one relation", () => {
    const composite = { ...rel("lines_fk", "lines", "parts"), columns: ["a", "b", "c", "d"] };
    const r = run("lines", [{ table: "parts" }], [composite]);
    expect(r.ok && r.joins).toHaveLength(1);
  });
  it("does not modify its input", () => {
    const spec = { table: "orders", joins: [{ table: "customers" }] };
    const rels = [R.customer];
    const before = JSON.stringify([spec, rels]);
    resolveJoins(spec, rels);
    expect(JSON.stringify([spec, rels])).toBe(before);
  });

  // security: no input yields a relation that was not given, a cycle or a second parent
  it("random graphs: every ok result is a tree of given many-to-one relations", () => {
    let seed = 12345;
    const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed % n);
    const tables = ["t0", "t1", "t2", "t3", "t4", "t5"];
    for (let n = 0; n < 2000; n++) {
      const relations = Array.from({ length: rnd(9) }, (_, i) => rel(`r${i}`, tables[rnd(6)]!, tables[rnd(6)]!));
      const joins: Join[] = Array.from({ length: rnd(7) }, () => {
        const j: Join = { table: tables[rnd(6)]! };
        if (rnd(2)) j.as = `x${rnd(4)}`;
        if (rnd(4) === 0) j.via = `r${rnd(9)}`;
        return j;
      });
      const r = resolveJoins({ table: "t0", joins }, relations);
      if (!r.ok) continue;
      expect(r.joins.length).toBe(joins.length);
      expect(r.joins.length).toBeLessThanOrEqual(MAX_JOINS);
      const seen = new Map<string, number>([["t0", 0]]);
      for (const j of r.joins) {
        expect(relations).toContain(j.relation);
        expect(j.relation.to).toBe(j.table);
        expect(seen.has(j.name)).toBe(false);
        expect(seen.get(j.parent), "parent attached before").toBeDefined();
        expect(j.depth).toBe(seen.get(j.parent)! + 1);
        seen.set(j.name, j.depth);
      }
    }
  });
});

describe("QuerySpec joins and table", () => {
  const base = { source: "crm", table: "orders", measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "customers", alias: "region" }], filters: [], orderBy: [], limit: 10 };
  const code = (q: unknown) => {
    const r = querySpecSchema.safeParse(q);
    return r.success ? "ok" : `${r.error.issues[0]!.code}:${r.error.issues[0]!.path.join("/")}`;
  };
  it.each([
    ["a join", { ...base, joins: [{ table: "customers" }] }, "ok"],
    ["an empty list", { ...base, joins: [] }, "ok"],
    ["no joins, no table", { ...base, dimensions: [{ field: "region", alias: "region" }] }, "ok"],
    ["on", { ...base, joins: [{ table: "customers", on: "orders.customer_id = customers.id" }] }, "unrecognized_keys:joins/0"],
    ["type", { ...base, joins: [{ table: "customers", type: "inner" }] }, "unrecognized_keys:joins/0"],
    ["five joins", { ...base, joins: Array.from({ length: 5 }, () => ({ table: "customers" })) }, "too_big:joins"],
    ["a bad alias", { ...base, joins: [{ table: "customers", as: "Customers" }] }, "invalid_format:joins/0/as"],
    ["table on a condition", { ...base, filters: [{ field: "region", table: "customers", op: "eq", value: "EU" }, { field: "region", table: "customers", op: "is_null" }] }, "ok"],
    ["table on a count", { ...base, measures: [{ agg: "count", alias: "n", table: "customers" }] }, "ok"],
  ])("%s", (_n, q, want) => expect(code(q)).toBe(want));

  it("a stored dashboard without the keys parses to itself", () => {
    for (const w of EXAMPLE.widgets) {
      const r = querySpecSchema.parse(clone(w.query));
      expect(r).toEqual(w.query);
      expect("joins" in r).toBe(false);
    }
  });
});

describe("validator: joins", () => {
  const col = (name: string, type: "number" | "text" | "date" = "text") => ({ name, type });
  const schema = (relations?: Relation[]): SourceSchema => ({
    sources: {
      crm: {
        tables: [
          { name: "orders", columns: [col("id", "number"), col("amount", "number"), col("created_at", "date")] },
          { name: "customers", columns: [col("id", "number"), col("region"), col("created_at", "date"), { name: "tier", type: "text", distinct: 90 }] },
          { name: "addresses", columns: [col("city")] },
          { name: "order_items", columns: [col("sku")] },
        ],
        ...(relations ? { relations } : {}),
      },
    },
  });
  const rels = [R.customer, R.items];
  const widget = (query: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
    id: "w1",
    component: "BarChart",
    props: { title: "Revenue" },
    query: { source: "crm", table: "orders", joins: [], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "customers", alias: "region" }], filters: [], orderBy: [], limit: 10, ...query },
    layout: { col: 0, row: 0, w: 6, h: 4 },
    confidence: 0.9,
    ...extra,
  });
  const check = (w: unknown, s = schema(rels)) => {
    const r = validateWidget(w, { schema: s });
    return r.ok ? [] : r.errors;
  };

  it("a valid join", () => expect(check(widget({ joins: [{ table: "customers" }] }))).toEqual([]));
  it("maxJoins 0 is join_disabled at /joins, whatever the relations; above 0 it is the same as no option", () => {
    const w = widget({ joins: [{ table: "customers" }] });
    const off = validateWidget(w, { schema: schema(rels), maxJoins: 0 });
    expect(off.ok ? [] : off.errors.map((e) => [e.code, e.path])).toEqual([["join_disabled", "/query/joins"]]);
    expect(validateWidget(w, { schema: schema([]), maxJoins: 0 }).ok).toBe(false);
    expect(validateWidget(w, { schema: schema(rels), maxJoins: 4 }).ok).toBe(true);
    expect(validateWidget(widget({}, {}), { schema: schema(rels), maxJoins: 0 }).ok).toBe(false); // a reference to a table that is not joined is still wrong
  });
  it("the same widget without a schema is structurally fine", () => expect(validateWidget(widget({ joins: [{ table: "customers" }] })).ok).toBe(true));
  it("one to many", () => {
    const e = check(widget({ joins: [{ table: "order_items" }], dimensions: [{ field: "sku", table: "order_items", alias: "sku" }] }));
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ code: "join_fan_out", path: "/query/joins/0" });
    expect(e[0]!.message).toContain("start from order_items");
  });
  it("ambiguous", () => {
    const s = schema([R.billing, R.shipping]);
    expect(check(widget({ joins: [{ table: "addresses" }], dimensions: [{ field: "created_at", alias: "d" }] }), s)).toMatchObject([
      { code: "join_ambiguous", path: "/query/joins/0", allowed: ["orders_billing_fk", "orders_shipping_fk"] },
    ]);
  });
  it("a join table that the source does not have", () => {
    expect(check(widget({ joins: [{ table: "custmers" }] }))).toMatchObject([
      { code: "unknown_table", path: "/query/joins/0/table", received: "custmers", allowed: ["orders", "customers", "addresses", "order_items"] },
    ]);
  });
  it("a table name on a reference that no join has", () => {
    expect(check(widget({ joins: [{ table: "customers" }], dimensions: [{ field: "region", table: "custmers", alias: "region" }] }))).toMatchObject([
      { code: "unknown_table", path: "/query/dimensions/0/table" },
    ]);
  });
  it("an unknown joined column lists that table's columns", () => {
    expect(check(widget({ joins: [{ table: "customers" }], dimensions: [{ field: "regoin", table: "customers", alias: "region" }] }))).toMatchObject([
      { code: "unknown_column", path: "/query/dimensions/0/field", allowed: ["id", "region", "created_at", "tier"], received: "regoin" },
    ]);
  });
  it("a column of the base table is not found under the join, and the reverse", () => {
    expect(check(widget({ joins: [{ table: "customers" }], dimensions: [{ field: "amount", table: "customers", alias: "a" }] }))[0]?.code).toBe("unknown_column");
    expect(check(widget({ joins: [{ table: "customers" }], dimensions: [{ field: "region", alias: "a" }] }))[0]?.code).toBe("unknown_column");
  });
  it("a hidden joined column is just unknown and not listed", () => {
    const s = schema(rels);
    s.sources["crm"]!.tables[1]!.columns = s.sources["crm"]!.tables[1]!.columns.filter((c) => c.name !== "region");
    const e = check(widget({ joins: [{ table: "customers" }] }), s);
    expect(e[0]).toMatchObject({ code: "unknown_column", received: "region" });
    expect(e[0]!.allowed).not.toContain("region");
  });
  it("a hidden key: the relation is not in the schema, so no relation, and nothing is named", () => {
    const e = check(widget({ joins: [{ table: "customers" }] }), schema([R.items]));
    expect(e).toMatchObject([{ code: "join_no_relation", path: "/query/joins/0" }]);
    expect(JSON.stringify(e)).not.toMatch(/customer_id|orders_customer_fk/);
  });
  it("no relations in the source", () => {
    expect(check(widget({ joins: [{ table: "customers" }] }), schema())[0]?.code).toBe("join_no_relation");
    expect(check(widget({ joins: [{ table: "customers" }] }), schema([]))[0]?.code).toBe("join_no_relation");
  });
  it("a join issue stops the column checks of the widget's query", () => {
    expect(check(widget({ joins: [{ table: "customers" }, { table: "customers", as: "customers" }], dimensions: [{ field: "nope", alias: "x" }] }))).toHaveLength(1);
  });
  it("types and filter operators follow the table the reference names", () => {
    const q = { joins: [{ table: "customers" }], measures: [{ agg: "sum", field: "region", table: "customers", alias: "s" }] };
    expect(check(widget(q))).toMatchObject([{ code: "type_mismatch", path: "/query/measures/0/field", received: "text" }]);
    const f = { joins: [{ table: "customers" }], filters: [{ field: "created_at", table: "customers", op: "gt", value: "2026-01-01" }, { field: "region", table: "customers", op: "eq", value: 3 }] };
    expect(check(widget(f)).map((x) => [x.code, x.path])).toEqual([["type_mismatch", "/query/filters/1/value"]]);
  });
  it("the table of a reference may be the base table's own name", () => {
    expect(check(widget({ dimensions: [{ field: "created_at", table: "orders", alias: "d" }] }))).toEqual([]);
  });
  it("a Filter does not join, and has no table", () => {
    const filter = (query: Record<string, unknown>) =>
      widget({ measures: [], dimensions: [{ field: "id", alias: "id" }], limit: 50, ...query }, { component: "Filter", props: { label: "Region", control: "select" }, layout: { col: 0, row: 0, w: 3, h: 1 } });
    expect(check(filter({ joins: [{ table: "customers" }] }))).toMatchObject([{ code: "invalid_value", path: "/query/joins" }]);
    expect(check(filter({ dimensions: [{ field: "id", table: "customers", alias: "id" }] }))).toMatchObject([
      { code: "invalid_value", path: "/query/dimensions/0/table" },
    ]);
    expect(validateWidget(filter({ joins: [{ table: "customers" }] })).ok).toBe(false);
  });
  it("a table on a count of rows", () => {
    const q = { joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n", table: "customers" }], dimensions: [{ field: "created_at", alias: "d" }] };
    expect(check(widget(q))).toMatchObject([{ code: "invalid_value", path: "/query/measures/0/table" }]);
    expect(validateWidget(widget(q)).ok).toBe(false);
  });
});

describe("JSON Schema agreement for joins", () => {
  const validate = new Ajv2020({ strict: true }).compile(read("schema/dashboard.v2.schema.json") as object);
  const at = "/widgets/2/query";
  const cases: [string, unknown, boolean][] = [
    ["a join", mutate([`${at}/joins`, [{ table: "accounts", as: "acct", via: "leads_account_fk" }]], [`${at}/dimensions/0/table`, "acct"]), true],
    ["table on a count of rows (semantic, not structural)", mutate([`${at}/measures/0/table`, "accounts"]), true],
    ["a join with on", mutate([`${at}/joins`, [{ table: "accounts", on: "a = b" }]]), false],
    ["five joins", mutate([`${at}/joins`, Array.from({ length: 5 }, () => ({ table: "accounts" }))]), false],
    ["a bad as", mutate([`${at}/joins`, [{ table: "accounts", as: "A b" }]]), false],
    ["a join without table", mutate([`${at}/joins`, [{ as: "acct" }]]), false],
  ];
  it.each(cases)("%s", (_n, doc, ok) => {
    expect(validate(doc)).toBe(ok);
    expect(dashboardSchema.safeParse(doc).success).toBe(ok);
  });
});
