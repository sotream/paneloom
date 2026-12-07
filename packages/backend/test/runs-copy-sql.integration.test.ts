import { afterEach, describe, expect, it } from "vitest";
import { crmBody, createFixtures, D, startService, type Service } from "./api-harness.js";

// audit-log "A run entry carries the SQL to copy": computed on read, `sql` unchanged, absent without `sql`.
let svc: Service | undefined;
afterEach(async () => {
  await svc?.stop();
  svc = undefined;
});

type Entry = { kind: string; sql?: string; params?: unknown[]; displaySql?: string; copySql?: string };

describe("GET /api/v1/runs copySql", () => {
  it("fills the parameters in, leaves sql alone, and is absent without sql", async () => {
    await createFixtures();
    svc = await startService();
    const api = svc.api.bind(svc);
    const src = await api("POST", "/api/v1/sources", crmBody);
    const dash = await api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: D });
    const w = D.widgets[0]!.id;
    expect((await api("POST", `/api/v1/dashboards/${dash.body.id}/widgets/${w}/run`, {})).status).toBe(200);
    const runs = (await api("GET", "/api/v1/runs")).body.runs as Entry[];
    const run = runs.find((r) => r.kind === "run")!;
    expect(run.sql).toMatch(/\$1/);
    expect(run.copySql).toBeDefined();
    expect(run.copySql).not.toMatch(/\$\d/);
    for (const r of runs.filter((x) => x.sql === undefined)) expect("copySql" in r).toBe(false);
  });
});
