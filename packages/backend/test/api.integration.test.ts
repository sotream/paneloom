import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "node:http";
import pg from "pg";
import { modelLayout, type Widget } from "@paneloom/catalog";
import { DATABASE_URL, waitFor, withClient, migrationVersions } from "./helpers.js";
/** The widgets without their layouts: a version saved from a model answer is laid out by the row rules (widget-rows). */
const unplaced = (ws: readonly object[]) => ws.map((w) => ({ ...w, layout: null }));
import {
  activeSourceQueries, CHANGING_ROLES, CREATOR_SRC_URL, crmBody, createFixtures, D, D_V1, json, roleUrl, SANDBOX_WRITER, SRC_URL, startService, SUPER_SRC_URL, TOKEN, WRITER_SRC_URL, type Service,
} from "./api-harness.js";

const CSV = "id,name,amount\n1,a,10\n2,b,20\n";
const REQUEST = "Show leads per month and per stage";
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const withBadColumn = (d: unknown) => {
  const c = clone(d) as typeof D & { widgets: { query: { dimensions: { field: string }[] } }[] };
  c.widgets[1]!.query.dimensions[0]!.field = "createdat";
  return c;
};

let svc: Service;
let srcId: string;

beforeAll(async () => {
  await createFixtures();
  svc = await startService();
});
afterAll(async () => {
  await svc?.stop();
});

const api = (...a: Parameters<Service["api"]>) => svc.api(...a);

describe("auth and contract", () => {
  it("accepts the token and rejects everything else the same way", async () => {
    const ok = await api("GET", "/api/v1/session");
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ ok: true });
    const bad: [string | null, Record<string, string>?][] = [
      [null], ["wrong"], [null, { authorization: `Basic ${Buffer.from(TOKEN).toString("base64")}` }], [null, { authorization: "Bearer" }],
      [null, { authorization: `Bearer ${TOKEN} extra` }],
    ];
    for (const [token, headers] of bad) {
      const r = await api("GET", "/api/v1/session", undefined, { token, ...(headers ? { headers } : {}) });
      expect(r.status).toBe(401);
      expect(r.headers.get("www-authenticate")).toBe("Bearer");
      expect(r.body).toEqual({ error: "unauthorized" });
    }
    const q = await api("GET", `/api/v1/session?token=${TOKEN}`, undefined, { token: null });
    expect(q.status).toBe(401);
  });

  it("checks the token before the body and the route parameters", async () => {
    expect((await api("POST", "/api/v1/sources", undefined, { token: null, raw: "not json", headers: { "content-type": "application/json" } })).status).toBe(401);
    expect((await api("GET", "/api/v1/dashboards/not-a-uuid", undefined, { token: null })).status).toBe(401);
  });

  it("keeps probes and the document open, and unknown API paths 404", async () => {
    expect((await fetch(`http://127.0.0.1:${svc.port}/livez`)).status).toBe(200);
    expect((await api("GET", "/api/v1/openapi.json", undefined, { token: null })).status).toBe(200);
    for (const token of [null, TOKEN])
      for (const path of ["/api/v1/nope", "/api/other"]) {
        const r = await api("GET", path, undefined, { token });
        expect([r.status, r.body]).toEqual([404, { error: "not_found" }]);
      }
    const m = await api("DELETE", "/api/v1/session");
    expect(m.status).toBe(405);
    expect(m.headers.get("allow")).toBe("GET");
  });

  it("answers bodies with the closed error shape", async () => {
    expect((await api("PUT", "/api/v1/settings", undefined, { raw: "x", headers: { "content-type": "text/plain" } })).status).toBe(415);
    expect((await api("PUT", "/api/v1/settings", undefined, { raw: "[]", headers: { "content-type": "application/json" } })).body.error).toBe("invalid_request");
    expect((await api("PUT", "/api/v1/settings", undefined, { raw: "{", headers: { "content-type": "application/json" } })).status).toBe(400);
    // The server answers 413 and closes the socket as soon as it sees the size, so the client can fail to finish
    // writing the 1 MiB body (EPIPE, ECONNRESET) before it reads the response. That race is the client's, not the
    // server's: retry the call, and let any other error through.
    const bigRaw = JSON.stringify({ a: "x".repeat(1_048_577) });
    const putBig = async (attempt = 1): ReturnType<typeof api> => {
      try {
        return await api("PUT", "/api/v1/settings", undefined, { raw: bigRaw, headers: { "content-type": "application/json" } });
      } catch (e) {
        const code = (e as { cause?: { code?: string } }).cause?.code;
        if (attempt < 5 && (code === "EPIPE" || code === "ECONNRESET")) return putBig(attempt + 1);
        throw e;
      }
    };
    const big = await putBig();
    expect([big.status, big.body.error]).toEqual([413, "payload_too_large"]);
  });

  it("serves an OpenAPI document that matches the routes", async () => {
    const { body } = await api("GET", "/api/v1/openapi.json", undefined, { token: null });
    expect(body.openapi).toMatch(/^3\.1/);
    expect(Object.keys(body.paths).sort()).toEqual([
      "/api/v1/dashboards", "/api/v1/dashboards/{id}", "/api/v1/dashboards/{id}/chat", "/api/v1/dashboards/{id}/chat/finding", "/api/v1/dashboards/{id}/chat/rows", "/api/v1/dashboards/{id}/chat/rows/{messageId}", "/api/v1/dashboards/{id}/job-counts", "/api/v1/dashboards/{id}/layout", "/api/v1/dashboards/{id}/revert", "/api/v1/dashboards/{id}/source", "/api/v1/dashboards/{id}/versions",
      "/api/v1/dashboards/{id}/versions/{version}", "/api/v1/dashboards/{id}/widgets/{widgetId}/choices", "/api/v1/dashboards/{id}/widgets/{widgetId}/copy", "/api/v1/dashboards/{id}/widgets/{widgetId}/edit", "/api/v1/dashboards/{id}/widgets/{widgetId}/export",
      "/api/v1/dashboards/{id}/widgets/{widgetId}/run", "/api/v1/generate", "/api/v1/openapi.json", "/api/v1/runs", "/api/v1/session",
      "/api/v1/settings", "/api/v1/sources", "/api/v1/sources/csv", "/api/v1/sources/test", "/api/v1/sources/{id}", "/api/v1/sources/{id}/csv", "/api/v1/sources/{id}/csv/preview", "/api/v1/sources/{id}/job-counts", "/api/v1/sources/{id}/row-rules", "/api/v1/sources/{id}/row-rules/{ruleId}", "/api/v1/sources/{id}/schema", "/api/v1/sources/{id}/suggestions", "/api/v1/sources/{id}/value-rules", "/api/v1/sources/{id}/value-rules/{ruleId}", "/api/v1/sources/{id}/value-rules/{ruleId}/merge", "/api/v1/sources/{id}/value-rules/{ruleId}/merge-options", "/api/v1/sources/{id}/value-rules/{ruleId}/unmerge",
      // alerts, reports and webhook destinations
      "/api/v1/alerts", "/api/v1/alerts/{id}", "/api/v1/alerts/{id}/run", "/api/v1/alerts/{id}/runs", "/api/v1/alerts/{id}/test",
      "/api/v1/reports", "/api/v1/reports/{id}", "/api/v1/reports/{id}/run", "/api/v1/reports/{id}/runs", "/api/v1/reports/{id}/test",
      "/api/v1/webhooks", "/api/v1/webhooks/{id}", "/api/v1/webhooks/{id}/rotate", "/api/v1/webhooks/{id}/test",
      // access grants, the access mode and people
      "/api/v1/dashboards/{id}/access", "/api/v1/sources/{id}/access", "/api/v1/dashboards/{id}/grants", "/api/v1/dashboards/{id}/grants/{grantId}", "/api/v1/sources/{id}/grants", "/api/v1/sources/{id}/grants/{grantId}", "/api/v1/people",
    ].sort());
    const id = "00000000-0000-4000-8000-000000000000";
    for (const [path, methods] of Object.entries<Record<string, unknown>>(body.paths)) {
      const real = path.replace("{id}", id).replace("{ruleId}", id).replace("{widgetId}", "w").replace("{version}", "1").replace("{grantId}", id);
      for (const method of Object.keys(methods)) {
        const r = await api(method.toUpperCase(), real, method === "get" || method === "delete" ? undefined : {});
        expect([r.status === 404 && r.body.error === "not_found", r.status === 405], `${method} ${path}`).toEqual([false, false]);
      }
    }
  });
});

