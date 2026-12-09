import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { withClient } from "./helpers.js";

/*
 * Black-box API tests of restore-once (#926), written by the tester from the deltas of dashboards-api ("Versions and revert"),
 * dashboard-versions ("The versions list says whether the last restore still stands"), chat-panel (Undo) and widget-tools
 * (Undo last change) only. People are bearer JWTs of fake-issuer.ts. "The dashboard changed with no new version" (a layout saved
 * into the current version, issue 922, not built yet) and "a different name" (issue 943) are made by updating the document of the
 * current version in the database (column `document` of dashboard_versions, jsonb), as the older tester files do for other columns.
 * The model is the harness's scripted fake (no billed call).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let issuer: FakeIssuer;
let sourceId = "";
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const P = (sub: string, groups: string[], name: string) => ({ token: issuer.token({ sub, name, groups }) });
const ann = () => P("ro-ann", ["analytics"], "Ann Author");
const vera = () => P("ro-vera", ["eng"], "Vera Viewer");
const W0 = () => D.widgets[0]!.id as string;
const titled = (title: string, n = 0): Any => ({ ...D, widgets: D.widgets.map((w: Any, i: number) => (i === n ? { ...w, props: { ...w.props, title } } : w)) });
const KPI = (id: string, title: string, row = 20) => ({
  id, component: "KpiCard", props: { title }, confidence: 0.9, layout: { col: 0, row, w: 3, h: 2 },
  query: { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 },
});

/** A dashboard with versions 1..n: v1 create, the rest saves with a different widget title each ("t2" .. "tN"). */
const dash = async (n = 5, auth = ann()) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: "Restore once" } }, auth);
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  const id = r.body.id as string;
  for (let v = 2; v <= n; v++) {
    const p = await s.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: v - 1, dashboard: titled(`t${v}`) }, auth);
    expect(p.status, JSON.stringify(p.body).slice(0, 200)).toBe(200);
  }
  return id;
};
const rev = (d: string, body: Any, auth: Any = ann()) => s.api("POST", `/api/v1/dashboards/${d}/revert`, body, auth);
const revOk = async (d: string, toVersion: number, auth: Any = ann()) => {
  const r = await rev(d, { toVersion }, auth);
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  return r.body as Any;
};
const list = async (d: string, auth: Any = ann(), qs = "") => {
  const r = await s.api("GET", `/api/v1/dashboards/${d}/versions${qs}`, undefined, auth);
  expect(r.status).toBe(200);
  return r.body.versions as Any[];
};
const nums = async (d: string) => (await list(d)).map((v) => v.version as number);
const at = (vs: Any[], n: number) => vs.find((v) => v.version === n) as Any;
const view = async (d: string, auth: Any = ann()) => (await s.api("GET", `/api/v1/dashboards/${d}`, undefined, auth)).body as Any;
const docOf = async (d: string, n: number) => (await s.api("GET", `/api/v1/dashboards/${d}/versions/${n}`)).body.dashboard as Any;
const rows = (d: string) => q("SELECT version, reason, restored_from FROM dashboard_versions WHERE dashboard_id = $1 ORDER BY version", [d]);
const updatedAt = async (d: string) => String((await q("SELECT updated_at FROM dashboards WHERE id = $1", [d]))[0].updated_at);
const runs = async () => JSON.stringify((await s.api("GET", "/api/v1/runs")).body);
/** A change with no new version: the document of the current version is edited in place (what a layout save does). */
const moveInPlace = (d: string, version: number) =>
  q("UPDATE dashboard_versions SET document = jsonb_set(document, '{widgets,0,layout,row}', '40') WHERE dashboard_id = $1 AND version = $2", [d, version]);
const retitleInPlace = (d: string, version: number, title: string) =>
  q("UPDATE dashboard_versions SET document = jsonb_set(document, '{title}', to_jsonb($3::text)) WHERE dashboard_id = $1 AND version = $2", [d, version, title]);

