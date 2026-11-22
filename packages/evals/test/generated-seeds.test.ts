import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generateSeed, generatedSeedNames, seedSchemas, tierOf } from "../src/index.js";

const names = (n: "erp" | "enterprise") => seedSchemas[n].tables.map((t) => t.name);

describe("generated seeds", () => {
  it("the committed SQL equals the generator's output, and a second run is the same", () => {
    for (const n of generatedSeedNames) {
      expect(readFileSync(new URL(`../seeds/${n}.sql`, import.meta.url), "utf8"), n).toBe(generateSeed(n).sql);
      expect(JSON.stringify(generateSeed(n))).toBe(JSON.stringify(generateSeed(n)));
    }
  });
  it("tiers", () => {
    expect(["crm", "infra", "helpdesk", "shop", "erp", "enterprise"].map((d) => tierOf(d as "crm"))).toEqual(["simple", "simple", "simple", "simple", "medium", "heavy"]);
  });
  it("erp: 45 tables of 10 to 20 columns, targets after position 30, ar_invoices and customers early", () => {
    const t = seedSchemas.erp.tables;
    expect(t).toHaveLength(45);
    for (const x of t) expect([x.name, x.columns.length >= 10 && x.columns.length <= 20]).toEqual([x.name, true]);
    const at = (n: string) => names("erp").indexOf(n) + 1;
    for (const n of ["purchase_orders", "purchase_order_lines", "suppliers", "stock_levels", "warehouses", "work_orders"]) expect(at(n), n).toBeGreaterThan(30);
    for (const n of ["order_templates", "orders_archive", "purchase_order_drafts", "work_order_templates"]) expect(at(n), n).toBeGreaterThan(0);
    expect(at("ar_invoices")).toBeLessThanOrEqual(10);
    expect(at("customers")).toBeLessThanOrEqual(10);
    expect(seedSchemas.erp.relations!.length).toBeGreaterThan(20);
  });
  it("enterprise: 200 tables and 6 views, 12 wide, overtime_hours at column 110 of 150, targets after position 150", () => {
    const t = seedSchemas.enterprise.tables;
    expect(t.filter((x) => x.kind === "table")).toHaveLength(200);
    expect(t.filter((x) => x.kind === "view").map((x) => x.name)).toEqual(["rpt_account_revenue", "rpt_employee_headcount", "rpt_orders_legacy", "rpt_shipment_carrier", "rpt_ticket_priority", "rpt_web_order_summary"]);
    expect(t.filter((x) => x.columns.length >= 80 && x.columns.length <= 160)).toHaveLength(12);
    const snap = t.find((x) => x.name === "hr_employee_snapshot")!;
    expect(snap.columns).toHaveLength(150);
    expect(snap.columns[109]!.name).toBe("overtime_hours");
    expect(t.filter((x) => x.name.includes("orders")).map((x) => x.name).sort()).toEqual(["orders", "orders_archive", "orders_staging", "rpt_orders_legacy", "sales_orders", "web_orders"].sort());
    const at = (n: string) => names("enterprise").indexOf(n) + 1;
    for (const n of ["web_orders", "wh_shipments", "wh_carriers", "sup_tickets"]) expect(at(n), n).toBeGreaterThan(150);
    expect(at("crm_accounts")).toBeLessThanOrEqual(40);
    expect(seedSchemas.enterprise.relations!.some((r) => t.find((x) => x.name === r.from)!.kind === "view")).toBe(false);
  });
  it("the static data is keyed by table.column and the tables a case reads have rows", () => {
    expect(generateSeed("enterprise").categoryValues["wh_carriers.carrier_code"]).toHaveLength(6);
    expect(generateSeed("erp").categoryValues["work_orders.status"]).toEqual(["cancelled", "done", "in_progress", "open"]);
    expect(Object.keys(generateSeed("enterprise").signals.rows)).toHaveLength(40);
  });
});