describe("sources", () => {
  it("registers, lists and fetches a postgres source without leaking the credential", async () => {
    const r = await api("POST", "/api/v1/sources", crmBody);
    expect(r.status).toBe(201);
    expect(Object.keys(r.body).sort()).toEqual(["createdAt", "currency", "hasCaCertificate", "id", "key", "name", "tableCount", "type"]);
    srcId = r.body.id;
    const list = await api("GET", "/api/v1/sources");
    expect(list.body.sources.map((s: { id: string }) => s.id)).toEqual([srcId]);
    const text = JSON.stringify([r.body, list.body, (await api("GET", `/api/v1/sources/${srcId}`)).body]);
    expect(text).not.toContain("reader-test-only");
    expect(text).not.toContain(new URL(SRC_URL).host);
    expect((await api("POST", "/api/v1/sources", crmBody)).body.error).toBe("source_key_taken");
  });

  it("stores the url only encrypted, bound to its row", async () => {
    const rows = (await withClient((c) => c.query("SELECT * FROM sources"))).rows;
    expect(rows[0].config_ciphertext).toMatch(/^v2\./);
    for (const t of ["sources", "dashboards", "dashboard_versions", "settings", "audit"]) {
      const all = JSON.stringify((await withClient((c) => c.query(`SELECT * FROM ${t}`))).rows);
      expect(all).not.toContain("reader-test-only");
      expect(all).not.toContain("pa_reader:");
    }
    const other = await api("POST", "/api/v1/sources", { ...crmBody, key: "crm2" });
    const rows2 = (await withClient((c) => c.query("SELECT id, config_ciphertext FROM sources ORDER BY created_at"))).rows;
    expect(rows2[1].config_ciphertext).not.toBe(rows2[0].config_ciphertext);
    await withClient((c) => c.query("UPDATE sources SET config_ciphertext = $1 WHERE id = $2", [rows2[0].config_ciphertext, other.body.id]));
    const moved = await api("GET", `/api/v1/sources/${other.body.id}/schema`);
    expect([moved.status, moved.body]).toEqual([500, { error: "internal_error" }]);
    await new Promise((r) => setTimeout(r, 200));
    expect(svc.proc.stdout()).toContain("secret_decrypt_failed");
    expect(svc.proc.stdout()).toContain(other.body.id);
    expect(svc.proc.stdout()).not.toContain("reader-test-only");
    expect((await api("DELETE", `/api/v1/sources/${other.body.id}`)).status).toBe(204);
  });

  it("rejects bad bodies and unreachable sources", async () => {
    const bads: unknown[] = [
      { ...crmBody, key: "CRM" }, { ...crmBody, name: "" }, { ...crmBody, type: "mysql" }, { ...crmBody, url: "http://x" },
      { ...crmBody, x: 1 }, { key: "k", name: "n", type: "postgres" },
    ];
    for (const b of bads) expect((await api("POST", "/api/v1/sources", b)).body.error, JSON.stringify(b)).toBe("invalid_request");
    const wrongPw = SRC_URL.replace("reader-test-only", "nope-nope");
    const closed = SRC_URL.replace(`:${new URL(SRC_URL).port}/`, ":1/");
    for (const b of [{ ...crmBody, key: "u1", url: wrongPw }, { ...crmBody, key: "u2", url: closed }, { ...crmBody, key: "u3", schema: "nope" }]) {
      const r = await api("POST", "/api/v1/sources", b);
      expect([r.status, r.body.error]).toEqual([422, "source_unreachable"]);
      expect(JSON.stringify(r.body)).not.toContain("nope-nope");
    }
    expect((await api("GET", "/api/v1/sources/00000000-0000-4000-8000-000000000000")).body.error).toBe("source_not_found");
    expect((await api("GET", "/api/v1/sources/x")).body.error).toBe("source_not_found");
  });

  it("refuses a source whose role can change data (audit L4)", async () => {
    const before = (await api("GET", "/api/v1/sources")).body.sources.length;
    // INSERT, UPDATE, DELETE and TRUNCATE on a table, a member of pg_read_server_files through a group, a NOINHERIT member of pg_write_server_files, a superuser
    const urls = [WRITER_SRC_URL, ...CHANGING_ROLES.map(roleUrl), SUPER_SRC_URL];
    for (const [i, url] of urls.entries()) {
      const r = await api("POST", "/api/v1/sources", { ...crmBody, key: `w${i}`, url });
      expect([r.status, r.body], url).toEqual([422, { error: "source_role_writable", message: "This database user can change data. Use a read-only role." }]);
      expect(JSON.stringify(r.body)).not.toMatch(/writer-src-test-only|pa_writer|postgres:/);
    }
    // nothing was stored, no session of ours is left, and the read-only role still connects
    expect((await api("GET", "/api/v1/sources")).body.sources).toHaveLength(before);
    expect(await activeSourceQueries()).toBe(0);
    expect((await api("POST", "/api/v1/sources", { ...crmBody, key: "ro1", name: "RO" })).status).toBe(201);
    const id = (await api("GET", "/api/v1/sources")).body.sources.find((s: { key: string }) => s.key === "ro1").id;
    expect((await api("DELETE", `/api/v1/sources/${id}`)).status).toBe(204);
  });

  it("connects a role that can only create tables, with a warning that is stored and returned by the list (audit L4)", async () => {
    const r = await api("POST", "/api/v1/sources", { ...crmBody, key: "cr1", name: "Creator", url: CREATOR_SRC_URL });
    expect([r.status, r.body.warnings]).toEqual([201, [{ code: "role_can_create", schema: "crm" }]]);
    expect(JSON.stringify(r.body)).not.toMatch(/pa_creator|test-only/);
    const listed = (await api("GET", "/api/v1/sources")).body.sources.find((s: { key: string }) => s.key === "cr1");
    expect(listed.warnings).toEqual([{ code: "role_can_create", schema: "crm" }]);
    expect((await api("GET", `/api/v1/sources/${r.body.id}`)).body.warnings).toEqual([{ code: "role_can_create", schema: "crm" }]);
    // a read-only role has no warnings field at all
    const ro = await api("POST", "/api/v1/sources", { ...crmBody, key: "ro2", name: "RO2" });
    expect([ro.status, "warnings" in ro.body]).toEqual([201, false]);
    for (const id of [r.body.id, ro.body.id]) expect((await api("DELETE", `/api/v1/sources/${id}`)).status).toBe(204);
  });

  it("returns the schema, with samples only on request and never for redacted columns", async () => {
    const s = await api("GET", `/api/v1/sources/${srcId}/schema`);
    expect(s.body.namespace).toBe("crm");
    const leads = s.body.tables.find((t: { name: string }) => t.name === "leads");
    expect(leads.columns.map((c: { name: string; type: string }) => [c.name, c.type])).toEqual([
      ["id", "number"], ["name", "text"], ["stage", "text"], ["amount", "number"], ["created_at", "timestamp"], ["closed", "boolean"],
    ]);
    expect(leads.columns.some((c: { samples?: unknown }) => c.samples)).toBe(false);
    // samples are returned only while "Send sample values" is on (security audit M3)
    await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["name"] });
    const off = (await api("GET", `/api/v1/sources/${srcId}/schema?samples=2`)).body.tables.find((t: { name: string }) => t.name === "leads");
    expect(off.columns.some((c: { samples?: unknown }) => c.samples)).toBe(false);
    await api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: ["name"] });
    const withSamples = (await api("GET", `/api/v1/sources/${srcId}/schema?samples=2`)).body.tables.find((t: { name: string }) => t.name === "leads");
    const byName = Object.fromEntries(withSamples.columns.map((c: { name: string }) => [c.name, c]));
    expect(byName.stage.samples.length).toBeLessThanOrEqual(2);
    expect(byName.name.samples).toBeUndefined();
    expect(byName.name.redacted).toBe(true);
    expect((await api("GET", `/api/v1/sources/${srcId}/schema?samples=6`)).body.error).toBe("invalid_request");
    await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
  });

  it("reads and changes settings", async () => {
    const g = await api("GET", "/api/v1/settings");
    expect(g.body).toMatchObject({
      includeSamples: false, redactColumns: [], categoryValues: true, qualitySignals: true,
      model: { provider: "ollama", location: "local", categories: { schema: true, request: true, samples: false, categoryValues: true, qualitySignals: true }, allowRemote: false, model: "m" },
    });
    const p = await api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: ["email"] });
    expect(p.body).toMatchObject({ includeSamples: true, redactColumns: ["email"], model: { categories: { samples: true } } });
    for (const b of [{ includeSamples: "yes", redactColumns: [] }, { includeSamples: true, redactColumns: "email" }, { includeSamples: true, redactColumns: [], allowRemote: true }])
      expect((await api("PUT", "/api/v1/settings", b)).body.error).toBe("invalid_request");
    expect((await api("GET", "/api/v1/settings")).body.includeSamples).toBe(true);
    // categoryValues: left alone when the body does not say, changed when it does, a boolean only
    expect((await api("GET", "/api/v1/settings")).body.categoryValues).toBe(true);
    const off = await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [], categoryValues: false });
    expect(off.body).toMatchObject({ categoryValues: false, model: { categories: { categoryValues: false } } });
    expect((await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] })).body.categoryValues).toBe(false);
    expect((await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [], categoryValues: "yes" })).body.error).toBe("invalid_request");
    expect((await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [], categoryValues: true })).body.categoryValues).toBe(true);
    // qualitySignals: the same rules
    expect((await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [], qualitySignals: false })).body).toMatchObject({ qualitySignals: false, model: { categories: { qualitySignals: false } } });
    expect((await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] })).body.qualitySignals).toBe(false);
    expect((await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [], qualitySignals: "yes" })).body.error).toBe("invalid_request");
    expect((await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [], qualitySignals: true })).body.qualitySignals).toBe(true);
    await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
  });
});

