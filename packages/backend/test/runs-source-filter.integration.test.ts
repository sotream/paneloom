import { afterEach, describe, expect, it } from "vitest";
import { crmBody, createFixtures, D, startService, type Service } from "./api-harness.js";

// audit-log "Reading the log by source"
let svc: Service | undefined;
afterEach(async () => {
  await svc?.stop();
  svc = undefined;
});

type Entry = { kind: string; sourceId: string | null; dashboardId: string | null };

describe("GET /api/v1/runs sourceId", () => {
  it("answers only that source's entries, its dashboards' queries included, and refuses a bad value", async () => {
    await createFixtures();
    svc = await startService();
    const api = svc.api.bind(svc);
    const first = (await api("POST", "/api/v1/sources", crmBody)).body.id as string;
    const second = (await api("POST", "/api/v1/sources", { ...crmBody, name: "CRM two", key: "crm2" })).body.id as string;
    const dash = (await api("POST", "/api/v1/dashboards", { sourceId: first, dashboard: D })).body.id as string;
    expect((await api("POST", `/api/v1/dashboards/${dash}/widgets/${D.widgets[0]!.id}/run`, {})).status).toBe(200);
    expect((await api("POST", "/api/v1/tokens", { name: "no source", role: "viewer" })).status).toBe(201);
    const runs = async (q: string) => (await api("GET", `/api/v1/runs?${q}`)).body.runs as Entry[];

    const mine = await runs(`sourceId=${first}`);
    expect(mine.map((e) => e.sourceId)).toEqual(mine.map(() => first));
    expect(mine.map((e) => e.kind).sort()).toEqual(["run", "settings"]);
    expect((await runs(`sourceId=${second}`)).map((e) => e.kind)).toEqual(["settings"]);
    expect((await runs(`sourceId=${first}&kind=run&dashboardId=${dash}`)).map((e) => e.kind)).toEqual(["run"]);
    expect(await runs("sourceId=00000000-0000-4000-8000-000000000000")).toEqual([]);

    const bad = await api("GET", "/api/v1/runs?sourceId=abc");
    expect(bad.status).toBe(400);
    expect(bad.body).toMatchObject({ error: "invalid_request", issues: [{ path: "/sourceId" }] });
  });
});
