import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

/* eslint-disable @typescript-eslint/no-explicit-any -- parsed response bodies of the API */
// per-resource-access-corrections-4: a list row carries the caller's own level, the one `access.level` of the dashboard view shows.
let svc: Service;
let src: string;
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const as = async (token: string, method: string, path: string, body?: unknown) => {
  const r = await fetch(`http://127.0.0.1:${svc.port}${path}`, { method, headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  return { status: r.status, body: text ? (JSON.parse(text) as Record<string, any>) : {} };
};
const mint = async (role: string) => {
  const b = (await svc.api("POST", "/api/v1/tokens", { name: role, role })).body;
  return { id: b.id as string, token: b.token as string };
};
const grant = (id: string, token: string, level: string) => sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, $3)", [id, token, level]);
const levels = async (token: string) => Object.fromEntries(((await as(token, "GET", "/api/v1/dashboards")).body.dashboards as any[]).map((r) => [r.title, r.level]));

let ids: Record<string, string>;
let viewer: { id: string; token: string };
let editor: { id: string; token: string };
let owner: { id: string; token: string };
let admin: { id: string; token: string };

beforeAll(async () => {
  await createFixtures();
  svc = await startService({ SCHEDULER_ENABLED: "false" });
  src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  viewer = await mint("viewer");
  editor = await mint("editor");
  owner = await mint("editor");
  admin = await mint("admin");
  ids = {};
  for (const t of ["open", "rview", "redit", "rmanage", "rnone", "rowned"]) ids[t] = (await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { ...D, title: t } })).body.id as string;
  await sql("UPDATE dashboards SET access = 'restricted' WHERE title <> 'open'");
  await sql("UPDATE dashboards SET owner_kind = 'token', owner_id = $1 WHERE title = 'rowned'", [owner.id]);
  for (const [t, l] of [["rview", "view"], ["redit", "edit"], ["rmanage", "manage"]] as const) {
    await grant(ids[t]!, editor.id, l);
    await grant(ids[t]!, viewer.id, l);
  }
});
afterAll(async () => {
  await svc?.stop();
});

describe("A list row carries the caller's own level", () => {
  it("an editor holds what the grant or the open role gives", async () => {
    expect(await levels(editor.token)).toEqual({ open: "edit", rview: "view", redit: "edit", rmanage: "manage" });
  });
  it("a viewer is capped at view, on an open dashboard and on a grant of manage", async () => {
    expect(await levels(viewer.token)).toEqual({ open: "view", rview: "view", redit: "view", rmanage: "view" });
  });
  it("the owner holds manage on their own and edit on the open one", async () => {
    expect(await levels(owner.token)).toEqual({ open: "edit", rowned: "manage" });
  });
  it("an admin and the static token hold manage on every row, hidden or not", async () => {
    const all = Object.fromEntries(Object.keys(ids).map((t) => [t, "manage"]));
    expect(await levels(admin.token)).toEqual(all);
    const rows = (await svc.api("GET", "/api/v1/dashboards")).body.dashboards as any[];
    expect(Object.fromEntries(rows.map((r) => [r.title, r.level]))).toEqual(all);
  });
  it("every row equals access.level of the dashboard view for the same caller; paging counts stay over visible rows", async () => {
    for (const who of [viewer, editor, owner, admin]) {
      const rows = (await as(who.token, "GET", "/api/v1/dashboards")).body.dashboards as any[];
      for (const r of rows) expect((await as(who.token, "GET", `/api/v1/dashboards/${r.id}`)).body.access.level).toBe(r.level);
      const paged: string[] = [];
      for (let o: number | null = 0; o !== null; ) {
        const p: any = (await as(who.token, "GET", `/api/v1/dashboards?limit=1&offset=${o}`)).body;
        paged.push(...p.dashboards.map((r: any) => r.id));
        o = p.next;
      }
      expect(paged.sort()).toEqual(rows.map((r) => r.id).sort());
    }
  });
  it("a sourceId filter keeps the level", async () => {
    const rows = (await as(editor.token, "GET", `/api/v1/dashboards?sourceId=${src}`)).body.dashboards as any[];
    expect(Object.fromEntries(rows.map((r) => [r.title, r.level]))).toEqual({ open: "edit", rview: "view", redit: "edit", rmanage: "manage" });
  });
});