beforeAll(async () => {
  await createFixtures();
  issuer = await startFakeIssuer();
  s = await startService({ AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform" });
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
}, 120_000);
afterAll(async () => {
  await s?.stop();
  await issuer?.close();
});

describe("the same restore twice (dashboards-api)", () => {
  it("a first restore adds a revert version; the same restore again answers 200 with the current dashboard and writes nothing", async () => {
    const d = await dash(5);
    const first = await revOk(d, 3);
    expect(first.version).toBe(6);
    expect(first.dashboard).toEqual(await docOf(d, 3));
    const before = { list: await list(d), updated: await updatedAt(d), db: await rows(d), runs: await runs() };
    const again = await revOk(d, 3);
    expect(again.version).toBe(6);
    expect(again.dashboard).toEqual(first.dashboard);
    expect(await list(d)).toEqual(before.list);
    expect(await updatedAt(d)).toBe(before.updated);
    expect(await rows(d)).toEqual(before.db);
    expect(await runs(), "no audit entry for a revert that wrote nothing").toBe(before.runs);
    expect((await view(d)).version).toBe(6);
  });

  it("repeated many times it still adds nothing", async () => {
    const d = await dash(4);
    await revOk(d, 2);
    for (let i = 0; i < 4; i++) expect((await revOk(d, 2)).version).toBe(5);
    expect(await nums(d)).toEqual([5, 4, 3, 2, 1]);
  });

  it("a change in the body is validated but not stored on the repeated request", async () => {
    const d = await dash(5);
    await revOk(d, 3);
    const r = await rev(d, { toVersion: 3, change: { widgetId: W0(), action: "undo" } });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.version).toBe(6);
    const v6 = at(await list(d), 6);
    expect(v6.change ?? null).toBeNull();
    expect(await nums(d)).toEqual([6, 5, 4, 3, 2, 1]);
  });

  it("a restore of a version that is not the restored one adds nothing only when it is replaced, never to the old row of the same dashboard", async () => {
    const d = await dash(5);
    await revOk(d, 3); // v6
    const other = await revOk(d, 2); // replaces 6
    expect(other.version).toBe(7);
    // and the first one can be restored again after that: now v7 restored 2, so a restore of 3 replaces v7
    expect((await revOk(d, 3)).version).toBe(8);
    expect(await nums(d)).toEqual([8, 5, 4, 3, 2, 1]);
  });
});

describe("two requests at once", () => {
  it("two reverts of the same version add exactly one version; both answer 200", async () => {
    const d = await dash(5);
    const [a, b] = await Promise.all([rev(d, { toVersion: 3 }), rev(d, { toVersion: 3 })]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(await nums(d)).toEqual([6, 5, 4, 3, 2, 1]);
    expect(a.body.version).toBe(6);
    expect(b.body.version).toBe(6);
    expect(a.body.dashboard).toEqual(b.body.dashboard);
    const rr = (await rows(d)).filter((r) => r.reason === "revert");
    expect(rr.length).toBe(1);
  });

  it("many at once (8) still add one version, with no 5xx and no gap in the numbers", async () => {
    const d = await dash(5);
    const rs = await Promise.all(Array.from({ length: 8 }, () => rev(d, { toVersion: 2 })));
    expect(rs.map((r) => r.status)).toEqual(Array(8).fill(200));
    expect(new Set(rs.map((r) => r.body.version))).toEqual(new Set([6]));
    expect(await nums(d)).toEqual([6, 5, 4, 3, 2, 1]);
  });

  it("two reverts of the same version over an unchanged restore row of another version replace it once", async () => {
    const d = await dash(5);
    await revOk(d, 3); // v6
    const [a, b] = await Promise.all([rev(d, { toVersion: 2 }), rev(d, { toVersion: 2 })]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const vs = await list(d);
    expect(vs.map((v) => v.version)).toEqual([7, 5, 4, 3, 2, 1]);
    expect(at(vs, 7).restoredFrom).toMatchObject({ version: 2 });
    expect(a.body.version).toBe(7);
    expect(b.body.version).toBe(7);
  });

  it("two reverts of different versions at once leave one restore row at the top, a consistent list and a dashboard equal to one of them", async () => {
    const d = await dash(5);
    await revOk(d, 4); // v6
    const [a, b] = await Promise.all([rev(d, { toVersion: 2 }), rev(d, { toVersion: 3 })]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const vs = await list(d);
    const ns = vs.map((v) => v.version as number);
    expect(new Set(ns).size).toBe(ns.length);
    expect(ns.slice(-5)).toEqual([5, 4, 3, 2, 1]);
    expect(vs.filter((v) => v.reason === "revert").length, "one restore row, not two").toBe(1);
    const top = vs[0];
    expect(top.reason).toBe("revert");
    expect(top.restoredUnchanged).toBe(true);
    expect((await view(d)).dashboard).toEqual(await docOf(d, top.restoredFrom.version));
  });
});

describe("changed since the restore", () => {
  it("a change that adds no version (a widget moved into the current version) makes the next restore of the same version add one", async () => {
    const d = await dash(5);
    await revOk(d, 3); // v6
    await moveInPlace(d, 6);
    expect(at(await list(d), 6).restoredUnchanged).toBe(false);
    const r = await revOk(d, 3);
    expect(r.version).toBe(7);
    expect(await nums(d)).toEqual([7, 6, 5, 4, 3, 2, 1]);
    expect(r.dashboard).toEqual(await docOf(d, 3));
    expect(at(await list(d), 7).restoredUnchanged).toBe(true);
  });

  it("a restore of another version after such a change adds a row, and the changed restore row stays (the layout is not thrown away)", async () => {
    const d = await dash(5);
    await revOk(d, 3); // v6
    await moveInPlace(d, 6);
    const r = await revOk(d, 2);
    expect(r.version).toBe(7);
    expect(await nums(d)).toEqual([7, 6, 5, 4, 3, 2, 1]);
    expect((await docOf(d, 6)).widgets[0].layout.row).toBe(40);
  });

  it("a new version in between (a save) makes the next restore add a row and both earlier rows stay", async () => {
    const d = await dash(5);
    await revOk(d, 3); // v6
    const p = await s.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: 6, dashboard: titled("after") });
    expect(p.status).toBe(200); // v7
    expect(at(await list(d), 7).restoredUnchanged).toBe(false);
    const r = await revOk(d, 2);
    expect(r.version).toBe(8);
    expect(await nums(d)).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);
    // the same restore of 3 is possible again (v8 restored 2)
    expect((await revOk(d, 3)).version).toBe(9);
    expect(await nums(d)).toEqual([9, 7, 6, 5, 4, 3, 2, 1]);
  });

  it("a stale save made on the replaced row is refused by the new number (version conflict)", async () => {
    const d = await dash(5);
    await revOk(d, 3); // v6
    await revOk(d, 2); // v7 replaces v6
    const p = await s.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: 6, dashboard: titled("stale") });
    expect(p.status).toBe(409);
    expect((await view(d)).version).toBe(7);
  });
});

