import { createRequire } from "node:module";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, KEY, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { DATABASE_URL, freePort, spawnCli } from "./helpers.js";

/*
 * Black-box tests of joins at the API level (fk-joins, dashboards-api and runtime-configuration), written by the tester from the spec
 * only, on a PostgreSQL source of the harness. A difference from the spec is `it.fails("BUG: ...")`.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service | undefined;
const svc = () => s!;
let sourceId = "";
let dashId = "";
const Q = (o: Record<string, unknown>) => ({ source: "crm", table: "orders", measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const WIDGETS = [
  { id: "range", component: "Filter", props: { label: "When", control: "date_range", targets: ["kpi"] }, query: Q({ dimensions: [{ field: "created_at", alias: "created_at" }] }), layout: { col: 0, row: 0, w: 3, h: 1 }, confidence: 0.9 },
  { id: "status-f", component: "Filter", props: { label: "Status", control: "select", targets: ["rev"] }, query: Q({ dimensions: [{ field: "status", alias: "status" }] }), layout: { col: 3, row: 0, w: 3, h: 1 }, confidence: 0.9 },
  { id: "rev", component: "BarChart", props: { title: "Revenue by region" }, query: Q({ joins: [{ table: "customers" }], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "customers", alias: "region" }], orderBy: [{ by: "region", dir: "asc" }] }), layout: { col: 0, row: 1, w: 6, h: 4 }, confidence: 0.9 },
  { id: "kpi", component: "KpiCard", props: { title: "Customer score" }, query: Q({ joins: [{ table: "customers" }], measures: [{ agg: "sum", field: "score", table: "customers", alias: "score" }], limit: 1 }), layout: { col: 6, row: 1, w: 3, h: 2 }, confidence: 0.9 },
  { id: "plain", component: "KpiCard", props: { title: "Orders" }, query: Q({ measures: [{ agg: "count", alias: "n" }], limit: 1 }), layout: { col: 9, row: 1, w: 3, h: 2 }, confidence: 0.9 },
  { id: "tax", component: "BarChart", props: { title: "By tax" }, query: Q({ joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "tax_id", table: "customers", alias: "tax" }], orderBy: [{ by: "n", dir: "desc" }] }), layout: { col: 0, row: 5, w: 6, h: 4 }, confidence: 0.9 },
];
const run = (w: string, body: unknown = {}) => svc().api("POST", `/api/v1/dashboards/${dashId}/widgets/${w}/run`, body);
const setRedact = async (redactColumns: string[]) => {
  const cur = (await svc().api("GET", "/api/v1/settings")).body;
  expect((await svc().api("PUT", "/api/v1/settings", { includeSamples: cur.includeSamples ?? false, redactColumns })).status).toBe(200);
};
async function start(env: Record<string, string | undefined> = {}) {
  await s?.stop();
  s = await startService(env);
  const src = await svc().api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "pt_j" });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  sourceId = src.body.id;
}

beforeAll(async () => {
  await createFixtures();
  await admin(
    `CREATE SCHEMA pt_j;
     CREATE TABLE pt_j.customers (id int PRIMARY KEY, region text, score numeric, status text, created_at timestamptz, tax_id text);
     CREATE TABLE pt_j.orders (id int PRIMARY KEY, customer_id int CONSTRAINT orders_customer_fk REFERENCES pt_j.customers(id), amount numeric, status text, created_at timestamptz);
     INSERT INTO pt_j.customers VALUES (1, 'EU', 10, 'gold', '2025-01-01', 'T1'), (2, 'US', 20, 'basic', '2025-06-01', 'T2');
     INSERT INTO pt_j.orders VALUES (1, 1, 100, 'open', '2026-02-10'), (2, 2, 200, 'done', '2026-02-20'), (3, 1, 50, 'open', '2026-01-15'), (4, NULL, 5, 'open', '2026-02-11');
     GRANT USAGE ON SCHEMA pt_j TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_j TO pa_reader;`,
    "pa_src",
  );
  await start();
  const d = await svc().api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title: "Joins", widgets: WIDGETS } });
  expect(d.status, JSON.stringify(d.body).slice(0, 500)).toBe(201);
  dashId = d.body.id;
  expect((await svc().api("GET", `/api/v1/dashboards/${dashId}`)).body.dashboard.widgets).toHaveLength(WIDGETS.length);
}, 120_000);
afterAll(async () => {
  await s?.stop();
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

describe("runs with joins", () => {
  it("POST /dashboards stores widgets with valid joins", async () => {
    const r = await svc().api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title: "Joins 2", widgets: WIDGETS } });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  });

  it("a joined widget runs: 200, the grouped rows, a LEFT JOIN in sql", async () => {
    const r = await run("rev");
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.sql).toContain("LEFT JOIN");
    expect(r.body.rows).toEqual([{ region: "EU", revenue: 150 }, { region: "US", revenue: 200 }, { region: null, revenue: 5 }]);
  });

  it("a date range is applied to the base table's created_at only, and the comparison reads the joined column with the join", async () => {
    const r = await run("kpi", { filters: [{ filterId: "range", value: { from: "2026-02-01", to: "2026-02-28" } }] });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.sql).toContain('"orders"."created_at"');
    expect(r.body.sql.split("WHERE")[1] ?? "").not.toContain('"customers"."created_at"');
    expect(r.body.rows).toEqual([{ score: 30 }]); // orders 1, 2 and 4 in February: customers 1 and 2, and none for the NULL key
    // the previous period of the same length (2026-01-04 to 2026-01-31) holds order 3, customer 1, score 10
    expect(r.body.comparison?.previous?.value).toBe(10);
  });

  it("a dashboard filter matches by the base table's column, not a joined column of the same name", async () => {
    const r = await run("rev", { filters: [{ filterId: "status-f", value: "open" }] });
    expect(r.status).toBe(200);
    expect(r.body.sql).toMatch(/"orders"\."status" = \$\d/);
    expect(r.body.sql).not.toContain('"customers"."status"');
    expect(r.body.rows).toEqual([{ region: "EU", revenue: 150 }, { region: null, revenue: 5 }]);
  });

  it("Copy for AI: the SQL has the join and the schema lines name no relation", async () => {
    const r = await svc().api("POST", `/api/v1/dashboards/${dashId}/widgets/rev/copy`, {});
    expect(r.status).toBe(200);
    expect(r.body.sql).toContain("LEFT JOIN");
    const text = String(r.body.forAi);
    expect(text).toContain("- Joins: customers");
    expect(text).not.toContain("orders_customer_fk");
    // the schema lines: a table name, then "  column: type"; none holds fk, references, -> or a key mark
    const schemaLines = text.split("\n").filter((l) => /^ {2}\w+: /.test(l));
    expect(schemaLines.length).toBeGreaterThan(0);
    for (const l of schemaLines) expect(l).not.toMatch(/\bfk\b|references|->|\bkey\b|\bpk\b/i);
  });
});

describe("hidden columns, a dropped key, joins off", () => {
  it("a hidden column of a joined table: the run is 422 query_rejected and the body does not name it", async () => {
    expect((await run("tax")).status).toBe(200);
    await setRedact(["customers.tax_id"]);
    try {
      const r = await run("tax");
      expect(r.status).toBe(422);
      expect(r.body.error).toBe("query_rejected");
      expect(JSON.stringify(r.body)).not.toContain("tax_id");
      expect((await run("rev")).status).toBe(200);
    } finally {
      await setRedact([]);
    }
  });

  it("a key hidden since the save: the run is 422, an unchanged save is 200, a changed or new one 422 join_no_relation, and nothing names the key", async () => {
    const start0 = svc().proc.stdout().length;
    await setRedact(["orders.customer_id"]);
    try {
      const r = await run("rev");
      expect(r.status).toBe(422);
      expect(r.body.error).toBe("query_rejected");
      const refused = await saves(svc(), dashId, "rev", "join_no_relation");
      const runs = JSON.stringify((await svc().api("GET", "/api/v1/runs?kind=run")).body);
      for (const text of [JSON.stringify(r.body), refused, svc().proc.stdout().slice(start0)]) expect(text).not.toContain("customer_id");
      expect(runs.includes("orders_customer_fk")).toBe(false);
      expect((await run("plain")).status).toBe(200);
    } finally {
      await setRedact([]);
    }
  });

  it("a dropped foreign key: the joined widget is 422 query_rejected with no word of the relation; the others still run", async () => {
    await admin("ALTER TABLE pt_j.orders DROP CONSTRAINT orders_customer_fk", "pa_src");
    try {
      const r = await run("rev");
      expect(r.status).toBe(422);
      expect(r.body.error).toBe("query_rejected");
      expect(JSON.stringify(r.body)).not.toMatch(/orders_customer_fk|customer_id/i);
      expect((await run("plain")).status).toBe(200);
    } finally {
      await admin("ALTER TABLE pt_j.orders ADD CONSTRAINT orders_customer_fk FOREIGN KEY (customer_id) REFERENCES pt_j.customers(id)", "pa_src");
    }
  });

  // decided: "The query was rejected (join_no_relation)." is the fixed message; the code is a fixed word that names no key, constraint or table
  it("a dropped foreign key: the run's message is exactly the fixed one and names no constraint, column or table", async () => {
    await admin("ALTER TABLE pt_j.orders DROP CONSTRAINT orders_customer_fk", "pa_src");
    try {
      const r = await run("rev");
      expect(r.status).toBe(422);
      expect(r.body).toEqual({ error: "query_rejected", message: "The query was rejected (join_no_relation)." });
      expect(JSON.stringify(r.body)).not.toMatch(/orders_customer_fk|customer_id|customers|orders|pt_j/);
    } finally {
      await admin("ALTER TABLE pt_j.orders ADD CONSTRAINT orders_customer_fk FOREIGN KEY (customer_id) REFERENCES pt_j.customers(id)", "pa_src");
    }
  });

  it("QUERY_MAX_JOINS=0: a joined run is 422, an unchanged save is 200, a changed or new one 422 join_disabled; an unjoined widget runs", async () => {
    await s?.stop();
    s = await startService({ QUERY_MAX_JOINS: "0" }, { reset: false });
    try {
      expect((await run("rev")).status).toBe(422);
      expect((await run("plain")).status).toBe(200);
      await saves(svc(), dashId, "rev", "join_disabled");
    } finally {
      await s?.stop();
      s = await startService({}, { reset: false });
    }
  }, 60_000);

  it("QUERY_INDEX_HINT_ROWS out of range (-1, x, 1000000000001) is a configuration error naming the variable", async () => {
    for (const v of ["-1", "x", "1000000000001"]) {
      const p = spawnCli(["serve"], { DATABASE_URL, PORT: String(await freePort()), AUTH_TOKEN: TOKEN, SECRET_KEY: KEY, QUERY_INDEX_HINT_ROWS: v });
      const timer = setTimeout(() => p.child.kill("SIGKILL"), 15_000);
      const code = await p.exit;
      clearTimeout(timer);
      expect(code, v).toBe(1);
      expect(p.stderr(), v).toContain("QUERY_INDEX_HINT_ROWS");
    }
  }, 60_000);

  it("QUERY_MAX_JOINS out of range is a configuration error naming the variable and its range", async () => {
    for (const [k, v] of [["QUERY_MAX_JOINS", "5"], ["QUERY_MAX_JOINS", "two"], ["QUERY_MAX_JOINS", "-1"]] as const) {
      const p = spawnCli(["serve"], { DATABASE_URL, PORT: String(await freePort()), AUTH_TOKEN: TOKEN, SECRET_KEY: KEY, [k]: v });
      const timer = setTimeout(() => p.child.kill("SIGKILL"), 15_000);
      const code = await p.exit;
      clearTimeout(timer);
      expect(code, `${k}=${v}`).toBe(1);
      expect(p.stderr(), `${k}=${v}`).toContain(k);
      if (k === "QUERY_MAX_JOINS") expect(p.stderr()).toContain("QUERY_MAX_JOINS: must be an integer from 0 to 4 (0 is off)");
      expect(p.stderr()).not.toContain(TOKEN);
    }
  }, 120_000);
});

// The same joins on a MySQL or MariaDB source (MYSQL_TEST_URL or MARIADB_TEST_URL, a root URL of a server for tests); every object is pt_ and dropped.
const myRoot = process.env.MYSQL_TEST_URL ?? process.env.MARIADB_TEST_URL;
describe.skipIf(!myRoot)("joins on a MySQL-family source", () => {
  const PW = "reader-test-only";
  let my: Any;
  let myDash = "";
  const exec = (sql: string) => my.query(sql);
  const myRun = (w: string, body: unknown = {}) => svc().api("POST", `/api/v1/dashboards/${myDash}/widgets/${w}/run`, body);
  beforeAll(async () => {
    const mysql = createRequire(resolve(import.meta.dirname, "../../data/package.json"))("mysql2/promise");
    const u = new URL(myRoot!);
    my = await mysql.createConnection({ host: u.hostname, port: Number(u.port), user: decodeURIComponent(u.username), password: decodeURIComponent(u.password) });
    for (const sql of [
      "DROP DATABASE IF EXISTS `pt_j`",
      "CREATE DATABASE `pt_j`",
      "CREATE TABLE `pt_j`.`customers` (`id` int PRIMARY KEY, `region` varchar(10), `score` double, `status` varchar(10), `created_at` datetime, `tax_id` varchar(10)) ENGINE=InnoDB",
      "CREATE TABLE `pt_j`.`orders` (`id` int PRIMARY KEY, `customer_id` int, `amount` double, `status` varchar(10), `created_at` datetime, CONSTRAINT `orders_customer_fk` FOREIGN KEY (`customer_id`) REFERENCES `pt_j`.`customers`(`id`)) ENGINE=InnoDB",
      "INSERT INTO `pt_j`.`customers` VALUES (1, 'EU', 10, 'gold', '2025-01-01', 'T1'), (2, 'US', 20, 'basic', '2025-06-01', 'T2')",
      "INSERT INTO `pt_j`.`orders` VALUES (1, 1, 100, 'open', '2026-02-10'), (2, 2, 200, 'done', '2026-02-20'), (3, 1, 50, 'open', '2026-01-15'), (4, NULL, 5, 'open', '2026-02-11')",
      "DROP USER IF EXISTS 'pt_jr'@'%'",
      `CREATE USER 'pt_jr'@'%' IDENTIFIED BY '${PW}'`,
      "GRANT SELECT ON `pt_j`.* TO 'pt_jr'@'%'",
    ])
      await exec(sql);
    const src = await svc().api("POST", "/api/v1/sources", { name: "Shop", key: "shop", type: "mysql", url: `mysql://pt_jr:${PW}@${u.hostname}:${u.port}/pt_j?sslmode=disable` });
    expect(src.status, JSON.stringify(src.body)).toBe(201);
    const widgets = WIDGETS.map((w) => ({ ...w, query: { ...w.query, source: "shop" } }));
    const d = await svc().api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { version: 2, title: "Shop joins", widgets } });
    expect(d.status, JSON.stringify(d.body).slice(0, 400)).toBe(201);
    myDash = d.body.id;
  }, 120_000);
  afterAll(async () => {
    if (!my) return;
    for (const sql of ["DROP DATABASE IF EXISTS `pt_j`", "DROP USER IF EXISTS 'pt_jr'@'%'"]) await exec(sql);
    await my.end();
  });

  it("a joined widget runs: 200, a LEFT JOIN in backticks and the grouped rows", async () => {
    const r = await myRun("rev");
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.sql).toMatch(/LEFT JOIN (`pt_j`\.)?`customers`/);
    // ordered by region ascending; where MySQL puts NULL is the dialect's own
    expect(r.body.rows).toEqual(expect.arrayContaining([{ region: "EU", revenue: 150 }, { region: "US", revenue: 200 }, { region: null, revenue: 5 }]));
    expect(r.body.rows.filter((x: Any) => x.region !== null)).toEqual([{ region: "EU", revenue: 150 }, { region: "US", revenue: 200 }]);
    expect(r.body.rows).toHaveLength(3);
  });

  it("the date range and the dashboard filter use the base table's columns", async () => {
    const k = await myRun("kpi", { filters: [{ filterId: "range", value: { from: "2026-02-01", to: "2026-02-28" } }] });
    expect(k.status, JSON.stringify(k.body).slice(0, 300)).toBe(200);
    expect(k.body.rows).toEqual([{ score: 30 }]);
    expect(k.body.sql).toContain("`orders`.`created_at`");
    const f = await myRun("rev", { filters: [{ filterId: "status-f", value: "open" }] });
    expect(f.status).toBe(200);
    expect(f.body.sql).toContain("`orders`.`status`");
    expect(f.body.sql).not.toContain("`customers`.`status`");
    expect(f.body.rows).toEqual(expect.arrayContaining([{ region: "EU", revenue: 150 }, { region: null, revenue: 5 }]));
    expect(f.body.rows).toHaveLength(2);
  });

  it("a dropped foreign key: the joined widget is 422 query_rejected; the unjoined one still runs", async () => {
    await exec("ALTER TABLE `pt_j`.`orders` DROP FOREIGN KEY `orders_customer_fk`");
    try {
      const r = await myRun("rev");
      expect(r.status).toBe(422);
      expect(r.body.error).toBe("query_rejected");
      expect(JSON.stringify(r.body)).not.toMatch(/orders_customer_fk|customer_id/);
      expect((await myRun("plain")).status).toBe(200);
    } finally {
      await exec("ALTER TABLE `pt_j`.`orders` ADD CONSTRAINT `orders_customer_fk` FOREIGN KEY (`customer_id`) REFERENCES `pt_j`.`customers`(`id`)");
    }
  });
});
