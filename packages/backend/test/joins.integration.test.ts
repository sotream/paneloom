/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are loose JSON */
import net from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DATABASE_URL } from "./helpers.js";
import { admin, createFixtures, crmBody, SRC_URL, startService, type Service } from "./api-harness.js";

// fk-joins, section 4 (dashboards-api): runs, copies and document checks use the relations of the source; a dropped or hidden key fails closed and names nothing;
// QUERY_MAX_JOINS=0 reads no relation; the schema route returns no relation. The source database is reached through a recording proxy to see what it received.
async function recordingProxy() {
  const target = new URL(DATABASE_URL);
  const sockets = new Set<net.Socket>();
  const seen: string[] = [];
  const server = net.createServer((client) => {
    const upstream = net.connect(Number(target.port || 5432), target.hostname);
    for (const s of [client, upstream]) {
      sockets.add(s);
      s.on("close", () => sockets.delete(s));
      s.on("error", () => s.destroy());
    }
    client.on("data", (d) => {
      seen.push(d.toString("latin1"));
      upstream.write(d);
    });
    upstream.pipe(client);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const u = new URL(SRC_URL);
  u.hostname = "127.0.0.1";
  u.port = String((server.address() as net.AddressInfo).port);
  return { url: u.toString(), seen, reset: () => void seen.splice(0), close: () => { sockets.forEach((s) => s.destroy()); server.close(); } };
}

const q = (over: Record<string, unknown>) => ({ source: "crm", table: "jn_orders", measures: [], dimensions: [], filters: [], orderBy: [], limit: 100, ...over });
const widget = (id: string, component: string, props: object, query: object, row: number) => ({ id, component, props, query, layout: component === "Filter" ? { col: 0, row, w: 2, h: 1 } : { col: 0, row, w: 4, h: 3 }, confidence: 0.9 });
const JOIN = { joins: [{ table: "jn_customers" }] };
const WIDGETS = [
  widget("revenue", "DataTable", { title: "Revenue by region", columns: [{ field: "region", label: "Region", type: "text", priority: 1 }, { field: "revenue", label: "Revenue", type: "number", priority: 1 }] },
    q({ ...JOIN, measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "jn_customers", alias: "region" }], orderBy: [{ by: "revenue", dir: "desc" }] }), 1),
  widget("orders-count", "KpiCard", { title: "Orders" }, q({ measures: [{ agg: "count", alias: "n" }], limit: 1 }), 4),
  widget("latest-customer", "KpiCard", { title: "Latest customer" },
    q({ ...JOIN, measures: [{ agg: "max", field: "created_at", table: "jn_customers", alias: "latest" }], filters: [{ field: "created_at", op: "between", value: ["2026-02-01", "2026-02-28"] }], limit: 1 }), 7),
  widget("when", "Filter", { label: "Created", control: "date_range" }, q({ table: "jn_orders", dimensions: [{ field: "created_at", alias: "created_at" }], limit: 50 }), 0),
  widget("by-tax", "DataTable", { title: "By tax id", columns: [{ field: "tax_id", label: "Tax id", type: "text", priority: 1 }] },
    q({ ...JOIN, dimensions: [{ field: "tax_id", table: "jn_customers", alias: "tax_id" }], limit: 10 }), 10),
];
const DOC = { version: 2, title: "Joins", widgets: WIDGETS };

let proxy: Awaited<ReturnType<typeof recordingProxy>>;
let svc: Service;
let off: Service | undefined;
let sourceId: string;
let dashId: string;
const settings = (redactColumns: string[]) => svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns });
const run = (id: string, body?: unknown, s: Service = svc, dash = dashId) => s.api("POST", `/api/v1/dashboards/${dash}/widgets/${id}/run`, body);
const statements = () => proxy.seen.join("\n");

beforeAll(async () => {
  await createFixtures();
  await admin(
    `CREATE TABLE crm.jn_customers (id integer PRIMARY KEY, region text, created_at timestamptz, tax_id text);
     CREATE TABLE crm.jn_orders (id integer PRIMARY KEY, customer_id integer, amount numeric, created_at timestamptz,
       CONSTRAINT jn_orders_customer_fk FOREIGN KEY (customer_id) REFERENCES crm.jn_customers (id));
     INSERT INTO crm.jn_customers VALUES (1, 'EU', '2026-01-05', 'T1'), (2, 'US', '2026-02-10', 'T2');
     INSERT INTO crm.jn_orders VALUES (1, 1, 10, '2026-01-10'), (2, 1, 20, '2026-02-10'), (3, 2, 30, '2026-02-20'), (4, NULL, 40, '2026-02-25');
     GRANT SELECT ON ALL TABLES IN SCHEMA crm TO pa_reader;`,
    "pa_src",
  );
  proxy = await recordingProxy();
  svc = await startService();
  sourceId = (await svc.api("POST", "/api/v1/sources", { ...crmBody, url: proxy.url })).body.id;
  const d = await svc.api("POST", "/api/v1/dashboards", { sourceId, dashboard: DOC });
  expect(d.status, JSON.stringify(d.body).slice(0, 400)).toBe(201);
  dashId = d.body.id;
});
afterAll(async () => {
  await off?.stop();
  await svc?.stop();
  proxy?.close();
});

