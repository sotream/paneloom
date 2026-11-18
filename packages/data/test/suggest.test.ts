import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolveJoins, type QuerySpec } from "@paneloom/catalog";
import { describe, expect, it } from "vitest";
import { assertSingleSelect, mysqlDialect, postgresDialect, suggestIndexSql, suggestViewSql, type Schema } from "../src/index.js";
import { JOIN_SCHEMA, jq } from "./join-fixtures.js";

const NOTE = "-- Suggested by Paneloom. Review it before you run it. Paneloom never runs it.";
const joined = (spec: object, schema: Schema = JOIN_SCHEMA) => {
  const q = jq(spec) as unknown as QuerySpec;
  const r = resolveJoins(q as never, (schema.relations ?? []).map(({ name, from, to }) => ({ name, from, to })));
  if (!r.ok) throw new Error("no join");
  return { q, joins: r.joins };
};
const view = (spec: object, schema: Schema = JOIN_SCHEMA, ns = "shop", resolvedAgainst: Schema = schema) => {
  const { q, joins } = joined(spec, resolvedAgainst);
  return suggestViewSql(postgresDialect, ns, schema, q, joins);
};
const revenue = { table: "orders", joins: [{ table: "customers" }], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "customers", alias: "region" }] };

describe("suggestIndexSql", () => {
  it("the index text: two comment lines then the statement", () => {
    expect(suggestIndexSql(postgresDialect, "shop", { table: "orders", columns: ["customer_id"], rows: 1 })).toBe(
      `${NOTE}\n-- Run this outside a transaction block.\nCREATE INDEX CONCURRENTLY IF NOT EXISTS "orders_customer_id_idx" ON "shop"."orders" ("customer_id");`,
    );
  });
  it("a composite key, a name with a space or a hyphen or Cyrillic letters, quoted", () => {
    expect(suggestIndexSql(postgresDialect, "shop", { table: "comments", columns: ["doc", "rev"], rows: 1 })).toContain('"comments_doc_rev_idx" ON "shop"."comments" ("doc", "rev");');
    expect(suggestIndexSql(postgresDialect, "shop", { table: "Order Items", columns: ["customer-id"], rows: 1 })).toContain('"Order_Items_customer-id_idx" ON "shop"."Order Items" ("customer-id");');
    expect(suggestIndexSql(postgresDialect, "shop", { table: "Заказы", columns: ["клиент"], rows: 1 })).toContain('ON "shop"."Заказы" ("клиент");');
  });
  it("a long generated name is 63 characters, ends in 8 hexadecimal characters and is the same on every call", () => {
    const advice = { table: "a".repeat(40), columns: ["b".repeat(40)], rows: 1 };
    const a = suggestIndexSql(postgresDialect, "shop", advice)!;
    const name = /IF NOT EXISTS "([^"]+)"/.exec(a)![1]!;
    expect(name).toHaveLength(63);
    expect(name).toMatch(/[0-9a-f]{8}$/);
    expect(suggestIndexSql(postgresDialect, "shop", advice)).toBe(a);
  });
  it("a dialect without createIndex, and no columns, give no text", () => {
    const bare = { ...postgresDialect, createIndex: undefined, createView: undefined };
    expect(suggestIndexSql(bare, "shop", { table: "orders", columns: ["customer_id"], rows: 1 })).toBeUndefined();
    const { q, joins } = joined(revenue);
    expect(suggestViewSql(bare, "shop", JOIN_SCHEMA, q, joins)).toBeUndefined();
    expect(suggestIndexSql(postgresDialect, "shop", { table: "orders", columns: [], rows: 1 })).toBeUndefined();
  });
});