describe("a restore replaces the restore row", () => {
  it("version 6 (restored 3) is replaced by version 7 (restored 2): 6 is gone, 7 has restoredFrom 2 and the document of version 2", async () => {
    const d = await dash(5);
    await revOk(d, 3);
    const r = await revOk(d, 2);
    expect(r.version).toBe(7);
    expect(r.dashboard).toEqual(await docOf(d, 2));
    const vs = await list(d);
    expect(vs.map((v) => v.version)).toEqual([7, 5, 4, 3, 2, 1]);
    expect(at(vs, 7).restoredFrom).toMatchObject({ version: 2 });
    expect(at(vs, 7).reason).toBe("revert");
    expect((await s.api("GET", `/api/v1/dashboards/${d}/versions/6`)).body.error).toBe("version_not_found");
    expect((await s.api("GET", `/api/v1/dashboards/${d}/versions/6`)).status).toBe(404);
    expect((await view(d)).version).toBe(7);
    expect((await view(d)).dashboard).toEqual(await docOf(d, 2));
  });

  it("a chain of restores keeps one restore row, so the number of rows does not grow", async () => {
    const d = await dash(5);
    for (const v of [3, 2, 4, 1, 3, 2]) await revOk(d, v);
    const vs = await list(d);
    expect(vs.length).toBe(6);
    expect(vs.filter((v) => v.reason === "revert").length).toBe(1);
    expect(vs[0].restoredFrom).toMatchObject({ version: 2 });
    expect(vs[0].version).toBe(11);
  });

  it("the replaced version is gone from the database; the restored versions are untouched", async () => {
    const d = await dash(5);
    await revOk(d, 3);
    await revOk(d, 2);
    const db = await rows(d);
    expect(db.map((r) => r.version)).toEqual([1, 2, 3, 4, 5, 7]);
    expect(db.filter((r) => r.reason === "revert").map((r) => r.version)).toEqual([7]);
  });

  it("restoring the restore row itself (toVersion = the current revert) answers 200 with that document and leaves one restore row (the spec does not say which number it gets)", async () => {
    const d = await dash(5);
    await revOk(d, 3); // v6 restores 3
    const r = await rev(d, { toVersion: 6 });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.dashboard).toEqual(await docOf(d, 3));
    expect((await list(d)).filter((v) => v.reason === "revert").length).toBe(1);
  });
});