describe("a joined widget", () => {
  it("runs with the LEFT JOIN, the NULL key stays, and the introspection asked for the relations", async () => {
    proxy.reset();
    const r = await run("revenue");
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.sql).toMatch(/LEFT JOIN/);
    const rows = [...r.body.rows].sort((a: any, b: any) => b.revenue - a.revenue || String(a.region).localeCompare(String(b.region)));
    expect(rows).toEqual([{ region: null, revenue: 40 }, { region: "EU", revenue: 30 }, { region: "US", revenue: 30 }]);
    expect(statements()).toContain("pg_constraint");
  });

  it("an old widget on one table is unchanged: no join, the same rows", async () => {
    const r = await run("orders-count");
    expect(r.status).toBe(200);
    expect(r.body.rows).toEqual([{ n: 4 }]);
    expect(r.body.sql).not.toMatch(/JOIN/);
  });

  it("extras and a date-range dashboard filter read the right column", async () => {
    proxy.reset();
    const r = await run("latest-customer", { filters: [{ filterId: "when", value: { from: "2026-02-01", to: "2026-02-28" } }] });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.dashboardFilters.applied[0]).toMatchObject({ filterId: "when", field: "created_at" });
    expect(r.body.comparison?.previous).toBeDefined();
    const text = statements();
    // the period condition is on the base table's column only, and the comparison reads the joined column with the join
    expect(text).toMatch(/"jn_orders"\."created_at" >= /);
    expect(text).not.toMatch(/"jn_customers"\."created_at" (>=|<|BETWEEN)/);
    const comparison = proxy.seen.filter((s) => /max\("jn_customers"\."created_at"\)/.test(s));
    expect(comparison.length).toBeGreaterThanOrEqual(2); // the run itself and the comparison's statements
    expect(comparison.every((s) => /LEFT JOIN/.test(s))).toBe(true);
    // the table's own bounds of the range's column are a statement on the base table alone
    expect(proxy.seen.some((s) => /min\("created_at"\) AS "lo", max\("created_at"\) AS "hi" FROM "crm"\."jn_orders" LIMIT/.test(s))).toBe(true);
  });

  it("Copy for AI: the SQL has the join, What it shows has the Joins line, the schema lines hold no constraint", async () => {
    const r = await svc.api("POST", `/api/v1/dashboards/${dashId}/widgets/revenue/copy`);
    expect(r.status).toBe(200);
    expect(r.body.sql).toMatch(/LEFT JOIN/);
    expect(r.body.forAi).toContain("- Joins: jn_customers");
    expect(r.body.parts.schema).toContain("table jn_orders");
    expect(r.body.parts.schema).not.toMatch(/jn_orders_customer_fk|foreign|references|relation/i);
  });
});

// Security: the schema route returns no relation, whatever the role, and reads no constraint
describe("the schema route", () => {
  it("has the keys it always had, no constraint name, and sends no pg_constraint statement", async () => {
    for (const query of ["", "?samples=3"]) {
      proxy.reset();
      const r = await svc.api("GET", `/api/v1/sources/${sourceId}/schema${query}`);
      expect(r.status).toBe(200);
      expect(Object.keys(r.body).sort()).toEqual(["namespace", "tables", "truncated"]);
      expect(JSON.stringify(r.body)).not.toContain("jn_orders_customer_fk");
      expect(statements()).not.toMatch(/pg_constraint|pg_index/);
    }
  });
});