describe("csv", () => {
  const upload = (query: string, body: string, type = "text/csv") => api("POST", `/api/v1/sources/csv?${query}`, undefined, { raw: body, headers: { "content-type": type } });

  it("uploads, exposes the schema and drops the dataset on delete", async () => {
    const r = await upload("key=sales&name=Sales", CSV);
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ type: "csv", dataset: { rowCount: 2, columns: [{ name: "id", type: "number" }, { name: "name", type: "text" }, { name: "amount", type: "number" }] } });
    const schema = await api("GET", `/api/v1/sources/${r.body.id}/schema`);
    expect(schema.body.tables).toHaveLength(1);
    expect(schema.body.tables[0].columns.map((c: { name: string }) => c.name)).toEqual(["id", "name", "amount"]);
    const ns = (await withClient((c) => c.query("SELECT 1"))).rowCount;
    expect(ns).toBe(1);
    expect((await api("DELETE", `/api/v1/sources/${r.body.id}`)).status).toBe(204);
    const c = new pg.Client({ connectionString: SANDBOX_WRITER });
    await c.connect();
    expect((await c.query("SELECT 1 FROM pg_namespace WHERE nspname LIKE 'csv\\_%'")).rowCount).toBe(0);
    await c.end();
  });

  it("answers a rejected file with reason and row, and no cell", async () => {
    const wide = `${Array.from({ length: 201 }, (_, i) => `c${i}`).join(",")}\n1\n`;
    const bad = await upload("key=bad&name=B", "a,b\n1,2,3\n");
    const empty = await upload("key=empty&name=E", "");
    const w = await upload("key=wide&name=W", wide);
    expect([w.status, w.body.error, w.body.reason]).toEqual([422, "csv_invalid", "csv_too_many_columns"]);
    expect([bad.status, bad.body.error, bad.body.reason, bad.body.row]).toEqual([422, "csv_invalid", "csv_malformed", 2]);
    expect([empty.status, empty.body.error, empty.body.reason, empty.body.row]).toEqual([422, "csv_invalid", "csv_empty", undefined]);
    expect(Object.keys(bad.body).sort()).toEqual(["error", "message", "reason", "row"]);
    expect(JSON.stringify(bad.body)).not.toMatch(/[123],[123]/);
  });

  it("rejects wrong types, bad keys and oversized files, and leaves nothing", async () => {
    expect((await upload("key=a&name=A", "{}", "application/json")).body.error).toBe("unsupported_media_type");
    expect((await upload("key=A&name=A", CSV)).body.error).toBe("invalid_request");
    const wide = `${Array.from({ length: 201 }, (_, i) => `c${i}`).join(",")}\n${Array.from({ length: 201 }, () => "1").join(",")}\n`;
    const w = await upload("key=wide&name=W", wide);
    expect([w.status, w.body.error]).toEqual([422, "csv_invalid"]);
    const big = await upload("key=big&name=B", `id\n${"1\n".repeat(26_214_401)}`);
    expect([big.status, big.body.error]).toEqual([413, "payload_too_large"]);
    expect((await api("GET", "/api/v1/sources")).body.sources.filter((s: { type: string }) => s.type === "csv")).toEqual([]);
    const c = new pg.Client({ connectionString: SANDBOX_WRITER });
    await c.connect();
    expect((await c.query("SELECT 1 FROM pg_namespace WHERE nspname LIKE 'csv\\_%'")).rowCount).toBe(0);
    await c.end();
  });

  it("refuses a file whose short rows would be padded to a wide header (audit M1), and the service stays up", async () => {
    const header = Array.from({ length: 200 }, (_, i) => `c${i}`).join(",");
    const r = await upload("key=padded&name=P", `${header}\n${"a\n".repeat(1_000_000)}`);
    expect([r.status, r.body.error, r.body.reason]).toEqual([422, "csv_invalid", "csv_too_many_cells"]);
    expect((await api("GET", "/api/v1/session")).status).toBe(200);
  });

  it("loads one file at a time: a second upload while one is being read answers 429 csv_busy, and the slot is freed after", async () => {
    // upload A is held open: its headers and the first bytes are sent, the rest is withheld
    const slow = http.request({ host: "127.0.0.1", port: svc.port, method: "POST", path: "/api/v1/sources/csv?key=slow&name=Slow", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "text/csv", "transfer-encoding": "chunked" } });
    const done = new Promise<number>((resolve, reject) => {
      slow.on("response", (res) => { res.resume(); resolve(res.statusCode ?? 0); });
      slow.on("error", reject);
    });
    slow.write("id,name\n1,a\n");
    await new Promise((r) => setTimeout(r, 500));
    const busy = await upload("key=second&name=Second", CSV);
    expect([busy.status, busy.body.error]).toEqual([429, "csv_busy"]);
    slow.end("2,b\n");
    expect(await done).toBe(201);
    const third = await upload("key=third&name=Third", CSV);
    expect(third.status).toBe(201);
    const keys = (await api("GET", "/api/v1/sources")).body.sources as { id: string; key: string }[];
    expect(keys.map((s) => s.key)).not.toContain("second");
    // later tests count the sources: remove the two this one made
    for (const s of keys.filter((s) => s.key === "slow" || s.key === "third")) expect((await api("DELETE", `/api/v1/sources/${s.id}`)).status).toBe(204);
  });

  it("treats formulas as data", async () => {
    const r = await upload("key=f&name=F", "v\n=1+1\n");
    expect(r.status).toBe(201);
    const dash = {
      version: 2, title: "F",
      widgets: [{
        id: "t", component: "DataTable", props: { title: "t", columns: [{ field: "v", label: "Value", type: "text", priority: 1 }] },
        query: { source: "f", table: r.body.dataset.table, measures: [], dimensions: [{ field: "v", alias: "v" }], filters: [], orderBy: [], limit: 10 },
        layout: { col: 0, row: 0, w: 6, h: 4 }, confidence: 0.9,
      }],
    };
    const d = await api("POST", "/api/v1/dashboards", { sourceId: r.body.id, dashboard: dash });
    expect(d.status).toBe(201);
    const run = await api("POST", `/api/v1/dashboards/${d.body.id}/widgets/t/run`);
    expect(run.body.rows).toEqual([{ v: "=1+1" }]);
    await api("DELETE", `/api/v1/dashboards/${d.body.id}`);
    await api("DELETE", `/api/v1/sources/${r.body.id}`);
  });
});