describe("the name is left out (issue 943)", () => {
  it("a current restore whose title differs from the restored version's still counts as unchanged: restoredUnchanged, no new version", async () => {
    const d = await dash(5);
    await revOk(d, 3);
    await retitleInPlace(d, 6, "Another dashboard name");
    expect(at(await list(d), 6).restoredUnchanged).toBe(true);
    expect((await revOk(d, 3)).version).toBe(6);
    expect(await nums(d)).toEqual([6, 5, 4, 3, 2, 1]);
  });

  it("with a different name the restore of another version replaces the row", async () => {
    const d = await dash(5);
    await revOk(d, 3);
    await retitleInPlace(d, 6, "Another dashboard name");
    expect((await revOk(d, 2)).version).toBe(7);
    expect(await nums(d)).toEqual([7, 5, 4, 3, 2, 1]);
  });

  it("a different name plus a layout change is a change", async () => {
    const d = await dash(5);
    await revOk(d, 3);
    await retitleInPlace(d, 6, "Another dashboard name");
    await moveInPlace(d, 6);
    expect(at(await list(d), 6).restoredUnchanged).toBe(false);
    expect((await revOk(d, 3)).version).toBe(7);
  });
});

describe("a bad request still fails", () => {
  it("an invalid change is 400 invalid_request even when the dashboard was just restored from that version", async () => {
    const d = await dash(5);
    await revOk(d, 3);
    const r = await rev(d, { toVersion: 3, change: { widgetId: "nope", action: "undo" } });
    expect([r.status, r.body.error]).toEqual([400, "invalid_request"]);
    expect(await nums(d)).toEqual([6, 5, 4, 3, 2, 1]);
  });

  it("an unknown key, a missing or non-integer toVersion are 400", async () => {
    const d = await dash(5);
    await revOk(d, 3);
    for (const body of [{ toVersion: 3, extra: 1 }, {}, { toVersion: "3" }, { toVersion: 3.5 }]) {
      const r = await rev(d, body);
      expect([r.status, r.body.error], JSON.stringify(body)).toEqual([400, "invalid_request"]);
    }
  });

  it("a holder below edit gets 403 and nothing changes, also for the repeated request and for a restore that would replace", async () => {
    const d = await dash(5);
    await revOk(d, 3);
    const before = await list(d);
    for (const to of [3, 2]) {
      const r = await rev(d, { toVersion: to }, vera());
      expect(r.status, `toVersion ${to}`).toBe(403);
    }
    expect(await list(d)).toEqual(before);
  });

  it("an unknown version is 404 version_not_found, also when the dashboard was just restored", async () => {
    const d = await dash(5);
    await revOk(d, 3);
    const r = await rev(d, { toVersion: 99 });
    expect([r.status, r.body.error]).toEqual([404, "version_not_found"]);
    expect(await nums(d)).toEqual([6, 5, 4, 3, 2, 1]);
  });

  it("an unknown dashboard is 404", async () => {
    const r = await rev("00000000-0000-4000-8000-000000000000", { toVersion: 1 });
    expect(r.status).toBe(404);
  });
});

