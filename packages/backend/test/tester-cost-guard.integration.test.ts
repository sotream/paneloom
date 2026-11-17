import net from "node:net";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, KEY, startService, TOKEN, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { DATABASE_URL, freePort, spawnCli } from "./helpers.js";

/*
 * Black-box tests written by the tester from openspec/changes/query-cost-guard only (dashboards-api, audit-log, metrics,
 * runtime-configuration). Not fitted to the implementation. A difference from the spec is `it.fails("BUG: ...")`.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const DB = new URL(DATABASE_URL);
const target = { host: DB.hostname, port: Number(DB.port || 5432) };
const TABLE = "canary_big";
const ROWS = 200_000;

/** A plain forwarder to the test database that records what clients send, and can rewrite it (same length) on the way. */
type Recorder = { port: number; sent: () => string; clear: () => void; rewrite: (from: string, to: string) => void; close: () => Promise<void> };
async function startRecorder(): Promise<Recorder> {
  let log = "";
  let rule: [Buffer, Buffer] | undefined;
  const sockets = new Set<net.Socket>();
  const server = net.createServer((client) => {
    const up = net.connect(target.port, target.host);
    for (const sk of [client, up]) {
      sockets.add(sk);
      sk.on("close", () => sockets.delete(sk));
      sk.on("error", () => sk.destroy());
    }
    client.on("data", (d: Buffer) => {
      let out = d;
      if (rule) {
        const i = d.indexOf(rule[0]);
        if (i >= 0) {
          out = Buffer.from(d);
          rule[1].copy(out, i);
        }
      }
      log += out.toString("latin1");
      up.write(out);
    });
    up.pipe(client);
    client.on("close", () => up.destroy());
    up.on("close", () => client.destroy());
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return {
    port: (server.address() as net.AddressInfo).port,
    sent: () => log,
    clear: () => (log = ""),
    rewrite: (from, to) => {
      if (from.length !== to.length) throw new Error("same length only");
      rule = [Buffer.from(from), Buffer.from(to)];
    },
    close: () => {
      for (const sk of sockets) sk.destroy();
      return new Promise<void>((r) => server.close(() => r()));
    },
  };
}

let s: Service | undefined;
let rec: Recorder;
let issuer: FakeIssuer;
const svc = () => s!;
const srcUrl = () => `postgres://pa_reader:reader-test-only@127.0.0.1:${rec.port}/pa_src?sslmode=disable`;

const Q = (o: Record<string, unknown>) => ({ source: "crm", table: TABLE, measures: [], dimensions: [], filters: [], orderBy: [], limit: 100, ...o });
const table = (id: string, row: number, o: Record<string, unknown>) => ({
  id, component: "DataTable", confidence: 0.9, layout: { col: 0, row, w: 6, h: 4 },
  props: { title: id, columns: [{ field: "id", label: "Id", type: "number", priority: 1 }, { field: "val", label: "Val", type: "number", priority: 1 }] },
  query: Q({ dimensions: [{ field: "id", alias: "id" }, { field: "val", alias: "val" }], ...o }),
});
const WIDGETS = [
  { id: "range", component: "Filter", confidence: 0.9, layout: { col: 0, row: 0, w: 3, h: 1 }, props: { label: "When", control: "date_range", targets: ["heavy"] }, query: Q({ dimensions: [{ field: "ts", alias: "ts" }], limit: 50 }) },
  { id: "list", component: "Filter", confidence: 0.9, layout: { col: 3, row: 0, w: 3, h: 1 }, props: { label: "Note", control: "select" }, query: Q({ dimensions: [{ field: "note", alias: "note" }], limit: 50 }) },
  table("heavy", 1, { orderBy: [{ by: "val", dir: "asc" }] }),
  table("cheap", 5, {}),
  { ...table("empty", 9, { filters: [{ field: "ts2", op: "between", value: ["2031-01-01", "2031-02-01"] }] }) },
];
let dashId = "";
let mport = 0;
async function setup(env: Record<string, string | undefined>) {
  await s?.stop();
  mport = await freePort();
  s = await startService({ METRICS_PORT: String(mport), ...env });
  const src = await svc().api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: srcUrl(), schema: "crm" });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  const d = await svc().api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { version: 2, title: "Guard", widgets: WIDGETS } });
  expect(d.status, JSON.stringify(d.body).slice(0, 400)).toBe(201);
  dashId = d.body.id;
}
const run = (wid: string, body: unknown = {}, token?: string) => svc().api("POST", `/api/v1/dashboards/${dashId}/widgets/${wid}/run`, body, token ? { token } : {});
const metric = async (name: string, labels: Record<string, string>) => {
  const text = await (await fetch(`http://127.0.0.1:${mport}/metrics`)).text();
  for (const line of text.split("\n")) {
    if (!line.startsWith(`${name}{`)) continue;
    if (Object.entries(labels).every(([k, v]) => line.includes(`${k}="${v}"`))) return Number(line.split(" ").at(-1));
  }
  return 0;
};
const metricsText = async () => (await fetch(`http://127.0.0.1:${mport}/metrics`)).text();
const seqRead = () =>
  (async () => {
    const u = new URL(DATABASE_URL);
    u.pathname = "/pa_src";
    const cc = new pg.Client({ connectionString: u.toString() });
    await cc.connect();
    try {
      const r = await cc.query("SELECT seq_scan::int AS n, coalesce(seq_tup_read,0)::bigint AS t FROM pg_stat_user_tables WHERE relname = $1", [TABLE]);
      return { scans: r.rows[0].n as number, read: Number(r.rows[0].t) };
    } finally {
      await cc.end();
    }
  })().catch(() => ({ scans: -1, read: -1 }));