// spec "A save is checked without the hidden columns": an unchanged save of a broken joined widget is stored; changing or adding one is refused
async function saves(s: Service, dash: string, widgetId: string, code: string) {
  const get = async () => (await s.api("GET", `/api/v1/dashboards/${dash}`)).body;
  const put = (baseVersion: number, dashboard: unknown) => s.api("PUT", `/api/v1/dashboards/${dash}`, { baseVersion, dashboard });
  const before = await get();
  const same = await put(before.version, before.dashboard);
  expect(same.status, JSON.stringify(same.body).slice(0, 500)).toBe(200);
  const cur = await get();
  expect(cur.version).toBeGreaterThan(before.version);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const widgets: any[] = cur.dashboard.widgets;
  const broken = widgets.find((w) => w.id === widgetId);
  const changed = widgets.map((w) => (w.id === widgetId ? { ...w, props: { ...w.props, title: "Renamed" } } : w));
  const added = [...widgets, { ...broken, id: `${widgetId}-new`, layout: { ...broken.layout, col: 0, row: 100 } }];
  const refused = [];
  for (const next of [changed, added]) {
    const r = await put(cur.version, { ...cur.dashboard, widgets: next });
    expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBe(422);
    expect(r.body.error).toBe("invalid_dashboard");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(r.body.issues.map((i: any) => i.code)).toContain(code);
    refused.push(r.body);
  }
  return JSON.stringify(refused);
}

describe("a hidden column of a joined table", () => {
  it("is refused at the run, the source gets no statement for it, and the body does not name it", async () => {
    expect((await settings(["jn_customers.tax_id"])).status).toBe(200);
    proxy.reset();
    const r = await run("by-tax");
    expect(r.status).toBe(422);
    expect(r.body.error).toBe("query_rejected");
    expect(JSON.stringify(r.body)).not.toContain("tax_id");
    expect(statements()).not.toContain("tax_id");
    // the same through Copy for AI and an export: refused, nothing sent, nothing named
    for (const [method, path] of [["POST", `/api/v1/dashboards/${dashId}/widgets/by-tax/copy`], ["POST", `/api/v1/dashboards/${dashId}/widgets/by-tax/export?format=csv`]] as const) {
      const other = await svc.api(method, path);
      expect(other.status, path).toBe(422);
      expect(JSON.stringify(other.body), path).not.toContain("tax_id");
    }
    expect(statements()).not.toContain("tax_id");
    await settings([]);
  });
});

describe("a key that is hidden since the widget was saved", () => {
  it("the run is query_rejected and an unchanged save is 200, a changed or new one is invalid_dashboard with join_no_relation, and nothing names the key", async () => {
    expect((await settings(["jn_orders.customer_id"])).status).toBe(200);
    const r = await run("revenue");
    expect(r.status).toBe(422);
    expect(JSON.stringify(r.body)).toContain("join_no_relation");
    expect(JSON.stringify(r.body)).not.toMatch(/customer_id|jn_orders_customer_fk/);
    expect(await saves(svc, dashId, "revenue", "join_no_relation")).not.toMatch(/customer_id|jn_orders_customer_fk/);
    // the other widgets of the dashboard still run
    expect((await run("orders-count")).status).toBe(200);
    await settings([]);
  });
});

describe("a dropped foreign key", () => {
  it("the widget is query_rejected with no mention of the constraint, the others run, an unchanged save is 200 and a changed or new one is invalid_dashboard", async () => {
    await admin("ALTER TABLE crm.jn_orders DROP CONSTRAINT jn_orders_customer_fk", "pa_src");
    try {
      const r = await run("revenue");
      expect(r.status).toBe(422);
      expect(JSON.stringify(r.body)).toContain("query_rejected");
      expect(JSON.stringify(r.body)).not.toMatch(/jn_orders_customer_fk|customer_id/);
      expect((await run("orders-count")).status).toBe(200);
      expect(await saves(svc, dashId, "revenue", "join_no_relation")).not.toMatch(/customer_id|jn_orders_customer_fk/);
    } finally {
      await admin("ALTER TABLE crm.jn_orders ADD CONSTRAINT jn_orders_customer_fk FOREIGN KEY (customer_id) REFERENCES crm.jn_customers (id)", "pa_src");
    }
    expect((await run("revenue")).status).toBe(200);
  });
});

describe("QUERY_MAX_JOINS=0", () => {
  it("reads no relation, refuses a stored joined widget at the run and a changed or new one at the save with join_disabled; an unchanged save is 200", async () => {
    off = await startService({ QUERY_MAX_JOINS: "0" }, { reset: false });
    proxy.reset();
    const r = await run("revenue", undefined, off);
    expect(r.status).toBe(422);
    expect(JSON.stringify(r.body)).toContain("join_disabled");
    expect((await run("orders-count", undefined, off)).status).toBe(200);
    await saves(off, dashId, "revenue", "join_disabled");
    expect(statements()).not.toMatch(/pg_constraint|pg_index/);
  });
});