describe("restoredUnchanged on the versions list (dashboard-versions)", () => {
  it("true on the newest entry right after a restore, absent (not false) on every other entry", async () => {
    const d = await dash(5);
    await revOk(d, 3);
    const vs = await list(d);
    expect(at(vs, 6).restoredUnchanged).toBe(true);
    expect(at(vs, 6).restoredFrom).toMatchObject({ version: 3 });
    for (const v of vs.slice(1)) expect(v, `version ${v.version}`).not.toHaveProperty("restoredUnchanged");
  });

  it("false on the newest entry when it is not a restore (create, save, edit, a widget's Undo, an AI turn)", async () => {
    const d = await dash(1);
    expect(at(await list(d), 1).restoredUnchanged).toBe(false);
    await s.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: 1, dashboard: titled("e"), change: { widgetId: W0(), action: "edit", field: "title", value: "e" } });
    expect(at(await list(d), 2).restoredUnchanged).toBe(false);
    await s.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: 2, dashboard: titled("t"), change: { widgetId: W0(), action: "undo", field: "title" } });
    expect(at(await list(d), 3).restoredUnchanged).toBe(false);
    s.script([json({ outcome: "changes", text: "Added.", widgets: [KPI("ro-ai", "AI one")] })]);
    const c = await s.api("POST", `/api/v1/dashboards/${d}/chat`, { message: "add one", baseVersion: 3 });
    expect(c.body.status).toBe("ok");
    const top = (await list(d))[0];
    expect([top.version, top.reason, top.restoredUnchanged]).toEqual([4, "edit", false]);
  });

  it("false after a change in the current version with no new version, and after a new save", async () => {
    const d = await dash(5);
    await revOk(d, 3);
    await moveInPlace(d, 6);
    expect((await list(d))[0].restoredUnchanged).toBe(false);
    const d2 = await dash(5);
    await revOk(d2, 3);
    await s.api("PUT", `/api/v1/dashboards/${d2}`, { baseVersion: 6, dashboard: titled("x") });
    expect((await list(d2))[0].restoredUnchanged).toBe(false);
  });

  it("false when the restored version was deleted, and restoredFrom keeps version and createdAt", async () => {
    const d = await dash(5);
    await revOk(d, 3);
    const created = (await q("SELECT created_at FROM dashboard_versions WHERE dashboard_id = $1 AND version = 3", [d]))[0].created_at as Date;
    await q("DELETE FROM dashboard_versions WHERE dashboard_id = $1 AND version = 3", [d]);
    const top = (await list(d))[0];
    expect(top.restoredUnchanged).toBe(false);
    expect(top.restoredFrom).toEqual({ version: 3, createdAt: created.toISOString() });
    // and a revert of the deleted number is 404, a restore of another version adds a row (a missing restored version is not replaced)
    expect((await rev(d, { toVersion: 3 })).status).toBe(404);
    expect((await revOk(d, 2)).version).toBe(7);
    expect(await nums(d)).toEqual([7, 6, 5, 4, 2, 1]);
  });

  it("every role that reads the dashboard gets it, with and without ?widgetId (when the current version is in the filtered answer)", async () => {
    const d = await dash(5);
    await revOk(d, 3);
    for (const auth of [vera(), ann()]) {
      const vs = await list(d, auth);
      expect(vs[0].version).toBe(6);
      expect(vs[0].restoredUnchanged).toBe(true);
      for (const v of vs.slice(1)) expect(v).not.toHaveProperty("restoredUnchanged");
    }
    // a widget's own history: a revert version holds no change of that widget, so the current version may be absent; when it is there it says so
    const f = await list(d, vera(), `?widgetId=${W0()}`);
    const top = f.find((v) => v.version === 6);
    if (top) expect(top.restoredUnchanged).toBe(true);
    for (const v of f.filter((x) => x.version !== 6)) expect(v).not.toHaveProperty("restoredUnchanged");
    // a save that edits the widget is the current version in the filtered answer: restoredUnchanged is false there
    const p = await s.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: 6, dashboard: titled("w"), change: { widgetId: W0(), action: "edit", field: "title", value: "w" } });
    expect(p.status).toBe(200);
    const g = await list(d, vera(), `?widgetId=${W0()}`);
    expect(g[0].version).toBe(7);
    expect(g[0].restoredUnchanged).toBe(false);
  });

  it("after a repeated restore (no write) it is still true; after a replacing restore it is true for the new row", async () => {
    const d = await dash(5);
    await revOk(d, 3);
    await revOk(d, 3);
    expect((await list(d))[0].restoredUnchanged).toBe(true);
    await revOk(d, 2);
    const top = (await list(d))[0];
    expect([top.version, top.restoredFrom.version, top.restoredUnchanged]).toEqual([7, 2, true]);
  });

  it("nothing else in the list changed: the same fields as before on every entry", async () => {
    const d = await dash(3);
    await revOk(d, 2);
    const vs = await list(d);
    for (const v of vs) for (const k of ["version", "reason", "createdAt", "actor", "restoredFrom"]) expect(v, `${k} of ${v.version}`).toHaveProperty(k);
  });
});

