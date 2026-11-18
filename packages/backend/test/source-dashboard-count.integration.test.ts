import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crmBody, createFixtures, D, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

let svc: Service;
beforeAll(async () => {
  await createFixtures();
  svc = await startService();
});
afterAll(async () => {
  await svc?.stop();
});

describe("dashboardCount of GET /sources", () => {
  it("counts past 200 dashboards (the page size of the dashboards list) and says 0 for a source with none", async () => {
    const used = (await svc.api("POST", "/api/v1/sources", { ...crmBody, key: "used" })).body.id;
    const idle = (await svc.api("POST", "/api/v1/sources", { ...crmBody, key: "idle" })).body.id;
    const first = await svc.api("POST", "/api/v1/dashboards", { sourceId: used, dashboard: D });
    expect(first.status).toBe(201);
    // 200 more by direct store inserts: copies of the first one and its version
    await withClient(async (c) => {
      await c.query(
        `WITH n AS (INSERT INTO dashboards (id, source_id, title, current_version) SELECT gen_random_uuid(), source_id, 'copy ' || g, current_version
                      FROM dashboards, generate_series(1, 200) g WHERE id = $1 RETURNING id, current_version)
         INSERT INTO dashboard_versions (dashboard_id, version, reason, document)
         SELECT n.id, n.current_version, 'create', v.document FROM n, dashboard_versions v WHERE v.dashboard_id = $1 AND v.version = n.current_version`,
        [first.body.id],
      );
    });
    const r = await svc.api("GET", "/api/v1/sources");
    expect(r.status).toBe(200);
    const by = (id: string) => r.body.sources.find((s: { id: string }) => s.id === id);
    expect(by(used).dashboardCount).toBe(201);
    expect(by(idle).dashboardCount).toBe(0);
    // only the list carries it
    expect((await svc.api("GET", `/api/v1/sources/${used}`)).body.dashboardCount).toBeUndefined();
  });
});