/** The spec's number words: an integer below 1 000, else "<x> thousand|million|billion" with at most two significant digits, rounded down. */
function words(n: number): string {
  if (n < 1000) return String(n);
  const [unit, name] = n >= 1e9 ? [1e9, "billion"] : n >= 1e6 ? [1e6, "million"] : [1e3, "thousand"];
  const x = n / unit;
  const v = x < 10 ? Math.floor(x * 10) / 10 : Math.floor(x / 10 ** (Math.floor(Math.log10(x)) - 1)) * 10 ** (Math.floor(Math.log10(x)) - 1);
  return `${v} ${name}`;
}
const costSentence = (e: number, l: number) => `This query is expected to be very heavy for the data source (estimated cost about ${words(e)}; the limit is ${words(l)}). Narrow the period or add a filter.`;
const rowsSentence = (e: number, l: number) => `This query is expected to sort or group about ${words(e)} rows. The limit is ${words(l)}. Narrow the period or add a filter.`;
const NO_PLAN = ["Seq Scan", "Sort", "Plan", "Index", TABLE, "SELECT", "EXPLAIN", "canary"];

beforeAll(async () => {
  await createFixtures();
  await admin(
    `CREATE TABLE crm.${TABLE} (id int, ts timestamptz, ts2 timestamptz, val int, note text);
     INSERT INTO crm.${TABLE} SELECT g, timestamptz '2026-01-01' + g * interval '1 minute', timestamptz '2026-01-01' + g * interval '1 minute', (g * 7919) % ${ROWS}, md5(g::text) FROM generate_series(1, ${ROWS}) g;
     CREATE INDEX ${TABLE}_ts ON crm.${TABLE} (ts);
     CREATE INDEX ${TABLE}_ts2_later ON crm.${TABLE} (ts2) WHERE ts2 >= '2030-01-01';
     GRANT SELECT ON crm.${TABLE} TO pa_reader;
     ANALYZE crm.${TABLE};`,
    "pa_src",
  );
  rec = await startRecorder();
  issuer = await startFakeIssuer();
}, 120_000);
afterAll(async () => {
  await s?.stop();
  await rec?.close();
  await issuer?.close();
});

