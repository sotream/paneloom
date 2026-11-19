import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { waitFor, withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

/*
 * Black-box tests of the cascades around per-resource access, written by the tester from sources-api (main and
 * corrections-3) "Source deletion" and internal-store (corrections) "Cascades": deleting a source removes its
 * dashboards, their grants and the source's grants, and the jobs, runs and deliveries of its dashboards; a webhook
 * destination in use by a job is RESTRICT, an unused one is deleted. The deliveries come from a real scheduled fire.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let smtp: FakeSmtp;
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const KPI = (D.widgets as Any[]).find((w) => w.component === "KpiCard").id as string;
const count = async (sql: string, args: unknown[]) => (await q(sql, args))[0].n as number;

beforeAll(async () => {
  await createFixtures();
  smtp = await fakeSmtp({ mode: "none" });
  s = await startService({
    SMTP_HOST: "localhost", SMTP_PORT: String(smtp.port), SMTP_TLS: "none", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test",
    WEBHOOK_ALLOWED_HOSTS: "localhost:9", RATE_LIMIT_JOB_ACTIONS: "0", SCHEDULER_ENABLED: "true",
  });
}, 120_000);
afterAll(async () => {
  await s?.stop();
  smtp?.close();
});

describe("deleting a source", () => {
  it("Source deletion: the source, its dashboards and both kinds of grants are gone, with a delete entry per dashboard", async () => {
    const src = await s.api("POST", "/api/v1/sources", { name: "pt del src", key: "pt_del_src", type: "postgres", url: SRC_URL, schema: "crm" });
    const doc = (title: string) => ({ ...D, title, widgets: (D.widgets as Any[]).map((w) => ({ ...w, query: { ...w.query, source: src.body.key } })) });
    const ids: string[] = [];
    for (const t of ["pt del one", "pt del two"]) ids.push((await s.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: doc(t) })).body.id);
    expect((await s.api("POST", `/api/v1/dashboards/${ids[0]}/grants`, { principal: { kind: "group", id: "pt-del" }, level: "view" })).status).toBe(201);
    expect((await s.api("POST", `/api/v1/sources/${src.body.id}/grants`, { principal: { kind: "group", id: "pt-del" }, level: "use" })).status).toBe(201);
    const del0 = ((await s.api("GET", "/api/v1/runs?kind=delete&limit=200")).body.runs as Any[]).length;
    const r = await s.api("DELETE", `/api/v1/sources/${src.body.id}?dashboards=2`);
    expect(r.status, JSON.stringify(r.body)).toBe(204);
    expect(await count("SELECT count(*)::int AS n FROM sources WHERE id = $1", [src.body.id])).toBe(0);
    expect(await count("SELECT count(*)::int AS n FROM dashboards WHERE id = ANY($1::uuid[])", [ids])).toBe(0);
    expect(await count("SELECT count(*)::int AS n FROM dashboard_grants WHERE dashboard_id = ANY($1::uuid[])", [ids])).toBe(0);
    expect(await count("SELECT count(*)::int AS n FROM source_grants WHERE source_id = $1", [src.body.id])).toBe(0);
    const del = ((await s.api("GET", "/api/v1/runs?kind=delete&limit=200")).body.runs as Any[]).slice(0, -del0 || undefined).map((e) => e.text);
    for (const t of ["pt del one", "pt del two"]) expect(del.join("\n"), t).toContain(t);
  });

  it("Cascades: the jobs, runs and deliveries go with the dashboard; a destination in use is RESTRICT, unused it is deleted", async () => {
    const src = await s.api("POST", "/api/v1/sources", { name: "pt cascade src", key: "pt_cascade_src", type: "postgres", url: SRC_URL, schema: "crm" });
    const doc = { ...D, title: "pt cascade", widgets: (D.widgets as Any[]).map((w) => ({ ...w, query: { ...w.query, source: src.body.key } })) };
    const d = (await s.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: doc })).body.id;
    const hook = await s.api("POST", "/api/v1/webhooks", { name: "pt cascade hook", url: "https://localhost:9/h" });
    expect(hook.status, JSON.stringify(hook.body)).toBe(201);
    const a = await s.api("POST", "/api/v1/alerts", { name: "pt cascade alert", dashboardId: d, widgetId: KPI, condition: { operator: "gte", threshold: 0 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"], webhookIds: [hook.body.id] });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    // a real fire: the condition is met, so the notice is queued for the recipient and the webhook
    await q("UPDATE jobs SET next_run_at = now() - interval '1 second' WHERE id = $1", [a.body.id]);
    await waitFor(async () => (await count("SELECT count(*)::int AS n FROM deliveries WHERE run_id IN (SELECT id FROM job_runs WHERE job_id = $1)", [a.body.id]).catch(() => 0)) > 0, 30_000).catch(() => undefined);
    const runIds = (await q("SELECT id FROM job_runs WHERE job_id = $1", [a.body.id])).map((r: Any) => r.id);
    expect(runIds.length, "the fire wrote a run").toBeGreaterThan(0);
    expect(await count("SELECT count(*)::int AS n FROM deliveries WHERE run_id = ANY($1::uuid[])", [runIds]), "and deliveries").toBeGreaterThan(0);
    const inUse = await s.api("DELETE", `/api/v1/webhooks/${hook.body.id}`);
    expect([inUse.status, inUse.body.error], "in use: RESTRICT").toEqual([409, "webhook_in_use"]);
    expect((await s.api("DELETE", `/api/v1/sources/${src.body.id}?dashboards=1`)).status).toBe(204);
    expect(await count("SELECT count(*)::int AS n FROM jobs WHERE id = $1", [a.body.id])).toBe(0);
    expect(await count("SELECT count(*)::int AS n FROM job_runs WHERE job_id = $1", [a.body.id])).toBe(0);
    expect(await count("SELECT count(*)::int AS n FROM deliveries WHERE run_id = ANY($1::uuid[])", [runIds])).toBe(0);
    expect((await s.api("DELETE", `/api/v1/webhooks/${hook.body.id}`)).status, "unused now: deleted").toBe(204);
  }, 90_000);
});