describe("dashboards", () => {
  let id: string;
  it("creates, validates and reads", async () => {
    const c = await api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: D });
    expect(c.status).toBe(201);
    expect(c.body).toMatchObject({ version: 1, dashboard: D, sourceId: srcId });
    id = c.body.id;
    expect((await api("GET", `/api/v1/dashboards/${id}`)).body).toEqual({ ...c.body, sourceLocked: true });
    const bad = await api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: withBadColumn(D) });
    expect([bad.status, bad.body.error]).toEqual([422, "invalid_dashboard"]);
    expect(bad.body.issues).toContainEqual(expect.objectContaining({ code: "unknown_column", path: "/widgets/1/query/dimensions/0/field" }));
    expect((await api("POST", "/api/v1/dashboards", { sourceId: "00000000-0000-4000-8000-000000000000", dashboard: D })).body.error).toBe("source_not_found");
    expect((await api("POST", "/api/v1/dashboards", { sourceId: srcId })).body.error).toBe("invalid_request");
  });

  it("saves with a base version, conflicts and races", async () => {
    const d2 = { ...clone(D), title: "Other" };
    const s = await api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: d2 });
    expect([s.status, s.body.version, s.body.title]).toEqual([200, 2, "Other"]);
    const listed = (await api("GET", "/api/v1/dashboards")).body.dashboards[0];
    expect(listed.title).toBe("Other");
    expect(listed.widgetCount).toBe(D.widgets.length);
    expect(listed.layout).toHaveLength(D.widgets.length);
    expect(Object.keys(listed.layout[0]).sort()).toEqual(["h", "title", "type", "w", "x", "y"]); // the widget's own title travels with the layout (dashboards-api)
    expect(typeof listed.layout[0].title).toBe("string");
    const c = await api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: d2 });
    expect([c.status, c.body.error, c.body.currentVersion]).toEqual([409, "version_conflict", 2]);
    const race = await Promise.all([1, 2].map(() => api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 2, dashboard: { ...d2, title: "Race" } })));
    expect(race.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await api("GET", `/api/v1/dashboards/${id}`)).body.version).toBe(3);
  });

  it("the versions list names another actor, none for a version before migration 0008, and keeps restoredFrom when the restored version is deleted", async () => {
    const did = (await api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: D })).body.id;
    await api("PUT", `/api/v1/dashboards/${did}`, { baseVersion: 1, dashboard: { ...D, title: "Two" } });
    await withClient(async (c) => {
      await c.query("UPDATE dashboard_versions SET actor_id = 'someone-else', actor_kind = 'user', actor_label = 'Bo' WHERE dashboard_id = $1 AND version = 2", [did]);
      await c.query("UPDATE dashboard_versions SET actor_id = NULL, actor_kind = NULL, actor_label = NULL WHERE dashboard_id = $1 AND version = 1", [did]);
    });
    expect((await api("POST", `/api/v1/dashboards/${did}/revert`, { toVersion: 1 })).status).toBe(200);
    await withClient((c) => c.query("DELETE FROM dashboard_versions WHERE dashboard_id = $1 AND version = 1", [did]));
    const list = (await api("GET", `/api/v1/dashboards/${did}/versions`)).body.versions;
    expect(list.map((x: { version: number; actor: unknown }) => [x.version, x.actor])).toEqual([[3, { you: true, label: expect.any(String) }], [2, { you: false, label: "Bo" }]]);
    expect(list[0].restoredFrom).toMatchObject({ version: 1 });
    expect(JSON.stringify(list)).not.toMatch(/someone-else|"kind"|"actor_/);
    await api("DELETE", `/api/v1/dashboards/${did}`);
  });

  it("lists versions and reverts as a new version", async () => {
    const v = await api("GET", `/api/v1/dashboards/${id}/versions`);
    expect(v.body.versions.map((x: { version: number; reason: string }) => [x.version, x.reason])).toEqual([[3, "save"], [2, "save"], [1, "create"]]);
    const r = await api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion: 1 });
    expect([r.status, r.body.version]).toEqual([200, 4]);
    expect(r.body.dashboard).toEqual({ ...D, title: "Race" }); // a restore keeps the current name (#943);
    const listed = (await api("GET", `/api/v1/dashboards/${id}/versions`)).body.versions;
    expect(listed[0].reason).toBe("revert");
    // the revert names the version it restored and that version's time; the other versions name none
    const v1 = await withClient(async (c) => (await c.query("SELECT created_at FROM dashboard_versions WHERE dashboard_id = $1 AND version = 1", [id])).rows[0].created_at as Date);
    expect(listed[0].restoredFrom).toEqual({ version: 1, createdAt: v1.toISOString() });
    expect(listed.slice(1).map((x: { restoredFrom: unknown }) => x.restoredFrom)).toEqual([null, null, null]);
    // the actor is { you, label } and nothing else: no id, kind or email
    expect(Object.keys(listed[0].actor).sort()).toEqual(["label", "you"]);
    expect(listed[0].actor.you).toBe(true);
    expect((await api("GET", `/api/v1/dashboards/${id}/versions/1`)).body.dashboard).toEqual(D);
    expect((await api("GET", `/api/v1/dashboards/${id}/versions/99`)).body.error).toBe("version_not_found");
    expect((await api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion: 99 })).body.error).toBe("version_not_found");
  });

  it("restore once: the same revert adds nothing, another replaces the restore row, a change or a version in between adds one, the title is left out", async () => {
    const did = (await api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: D })).body.id as string;
    for (const t of ["Two", "Three"]) await api("PUT", `/api/v1/dashboards/${did}`, { baseVersion: (await api("GET", `/api/v1/dashboards/${did}`)).body.version, dashboard: { ...D, title: t } });
    type Entry = { version: number; reason: string; restoredFrom: { version: number } | null; restoredUnchanged?: boolean };
    const list = async () => (await api("GET", `/api/v1/dashboards/${did}/versions`)).body.versions as Entry[];
    const nums = async () => (await list()).map((x) => x.version);
    const revert = (toVersion: number) => api("POST", `/api/v1/dashboards/${did}/revert`, { toVersion });
    expect((await list())[0]?.restoredUnchanged).toBe(false); // a save
    expect((await revert(1)).body.version).toBe(4);
    expect((await list()).map((x) => x.restoredUnchanged)).toEqual([true, undefined, undefined, undefined]);
    // the same revert twice: 200, nothing added
    const again = await revert(1);
    expect([again.status, again.body.version, (await nums()).length]).toEqual([200, 4, 4]);
    // a bad body is still a 400, not a 200
    expect((await api("POST", `/api/v1/dashboards/${did}/revert`, { toVersion: 1, change: { widgetId: "nope", action: "undo" } })).status).toBe(400);
    // another version replaces the restore row
    const other = await revert(2);
    expect([other.status, other.body.version]).toEqual([200, 5]);
    expect(await nums()).toEqual([5, 3, 2, 1]);
    expect((await list())[0]).toMatchObject({ reason: "revert", restoredFrom: { version: 2 }, restoredUnchanged: true });
    // two at once add one
    const race = await Promise.all([revert(3), revert(3)]);
    expect(race.map((r) => r.status)).toEqual([200, 200]);
    expect(await nums()).toEqual([6, 3, 2, 1]);
    // a change in place (saved into the current version) counts: restoredUnchanged is false and the next revert adds a version
    await withClient(async (c) => {
      const doc = (await c.query("SELECT document FROM dashboard_versions WHERE dashboard_id = $1 AND version = 6", [did])).rows[0].document;
      doc.widgets[0].confidence = 0.5;
      await c.query("UPDATE dashboard_versions SET document = $2 WHERE dashboard_id = $1 AND version = 6", [did, JSON.stringify(doc)]);
    });
    expect((await list())[0]?.restoredUnchanged).toBe(false);
    expect((await revert(3)).body.version).toBe(7);
    expect(await nums()).toEqual([7, 6, 3, 2, 1]);
    // a new version in between: the restore row stays
    await api("PUT", `/api/v1/dashboards/${did}`, { baseVersion: 7, dashboard: { ...D, title: "Four" } });
    expect((await revert(2)).body.version).toBe(9);
    expect(await nums()).toEqual([9, 8, 7, 6, 3, 2, 1]);
    // the title is left out: a rename after a restore is still unchanged
    await api("PUT", `/api/v1/dashboards/${did}`, { baseVersion: 9, dashboard: { ...(await api("GET", `/api/v1/dashboards/${did}/versions/2`)).body.dashboard, title: "Renamed" } });
    await withClient((c) => c.query("UPDATE dashboard_versions SET reason = 'revert', restored_from = 2, restored_from_at = now() WHERE dashboard_id = $1 AND version = 10", [did]));
    expect((await list())[0]?.restoredUnchanged).toBe(true);
    await api("DELETE", `/api/v1/dashboards/${did}`);
  });

  it("restore once: the 500-version limit counts rows, so a chain of restores deletes no older version; reverting the current restore adds nothing", async () => {
    const did = (await api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: D })).body.id as string;
    await withClient(async (c) => {
      await c.query("INSERT INTO dashboard_versions (dashboard_id, version, reason, document) SELECT dashboard_id, g, 'save', document FROM dashboard_versions, generate_series(2, 500) g WHERE dashboard_id = $1 AND version = 1", [did]);
      await c.query("UPDATE dashboards SET current_version = 500 WHERE id = $1", [did]);
    });
    const rows = () => withClient(async (c) => (await c.query("SELECT min(version)::int AS lo, count(*)::int AS n FROM dashboard_versions WHERE dashboard_id = $1", [did])).rows[0] as { lo: number; n: number });
    expect((await api("POST", `/api/v1/dashboards/${did}/revert`, { toVersion: 2 })).body.version).toBe(501);
    expect(await rows()).toEqual({ lo: 2, n: 500 }); // the 501st version pushes out version 1
    const r = await api("POST", `/api/v1/dashboards/${did}/revert`, { toVersion: 3 });
    expect([r.status, r.body.version]).toEqual([200, 502]);
    expect(await rows()).toEqual({ lo: 2, n: 500 }); // 501 replaced: version 2 is kept, the numbers have a gap
    const same = await api("POST", `/api/v1/dashboards/${did}/revert`, { toVersion: 502 });
    expect([same.status, same.body.version, (await rows()).n]).toEqual([200, 502, 500]);
    await api("DELETE", `/api/v1/dashboards/${did}`);
  });

  it("records what a person changed, lists a widget's versions, and validates the change", async () => {
    const c = await api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: D });
    const did = c.body.id as string;
    const w0 = D.widgets[0]!.id;
    const w1 = D.widgets[1]!.id;
    const titled = (title: string) => ({ ...clone(D), widgets: D.widgets.map((w, i) => (i === 0 ? { ...clone(w), props: { ...(w as unknown as { props: object }).props, title } } : clone(w))) });
    const edit = await api("PUT", `/api/v1/dashboards/${did}`, { baseVersion: 1, dashboard: titled("Leads, set"), change: { widgetId: w0, action: "edit", field: "title", value: "Leads, set" } });
    expect([edit.status, edit.body.version]).toEqual([200, 2]);
    const pin = await api("PUT", `/api/v1/dashboards/${did}`, { baseVersion: 2, dashboard: titled("Leads, set"), change: { widgetId: w1, action: "pin", field: "sort" } });
    expect(pin.status).toBe(200);
    const plain = await api("PUT", `/api/v1/dashboards/${did}`, { baseVersion: 3, dashboard: titled("Leads, set") });
    expect(plain.status).toBe(200);
    const all = (await api("GET", `/api/v1/dashboards/${did}/versions`)).body.versions;
    expect(all.map((v: { version: number; widgetId: string | null }) => [v.version, v.widgetId])).toEqual([[4, null], [3, w1], [2, w0], [1, null]]);
    expect(all[2].change).toEqual({ widgetId: w0, action: "edit", field: "title", value: "Leads, set" });
    expect(all[0].change).toBeNull();
    // a widget's Undo is a save: no restoredFrom
    expect(all.every((v: { restoredFrom: unknown }) => v.restoredFrom === null)).toBe(true);
    const mine = (await api("GET", `/api/v1/dashboards/${did}/versions?widgetId=${w0}`)).body.versions;
    expect(mine.map((v: { version: number }) => v.version)).toEqual([2]);
    expect((await api("GET", `/api/v1/dashboards/${did}/versions?widgetId=${w1}`)).body.versions.map((v: { version: number }) => v.version)).toEqual([3]);
    expect((await api("GET", `/api/v1/dashboards/${did}/versions?widgetId=Not%20An%20Id`)).body.error).toBe("invalid_request");
    // a revert records its change too
    const rev = await api("POST", `/api/v1/dashboards/${did}/revert`, { toVersion: 1, change: { widgetId: w0, action: "undo", field: "title" } });
    expect([rev.status, rev.body.version]).toEqual([200, 5]);
    const after = (await api("GET", `/api/v1/dashboards/${did}/versions?widgetId=${w0}`)).body.versions;
    expect(after.map((v: { version: number; reason: string }) => [v.version, v.reason])).toEqual([[5, "revert"], [2, "save"]]);
    // a bad change is a 400 and adds no version
    const bad: [unknown, string][] = [
      [{ widgetId: w0, action: "delete" }, "/change/action"],
      [{ widgetId: "no-such-widget", action: "pin", field: "title" }, "/change/widgetId"],
      [{ widgetId: w0, action: "pin", field: "layout" }, "/change/field"],
      [{ widgetId: w0, action: "edit", field: "title", value: "x".repeat(81) }, "/change/value"],
      [{ widgetId: w0, action: "edit", extra: 1 }, "/change/extra"],
      ["title", "/change"],
    ];
    for (const [change, path] of bad) {
      const r = await api("PUT", `/api/v1/dashboards/${did}`, { baseVersion: 5, dashboard: D, change });
      expect([r.status, r.body.error, r.body.issues?.[0]?.path], JSON.stringify(change)).toEqual([400, "invalid_request", path]);
    }
    expect((await api("GET", `/api/v1/dashboards/${did}`)).body.version).toBe(5);
    await api("DELETE", `/api/v1/dashboards/${did}`);
  });

  it("reads a stored version 1 by migrating it, leaves the row as written and saves version 2", async () => {
    const oldId = "00000000-0000-4000-8000-0000000000a1";
    const raw = JSON.stringify(D_V1);
    await withClient(async (c) => {
      await c.query("INSERT INTO dashboards (id, source_id, title, current_version) VALUES ($1, $2, $3, 1)", [oldId, srcId, D_V1.title]);
      await c.query("INSERT INTO dashboard_versions (dashboard_id, version, reason, document) VALUES ($1, 1, 'create', $2)", [oldId, raw]);
    });
    const stored = async () =>
      withClient(async (c) => (await c.query("SELECT version, document FROM dashboard_versions WHERE dashboard_id = $1 ORDER BY version", [oldId])).rows);

    const read = await api("GET", `/api/v1/dashboards/${oldId}`);
    expect(read.status).toBe(200);
    expect(read.body.dashboard).toEqual(D);
    expect(read.body.dashboard.version).toBe(2);
    expect((await api("GET", `/api/v1/dashboards/${oldId}/versions/1`)).body.dashboard).toEqual(D);
    // the table of the old document has become column objects, and the widgets still run
    expect(read.body.dashboard.widgets[3].props.columns[0]).toMatchObject({ field: "name", label: "Name", priority: 1 });
    expect((await api("POST", `/api/v1/dashboards/${oldId}/widgets/leads-total/run`)).status).toBe(200);
    expect(await stored()).toEqual([{ version: 1, document: D_V1 }]);

    // a save writes version 2 and leaves version 1 as it was
    const saved = await api("PUT", `/api/v1/dashboards/${oldId}`, { baseVersion: 1, dashboard: { ...read.body.dashboard, title: "Saved" } });
    expect([saved.status, saved.body.version, saved.body.dashboard.version]).toEqual([200, 2, 2]);
    const rows = await stored();
    expect(rows.map((r: { version: number; document: { version: number } }) => [r.version, r.document.version])).toEqual([[1, 1], [2, 2]]);
    expect(rows[0]!.document).toEqual(D_V1);

    // a revert to the old version writes a new version 2
    const reverted = await api("POST", `/api/v1/dashboards/${oldId}/revert`, { toVersion: 1 });
    expect([reverted.status, reverted.body.version]).toEqual([200, 3]);
    expect(reverted.body.dashboard).toEqual({ ...D, title: "Saved" }); // a restore keeps the current name (#943);
    expect((await stored()).map((r: { version: number; document: { version: number } }) => [r.version, r.document.version])).toEqual([[1, 1], [2, 2], [3, 2]]);
    await api("DELETE", `/api/v1/dashboards/${oldId}`);
  });

  it("answers migration_failed for a stored document that does not migrate", async () => {
    const badId = "00000000-0000-4000-8000-0000000000a2";
    const broken = { ...D_V1, widgets: [{ id: "x", component: "BarChart", props: {}, query: { nope: 1 }, layout: { col: 0, row: 0, w: 4, h: 3 }, confidence: 0.5 }] };
    await withClient(async (c) => {
      await c.query("INSERT INTO dashboards (id, source_id, title, current_version) VALUES ($1, $2, 'broken', 1)", [badId, srcId]);
      await c.query("INSERT INTO dashboard_versions (dashboard_id, version, reason, document) VALUES ($1, 1, 'create', $2)", [badId, JSON.stringify(broken)]);
    });
    const r = await api("GET", `/api/v1/dashboards/${badId}`);
    expect([r.status, r.body.error]).toEqual([500, "migration_failed"]);
    await api("DELETE", `/api/v1/dashboards/${badId}`);
  });

  it("runs a widget read-only and returns the executed SQL", async () => {
    const run = await api("POST", `/api/v1/dashboards/${id}/widgets/leads-total/run`);
    expect(run.status).toBe(200);
    expect(run.body.rows).toHaveLength(1);
    expect(Object.values(run.body.rows[0])[0]).toBe(30);
    expect(run.body.truncated).toBe(false);
    expect(run.body.sql).toMatch(/^SELECT/);
    expect(Array.isArray(run.body.params)).toBe(true);
    const c = new pg.Client({ connectionString: SRC_URL });
    await c.connect();
    const again = await c.query(run.body.sql, run.body.params);
    await c.end();
    expect(Object.values(again.rows[0]!)[0]).toBe("30");
    expect((await api("POST", `/api/v1/dashboards/${id}/widgets/nope/run`)).body.error).toBe("widget_not_found");
  });

  it("moves a dashboard to another source only while no version has held a widget (review-fixes-2)", async () => {
    const other = await api("POST", "/api/v1/sources", { ...crmBody, key: "crm9", name: "CRM move" });
    expect(other.status).toBe(201);
    const empty = { version: 2, title: "Empty", widgets: [] };
    const c = await api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: empty });
    const url = `/api/v1/dashboards/${c.body.id}`;
    // a bad id, an unknown source
    expect((await api("PUT", url, { baseVersion: 1, dashboard: empty, sourceId: "x" })).body.error).toBe("invalid_request");
    expect((await api("PUT", url, { baseVersion: 1, dashboard: empty, sourceId: "00000000-0000-4000-8000-000000000000" })).body.error).toBe("source_not_found");
    // the baseVersion is checked first
    expect((await api("PUT", url, { baseVersion: 9, dashboard: empty, sourceId: other.body.id })).body.error).toBe("version_conflict");
    // a document with a widget cannot come with a new source
    expect((await api("PUT", url, { baseVersion: 1, dashboard: D, sourceId: other.body.id })).body.error).toBe("source_locked");
    expect((await api("GET", url)).body.sourceLocked).toBe(false);
    const moved = await api("PUT", url, { baseVersion: 1, dashboard: empty, sourceId: other.body.id });
    expect([moved.status, moved.body.version, moved.body.sourceId]).toEqual([200, 2, other.body.id]);
    expect((await api("GET", `/api/v1/dashboards?sourceId=${other.body.id}`)).body.dashboards.map((x: { id: string }) => x.id)).toEqual([c.body.id]);
    // back again: nothing has held a widget yet
    expect((await api("PUT", url, { baseVersion: 2, dashboard: empty, sourceId: srcId })).body).toMatchObject({ version: 3, sourceId: srcId });
    // the same source with a widget is an ordinary save, and the source is then fixed
    const own = await api("PUT", url, { baseVersion: 3, dashboard: D, sourceId: srcId });
    expect([own.status, own.body.sourceId]).toEqual([200, srcId]);
    expect((await api("PUT", url, { baseVersion: 4, dashboard: empty, sourceId: other.body.id })).body.error).toBe("source_locked");
    // and it stays fixed when the widgets are gone again (a revert could bring them back)
    expect((await api("PUT", url, { baseVersion: 4, dashboard: empty })).status).toBe(200);
    const locked = await api("PUT", url, { baseVersion: 5, dashboard: empty, sourceId: other.body.id });
    expect([locked.status, locked.body.error]).toEqual([409, "source_locked"]);
    // the GET says so, by the same rule, so the UI does not offer what the server refuses
    expect((await api("GET", url)).body).toMatchObject({ sourceId: srcId, version: 5, sourceLocked: true });
    expect((await api("DELETE", url)).status).toBe(204);
    expect((await api("DELETE", `/api/v1/sources/${other.body.id}`)).status).toBe(204);
  });

  it("deletes dashboards and refuses to delete a used source", async () => {
    expect((await api("DELETE", `/api/v1/sources/${srcId}`)).body.error).toBe("source_in_use");
    expect((await api("DELETE", `/api/v1/dashboards/${id}`)).status).toBe(204);
    expect((await api("GET", `/api/v1/dashboards/${id}`)).status).toBe(404);
    expect((await api("GET", `/api/v1/dashboards/${id}/versions`)).body.error).toBe("dashboard_not_found");
  });
});

