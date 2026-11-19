import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

/* eslint-disable @typescript-eslint/no-explicit-any -- parsed response bodies of the API */
// per-resource-access 1f, end to end with the scheduler on: the pause, its audit entry, the paused view, the resume that is paused again, and the admin takeover that sticks.
let svc: Service;
let dash: string;
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const row = async (id: string) => (await sql("SELECT enabled, disabled_reason, extract(epoch from next_run_at) AS next, state, streak, last_error_class FROM jobs WHERE id = $1", [id])).rows[0];
const until = async (what: () => Promise<boolean>) => {
  for (let i = 0; i < 60; i++) {
    if (await what()) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("timeout");
};
const pauses = async () => (await sql("SELECT text FROM audit WHERE kind = 'job' AND text LIKE 'Paused%'")).rows.map((r) => r.text as string);
const due = (id: string) => sql("UPDATE jobs SET next_run_at = now() - interval '10 seconds' WHERE id = $1", [id]);

beforeAll(async () => {
  await createFixtures();
  svc = await startService({ RATE_LIMIT_JOB_ACTIONS: "0" });
  const src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  dash = (await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { ...D, title: "P" } })).body.id as string;
  await sql("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [dash]);
});
afterAll(async () => {
  await svc?.stop();
});

describe("a creator who lost access", () => {
  it("is paused with access_lost and one fixed audit entry; nothing ran or was queued; resuming is paused again; an admin PATCH makes it stick", async () => {
    const id = (await sql(
      `INSERT INTO jobs (kind, name, dashboard_id, config, schedule, timezone, recipients, anchor_at, next_run_at, created_by_id, created_by_kind, created_by_label, created_by_groups, created_by_role)
       VALUES ('report', 'r', $1, '{}', '{"frequency":"daily","time":"08:00"}', 'UTC', '{ops@example.test}', now() - interval '2 days', now() - interval '10 seconds', 'u_creator', 'user', 'Pat', '{finance,ops}', 'editor') RETURNING id`, [dash],
    )).rows[0].id as string;
    const before = await row(id);
    await until(async () => (await row(id)).enabled === false);
    const paused = await row(id);
    expect(paused).toMatchObject({ disabled_reason: "access_lost", next: before.next, state: before.state, streak: before.streak, last_error_class: before.last_error_class });
    expect(await pauses()).toEqual(["Paused job report: access_lost"]);
    expect((await sql("SELECT (SELECT count(*) FROM job_runs) AS runs, (SELECT count(*) FROM deliveries) AS deliveries")).rows[0]).toEqual({ runs: "0", deliveries: "0" });
    const view = (await svc.api("GET", `/api/v1/reports/${id}`)).body;
    expect(view).toMatchObject({ enabled: false, disabledReason: "access_lost", createdBy: { kind: "user", label: "Pat" } });
    expect(JSON.stringify(view)).not.toMatch(/finance|u_creator/);

    // resume by a non-admin path (enabled: true, the creator unchanged): the next claim pauses it again, one more entry
    expect((await svc.api("PATCH", `/api/v1/reports/${id}`, { enabled: true })).status).toBe(200);
    await sql("UPDATE jobs SET created_by_id = 'u_creator', created_by_kind = 'user', created_by_groups = '{finance,ops}', created_by_role = 'editor' WHERE id = $1", [id]); // the static PATCH was an admin takeover: put the creator back
    await due(id);
    await until(async () => (await row(id)).enabled === false);
    expect(await pauses()).toEqual(["Paused job report: access_lost", "Paused job report: access_lost"]);
    expect((await sql("SELECT count(*) AS n FROM job_runs")).rows[0].n).toBe("0");

    // an admin PATCH restamps the creator (the static token passes the claim): the next claim runs the job
    expect((await svc.api("PATCH", `/api/v1/reports/${id}`, { enabled: true })).status).toBe(200);
    await due(id);
    await until(async () => Number((await sql("SELECT count(*) AS n FROM job_runs WHERE job_id = $1", [id])).rows[0].n) > 0);
    expect((await row(id)).enabled).toBe(true);
    expect(await pauses()).toHaveLength(2);
  });
});