describe("refusals", () => {
  beforeAll(async () => {
    await setup({ QUERY_MAX_COST: "1000" });
  });

  it("cost: 422 with exactly the five keys, the sentence, nothing of the plan, and nothing executed", async () => {
    const before = await seqRead();
    rec.clear();
    const r = await run("heavy");
    expect(r.status).toBe(422);
    expect(Object.keys(r.body).sort()).toEqual(["error", "estimated", "limit", "message", "reason"]);
    expect(r.body).toMatchObject({ error: "query_too_expensive", reason: "cost", limit: 1000 });
    expect(Number.isInteger(r.body.estimated)).toBe(true);
    expect(r.body.estimated).toBeGreaterThan(1000);
    expect(r.body.message).toBe(costSentence(r.body.estimated, 1000));
    for (const w of NO_PLAN) expect(JSON.stringify(r.body), w).not.toContain(w);
    // the source was asked for a plan, never for the rows
    const sent = rec.sent();
    expect(sent).toContain("EXPLAIN (FORMAT JSON) DECLARE");
    expect(sent).not.toMatch(/ANALYZE/i);
    expect(sent.replace(/EXPLAIN \(FORMAT JSON\) DECLARE/g, "")).not.toContain("DECLARE");
    await new Promise((res) => setTimeout(res, 1500)); // statistics are flushed about once a second
    const after = await seqRead();
    expect(after.read).toBe(before.read);
  });

  it("the refusal is deterministic", async () => {
    const a = await run("heavy");
    const b = await run("heavy");
    expect(b.body).toEqual(a.body);
  });

  it("a limit with no orderBy is a cheap plan; a narrow date range through the index passes", async () => {
    const cheap = await run("cheap");
    expect(cheap.status).toBe(200);
    expect(cheap.body.rows).toHaveLength(100);
    const narrow = await run("heavy", { filters: [{ filterId: "range", value: { from: "2026-01-01", to: "2026-01-01" } }] });
    expect(narrow.status, JSON.stringify(narrow.body).slice(0, 300)).toBe(200);
    expect(narrow.body.rows.length).toBeGreaterThan(0);
    expect(narrow.body.rows.length).toBeLessThanOrEqual(100);
  });

  it("the audit entry: run, refused, the sql and params, the counts in text, nothing of the plan", async () => {
    const r = await run("heavy");
    const runs = await svc().api("GET", "/api/v1/runs?kind=run");
    const list = (runs.body.runs ?? runs.body.items ?? runs.body) as Any[];
    const refused = list.filter((x: Any) => x.status === "refused");
    expect(refused.length).toBeGreaterThan(0);
    const e = refused[0];
    expect(e.text).toMatch(new RegExp(`^Estimated cost ${r.body.estimated} \\(limit 1000\\), \\d+ rows held \\(limit 5000000\\)$`));
    expect(String(e.sql)).toContain(TABLE);
    expect(e).toHaveProperty("params");
    const text = JSON.stringify(e);
    for (const w of ["Seq Scan", "Plan", "Sort ", `${TABLE}_ts`]) expect(text, w).not.toContain(w);
  });

  it("metrics: refused counts, no table name, no plan, no estimate number", async () => {
    const r0 = await metric("paneloom_query_guard_total", { result: "refused" });
    const k0 = await metric("paneloom_runs_total", { kind: "run", status: "refused" });
    const q0 = await metric("paneloom_source_queries_total", { status: "refused" });
    const r = await run("heavy");
    expect(await metric("paneloom_query_guard_total", { result: "refused" })).toBe(r0 + 1);
    expect(await metric("paneloom_runs_total", { kind: "run", status: "refused" })).toBe(k0 + 1);
    expect(await metric("paneloom_source_queries_total", { status: "refused" })).toBe(q0 + 1);
    const text = await metricsText();
    for (const w of [TABLE, "Seq Scan", String(r.body.estimated)]) expect(text, w).not.toContain(w);
  });

  it("with the guard off the empty widget carries dataBounds (its extra runs)", async () => {
    const keep = { id: dashId };
    await setup({ QUERY_MAX_COST: "0", QUERY_MAX_ESTIMATED_ROWS: "0" });
    const r = await run("empty");
    expect(r.status).toBe(200);
    expect(r.body.rows).toEqual([]);
    expect(r.body.dataBounds).toMatchObject({ column: "ts2" });
    await setup({ QUERY_MAX_COST: "1000" });
    void keep;
  });

  it("a refused extra: 200 without dataBounds, the audit ok, refused_extra counted", async () => {
    const x0 = await metric("paneloom_query_guard_total", { result: "refused_extra" });
    const r = await run("empty");
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body).not.toHaveProperty("dataBounds");
    expect(await metric("paneloom_query_guard_total", { result: "refused_extra" })).toBe(x0 + 1);
    const list = ((await svc().api("GET", "/api/v1/runs?kind=run")).body.runs ?? []) as Any[];
    expect(list[0]?.status ?? "ok").toBe("ok");
  });
});

