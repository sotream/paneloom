import { afterEach, describe, expect, it } from "vitest";
import { withClient } from "./helpers.js";
import { crmBody, createFixtures, D, json, startService, type Service } from "./api-harness.js";

let svcs: Service[] = [];
afterEach(async () => {
  await Promise.all(svcs.map((s) => s.stop()));
  svcs = [];
});

/** A service with one source and the CRM dashboard, and one API token of each role. */
async function setup(env: Record<string, string | undefined> = {}) {
  await createFixtures();
  const svc = await startService(env);
  svcs.push(svc);
  svc.script([json(D)]);
  const src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  const dash = (await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D })).body.id as string;
  const mint = async (role: string) => (await svc.api("POST", "/api/v1/tokens", { name: `${role}-token`, role })).body.token as string;
  const tokens = { viewer: await mint("viewer"), editor: await mint("editor") };
  return { svc, src, dash, tokens };
}

const setSamples = (svc: Service, includeSamples: boolean, redactColumns: string[] = []) =>
  svc.api("PUT", "/api/v1/settings", { includeSamples, redactColumns });

describe("M3: sample values", () => {
  it("are for an editor or an admin, only when 'send samples' is on, and never for a hidden column", async () => {
    const { svc, src, tokens } = await setup();
    const schema = (token: string | undefined, query = "") => svc.api("GET", `/api/v1/sources/${src}/schema${query}`, undefined, token ? { token } : {});

    // setting off: nobody gets samples, whatever the role
    await setSamples(svc, false);
    for (const t of [tokens.editor, undefined]) {
      const r = await schema(t, "?samples=3");
      expect(r.status).toBe(200);
      expect(JSON.stringify(r.body)).not.toContain("CANARY-SAMPLE");
    }

    await setSamples(svc, true, ["name"]);
    // a viewer asking for samples is refused; the schema without samples stays open to a viewer
    const denied = await schema(tokens.viewer, "?samples=3");
    expect([denied.status, denied.body]).toEqual([403, { error: "forbidden" }]);
    expect((await schema(tokens.viewer, "?samples=1")).status).toBe(403);
    const plain = await schema(tokens.viewer);
    expect(plain.status).toBe(200);
    expect((await schema(tokens.viewer, "?samples=0")).status).toBe(200);

    // an editor and an admin get the samples of the columns that are not hidden
    const leads = (r: { body: { tables: { name: string; columns: { name: string; redacted?: boolean; samples?: unknown[] }[] }[] } }) => r.body.tables.find((t) => t.name === "leads")!.columns;
    for (const t of [tokens.editor, undefined]) {
      const cols = leads(await schema(t, "?samples=3"));
      expect(cols.find((c) => c.name === "stage")!.samples).toHaveLength(3);
      const hidden = cols.find((c) => c.name === "name")!;
      expect(hidden.redacted).toBe(true);
      expect(hidden.samples ?? []).toEqual([]);
    }
  });
});

describe("L13: deleting a dashboard is audited", () => {
  it("writes a delete row with the actor and the title, as deleting a source does", async () => {
    const { svc, dash, tokens } = await setup();
    const del = await svc.api("DELETE", `/api/v1/dashboards/${dash}`, undefined, { token: tokens.editor });
    expect(del.status).toBe(204);
    const rows = (await svc.api("GET", "/api/v1/runs?kind=delete")).body.runs as { kind: string; status: string; dashboardId: string; text: string; actor: { kind: string; label: string } }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "delete", status: "ok", dashboardId: dash, text: `Deleted dashboard ${D.title}`, actor: { kind: "token", label: "editor-token" } });
    // a delete that finds nothing writes nothing
    expect((await svc.api("DELETE", `/api/v1/dashboards/${dash}`)).status).toBe(404);
    expect((await svc.api("GET", "/api/v1/runs?kind=delete")).body.runs).toHaveLength(1);
  });
});

const slowDash = {
  version: 2, title: "slow",
  widgets: [{
    id: "slow", component: "KpiCard", props: { title: "s", format: "number" },
    query: { source: "crm", table: "slow", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 },
    layout: { col: 0, row: 0, w: 3, h: 2 }, confidence: 0.9,
  }],
};
const sessions = () =>
  withClient(async (c) => (await c.query<{ pid: number }>("SELECT pid FROM pg_stat_activity WHERE application_name = 'paneloom-source' AND datname = 'pa_src'")).rows.map((r) => r.pid));

describe("M5: runs are capped on the server, over one pool per source", () => {
  it("answers 429 with retry-after for the runs over the cap of an actor, and never holds more sessions than the pool", async () => {
    const { svc, src } = await setup({ QUERY_TIMEOUT: "30" });
    const dash = (await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: slowDash })).body.id as string;
    const run = () => svc.api("POST", `/api/v1/dashboards/${dash}/widgets/slow/run`, {});
    const all = Array.from({ length: 12 }, run);
    let peak = 0;
    for (let i = 0; i < 8; i++) {
      await new Promise((r) => setTimeout(r, 500));
      peak = Math.max(peak, (await sessions()).length);
    }
    const answers = await Promise.all(all);
    const refused = answers.filter((a) => a.status === 429);
    expect(answers.filter((a) => a.status === 200)).toHaveLength(4);
    expect(refused).toHaveLength(8);
    for (const r of refused) {
      expect(r.body).toEqual({ error: "rate_limited" });
      expect(Number(r.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    }
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThanOrEqual(4);
    // the slots are free again
    expect((await run()).status).toBe(200);
  }, 60_000);

  it("caps a source over all actors, and the pool size bounds the sessions", async () => {
    const { svc, src } = await setup({ QUERY_TIMEOUT: "30", RUN_CONCURRENCY_ACTOR: "0", RUN_CONCURRENCY_SOURCE: "3", SOURCE_POOL_SIZE: "2" });
    const dash = (await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: slowDash })).body.id as string;
    const all = Array.from({ length: 6 }, () => svc.api("POST", `/api/v1/dashboards/${dash}/widgets/slow/run`, {}));
    let peak = 0;
    for (let i = 0; i < 4; i++) {
      await new Promise((r) => setTimeout(r, 500));
      peak = Math.max(peak, (await sessions()).length);
    }
    const answers = await Promise.all(all);
    expect(answers.filter((a) => a.status === 429)).toHaveLength(3);
    expect(answers.filter((a) => a.status === 200)).toHaveLength(3);
    expect(peak).toBeLessThanOrEqual(2);
  }, 60_000);

  it("reuses the session of the pool across runs, and closes the pool when the source is deleted", async () => {
    const { svc, src, dash } = await setup();
    const seen = new Set<number>();
    for (let i = 0; i < 4; i++) {
      expect((await svc.api("POST", `/api/v1/dashboards/${dash}/widgets/${D.widgets[0]!.id}/run`, {})).status).toBe(200);
      for (const pid of await sessions()) seen.add(pid);
    }
    expect([...seen]).toHaveLength(1);
    expect((await svc.api("DELETE", `/api/v1/sources/${src}?dashboards=1`)).status).toBe(204);
    let left = (await sessions()).length;
    for (let i = 0; i < 20 && left > 0; i++) {
      await new Promise((r) => setTimeout(r, 100));
      left = (await sessions()).length;
    }
    expect(left).toBe(0);
  });
});