describe("suggestViewSql", () => {
  it("revenue by region: the compiler's FROM and join, the used columns, no WHERE, no aggregate", () => {
    expect(view(revenue)).toBe(
      `${NOTE}\nCREATE VIEW "shop"."orders_with_customers" AS SELECT "orders"."amount", "customers"."region" AS "customers_region" FROM "shop"."orders" LEFT JOIN "shop"."customers" AS "customers" ON "orders"."customer_id" = "customers"."id";`,
    );
    const t = view({ ...revenue, filters: [{ field: "amount", op: "gt", value: 5 }], limit: 5 })!;
    expect(t).not.toMatch(/WHERE|LIMIT|sum\(/i);
    expect(t.match(/"orders"\."amount"/g)).toHaveLength(1); // a column used twice is listed once
  });
  it("two names for one table and a self-join", () => {
    const two = view({ table: "orders", joins: [{ table: "addresses", as: "billing", via: "orders_billing_fk" }, { table: "addresses", as: "shipping", via: "orders_shipping_fk" }], measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "city", table: "billing", alias: "b" }, { field: "city", table: "shipping", alias: "s" }] })!;
    expect(two).toContain('"orders_with_billing_shipping"');
    expect(two).toContain('"billing"."city" AS "billing_city", "shipping"."city" AS "shipping_city"');
    expect(two).not.toMatch(/orders_billing_fk|via/);
  });
  it("a column of the view with no field at all (a count of rows only) gives no view", () => {
    expect(view({ table: "orders", joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n" }] })).toBeUndefined();
  });
  it("two columns that would have one name give none", () => {
    const clash: Schema = {
      ...JOIN_SCHEMA,
      tables: JOIN_SCHEMA.tables.map((t) => (t.name === "orders" ? { ...t, columns: [...t.columns, { name: "customers_region", type: "text" as const, nativeType: "text", nullable: true }] } : t)),
    };
    expect(view({ ...revenue, dimensions: [{ field: "region", table: "customers", alias: "r" }, { field: "customers_region", alias: "c" }] }, clash)).toBeUndefined();
  });
  // Security: a hidden column is not in a view, and a spec that names one gives none
  it("a hidden column is never in the view", () => {
    const text = view(revenue)!;
    expect(text).not.toMatch(/card_id/);
    const hide: Schema = { ...JOIN_SCHEMA, tables: JOIN_SCHEMA.tables.map((t) => (t.name === "customers" ? { ...t, columns: t.columns.map((c) => (c.name === "region" ? { ...c, redacted: true as const } : c)) } : t)) };
    expect(view(revenue, hide)).toBeUndefined();
    const withTax: Schema = { ...JOIN_SCHEMA, tables: JOIN_SCHEMA.tables.map((t) => (t.name === "customers" ? { ...t, columns: [...t.columns, { name: "tax_id", type: "text" as const, nativeType: "text", nullable: true, redacted: true as const }] } : t)) };
    expect(view(revenue, withTax)).not.toContain("tax_id");
  });
  it("a relation missing from the schema gives none", () => {
    expect(view(revenue, { ...JOIN_SCHEMA, relations: [] }, "shop", JOIN_SCHEMA)).toBeUndefined();
  });
});

// Security: an identifier outside the character set gives no text, from either function and in any position
describe("hostile identifiers", () => {
  const hostile = ['x"; DROP TABLE t; --', "a\nb", "a‮b", "a`b", "a;b", "a\\b", "a/*b", "a--b\n", "a​b", "a'b", " lead", "-lead", "a".repeat(64), "", "tab\tx"];
  const named = (bad: string, where: "ns" | "table" | "column" | "join" | "key"): { schema: Schema; ns: string; spec: object } => {
    const s = structuredClone(JOIN_SCHEMA);
    let ns = "shop";
    const spec: Record<string, unknown> = { ...revenue };
    const orders = s.tables.find((t) => t.name === "orders")!;
    const customers = s.tables.find((t) => t.name === "customers")!;
    if (where === "ns") ns = bad;
    if (where === "table") {
      orders.name = bad;
      s.relations!.forEach((r) => { if (r.from === "orders") r.from = bad; });
      spec["table"] = bad;
    }
    if (where === "column") {
      customers.columns.find((c) => c.name === "region")!.name = bad;
      spec["dimensions"] = [{ field: bad, table: "customers", alias: "region" }];
    }
    if (where === "key") {
      orders.columns.find((c) => c.name === "customer_id")!.name = bad;
      s.relations!.find((r) => r.name === "orders_customer_fk")!.columns = [{ from: bad, to: "id" }];
    }
    if (where === "join") {
      customers.name = bad;
      s.relations!.forEach((r) => { if (r.to === "customers") r.to = bad; if (r.from === "customers") r.from = bad; });
      spec["joins"] = [{ table: bad, as: "customers" }];
    }
    return { schema: s, ns, spec };
  };
  for (const bad of hostile)
    for (const where of ["ns", "table", "column", "join", "key"] as const)
      it(`${JSON.stringify(bad)} as a ${where} gives no view`, () => {
        const { schema, ns, spec } = named(bad, where);
        let text: string | undefined;
        try {
          text = view(spec, schema, ns);
        } catch {
          text = undefined; // a spec that does not resolve at all gives nothing either
        }
        expect(text).toBeUndefined();
      });
  for (const bad of hostile) {
    it(`${JSON.stringify(bad)} in an index gives no index`, () => {
      for (const advice of [{ table: bad, columns: ["a"], rows: 1 }, { table: "t", columns: [bad], rows: 1 }, { table: "t", columns: ["a", bad], rows: 1 }])
        expect(suggestIndexSql(postgresDialect, "shop", advice)).toBeUndefined();
      expect(suggestIndexSql(postgresDialect, bad, { table: "t", columns: ["a"], rows: 1 })).toBeUndefined();
    });
  }
  it("a space, a hyphen and Cyrillic letters are quoted, not refused", () => {
    expect(suggestIndexSql(postgresDialect, "my shop", { table: "Order-Items", columns: ["Дата"], rows: 1 })).toContain('ON "my shop"."Order-Items" ("Дата");');
  });
});

describe("the texts are never run", () => {
  it("assertSingleSelect refuses each", () => {
    const text = view(revenue)!;
    expect(() => assertSingleSelect(text)).toThrowError(expect.objectContaining({ code: "not_a_select" }));
    const idx = suggestIndexSql(postgresDialect, "shop", { table: "orders", columns: ["customer_id"], rows: 1 })!;
    expect(() => assertSingleSelect(idx)).toThrowError(expect.objectContaining({ code: "not_a_select" }));
    // the select inside the view is the compiler's own form and passes on its own
    expect(() => assertSingleSelect(/ AS (SELECT .*);$/.exec(text.replace(/\n/g, " "))![1]!)).not.toThrow();
  });
  it("suggest.ts imports no connection, no adapter and no driver", () => {
    const src = readFileSync(new URL("../src/suggest.ts", import.meta.url), "utf8");
    const imports = [...src.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    for (const i of imports) expect(i, i).not.toMatch(/postgres|mysql|connection|adapter|registry|^pg$|mysql2|testing/);
    expect(src).not.toMatch(/\.(query|execute|estimate)\(/);
  });
  it("nothing in the package passes the result of createIndex, createView or the suggestions to a connection", () => {
    const walk = (dir: URL): string[] => readdirSync(dir).flatMap((f) => (statSync(new URL(f, dir)).isDirectory() ? walk(new URL(`${f}/`, dir)) : [new URL(f, dir).pathname]));
    for (const file of walk(new URL("../src/", import.meta.url))) {
      const text = readFileSync(file, "utf8");
      if (/createIndex|createView|suggestIndexSql|suggestViewSql/.test(text)) expect(text, file).not.toMatch(/(execute|query|estimate)\w*\([^)]*(createIndex|createView|suggest(Index|View)Sql)/);
    }
  });
});

describe("the MySQL and MariaDB dialect", () => {
  const view = (spec: object) => {
    const { q, joins } = joined(spec);
    return suggestViewSql(mysqlDialect, "shop", JOIN_SCHEMA, q, joins);
  };
  it("the index text: backticks, no CONCURRENTLY, no comment line of the dialect's own", () => {
    expect(suggestIndexSql(mysqlDialect, "shop", { table: "orders", columns: ["customer_id"], rows: 1 })).toBe(`${NOTE}\nCREATE INDEX \`orders_customer_id_idx\` ON \`shop\`.\`orders\` (\`customer_id\`);`);
    expect(suggestIndexSql(mysqlDialect, "shop", { table: "Order Items", columns: ["Дата", "b-c"], rows: 1 })).toContain("ON `shop`.`Order Items` (`Дата`, `b-c`);");
  });
  it("the view text: the compiler's own backtick FROM and join", () => {
    expect(view(revenue)).toBe(
      `${NOTE}\nCREATE VIEW \`shop\`.\`orders_with_customers\` AS SELECT \`orders\`.\`amount\`, \`customers\`.\`region\` AS \`customers_region\` FROM \`shop\`.\`orders\` LEFT JOIN \`shop\`.\`customers\` AS \`customers\` ON \`orders\`.\`customer_id\` = \`customers\`.\`id\`;`,
    );
  });
  it("neither text is a SELECT for the MySQL check, and the select inside the view passes it", () => {
    const text = view(revenue)!;
    expect(() => assertSingleSelect(text, "mysql")).toThrowError(expect.objectContaining({ code: "not_a_select" }));
    expect(() => assertSingleSelect(suggestIndexSql(mysqlDialect, "shop", { table: "orders", columns: ["customer_id"], rows: 1 })!, "mysql")).toThrowError(expect.objectContaining({ code: "not_a_select" }));
    expect(() => assertSingleSelect(/ AS (SELECT .*);$/.exec(text.replace(/\n/g, " "))![1]!, "mysql")).not.toThrow();
  });
  // Security: a backtick, a quote, a semicolon or a line break in an identifier never reaches a MySQL text
  it("hostile identifiers give no text", () => {
    for (const bad of ["a`b", "x`; DROP TABLE t; --", 'a"b', "a;b", "a\nb", "a\u202Eb", "a\u200Bb", "a".repeat(64)])
      for (const advice of [{ table: bad, columns: ["a"], rows: 1 }, { table: "t", columns: [bad], rows: 1 }])
        expect(suggestIndexSql(mysqlDialect, "shop", advice), JSON.stringify(bad)).toBeUndefined();
    expect(suggestIndexSql(mysqlDialect, "sh`op", { table: "t", columns: ["a"], rows: 1 })).toBeUndefined();
  });
});