describe("rows", () => {
  it("the rows limit: reason rows, the spec's sentence for 200 thousand rows", async () => {
    await setup({ QUERY_MAX_COST: "0", QUERY_MAX_ESTIMATED_ROWS: "100000" });
    const r = await run("heavy");
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ error: "query_too_expensive", reason: "rows", limit: 100000 });
    expect(r.body.estimated).toBeGreaterThanOrEqual(100000);
    expect(r.body.message).toBe(rowsSentence(r.body.estimated, 100000));
    if (r.body.estimated >= 200000 && r.body.estimated < 210000) {
      expect(r.body.message).toBe("This query is expected to sort or group about 200 thousand rows. The limit is 100 thousand. Narrow the period or add a filter.");
    }
  });

  it("a Filter's value list over a column with 200 000 distinct values is refused", async () => {
    const r = await run("list");
    expect(r.status).toBe(422);
    expect(r.body.error).toBe("query_too_expensive");
  });

  it("a limit at the boundary: estimated exactly at the limit passes, one below the estimate refuses", async () => {
    const first = await run("heavy");
    const est = first.body.estimated as number;
    await setup({ QUERY_MAX_COST: "0", QUERY_MAX_ESTIMATED_ROWS: String(est) });
    expect((await run("heavy")).status).toBe(200);
    await setup({ QUERY_MAX_COST: "0", QUERY_MAX_ESTIMATED_ROWS: String(est - 1) });
    expect((await run("heavy")).status).toBe(422);
  });
});

describe("off, timeouts and fail-open", () => {
  it("both limits 0: no EXPLAIN is sent and the run is as before", async () => {
    await setup({ QUERY_MAX_COST: "0", QUERY_MAX_ESTIMATED_ROWS: "0" });
    const g0 = await metricsText();
    rec.clear();
    const r = await run("heavy");
    expect(r.status).toBe(200);
    expect(rec.sent()).not.toContain("EXPLAIN");
    expect(rec.sent()).toContain("DECLARE");
    const lines = (t: string) => t.split("\n").filter((l) => l.startsWith("paneloom_query_guard_total"));
    expect(lines(await metricsText())).toEqual(lines(g0));
  });

  it("the defaults guard (1 000 000 and 5 000 000) and a heavy-but-normal widget passes", async () => {
    await setup({ QUERY_MAX_COST: undefined, QUERY_MAX_ESTIMATED_ROWS: undefined, EXPLAIN_TIMEOUT: undefined });
    rec.clear();
    expect((await run("heavy")).status).toBe(200);
    const sent = rec.sent();
    expect(sent).not.toMatch(/ANALYZE/i);
    // the plan is asked for the very statement that then runs
    const P = "DECLARE paneloom_cursor NO SCROLL CURSOR FOR ";
    const explained = sent.split(`EXPLAIN (FORMAT JSON) ${P}`).slice(1).map((x) => x.split("\u0000")[0]);
    const declared = sent.split(P).slice(1).map((x) => x.split("\u0000")[0]);
    expect(explained.length).toBeGreaterThan(0);
    expect(declared).toEqual(expect.arrayContaining([explained[0]]));
    expect(sent.split(P).length - 1).toBeGreaterThan(explained.length); // the DECLARE itself came too
  });

  it("an EXPLAIN that times out is 504 query_timeout, audited as timeout, and the next run works", async () => {
    await setup({ QUERY_MAX_COST: "1000000", EXPLAIN_TIMEOUT: "1" });
    const u = new URL(DATABASE_URL);
    u.pathname = "/pa_src";
    const locker = new pg.Client({ connectionString: u.toString() });
    await locker.connect();
    await locker.query("BEGIN");
    await locker.query(`LOCK TABLE crm.${TABLE} IN ACCESS EXCLUSIVE MODE`);
    let r: Any;
    const t0 = Date.now();
    try {
      r = await run("cheap");
    } finally {
      await locker.query("ROLLBACK");
      await locker.end();
    }
    expect(r.status, JSON.stringify(r.body)).toBe(504);
    expect(r.body.error).toBe("query_timeout");
    expect(Date.now() - t0).toBeLessThan(35_000);
    const list = ((await svc().api("GET", "/api/v1/runs?kind=run")).body.runs ?? []) as Any[];
    expect(list.some((x: Any) => x.status === "timeout")).toBe(true);
    expect((await run("cheap")).status).toBe(200);
  }, 60_000);

  for (const [label, from, to, reason] of [["another SQLSTATE", "EXPLAIN (FORMAT JSON)", "EXPLAIN (FORMAT XJSN)", "SQLSTATE"], ["an answer that is not JSON", "EXPLAIN (FORMAT JSON)", "EXPLAIN (FORMAT TEXT)", "bad_json"]] as const) {
    it(`an estimate that cannot be read (${label}) opens: both runs 200, unavailable counted twice, one log line without SQL`, async () => {
      await setup({ QUERY_MAX_COST: "1000" });
      rec.rewrite(from, to);
      try {
        const u0 = await metric("paneloom_query_guard_total", { result: "unavailable" });
        const start = svc().proc.stdout().length;
        const a = await run("heavy");
        const b = await run("heavy");
        expect([a.status, b.status], JSON.stringify(a.body).slice(0, 200)).toEqual([200, 200]);
        expect(await metric("paneloom_query_guard_total", { result: "unavailable" })).toBe(u0 + 2);
        const lines = svc().proc.stdout().slice(start).split("\n").filter((l) => l.includes("cost guard unavailable"));
        expect(lines).toHaveLength(1);
        expect(lines[0]).not.toMatch(/SELECT|EXPLAIN|canary/i);
        void reason;
      } finally {
        rec.rewrite("x", "x");
      }
    });
  }
});

