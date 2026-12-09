import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { withClient } from "./helpers.js";

/*
 * Black-box tests of version-history-data (#519, task 4.1), written by the tester from the dashboard-versions delta:
 * "The versions list names the actor of each version" (actor { you, label } or null, nothing else of the actor) and
 * "A revert records the version it restored" (restoredFrom { version, createdAt } or null, copied at write time so it
 * survives the 500-version cap, a widget's Undo is a save and has none). People are bearer JWTs of fake-issuer.ts;
 * a version "with no actor" is made by nulling the three actor columns named in the spec (actor_id, actor_kind,
 * actor_label), a revert "written before the migration" by nulling restored_from. Expected to fail until implemented.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let issuer: FakeIssuer;
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
let sourceId = "";
const P = (sub: string, groups: string[], name: string) => ({ token: issuer.token({ sub, name, groups }) });
const ann = () => P("vh-ann", ["analytics"], "Ann Author");
const bob = () => P("vh-bob", ["analytics"], "Bob Builder");
const vera = () => P("vh-vera", ["eng"], "Vera Viewer");
const W0 = () => D.widgets[0]!.id;
const titled = (title: string): Any => ({ ...D, widgets: D.widgets.map((w: Any, i: number) => (i === 0 ? { ...w, props: { ...w.props, title } } : w)) });
const newDash = async (title: string, auth = ann()) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title } }, auth);
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body.id as string;
};
const save = async (d: string, base: number, title: string, auth: Any, change?: unknown) => {
  const r = await s.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: base, dashboard: titled(title), ...(change ? { change } : {}) }, auth);
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
  return r.body.version as number;
};
const revert = async (d: string, toVersion: number, auth: Any) => {
  const r = await s.api("POST", `/api/v1/dashboards/${d}/revert`, { toVersion }, auth);
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
  return r.body.version as number;
};
const list = async (d: string, auth: Any, qs = "") => {
  const r = await s.api("GET", `/api/v1/dashboards/${d}/versions${qs}`, undefined, auth);
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
  return r.body.versions as Any[];
};
const at = (vs: Any[], n: number) => vs.find((v) => v.version === n) as Any;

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

describe("the actor of each version", () => {
  it("the caller's own version is { you: true, label }, another person's is { you: false, label }, and the answer flips with the caller", async () => {
    const d = await newDash("vh actor"); // v1 by Ann
    await save(d, 1, "by Bob", bob()); // v2 by Bob
    await save(d, 2, "by Ann", ann()); // v3 by Ann
    const asAnn = await list(d, ann());
    expect(asAnn.map((v) => v.version)).toEqual([3, 2, 1]);
    expect(at(asAnn, 3).actor).toEqual({ you: true, label: "Ann Author" });
    expect(at(asAnn, 2).actor).toEqual({ you: false, label: "Bob Builder" });
    expect(at(asAnn, 1).actor).toEqual({ you: true, label: "Ann Author" });
    const asBob = await list(d, bob());
    expect(at(asBob, 3).actor).toEqual({ you: false, label: "Ann Author" });
    expect(at(asBob, 2).actor).toEqual({ you: true, label: "Bob Builder" });
  });

  it("nothing leaks: only you and label inside actor, and no id, kind or email anywhere in the entry or the answer", async () => {
    const d = await newDash("vh leak");
    await save(d, 1, "by Bob", bob());
    const ids = (await q("SELECT DISTINCT actor_id FROM dashboard_versions WHERE dashboard_id = $1", [d])).map((r) => r.actor_id as string);
    expect(ids.length).toBe(2);
    for (const auth of [ann(), bob(), vera()]) {
      const r = await s.api("GET", `/api/v1/dashboards/${d}/versions`, undefined, auth);
      const text = JSON.stringify(r.body);
      for (const v of r.body.versions as Any[]) {
        expect(Object.keys(v.actor).sort()).toEqual(["label", "you"]);
        expect(Object.keys(v).filter((k) => /actor|kind|email|owner/i.test(k) && k !== "actor")).toEqual([]);
      }
      for (const id of ids) expect(text).not.toContain(id);
      expect(text).not.toMatch(/@|"kind"|actor_id|actorId|actor_kind|email/i);
    }
  });

  it("a viewer (level view) reads it, with and without ?widgetId", async () => {
    const d = await newDash("vh viewer");
    await save(d, 1, "edited", bob(), { widgetId: W0(), action: "edit", field: "title", value: "edited" });
    const all = await list(d, vera());
    expect(at(all, 2).actor).toEqual({ you: false, label: "Bob Builder" });
    expect(at(all, 1).actor).toEqual({ you: false, label: "Ann Author" });
    const one = await list(d, vera(), `?widgetId=${W0()}`);
    expect(one.length).toBeGreaterThan(0);
    for (const v of one) {
      expect(v.actor, `version ${v.version}`).not.toBeUndefined();
      expect(Object.keys(v.actor).sort()).toEqual(["label", "you"]);
    }
    expect(at(one, 2).actor).toEqual({ you: false, label: "Bob Builder" });
  });

  it("a version with no actor (written before migration 0008) has actor null, and the other entries keep theirs", async () => {
    const d = await newDash("vh no actor");
    await save(d, 1, "later", bob());
    await q("UPDATE dashboard_versions SET actor_id = NULL, actor_kind = NULL, actor_label = NULL WHERE dashboard_id = $1 AND version = 1", [d]);
    const vs = await list(d, ann());
    expect(at(vs, 1)).toHaveProperty("actor", null);
    expect(at(vs, 2).actor).toEqual({ you: false, label: "Bob Builder" });
  });
});

describe("restoredFrom of a revert", () => {
  it("a revert returns { version, createdAt } of the restored version, copied exactly; every other version has null", async () => {
    const d = await newDash("vh revert");
    await save(d, 1, "second", bob());
    await q("UPDATE dashboard_versions SET created_at = '2026-11-15T14:02:00Z' WHERE dashboard_id = $1 AND version = 1", [d]);
    const n = await revert(d, 1, bob());
    expect(n).toBe(3);
    const vs = await list(d, ann());
    expect(at(vs, 3).reason).toBe("revert");
    expect(at(vs, 3).restoredFrom).toEqual({ version: 1, createdAt: "2026-11-15T14:02:00.000Z" });
    expect(at(vs, 3).actor).toEqual({ you: false, label: "Bob Builder" });
    expect(at(vs, 2)).toHaveProperty("restoredFrom", null);
    expect(at(vs, 1)).toHaveProperty("restoredFrom", null);
    // later saves are not reverts
    await save(d, 3, "after", ann());
    expect(at(await list(d, ann()), 4)).toHaveProperty("restoredFrom", null);
  });

  it("a revert to a revert records that version, and the revert body is the old one ({ toVersion } only)", async () => {
    const d = await newDash("vh revert of revert");
    await save(d, 1, "second", ann());
    await revert(d, 1, ann()); // v3 restores 1
    await save(d, 3, "third", ann()); // v4: a change in between, so the restore row stays (restore-once) and the next revert adds
    const r = await s.api("POST", `/api/v1/dashboards/${d}/revert`, { toVersion: 3 }, ann());
    expect([r.status, r.body.version]).toEqual([200, 5]);
    const vs = await list(d, ann());
    expect(at(vs, 5).restoredFrom).toMatchObject({ version: 3 });
    expect(at(vs, 3).restoredFrom).toMatchObject({ version: 1 });
  });

  it("only a revert sets it in the database: restored_from and restored_from_at hold the version and its time, null elsewhere", async () => {
    const d = await newDash("vh columns");
    await save(d, 1, "second", ann());
    await revert(d, 1, ann());
    const rows = await q("SELECT version, reason, restored_from, restored_from_at FROM dashboard_versions WHERE dashboard_id = $1 ORDER BY version", [d]);
    expect(rows.map((r) => [r.version, r.reason, r.restored_from])).toEqual([[1, "create", null], [2, "save", null], [3, "revert", 1]]);
    expect(rows[0].restored_from_at).toBeNull();
    expect(rows[1].restored_from_at).toBeNull();
    const v1 = (await q("SELECT created_at FROM dashboard_versions WHERE dashboard_id = $1 AND version = 1", [d]))[0].created_at as Date;
    expect(new Date(rows[2].restored_from_at).getTime()).toBe(v1.getTime());
  });

  it("a widget's Undo is a save with its change and restoredFrom null", async () => {
    const d = await newDash("vh undo");
    await save(d, 1, "edited", ann(), { widgetId: W0(), action: "edit", field: "title", value: "edited" });
    await save(d, 2, "undone", ann(), { widgetId: W0(), action: "undo", field: "title" });
    const v3 = at(await list(d, ann()), 3);
    expect(v3.reason).toBe("save");
    expect(v3.change).toMatchObject({ widgetId: W0(), action: "undo" });
    expect(v3).toHaveProperty("restoredFrom", null);
  });

  it("a revert written before the migration (no restored_from) has restoredFrom null and is still a revert", async () => {
    const d = await newDash("vh old revert");
    await save(d, 1, "second", ann());
    await revert(d, 1, ann());
    await q("UPDATE dashboard_versions SET restored_from = NULL, restored_from_at = NULL WHERE dashboard_id = $1 AND version = 3", [d]);
    const v3 = at(await list(d, ann()), 3);
    expect(v3.reason).toBe("revert");
    expect(v3).toHaveProperty("restoredFrom", null);
  });

  it("the restored version dropped by the 500-version cap: the revert still returns its restoredFrom with the copied time", async () => {
    const d = await newDash("vh cap");
    await q("UPDATE dashboard_versions SET created_at = '2026-11-15T14:02:00Z' WHERE dashboard_id = $1 AND version = 1", [d]);
    await save(d, 1, "second", ann());
    await revert(d, 1, ann()); // v3
    await withClient(async (c) => {
      await c.query(
        "INSERT INTO dashboard_versions (dashboard_id, version, reason, document) SELECT dashboard_id, g, 'save', document FROM dashboard_versions, generate_series(4, 500) g WHERE dashboard_id = $1 AND version = 1",
        [d],
      );
      await c.query("UPDATE dashboards SET current_version = 500 WHERE id = $1", [d]);
    });
    expect(await save(d, 500, "the 501st", ann())).toBe(501); // deletes version 1
    expect((await s.api("GET", `/api/v1/dashboards/${d}/versions/1`, undefined, ann())).status).toBe(404);
    expect((await q("SELECT min(version)::int AS lo FROM dashboard_versions WHERE dashboard_id = $1", [d]))[0].lo).toBe(2);
    // the 500 newest are 501 .. 2; the revert (3) is the second oldest
    const vs = await list(d, ann(), "?offset=498&limit=2");
    const v3 = at(vs, 3);
    expect(v3, JSON.stringify(vs.map((v) => v.version))).toBeDefined();
    expect(v3.reason).toBe("revert");
    expect(v3.restoredFrom).toEqual({ version: 1, createdAt: "2026-11-15T14:02:00.000Z" });
  }, 60_000);
});