describe("generate and edit", () => {
  const generate = (body: unknown = { sourceId: srcId, request: REQUEST }) => api("POST", "/api/v1/generate", body);
  const requestsText = () => JSON.stringify(svc.fake.requests.map((r) => r.body));

  it("generates and stores a dashboard", async () => {
    svc.fake.requests.length = 0;
    svc.script([json(D)]);
    const r = await generate();
    expect([r.status, r.body.status, r.body.version]).toEqual([200, "ok", 1]);
    // the one filter of the fixture (a date) is not in the request: marked (asked-filters)
    const laid = { ...D, widgets: modelLayout((D as unknown as { widgets: Widget[] }).widgets).map((w) => (w.query.filters.length > 0 ? { ...w, unasked: [0] } : w)) };
    expect(r.body.dashboard).toEqual(laid);
    expect((await api("GET", `/api/v1/dashboards/${r.body.dashboardId}`)).body.dashboard).toEqual(laid);
    expect(svc.fake.requests.filter((q) => q.path === "/api/chat")).toHaveLength(1);
    await api("DELETE", `/api/v1/dashboards/${r.body.dashboardId}`);
  });

  it("sends no sample values unless settings allow, and never for redacted columns", async () => {
    svc.fake.requests.length = 0;
    svc.script([json(D)]);
    await generate();
    expect(requestsText()).not.toContain("CANARY-SAMPLE");
    await api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: [] });
    svc.fake.requests.length = 0;
    svc.script([json(D)]);
    await generate();
    expect(requestsText()).toContain("CANARY-SAMPLE");
    await api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: ["name"] });
    svc.fake.requests.length = 0;
    svc.script([json(D)]);
    await generate();
    expect(requestsText()).not.toContain("CANARY-SAMPLE");
    await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
  });

  it("tells the model how many distinct values a column has when it has more than 20 (a generation only), and nothing for a hidden column", async () => {
    const columns = () => {
      const body = svc.fake.requests.find((q) => q.path === "/api/chat")!.body as { messages: { role: string; content: string }[] };
      const text = body.messages.find((m) => m.role === "user")!.content;
      const block = text.slice(text.indexOf("<schema>") + 8, text.indexOf("</schema>"));
      return (JSON.parse(block) as { tables: { name: string; columns: { name: string; distinct?: number }[] }[] }).tables.find((t) => t.name === "leads")!.columns;
    };
    svc.fake.requests.length = 0;
    svc.script([json(D)]);
    await generate();
    const c = columns();
    expect(c.find((x) => x.name === "id")!.distinct).toBe(30); // 30 leads, 30 ids: more than the 20 a values list holds, exact (a table never analysed is counted)
    expect(c.find((x) => x.name === "stage")).not.toHaveProperty("distinct"); // 4 values: the values list says it
    await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["id"] });
    svc.fake.requests.length = 0;
    svc.script([json(D)]);
    await generate();
    expect(columns().find((x) => x.name === "id")).toBeUndefined(); // a hidden column is not in the block at all (audit M2)
    await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
  });

  it("sends the values of a category column with samples off, none when the setting is off or the column is hidden, and no sample value of free text", async () => {
    const ask = async (settings: Record<string, unknown>) => {
      await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [], ...settings });
      svc.fake.requests.length = 0;
      svc.script([json(D)]);
      await generate();
      return requestsText();
    };
    try {
      const on = await ask({ categoryValues: true });
      expect(on).toContain("qualified"); // a value of leads.stage (4 distinct values)
      expect(on).not.toContain("CANARY-SAMPLE"); // leads.name: 30 values, and a personal-looking name
      const hidden = await ask({ categoryValues: true, redactColumns: ["stage"] });
      expect(hidden).not.toContain("qualified");
      const off = await ask({ categoryValues: false });
      expect(off).not.toContain("qualified");
    } finally {
      await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [], categoryValues: true });
    }
  });

  it("sends row counts and data checks with the setting on, none with it off or for a hidden column, and never from the schema route", async () => {
    const ask = async (settings: Record<string, unknown>) => {
      await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [], ...settings });
      svc.fake.requests.length = 0;
      svc.script([json(D)]);
      await generate();
      return requestsText();
    };
    try {
      const unescape = (t: string) => t.replaceAll('\\"', '"');
      expect(unescape(await ask({ qualitySignals: false }))).not.toContain('"rows"');
      const hidden = unescape(await ask({ qualitySignals: true, redactColumns: ["id"] }));
      expect(hidden).toContain('"rows":30'); // the table keeps its count
      expect(hidden).not.toContain('"unique":true'); // the primary key id is hidden: no data check for it
      expect(unescape(await ask({ qualitySignals: true }))).toContain('"rows":30'); // the leads table; last, so that the newest generate of the audit test below carries the data checks
      const schema = (await api("GET", `/api/v1/sources/${srcId}/schema`)).body.tables.find((t: { name: string }) => t.name === "leads");
      expect(schema).not.toHaveProperty("rows");
    } finally {
      await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [], qualitySignals: true });
    }
  });

  it("returns partial, clarification and failed results", async () => {
    svc.fake.requests.length = 0;
    svc.script([json(withBadColumn(D)), json(withBadColumn(D))]);
    const p = await generate();
    expect(p.body.status).toBe("partial");
    expect(p.body.widgets[1].status).toBe("error");
    const stored = await api("GET", `/api/v1/dashboards/${p.body.dashboardId}`);
    expect(stored.body.dashboard.widgets.map((w: { id: string }) => w.id)).not.toContain("leads-per-month");
    // GENERATE_ATTEMPTS defaults to 2 and each attempt is a generate call and one repair call: 2 x 2 chat requests.
    expect(svc.fake.requests.filter((q) => q.path === "/api/chat")).toHaveLength(4);

    const before = (await api("GET", "/api/v1/dashboards")).body.dashboards.length;
    svc.script([json({ clarification: { question: "Which period?", options: ["Week", "Month"] } })]);
    const c = await generate();
    expect(c.body).toMatchObject({ status: "clarification", clarification: { question: "Which period?" } });
    expect((await api("GET", "/api/v1/dashboards")).body.dashboards).toHaveLength(before);
    await api("DELETE", `/api/v1/dashboards/${p.body.dashboardId}`);
  });

  it("rejects bad requests before calling the model", async () => {
    svc.fake.requests.length = 0;
    for (const b of [{ sourceId: srcId }, { sourceId: srcId, request: "" }, { sourceId: srcId, request: REQUEST, priorClarifications: 3 }])
      expect((await generate(b)).body.error).toBe("invalid_request");
    expect((await generate({ sourceId: "00000000-0000-4000-8000-000000000000", request: REQUEST })).body.error).toBe("source_not_found");
    expect(svc.fake.requests).toHaveLength(0);
  });

  it("keeps pinned fields through an edit, and a revert brings the pin back", async () => {
    const created = await api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: D });
    const id = created.body.id as string;
    const put = async (baseVersion: number, dashboard: unknown) => api("PUT", `/api/v1/dashboards/${id}`, { baseVersion, dashboard });
    const w0 = clone(D.widgets[0]!) as unknown as Record<string, unknown>;
    const bad = clone(D) as unknown as { widgets: Record<string, unknown>[] };
    bad.widgets[0] = { ...w0, pinned: ["/layout"] };
    expect((await put(1, bad)).body.error).toBe("invalid_dashboard");
    bad.widgets[0] = { ...w0, pinned: ["/props/polarity", "/props/polarity"] };
    expect((await put(1, bad)).status).toBe(422);

    const pinnedDoc = clone(D) as unknown as { widgets: Record<string, unknown>[] };
    pinnedDoc.widgets[0] = { ...w0, pinned: ["/props/title"] };
    const saved = await put(1, pinnedDoc);
    expect([saved.status, saved.body.version]).toEqual([200, 2]);
    expect(saved.body.dashboard.widgets[0].pinned).toEqual(["/props/title"]);

    svc.script([json({ ...w0, props: { title: "Total leads", format: "percent" } })]);
    const e = await api("POST", `/api/v1/dashboards/${id}/widgets/leads-total/edit`, { instruction: "Rename it and show percent" });
    expect([e.status, e.body.status, e.body.version]).toEqual([200, "ok", 3]);
    expect(e.body.restored).toEqual(["/props/title"]);
    expect(e.body.widget.props).toEqual({ title: "Leads", format: "percent" });
    expect(e.body.widget.pinned).toEqual(["/props/title"]);
    expect((await api("GET", `/api/v1/dashboards/${id}`)).body.dashboard.widgets[0].pinned).toEqual(["/props/title"]);

    expect((await put(3, D)).body.version).toBe(4); // an unpin is a plain save
    expect((await api("GET", `/api/v1/dashboards/${id}`)).body.dashboard.widgets[0].pinned).toBeUndefined();
    const r = await api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion: 2 });
    expect(r.body.dashboard.widgets[0].pinned).toEqual(["/props/title"]);
    await api("DELETE", `/api/v1/dashboards/${id}`);
  });

  it("edits one widget, keeps the others out of the prompt, and can be reverted", async () => {
    const dash = clone(D) as typeof D & { widgets: { id: string; props: Record<string, unknown> }[] };
    dash.widgets[2]!.props["title"] = "CANARY-OTHER";
    const created = await api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: dash });
    const id = created.body.id as string;
    const edited = { ...clone(dash.widgets[0]!), props: { title: "Total leads", format: "number" } };
    svc.fake.requests.length = 0;
    svc.script([json(edited)]);
    const e = await api("POST", `/api/v1/dashboards/${id}/widgets/leads-total/edit`, { instruction: "Rename it to Total leads" });
    expect([e.status, e.body.status, e.body.version]).toEqual([200, "ok", 2]);
    expect(e.body.dashboard.widgets[0].props.title).toBe("Total leads");
    expect(unplaced(e.body.dashboard.widgets.slice(1))).toEqual(unplaced(dash.widgets.slice(1)));
    expect(requestsText()).not.toContain("CANARY-OTHER");
    expect((await api("GET", `/api/v1/dashboards/${id}/versions`)).body.versions[0].reason).toBe("edit");
    const r = await api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion: 1 });
    expect([r.body.version, r.body.dashboard]).toEqual([3, dash]);

    svc.script([json({ ...edited, id: "other-id" })]);
    const f = await api("POST", `/api/v1/dashboards/${id}/widgets/leads-total/edit`, { instruction: "again" });
    expect(f.body.status).toBe("failed");
    expect((await api("GET", `/api/v1/dashboards/${id}`)).body.version).toBe(3);

    expect((await api("POST", `/api/v1/dashboards/00000000-0000-4000-8000-000000000000/widgets/x/edit`, { instruction: "a" })).body.error).toBe("dashboard_not_found");
    expect((await api("POST", `/api/v1/dashboards/${id}/widgets/nope/edit`, { instruction: "a" })).body.error).toBe("widget_not_found");
    expect((await api("POST", `/api/v1/dashboards/${id}/widgets/leads-total/edit`, { instruction: "" })).body.error).toBe("invalid_request");
    await api("DELETE", `/api/v1/dashboards/${id}`);
  });
});