describe("roles and configuration", () => {
  it("a viewer gets the same 422", async () => {
    await setup({
      QUERY_MAX_COST: "1000", AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,admin=platform",
    });
    const asAdmin = await run("heavy");
    const asViewer = await run("heavy", {}, issuer.token({ sub: "v", groups: ["eng"] }));
    expect(asViewer.status).toBe(422);
    expect(asViewer.body).toEqual(asAdmin.body);
  });

  it("invalid values are a configuration error that names the variable and its range", async () => {
    const cases: [string, string, string][] = [
      ["QUERY_MAX_COST", "-1", "QUERY_MAX_COST: must be an integer from 0 to 1000000000000 (0 is off)"],
      ["QUERY_MAX_COST", "1000000000001", "QUERY_MAX_COST: must be an integer from 0 to 1000000000000 (0 is off)"],
      ["QUERY_MAX_COST", "1.5", "QUERY_MAX_COST"],
      ["QUERY_MAX_ESTIMATED_ROWS", "1e6", "QUERY_MAX_ESTIMATED_ROWS"],
      ["QUERY_MAX_ESTIMATED_ROWS", " 5", "QUERY_MAX_ESTIMATED_ROWS"],
      ["EXPLAIN_TIMEOUT", "11", "EXPLAIN_TIMEOUT"],
      ["EXPLAIN_TIMEOUT", "0", "EXPLAIN_TIMEOUT"],
      ["EXPLAIN_TIMEOUT", "3s", "EXPLAIN_TIMEOUT"],
    ];
    for (const [k, v, want] of cases) {
      const p = spawnCli(["serve"], { DATABASE_URL, PORT: String(await freePort()), AUTH_TOKEN: TOKEN, SECRET_KEY: KEY, [k]: v });
      const timer = setTimeout(() => p.child.kill("SIGKILL"), 15_000);
      const code = await p.exit;
      clearTimeout(timer);
      expect(code, `${k}=${v}`).toBe(1);
      expect(p.stderr(), `${k}=${v}`).toContain(want);
      expect(p.stderr(), `${k}=${v}`).toMatch(/from \d+ to \d+/);
      expect(p.stderr(), `${k}=${v}`).not.toContain(TOKEN);
    }
    // the edges are accepted
    for (const [k, v] of [["QUERY_MAX_COST", "1000000000000"], ["EXPLAIN_TIMEOUT", "10"], ["EXPLAIN_TIMEOUT", "1"]] as const) {
      const p = spawnCli(["serve"], { DATABASE_URL, PORT: String(await freePort()), AUTH_TOKEN: TOKEN, SECRET_KEY: KEY, [k]: v });
      const exited = await Promise.race([p.exit.then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 4000))]);
      p.child.kill("SIGKILL");
      await p.exit;
      expect(exited, `${k}=${v} should start`).toBe(false);
    }
  }, 120_000);
});

