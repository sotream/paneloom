import type { Schema, SchemaColumn, SchemaRelation } from "../src/index.js";

const c = (name: string, type: SchemaColumn["type"], extra: Partial<SchemaColumn> = {}): SchemaColumn => ({ name, type, nativeType: type, nullable: false, ...extra });
const rel = (name: string, from: string, to: string, columns: [string, string][], childIndexed = true): SchemaRelation => ({
  name, from, to, columns: columns.map(([f, t]) => ({ from: f, to: t })), childIndexed,
});

/** A shop: orders hold keys to customers and (twice) to addresses; customers to regions and to themselves; comments to docs on two columns. */
export const JOIN_SCHEMA: Schema = {
  namespace: "fx",
  truncated: false,
  tables: [
    { name: "orders", kind: "table", columns: [c("id", "number"), c("customer_id", "number", { nullable: true }), c("billing_id", "number"), c("shipping_id", "number"), c("amount", "number"), c("placed_at", "timestamp")] },
    { name: "customers", kind: "table", columns: [c("id", "number"), c("name", "text"), c("region", "text"), c("region_id", "number"), c("referrer_id", "number", { nullable: true }), c("born", "date"), c("card_id", "text", { redacted: true })] },
    { name: "addresses", kind: "table", columns: [c("id", "number"), c("city", "text")] },
    { name: "regions", kind: "table", columns: [c("id", "number"), c("name", "text"), c("kind", "text", { enumValues: ["south", "north"] })] },
    { name: "docs", kind: "table", columns: [c("doc", "number"), c("rev", "number"), c("title", "text")] },
    { name: "comments", kind: "table", columns: [c("id", "number"), c("doc", "number"), c("rev", "number"), c("body", "text")] },
  ],
  relations: [
    rel("orders_customer_fk", "orders", "customers", [["customer_id", "id"]]),
    rel("orders_billing_fk", "orders", "addresses", [["billing_id", "id"]]),
    rel("orders_shipping_fk", "orders", "addresses", [["shipping_id", "id"]]),
    rel("customers_region_fk", "customers", "regions", [["region_id", "id"]]),
    rel("customers_referrer_fk", "customers", "customers", [["referrer_id", "id"]]),
    rel("comments_doc_fk", "comments", "docs", [["doc", "doc"], ["rev", "rev"]], false),
  ],
};

export const jq = (over: object) => ({ source: "x", table: "orders", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10, ...over });
