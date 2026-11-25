import { describe, expect, it } from "vitest";
import { validateWidget, type Relation, type SourceSchema } from "../src/index.js";

const col = (name: string, type: "number" | "text" | "date" = "text") => ({ name, type });
const rel = (name: string, from: string, to: string): Relation => ({ name, from, to });
const SHOP: SourceSchema = {
  sources: {
    shop: {
      tables: [
        { name: "orders", columns: [col("id", "number"), col("customer_id", "number"), col("amount", "number"), col("status"), col("created_at", "date")] },
        { name: "customers", columns: [col("id", "number"), col("name"), col("region")] },
      ],
      relations: [rel("orders_customer_fk", "orders", "customers")],
    },
  },
};
const NO_ID: SourceSchema = {
  sources: {
    shop: {
      tables: [
        { name: "orders", columns: [col("id", "number"), col("customer_id", "number"), col("amount", "number")] },
        { name: "customers", columns: [col("name"), col("region")] },
      ],
      relations: [rel("orders_customer_fk", "orders", "customers")],
    },
  },
};
const NO_RELATION: SourceSchema = {
  sources: { shop: { tables: [{ name: "orders", columns: [col("id", "number"), col("customer_id", "number"), col("amount", "number")] }] } },
};

const widget = (query: Record<string, unknown>, component = "BarChart") => ({
  id: "w1",
  component,
  props: { title: "Orders" },
  query: { source: "shop", table: "orders", joins: [], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [], filters: [], orderBy: [], limit: 10, ...query },
  layout: { col: 0, row: 0, w: 6, h: 4 },
  confidence: 0.9,
});
const shadowMessage = (w: unknown, schema: SourceSchema = SHOP): string => {
  const r = validateWidget(w, { schema, requireReason: true });
  const e = r.ok ? [] : r.errors.filter((x) => x.code === "alias_shadows_column");
  expect(e).toHaveLength(1);
  return e[0]!.message;
};
const KEY_MESSAGE = (verb: string, field: string, column: string, t: string | undefined) =>
  `${verb} orders.${field}. For the customer use "field": "${column}"${t === undefined ? "" : `, or "table": "${t}", "field": "id"`}.`;
const OLD = (real: string, field: string, alias: string) =>
  `The alias "${alias}" is the name of another column of ${real}, but this reads ${real}.${field}. If you meant ${alias}, use it as the field (with "table" for a joined table); else pick an alias that is no column of ${real}, and use it in orderBy and the columns too.`;

describe("alias_shadows_column on a relation key", () => {
  it("a dimension names the right field and the joined table's id, and no rename", () => {
    const m = shadowMessage(widget({ joins: [{ table: "customers" }], dimensions: [{ field: "id", alias: "customer_id" }] }));
    expect(m).toBe(KEY_MESSAGE("This groups by", "id", "customer_id", "customers"));
    expect(m).not.toContain("else");
    expect(m).not.toContain("pick an alias");
  });

  it("a measure begins This reads and has the same fix", () => {
    const m = shadowMessage(widget({ joins: [{ table: "customers" }], dimensions: [], measures: [{ agg: "count", field: "id", alias: "customer_id" }] }));
    expect(m).toBe(KEY_MESSAGE("This reads", "id", "customer_id", "customers"));
  });

  it("the second fix is left out when the related table has no id column", () => {
    const m = shadowMessage(widget({ joins: [{ table: "customers" }], dimensions: [{ field: "id", alias: "customer_id" }] }), NO_ID);
    expect(m).toBe('This groups by orders.id. For the customer use "field": "customer_id".');
  });

  it("the stem is the column without _id, with spaces, and the noun is that stem", () => {
    const schema: SourceSchema = {
      sources: {
        shop: {
          tables: [
            { name: "orders", columns: [col("id", "number"), col("billing_address_id", "number")] },
            { name: "addresses", columns: [col("id", "number"), col("street")] },
          ],
          relations: [rel("orders_address_fk", "orders", "addresses")],
        },
      },
    };
    const m = shadowMessage(widget({ dimensions: [{ field: "id", alias: "billing_address_id" }] }), schema);
    expect(m).toBe('This groups by orders.id. For the billing address use "field": "billing_address_id", or "table": "addresses", "field": "id".');
  });

  it("a long relation key message stays within 300 characters", () => {
    const long = "a".repeat(60);
    const wide = long + "b".repeat(68);
    const schema: SourceSchema = {
      sources: {
        shop: {
          tables: [
            { name: "orders", columns: [col("id", "number"), col(`${long}_id`, "number")] },
            { name: wide, columns: [col("id", "number")] },
          ],
          relations: [rel("fk", "orders", wide)],
        },
      },
    };
    const m = shadowMessage(widget({ dimensions: [{ field: "id", alias: `${long}_id` }] }), schema);
    expect(m.length).toBeLessThanOrEqual(300);
    expect(m.startsWith("This groups by orders.id.")).toBe(true);
  });

  it("no matching relation keeps the old message", () => {
    const m = shadowMessage(widget({ dimensions: [{ field: "id", alias: "customer_id" }] }), NO_RELATION);
    expect(m).toBe(OLD("orders", "id", "customer_id"));
  });
});

describe("alias_shadows_column keeps the old message when the column is not a relation key", () => {
  const cases: [string, SourceSchema, string, string, string][] = [
    [
      "suppliers.name as country",
      { sources: { shop: { tables: [{ name: "suppliers", columns: [col("id", "number"), col("name"), col("country")] }], relations: [] } } },
      "suppliers",
      "name",
      "country",
    ],
    [
      "metrics.host as cluster",
      { sources: { shop: { tables: [{ name: "metrics", columns: [col("host"), col("cluster")] }], relations: [] } } },
      "metrics",
      "host",
      "cluster",
    ],
    [
      "addresses.country as city",
      { sources: { shop: { tables: [{ name: "addresses", columns: [col("country"), col("city")] }], relations: [] } } },
      "addresses",
      "country",
      "city",
    ],
  ];
  for (const [label, schema, table, field, alias] of cases) {
    it(label, () => {
      const m = shadowMessage(widget({ table, dimensions: [{ field, alias }] }), schema);
      expect(m).toBe(OLD(table, field, alias));
    });
  }

  it("orders.id as status keeps the old message", () => {
    const m = shadowMessage(widget({ dimensions: [{ field: "id", alias: "status" }] }), {
      sources: { shop: { tables: [{ name: "orders", columns: [col("id", "number"), col("status")] }], relations: [] } },
    });
    expect(m).toBe(OLD("orders", "id", "status"));
  });
});
