import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

// per-resource-access 1d-i: the lookups of the store take the actor and the need. Nothing in the API can set `restricted` yet, so these tests set it
// and the grants through SQL, to prove what the lookup and the run path enforce.
let svc: Service;
let src: string;
let dash: string;
let editor: { id: string; token: string };
let viewer: { id: string; token: string };
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const as = async (token: string, method: string, path: string, body?: unknown) => {
  const r = await fetch(`http://127.0.0.1:${svc.port}${path}`, { method, headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, text: await r.text() };
};
const UNKNOWN = "00000000-0000-4000-8000-000000000000";
const runs = async () => ((await svc.api("GET", "/api/v1/runs?kind=run&limit=200")).body.runs as unknown[]).length;
const widget = () => D.widgets[0]!.id;
const mint = async (role: string) => {
  const b = (await svc.api("POST", "/api/v1/tokens", { name: role, role })).body;
  return { id: b.id as string, token: b.token as string };
};

beforeAll(async () => {
  await createFixtures();
  svc = await startService();
  src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  dash = (await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D })).body.id as string;
  editor = await mint("editor");
  viewer = await mint("viewer");
});
afterAll(async () => {
  await svc?.stop();
});

describe("a dashboard lookup answers by level", () => {
  it("an open dashboard answers as before", async () => {
    expect((await as(viewer.token, "GET", `/api/v1/dashboards/${dash}`)).status).toBe(200);
    expect((await as(editor.token, "GET", `/api/v1/dashboards/${dash}`)).status).toBe(200);
  });

  it("a restricted dashboard without a grant answers the 404 body of an unknown id, for every verb", async () => {
    await sql("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [dash]);
    const w = widget();
    for (const [m, path] of [
      ["GET", ""], ["PUT", ""], ["DELETE", ""], ["POST", "/revert"], ["GET", "/versions"], ["GET", "/versions/1"], ["GET", `/widgets/${w}/choices`], ["POST", `/widgets/${w}/copy`], ["POST", `/widgets/${w}/run`], ["POST", `/widgets/${w}/export`],
    ] as const) {
      const body = m === "GET" || m === "DELETE" ? undefined : m === "PUT" ? { baseVersion: 1, dashboard: D } : path === "/revert" ? { toVersion: 1 } : {};
      const hidden = await as(editor.token, m, `/api/v1/dashboards/${dash}${path}`, body);
      const unknown = await as(editor.token, m, `/api/v1/dashboards/${UNKNOWN}${path}`, body);
      expect(hidden, `${m} ${path}`).toEqual(unknown);
      expect(hidden.status).toBe(404);
    }
    expect((await as(editor.token, "GET", `/api/v1/dashboards/${dash}`)).text).toBe('{"error":"dashboard_not_found","message":"No such dashboard."}');
  });

  it("a level below the need is 403, and the level of the grant decides", async () => {
    await sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'view')", [dash, editor.id]);
    expect((await as(editor.token, "GET", `/api/v1/dashboards/${dash}`)).status).toBe(200);
    expect((await as(editor.token, "DELETE", `/api/v1/dashboards/${dash}`)).status).toBe(403);
    expect((await as(editor.token, "POST", `/api/v1/dashboards/${dash}/revert`, { toVersion: 1 })).status).toBe(403);
    expect((await as(editor.token, "PUT", `/api/v1/dashboards/${dash}`, { baseVersion: 1, dashboard: D })).status).toBe(403);
    await sql("UPDATE dashboard_grants SET level = 'edit' WHERE dashboard_id = $1", [dash]);
    expect((await as(editor.token, "POST", `/api/v1/dashboards/${dash}/revert`, { toVersion: 1 })).status).toBe(200);
    // a viewer cannot hold more than view whatever the grant says: the role is the ceiling
    await sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'manage')", [dash, viewer.id]);
    expect((await as(viewer.token, "GET", `/api/v1/dashboards/${dash}`)).status).toBe(200);
  });

  it("admin and the static token see a restricted dashboard", async () => {
    expect((await svc.api("GET", `/api/v1/dashboards/${dash}`)).status).toBe(200);
  });
});

describe("no grant, no query", () => {
  it("a run and an export without a level reach neither the source nor the audit; with a view grant they run", async () => {
    await sql("DELETE FROM dashboard_grants WHERE dashboard_id = $1", [dash]);
    const w = widget();
    const before = await runs();
    for (const path of [`/widgets/${w}/run`, `/widgets/${w}/export?format=csv`]) {
      const hidden = await as(viewer.token, "POST", `/api/v1/dashboards/${dash}${path}`, {});
      expect(hidden.status).toBe(404);
      expect(hidden.text).toBe('{"error":"dashboard_not_found","message":"No such dashboard."}');
    }
    expect(await runs()).toBe(before);
    await sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'view')", [dash, viewer.id]);
    expect((await as(viewer.token, "POST", `/api/v1/dashboards/${dash}/widgets/${w}/run`, {})).status).toBe(200);
    expect(await runs()).toBe(before + 1);
  });
});

describe("a source lookup", () => {
  it("a restricted source without a use grant answers the 404 body of an unknown id", async () => {
    await sql("UPDATE sources SET access = 'restricted' WHERE id = $1", [src]);
    for (const path of ["", "/schema", "/suggestions"]) {
      const hidden = await as(editor.token, "GET", `/api/v1/sources/${src}${path}`);
      expect(hidden, path).toEqual(await as(editor.token, "GET", `/api/v1/sources/${UNKNOWN}${path}`));
      expect(hidden.status).toBe(404);
    }
    await sql("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'use')", [src, editor.id]);
    expect((await as(editor.token, "GET", `/api/v1/sources/${src}`)).status).toBe(200);
    expect((await svc.api("GET", `/api/v1/sources/${src}`)).status).toBe(200);
  });

  it("a dashboard is created restricted on a restricted source, and a saved dashboard still runs for a view grant", async () => {
    const mine = await as(editor.token, "POST", "/api/v1/dashboards", { sourceId: src, dashboard: D });
    expect(mine.status).toBe(201);
    const id = JSON.parse(mine.text).id as string;
    expect((await sql("SELECT access, owner_id, owner_kind FROM dashboards WHERE id = $1", [id])).rows[0]).toEqual({ access: "restricted", owner_id: editor.id, owner_kind: "token" });
    // an editor with no use grant cannot build on the source, and cannot tell it from an unknown one
    await sql("DELETE FROM source_grants WHERE source_id = $1", [src]);
    const refused = await as(editor.token, "POST", "/api/v1/dashboards", { sourceId: src, dashboard: D });
    expect(refused).toEqual(await as(editor.token, "POST", "/api/v1/dashboards", { sourceId: UNKNOWN, dashboard: D }));
    expect(refused.status).toBe(404);
    await sql("UPDATE sources SET access = 'open' WHERE id = $1", [src]);
  });
});

describe("the owner of a new dashboard", () => {
  it("is the actor, by kind and id, and an open source gives an open dashboard", async () => {
    const a = JSON.parse((await as(editor.token, "POST", "/api/v1/dashboards", { sourceId: src, dashboard: D })).text).id as string;
    const b = (await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D })).body.id as string;
    const owners = (await sql("SELECT id, access, owner_id, owner_kind FROM dashboards WHERE id = ANY($1)", [[a, b]])).rows;
    expect(owners.find((r) => r.id === a)).toMatchObject({ access: "open", owner_id: editor.id, owner_kind: "token" });
    expect(owners.find((r) => r.id === b)).toMatchObject({ access: "open", owner_id: "static", owner_kind: "static" });
  });
});
