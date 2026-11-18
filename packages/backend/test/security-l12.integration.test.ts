import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crmBody, createFixtures, D, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

let svc: Service;
let src: string;
beforeAll(async () => {
  await createFixtures();
  svc = await startService();
  src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
});
afterAll(async () => {
  await svc?.stop();
});

// Audit L12: no list answers without a bound, and a dashboard's versions cannot grow without limit.
describe("bounded lists and versions (audit L12)", () => {
  it("dashboards, versions and tokens are paged with limit and offset, and a bad limit is a 400", async () => {
    for (let i = 0; i < 3; i++) await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { ...D, title: `D${i}` } });
    for (let i = 0; i < 3; i++) await svc.api("POST", "/api/v1/tokens", { name: `t${i}`, role: "viewer" });
    const id = (await svc.api("GET", "/api/v1/dashboards")).body.dashboards[0].id as string;
    for (let v = 1; v <= 2; v++) await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: v, dashboard: { ...D, title: `V${v}` } });
    for (const [path, key] of [["/api/v1/dashboards", "dashboards"], ["/api/v1/tokens", "tokens"], [`/api/v1/dashboards/${id}/versions`, "versions"]] as const) {
      const all = (await svc.api("GET", path)).body;
      expect([all[key].length, all.next], path).toEqual([3, null]);
      const first = (await svc.api("GET", `${path}?limit=2`)).body;
      const second = (await svc.api("GET", `${path}?limit=2&offset=${first.next}`)).body;
      expect([first[key].length, first.next, second[key].length, second.next], path).toEqual([2, 2, 1, null]);
      expect([...first[key], ...second[key]], path).toEqual(all[key]);
      for (const bad of ["0", "201", "x", "-1"]) expect((await svc.api("GET", `${path}?limit=${bad}`)).body.error, `${path} ${bad}`).toBe("invalid_request");
      expect((await svc.api("GET", `${path}?offset=-1`)).status, path).toBe(400);
    }
  });

  it("a dashboard keeps its newest 500 versions: writing the 501st deletes the oldest", async () => {
    const id = (await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D })).body.id as string;
    // 499 more versions at once instead of 499 requests; the dashboard is now at version 500
    await withClient(async (c) => {
      await c.query(
        "INSERT INTO dashboard_versions (dashboard_id, version, reason, document) SELECT dashboard_id, g, 'save', document FROM dashboard_versions, generate_series(2, 500) g WHERE dashboard_id = $1 AND version = 1",
        [id],
      );
      await c.query("UPDATE dashboards SET current_version = 500 WHERE id = $1", [id]);
    });
    expect((await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 500, dashboard: D })).body.version).toBe(501);
    const rows = await withClient((c) => c.query("SELECT count(*)::int AS n, min(version)::int AS lo, max(version)::int AS hi FROM dashboard_versions WHERE dashboard_id = $1", [id]));
    expect(rows.rows[0]).toEqual({ n: 500, lo: 2, hi: 501 });
    expect((await svc.api("GET", `/api/v1/dashboards/${id}/versions/1`)).status).toBe(404);
  });
});