describe("audit log", () => {
  it("records generate, edit, run and delete without sensitive content, and pages", async () => {
    const all = await api("GET", "/api/v1/runs?limit=200");
    const kinds = new Set(all.body.runs.map((r: { kind: string }) => r.kind));
    expect([...kinds].sort()).toEqual(["access", "delete", "edit", "generate", "run", "settings"]);
    // the cross-source move of an earlier test (per-resource-access-corrections-5)
    expect(all.body.runs.find((r: { kind: string }) => r.kind === "access").text).toMatch(/^Cleared the chat of dashboard .* \(source changed\)$/);
    const gen = all.body.runs.find((r: { kind: string; status: string }) => r.kind === "generate" && r.status === "ok");
    expect(gen).toMatchObject({ text: REQUEST, sourceId: srcId, model: "m", promptIds: ["generate@217"] });
    const run = all.body.runs.find((r: { kind: string }) => r.kind === "run");
    expect(run.sql).toMatch(/^SELECT/);
    const text = JSON.stringify(all.body);
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain("CANARY-SAMPLE");
    // paging: newest first, every entry once
    const seen: string[] = [];
    let before: string | undefined;
    for (let i = 0; i < 100; i++) {
      const p = await api("GET", `/api/v1/runs?limit=2${before ? `&before=${before}` : ""}`);
      seen.push(...p.body.runs.map((r: { id: string }) => r.id));
      if (!p.body.next) break;
      before = p.body.next;
    }
    expect(seen).toEqual(all.body.runs.map((r: { id: string }) => r.id));
    expect((await api("GET", "/api/v1/runs?kind=run")).body.runs.every((r: { kind: string }) => r.kind === "run")).toBe(true);
    for (const q of ["limit=0", "limit=201", "before=00000000-0000-4000-8000-000000000000", "kind=x"]) expect((await api("GET", `/api/v1/runs?${q}`)).status, q).toBe(400);
    expect((await api("DELETE", "/api/v1/runs")).status).toBeGreaterThanOrEqual(404);
  });

  it("writes no entry for rejected calls", async () => {
    const n = (await api("GET", "/api/v1/runs?limit=200")).body.runs.length;
    await api("POST", "/api/v1/generate", { sourceId: srcId });
    await api("POST", "/api/v1/dashboards/00000000-0000-4000-8000-000000000000/widgets/x/run");
    expect((await api("GET", "/api/v1/runs?limit=200")).body.runs).toHaveLength(n);
  });
});

