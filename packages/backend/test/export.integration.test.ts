import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";

// widget-data-export: a short smoke through the real gate (a viewer token, both formats) and the security reproductions that need a database:
// a hidden column is refused in both formats, and the role and the request checks come before anything runs.
let svc: Service;
let url: string;
let viewer: string;
const base = (): string => `http://127.0.0.1:${svc.port}/api/v1/dashboards/${url}/widgets`;
const exportAs = (widget: string, format: string | null, token: string | null = viewer, body: unknown = {}) =>
  fetch(`${base()}/${widget}/export${format === null ? "" : `?format=${format}`}`, {
    method: "POST",
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const auditRows = async () => (await svc.api("GET", "/api/v1/runs?kind=export&limit=50")).body.runs as { status: string; text?: string; widgetId: string }[];

beforeAll(async () => {
  await createFixtures();
  // 10 000 rows of 8 columns for the event-loop check
  await admin(
    `CREATE TABLE crm.big AS SELECT g AS id, 'name ' || g AS name, (ARRAY['new','won'])[1 + g % 2] AS stage, g * 1.5 AS amount, (g % 100) / 100.0 AS ratio,
            timestamptz '2026-01-01' + g * interval '7 minutes' AS created, g % 3 = 0 AS closed, repeat('note ', 10) || g AS note FROM generate_series(1, 10000) g;
     GRANT SELECT ON crm.big TO pa_reader;`,
    "pa_src",
  );
  svc = await startService();
  const src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  const filter = { id: "stage-filter", component: "Filter", props: { label: "Stage", control: "select" }, query: { source: "crm", table: "leads", measures: [], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 50 }, layout: { col: 0, row: 0, w: 2, h: 1 }, confidence: 0.9 };
  const col = (field: string, type: string, priority = 1) => ({ field, label: field, type, priority });
  const big = {
    id: "big", component: "DataTable", layout: { col: 0, row: 30, w: 12, h: 8 }, confidence: 0.9,
    props: { title: "Big", columns: [col("id", "number"), col("name", "text"), col("stage", "text"), col("amount", "currency"), col("ratio", "percent"), col("created", "date"), col("closed", "text"), col("note", "text")] },
    query: { source: "crm", table: "big", measures: [], dimensions: ["id", "name", "stage", "amount", "ratio", "created", "closed", "note"].map((f) => ({ field: f, alias: f })), filters: [], orderBy: [{ by: "id", dir: "asc" }], limit: 10000 },
  };
  const d = await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { ...D, widgets: [filter, big, ...(D.widgets as unknown as { layout: { row: number } }[]).map((w) => ({ ...w, layout: { ...w.layout, row: w.layout.row + 1 } }))] } });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  url = d.body.id;
  viewer = (await svc.api("POST", "/api/v1/tokens", { name: "viewer", role: "viewer" })).body.token;
});
afterAll(async () => {
  await svc?.stop();
});

describe("exporting a widget", () => {
  it("a viewer downloads a CSV and an Excel file of a table", async () => {
    const csv = await exportAs("recent-leads", "csv");
    expect(csv.status).toBe(200);
    expect(csv.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(csv.headers.get("content-disposition")).toBe(`attachment; filename="Recent leads.csv"; filename*=UTF-8''Recent%20leads.csv`);
    expect([csv.headers.get("x-paneloom-truncated"), csv.headers.get("x-paneloom-rows"), csv.headers.get("cache-control")]).toEqual(["false", "30", "no-store"]);
    const bytes = Buffer.from(await csv.arrayBuffer());
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const lines = bytes.toString("utf8").slice(1).split("\r\n");
    expect(lines[0]).toBe("Name,Stage,Created");
    expect(lines).toHaveLength(32); // header, 30 rows and the empty text after the last CRLF
    const xlsx = await exportAs("leads-by-stage", "xlsx");
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers.get("content-type")).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(Buffer.from(await xlsx.arrayBuffer()).subarray(0, 2).toString()).toBe("PK");
    const rows = await auditRows();
    expect(rows.map((r) => [r.widgetId, r.status, r.text])).toEqual([
      ["leads-by-stage", "ok", "Exported as xlsx: 4 rows, 2 columns"],
      ["recent-leads", "ok", "Exported as csv: 30 rows, 3 columns"],
    ]);
  });

  // repro: the compiler's refusal of a hidden column stands in front of an export, and nothing is written
  it("a widget over a hidden column is refused in both formats, with no file and a rejected row", async () => {
    await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["name"] });
    for (const format of ["csv", "xlsx"]) {
      const r = await exportAs("recent-leads", format);
      expect(r.status).toBe(422);
      expect(r.headers.get("content-disposition")).toBeNull();
      expect(await r.json()).toEqual({ error: "query_rejected", message: "The query was rejected (column_hidden)." });
    }
    expect((await auditRows()).filter((r) => r.status === "rejected")).toHaveLength(2);
    await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
  });

  it("keeps the event loop free while 10 000 rows of 8 columns are written", async () => {
    for (const format of ["csv", "xlsx"]) {
      let worst = 0;
      let polling = true;
      const poll = (async () => {
        while (polling) {
          const t = performance.now();
          await fetch(`http://127.0.0.1:${svc.port}/livez`);
          worst = Math.max(worst, performance.now() - t);
          await new Promise((r) => setTimeout(r, 10));
        }
      })();
      const r = await exportAs("big", format);
      const bytes = (await r.arrayBuffer()).byteLength;
      polling = false;
      await poll;
      expect([format, r.status, r.headers.get("x-paneloom-rows"), bytes > 100_000]).toEqual([format, 200, "10000", true]);
      expect(worst, format).toBeLessThan(250);
    }
  });

  // the cost guard sits in executeWidget, so an export gets it with the run
  it("an over-threshold widget is refused by the query cost guard in both formats, with no file and a refused row", async () => {
    const strict = await startService({ QUERY_MAX_ESTIMATED_ROWS: "100" }, { reset: false });
    try {
      for (const format of ["csv", "xlsx"]) {
        const r = await fetch(`http://127.0.0.1:${strict.port}/api/v1/dashboards/${url}/widgets/big/export?format=${format}`, {
          method: "POST", headers: { authorization: `Bearer ${viewer}`, "content-type": "application/json" }, body: "{}",
        });
        expect([format, r.status, r.headers.get("content-disposition")]).toEqual([format, 422, null]);
        expect((await r.json()).error).toBe("query_too_expensive");
      }
      expect((await auditRows()).filter((r) => r.status === "refused" && r.widgetId === "big")).toHaveLength(2);
    } finally {
      await strict.stop();
    }
  });

  it("refuses before anything runs: no credential, a bad format, a Filter widget, an unknown widget", async () => {
    const before = (await auditRows()).length;
    expect((await exportAs("recent-leads", "csv", null)).status).toBe(401);
    for (const f of [null, "pdf", "CSV"]) expect([f, (await exportAs("recent-leads", f)).status]).toEqual([f, 400]);
    const filter = await exportAs("stage-filter", "csv");
    expect([filter.status, (await filter.json()).error]).toEqual([422, "not_exportable"]);
    expect((await exportAs("nope", "csv")).status).toBe(404);
    expect(await auditRows()).toHaveLength(before);
  });
});
