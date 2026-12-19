import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

/*
 * Black-box tests of security-before-public, end to end with the service: a creator demoted (people.role changed with SQL) is paused with
 * access_lost, one `job` audit entry, nothing sent, on an open dashboard too; Test answers 409 access_lost in the same case.
 * Tests that fail on main are marked it.fails.
 */
let svc: Service;
let dash: string;
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const row = async (id: string) => (await sql("SELECT enabled, disabled_reason FROM jobs WHERE id = $1", [id])).rows[0];
const until = async (what: () => Promise<boolean>, ms = 20_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await what()) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
};
const pauses = async () => Number((await sql("SELECT count(*) AS n FROM audit WHERE kind = 'job' AND text LIKE 'Paused%'")).rows[0].n);
const person = async (id: string, role: string) => {
  await sql("DELETE FROM people WHERE id = $1", [id]);
  await sql("INSERT INTO people (id, label, role) VALUES ($1, 'Pat', $2)", [id, role]);
};
const report = async (by: string, due = true) =>
  (await sql(
    `INSERT INTO jobs (kind, name, dashboard_id, config, schedule, timezone, recipients, anchor_at, next_run_at, created_by_id, created_by_kind, created_by_label, created_by_groups, created_by_role)
     VALUES ('report', 'r', $1, '{}', '{"frequency":"daily","time":"08:00"}', 'UTC', '{ops@example.test}', now() - interval '2 days', now() ${due ? "- interval '10 seconds'" : "+ interval '1 day'"}, $2, 'user', 'Pat', '{}', 'editor') RETURNING id`,
    [dash, by],
  )).rows[0].id as string;

beforeAll(async () => {
  await createFixtures();
  svc = await startService({ RATE_LIMIT_JOB_ACTIONS: "0" });
  const src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  dash = (await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { ...D, title: "S" } })).body.id as string;
});
afterAll(async () => {
  await svc?.stop();
});

for (const mode of ["open", "restricted"] as const) {
  describe(`${mode} dashboard`, () => {
    beforeAll(async () => {
      await sql("UPDATE dashboards SET access = $2 WHERE id = $1", [dash, mode]);
      await sql("DELETE FROM dashboard_grants");
      await sql("DELETE FROM audit WHERE kind = 'job'");
    });

    it.fails("a demoted creator's job is paused access_lost, one audit entry, nothing sent; resuming pauses again", async () => {
      const pid = `u_dem_${mode}`;
      await person(pid, "editor");
      if (mode === "restricted") await sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'user', $2, 'edit')", [dash, pid]);
      await sql("UPDATE people SET role = 'viewer' WHERE id = $1", [pid]);
      const id = await report(pid);
      const before = await pauses();
      expect(await until(async () => (await row(id)).enabled === false)).toBe(true);
      expect((await row(id)).disabled_reason).toBe("access_lost");
      expect(await pauses()).toBe(before + 1);
      expect((await sql("SELECT (SELECT count(*) FROM job_runs WHERE job_id = $1) AS runs, (SELECT count(*) FROM deliveries) AS deliveries", [id])).rows[0]).toEqual({ runs: "0", deliveries: "0" });
    });

    it.fails("Test answers 409 access_lost for a demoted creator and sends nothing", async () => {
      const pid = `u_tdem_${mode}`;
      await person(pid, "viewer");
      if (mode === "restricted") await sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'user', $2, 'edit')", [dash, pid]);
      const id = await report(pid, false);
      const r = await svc.api("POST", `/api/v1/reports/${id}/test`);
      expect(r.status).toBe(409);
      expect(r.body).toMatchObject({ error: "access_lost" });
      expect((await sql("SELECT count(*) AS n FROM deliveries")).rows[0].n).toBe("0");
    });

    it("Test for a creator who is still an editor is not refused as access_lost", async () => {
      const pid = `u_ok_${mode}`;
      await person(pid, "editor");
      if (mode === "restricted") await sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'user', $2, 'edit')", [dash, pid]);
      const id = await report(pid, false);
      const r = await svc.api("POST", `/api/v1/reports/${id}/test`);
      expect(r.body).not.toMatchObject({ error: "access_lost" });
    });

    it.fails("Test answers 409 access_lost when the creator's people row is gone", async () => {
      const gone = `u_gone_${mode}`;
      if (mode === "restricted") await sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'user', $2, 'edit')", [dash, gone]);
      const id = await report(gone, false);
      const r = await svc.api("POST", `/api/v1/reports/${id}/test`);
      expect(r.status).toBe(409);
      expect(r.body).toMatchObject({ error: "access_lost" });
    });
  });
}