describe("model and source failures", () => {
  it("answers a model outage inside a 200 and stores nothing", async () => {
    const s = await startService({ OLLAMA_HOST: "http://127.0.0.1:1" }, { reset: false });
    try {
      const before = (await s.api("GET", "/api/v1/dashboards")).body.dashboards.length;
      const r = await s.api("POST", "/api/v1/generate", { sourceId: srcId, request: REQUEST });
      expect([r.status, r.body.status, r.body.error.code]).toEqual([200, "failed", "provider_unreachable"]);
      expect((await s.api("GET", "/api/v1/dashboards")).body.dashboards).toHaveLength(before);
      const runs = (await s.api("GET", "/api/v1/runs?limit=1")).body.runs[0];
      expect([runs.kind, runs.status]).toEqual(["generate", "failed"]);
    } finally {
      await s.stop();
    }
  });

  it("refuses a remote model without the switch and reports it in settings", async () => {
    const s = await startService({ OLLAMA_HOST: "https://models.example.com" }, { reset: false });
    try {
      expect((await s.api("GET", "/api/v1/settings")).body.model).toMatchObject({ location: "remote", allowRemote: false });
      const r = await s.api("POST", "/api/v1/generate", { sourceId: srcId, request: REQUEST });
      expect([r.body.status, r.body.error.code]).toEqual(["failed", "remote_not_allowed"]);
    } finally {
      await s.stop();
    }
  });

  it("cancels the model call when the client goes away", async () => {
    const s = await startService({}, { reset: false });
    try {
      s.script([{ hang: true }]);
      const ac = new AbortController();
      const p = fetch(`http://127.0.0.1:${s.port}/api/v1/generate`, {
        method: "POST", signal: ac.signal,
        headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
        body: JSON.stringify({ sourceId: srcId, request: REQUEST }),
      }).catch(() => undefined);
      await waitFor(async () => s.fake.connections > 0);
      const connections = s.fake.connections;
      ac.abort();
      await p;
      await new Promise((r) => setTimeout(r, 1500));
      expect(connections).toBeGreaterThan(0);
      expect((await s.api("GET", "/api/v1/runs?limit=1")).body.runs[0]).toMatchObject({ kind: "generate", status: "failed" });
    } finally {
      await s.stop();
    }
  });

  it("caps rows, times out and cancels slow runs", async () => {
    const slowDash = (id: string) => ({
      version: 2, title: id,
      widgets: [{
        id: "slow", component: "KpiCard", props: { title: "s", format: "number" },
        query: { source: "crm", table: "slow", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 },
        layout: { col: 0, row: 0, w: 3, h: 2 }, confidence: 0.9,
      }],
    });
    const s = await startService({ QUERY_TIMEOUT: "1", QUERY_MAX_ROWS: "3" }, { reset: false });
    try {
      const src = (await s.api("GET", "/api/v1/sources")).body.sources[0].id as string;
      const table = await s.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D });
      const rows = await s.api("POST", `/api/v1/dashboards/${table.body.id}/widgets/recent-leads/run`);
      expect([rows.body.rows.length, rows.body.rowCount, rows.body.truncated]).toEqual([3, 3, true]);
      const slow = await s.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: slowDash("slow") });
      expect(slow.status).toBe(201);
      const t0 = Date.now();
      const to = await s.api("POST", `/api/v1/dashboards/${slow.body.id}/widgets/slow/run`);
      expect([to.status, to.body.error]).toEqual([504, "query_timeout"]);
      expect(Date.now() - t0).toBeLessThan(4000);
      await new Promise((r) => setTimeout(r, 1000));
      expect(await activeSourceQueries()).toBe(0);
      expect((await s.api("GET", "/api/v1/runs?kind=run&limit=1")).body.runs[0].status).toBe("timeout");
    } finally {
      await s.stop();
    }
    const s2 = await startService({ QUERY_TIMEOUT: "30" }, { reset: false });
    try {
      const src = (await s2.api("GET", "/api/v1/sources")).body.sources[0].id as string;
      const slow = (await s2.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: slowDash("slow2") })).body.id as string;
      const ac = new AbortController();
      const p = fetch(`http://127.0.0.1:${s2.port}/api/v1/dashboards/${slow}/widgets/slow/run`, {
        method: "POST", signal: ac.signal, headers: { authorization: `Bearer ${TOKEN}` },
      }).catch(() => undefined);
      await new Promise((r) => setTimeout(r, 800));
      expect(await activeSourceQueries()).toBe(1);
      ac.abort();
      await p;
      await new Promise((r) => setTimeout(r, 1500));
      expect(await activeSourceQueries()).toBe(0);
    } finally {
      await s2.stop();
    }
  });

  it("answers source_unreachable when the source cannot be used and a wrong key breaks only the secret", async () => {
    const other = "9f2c41e7a6b05d38c1e4f7a29b60d3857ce1a4f0b92d6783e5c0a1d4f8b3726e";
    const s = await startService({ SECRET_KEY: other }, { reset: false });
    try {
      const sch = await s.api("GET", `/api/v1/sources/${srcId}/schema`);
      expect([sch.status, sch.body]).toEqual([500, { error: "internal_error" }]);
      expect((await s.api("GET", "/api/v1/sources")).body.sources).toHaveLength(1);
    } finally {
      await s.stop();
    }
  });

  it("works without the sandbox variables, answering csv_disabled", async () => {
    const s = await startService({ SANDBOX_WRITER_URL: undefined, SANDBOX_READER_URL: undefined }, { reset: false });
    try {
      const r = await s.api("POST", "/api/v1/sources/csv?key=x&name=X", undefined, { raw: CSV, headers: { "content-type": "text/csv" } });
      expect([r.status, r.body.error]).toEqual([503, "csv_disabled"]);
      expect((await s.api("GET", "/api/v1/sources")).status).toBe(200);
    } finally {
      await s.stop();
    }
  });
});

describe("store", () => {
  it("applies every migration on a fresh store", async () => {
    // the first service of this file migrated with AUTO_MIGRATE; check the result and the baseline row
    const v = (await withClient((c) => c.query("SELECT version FROM schema_migrations ORDER BY version"))).rows.map((r) => r.version);
    expect(v).toEqual(migrationVersions());
    expect((await withClient((c) => c.query("SELECT * FROM store_info"))).rows).toEqual([{ key: "schema_family", value: "paneloom" }]);
    expect(DATABASE_URL).toBeTruthy();
  });
});