describe("budget and run slots", () => {
  it("a refused run still counts against SOURCE_QUERY_BUDGET", async () => {
    await setup({ QUERY_MAX_COST: "1000", SOURCE_QUERY_BUDGET: "2" });
    expect((await run("heavy")).status).toBe(422);
    expect((await run("heavy")).status).toBe(422);
    const third = await run("cheap");
    expect(third.status).toBe(429);
    expect(third.body).toMatchObject({ error: "budget_exceeded", budget: "source_queries" });
    expect(Number(third.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
  });

  it("a refusal releases the run slot under the run caps, one after another and at once", async () => {
    await setup({ QUERY_MAX_COST: "1000", RUN_CONCURRENCY_ACTOR: "1", RUN_CONCURRENCY_SOURCE: "1" });
    for (let i = 0; i < 5; i++) expect((await run("heavy")).status, String(i)).toBe(422);
    expect((await run("cheap")).status).toBe(200);
    // refusals in flight at once: some are refused by the cap, none keeps a slot
    const burst = await Promise.all(Array.from({ length: 6 }, () => run("heavy")));
    for (const r of burst) expect([422, 429]).toContain(r.status);
    expect((await run("cheap")).status).toBe(200);
  });
});

describe("a CSV source of 1 000 000 rows", () => {
  it("its heaviest widgets pass the default limits", async () => {
    await s?.stop();
    mport = await freePort();
    s = await startService({ METRICS_PORT: String(mport) });
    const lines = ["id,city,amount,day"];
    for (let i = 1; i <= 1_000_000; i++) lines.push(`${i},c${(i * 7919) % 50000},${i % 997},2026-0${1 + (i % 9)}-1${i % 10}`);
    const up = await svc().api("POST", "/api/v1/sources/csv?name=Big%20csv", undefined, { raw: lines.join("\n") + "\n", headers: { "content-type": "text/csv" } });
    expect(up.status, JSON.stringify(up.body).slice(0, 200)).toBe(201);
    const src = up.body;
    const q = (o: Record<string, unknown>) => ({ source: src.key, table: src.dataset.table, measures: [], dimensions: [], filters: [], orderBy: [], limit: 10000, ...o });
    const d = await svc().api("POST", "/api/v1/dashboards", {
      sourceId: src.id,
      dashboard: {
        version: 2, title: "Csv",
        widgets: [
          { id: "sorted", component: "DataTable", confidence: 0.9, layout: { col: 0, row: 0, w: 6, h: 4 }, props: { title: "Sorted", columns: [{ field: "id", label: "Id", type: "number", priority: 1 }, { field: "amount", label: "Amount", type: "number", priority: 1 }] }, query: q({ dimensions: [{ field: "id", alias: "id" }, { field: "amount", alias: "amount" }], orderBy: [{ by: "amount", dir: "desc" }] }) },
          { id: "distinct", component: "DataTable", confidence: 0.9, layout: { col: 6, row: 0, w: 6, h: 4 }, props: { title: "Distinct", columns: [{ field: "city", label: "City", type: "text", priority: 1 }, { field: "n", label: "N", type: "number", priority: 1 }] }, query: q({ measures: [{ agg: "count_distinct", field: "id", alias: "n" }], dimensions: [{ field: "city", alias: "city" }] }) },
        ],
      },
    });
    expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
    for (const w of ["sorted", "distinct"]) {
      const r = await svc().api("POST", `/api/v1/dashboards/${d.body.id}/widgets/${w}/run`, {});
      expect(r.status, `${w}: ${JSON.stringify(r.body).slice(0, 200)}`).toBe(200);
    }
  }, 300_000);
});