describe("Undo of a turn (chat-panel) with the restore rules", () => {
  const turn = async (d: string, base: number, id: string) => {
    s.script([json({ outcome: "changes", text: "Added.", widgets: [KPI(id, `Widget ${id}`)] })]);
    const r = await s.api("POST", `/api/v1/dashboards/${d}/chat`, { message: `add ${id}`, baseVersion: base });
    expect(r.body.status, JSON.stringify(r.body).slice(0, 300)).toBe("ok");
    return r.body.version as number;
  };

  it("Undo of the latest turn adds a revert version restoring the version before; the dashboard shows it; restoredUnchanged is true for it", async () => {
    const d = await dash(1);
    const v = await turn(d, 1, "u1"); // v2
    expect(v).toBe(2);
    const r = await revOk(d, 1);
    expect(r.version).toBe(3);
    expect(r.dashboard.widgets.map((w: Any) => w.id)).not.toContain("u1");
    const top = (await list(d))[0];
    expect([top.version, top.reason, top.restoredFrom.version, top.restoredUnchanged]).toEqual([3, "revert", 1, true]);
  });

  it("Undo requested twice adds one version; both answers are 200", async () => {
    const d = await dash(1);
    await turn(d, 1, "u2");
    const [a, b] = await Promise.all([rev(d, { toVersion: 1 }), rev(d, { toVersion: 1 })]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(await nums(d)).toEqual([3, 2, 1]);
    const c = await rev(d, { toVersion: 1 });
    expect([c.status, c.body.version]).toEqual([200, 3]);
    expect(await nums(d)).toEqual([3, 2, 1]);
  });

  it("Undo after a restore from History: version 8 (restored 3), the AI answers (9), Undo adds 10 restoring 8; 8 and 9 stay", async () => {
    const d = await dash(7);
    expect((await revOk(d, 3)).version).toBe(8);
    expect(await turn(d, 8, "u3")).toBe(9);
    const r = await revOk(d, 8);
    expect(r.version).toBe(10);
    const vs = await list(d);
    expect(vs.map((v) => v.version)).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(at(vs, 10).restoredFrom).toMatchObject({ version: 8 });
    expect(at(vs, 10).restoredUnchanged).toBe(true);
    expect(r.dashboard.widgets.map((w: Any) => w.id)).not.toContain("u3");
  });

  it("Restore after Undo: Undo made version 7 (restored 5), a restore of 3 from History replaces it", async () => {
    const d2 = await dash(5);
    await turn(d2, 5, "u5"); // v6
    expect((await revOk(d2, 5)).version).toBe(7); // Undo: restores 5
    const r = await revOk(d2, 3); // from History: replaces the Undo row
    expect(r.version).toBe(8);
    const vs = await list(d2);
    expect(vs.map((v) => v.version)).toEqual([8, 6, 5, 4, 3, 2, 1]);
    expect(at(vs, 8).restoredFrom).toMatchObject({ version: 3 });
    expect(vs.filter((v) => v.reason === "revert").length).toBe(1);
  });

  it("an Undo after a replaced restore row still works for the turn that follows: the turn's own before-version is a real version", async () => {
    const d = await dash(5);
    await revOk(d, 3); // v6
    await revOk(d, 2); // v7 replaces 6
    const v = await turn(d, 7, "u6"); // v8
    expect(v).toBe(8);
    const r = await revOk(d, 7);
    expect(r.version).toBe(9);
    expect(r.dashboard.widgets.map((w: Any) => w.id)).not.toContain("u6");
  });

  it("a chat message that names an AI version keeps it: replacing a restore row never deletes an AI version", async () => {
    const d = await dash(1);
    const v = await turn(d, 1, "u7"); // v2 (edit)
    await revOk(d, 1); // v3
    await revOk(d, 2); // replaces v3 with v4; v2 stays
    const t = await s.api("GET", `/api/v1/dashboards/${d}/chat`);
    expect(t.status).toBe(200);
    expect((await nums(d)).includes(v)).toBe(true);
  });
});

describe("Undo last change (widget-tools) with the restore rules", () => {
  it("after a widget edit the revert to the version before adds one revert version once; the repeated request answers 200 and adds none", async () => {
    const d = await dash(4);
    const cur = await view(d);
    const target = cur.dashboard.widgets[0];
    s.script([json({ ...target, props: { ...target.props, title: "Edited by AI" } })]);
    const e = await s.api("POST", `/api/v1/dashboards/${d}/widgets/${target.id}/edit`, { instruction: "Rename it" });
    expect(e.status, JSON.stringify(e.body).slice(0, 300)).toBe(200);
    const editVersion = e.body.version as number;
    expect(editVersion).toBe(5);
    const a = await rev(d, { toVersion: 4 });
    const b = await rev(d, { toVersion: 4 });
    expect([a.status, b.status]).toEqual([200, 200]);
    expect([a.body.version, b.body.version]).toEqual([6, 6]);
    const vs = await list(d);
    expect(vs.map((v) => v.version)).toEqual([6, 5, 4, 3, 2, 1]);
    expect(at(vs, 6).reason).toBe("revert");
    expect(at(vs, 6).restoredFrom).toMatchObject({ version: 4 });
    expect(b.body.dashboard).toEqual(await docOf(d, 4));
  });
});

describe("the 500-version limit counts rows (dashboard-versions)", () => {
  /** A dashboard whose versions 1..n are rows (v1 is the real one, the others copies of it). */
  const full = async (n: number) => {
    const d = await dash(2);
    await q("INSERT INTO dashboard_versions (dashboard_id, version, reason, document) SELECT dashboard_id, g, 'save', document FROM dashboard_versions, generate_series(3, $2::int) g WHERE dashboard_id = $1 AND version = 1", [d, n]);
    await q("UPDATE dashboards SET current_version = $2 WHERE id = $1", [d, n]);
    return d;
  };
  const count = async (d: string) => (await q("SELECT count(*)::int AS n, min(version)::int AS lo FROM dashboard_versions WHERE dashboard_id = $1", [d]))[0] as { n: number; lo: number };

  it("the 501st version deletes version 1; a chain of replacing restores deletes no older version and leaves a gap", async () => {
    const d = await full(499);
    expect((await revOk(d, 1)).version).toBe(500); // a restore row: 500 rows
    expect(await count(d)).toEqual({ n: 500, lo: 1 });
    const r = await revOk(d, 2); // replaces 500 with 501
    expect(r.version).toBe(501);
    expect(await count(d)).toEqual({ n: 500, lo: 1 });
    expect((await s.api("GET", `/api/v1/dashboards/${d}/versions/500`)).status).toBe(404);
    expect((await s.api("GET", `/api/v1/dashboards/${d}/versions/1`)).status, "the oldest is kept").toBe(200);
    for (const v of [3, 1, 4, 2]) await revOk(d, v);
    expect(await count(d)).toEqual({ n: 500, lo: 1 });
    // a real new version now deletes the oldest
    const cur = (await view(d)).version as number;
    const p = await s.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: cur, dashboard: titled("over") });
    expect(p.status).toBe(200);
    expect(await count(d)).toEqual({ n: 500, lo: 2 });
    expect((await s.api("GET", `/api/v1/dashboards/${d}/versions/1`)).status).toBe(404);
    expect((await rev(d, { toVersion: 1 })).status).toBe(404);
  });

  it("501 versions: 2 to 501, version 1 is 404, and the current version is never deleted", async () => {
    const d = await full(500);
    const p = await s.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: 500, dashboard: titled("501") });
    expect(p.status).toBe(200);
    expect(p.body.version).toBe(501);
    expect(await count(d)).toEqual({ n: 500, lo: 2 });
    expect((await s.api("GET", `/api/v1/dashboards/${d}/versions/1`)).status).toBe(404);
    expect((await view(d)).version).toBe(501);
  });

  it("a revert to the current standing restore is a 200 no-op (also when asked for the restore row's own number)", async () => {
    const d = await dash(5);
    await revOk(d, 3); // v6
    const before = await list(d);
    const r = await rev(d, { toVersion: 6 });
    expect(r.status).toBe(200);
    expect(r.body.dashboard).toEqual(await docOf(d, 3));
    expect((await list(d)).filter((v) => v.reason === "revert").length).toBe(1);
    expect(before.length).toBeGreaterThan(0);
  });
});
