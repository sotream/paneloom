import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, KEY, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { DATABASE_URL, freePort, resetDatabase, spawnCli, withClient } from "./helpers.js";

/*
 * Black-box tests of per-resource-access 1a (migration 0017), written by the tester from resource-access and its
 * corrections-2 ("Migration changes nothing that is visible", the owner as owner_id and owner_kind, "An owner of
 * unknown kind", "An upgrade", "A wrong value") and the 1a interface note. They add to upgrade-0016.integration.test.ts
 * what it does not do: the token and static owner kinds, the principal kinds, source grants, people, the jobs columns
 * for a job made after the migration, the answers of the API for every role after the upgrade, and the start-up refusals.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0016-v2.sql");
const q = <T = Any>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);
const one = async <T = Any>(sql: string, args: unknown[] = []) => (await q<T>(sql, args))[0] as T;
const DOC = JSON.stringify({ title: "t", version: 2, widgets: [] });
const ids: Record<string, string> = {};
let before: Any;

beforeAll(async () => {
  await createFixtures();
  await resetDatabase();
  const c = new pg.Client({ connectionString: DATABASE_URL });
  await c.connect();
  try {
    await c.query(readFileSync(FIXTURE, "utf8"));
  } finally {
    await c.end();
  }
  const { source_id } = await one("SELECT source_id FROM dashboards LIMIT 1");
  const ins = async (title: string, actor: string | null, kind: string | null) => {
    const { id } = await one("INSERT INTO dashboards (source_id, title, current_version) VALUES ($1, $2, 1) RETURNING id", [source_id, title]);
    await q("INSERT INTO dashboard_versions (dashboard_id, version, reason, document, actor_id, actor_kind, actor_label) VALUES ($1, 1, 'create', $2, $3, $4, $5)", [id, DOC, actor, kind, actor && "pt"]);
    return id as string;
  };
  ids.token = await ins("pt by token", "0f8e2a5c-1111-4222-8333-444455556666", "token");
  ids.static = await ins("pt by static", "static", "static");
  ids.user = await ins("pt by user", "u_fedcba9876543210fedcba9876543210", "user");
  ids.oidcKind = await ins("pt by oidc kind", "u_x", "oidc");
  ids.idOnly = await ins("pt id without kind", "u_y", null);
  before = {
    dashboards: await q("SELECT id, title FROM dashboards ORDER BY id"),
    sources: await q("SELECT id, name FROM sources ORDER BY id"),
  };
  const m = spawnCli(["migrate"], { DATABASE_URL });
  expect(await m.exit, m.stderr()).toBe(0);
}, 180_000);

// first, before the store tests below delete rows
describe("the API after the upgrade (no resource restricted)", () => {
  let s: Service | undefined;
  const tokens: Record<string, string> = {};
  beforeAll(async () => {
    s = await startService({}, { reset: false });
    for (const role of ["viewer", "editor", "admin"]) {
      const t = await s.api("POST", "/api/v1/tokens", { name: `pt-up-${role}`, role, expiresInDays: 1 });
      expect(t.status, JSON.stringify(t.body)).toBe(201);
      tokens[role] = t.body.token;
    }
  }, 120_000);
  afterAll(async () => {
    await s?.stop();
  });

  it("every role, by token and the static token, lists every dashboard and every source of the store", async () => {
    const dashboards = (await q("SELECT id FROM dashboards ORDER BY id")).map((r: Any) => r.id);
    const sources = (await q("SELECT id FROM sources ORDER BY id")).map((r: Any) => r.id);
    expect(dashboards.length).toBeGreaterThan(0);
    for (const role of ["static", "viewer", "editor", "admin"]) {
      const opt = role === "static" ? {} : { token: tokens[role] };
      const seen: string[] = [];
      let offset: number | null = 0;
      while (offset !== null) {
        const r = await s!.api("GET", `/api/v1/dashboards?limit=50&offset=${offset}`, undefined, opt);
        expect(r.status, `${role} ${JSON.stringify(r.body).slice(0, 200)}`).toBe(200);
        seen.push(...r.body.dashboards.map((d: Any) => d.id));
        offset = r.body.next;
      }
      expect(seen.sort(), role).toEqual(dashboards);
      const src = await s!.api("GET", "/api/v1/sources", undefined, opt);
      expect(src.body.sources.map((x: Any) => x.id).sort(), role).toEqual(sources);
      for (const id of dashboards.slice(0, 3)) expect((await s!.api("GET", `/api/v1/dashboards/${id}`, undefined, opt)).status, `${role} ${id}`).toBe(200);
    }
  });
});

describe("migration 0017 on a store at 0016", () => {
  it("owners: token and static are backfilled with their kind; an unknown kind or an id without a kind leaves both NULL", async () => {
    const owner = (id: string) => one("SELECT owner_id, owner_kind FROM dashboards WHERE id = $1", [id]);
    expect(await owner(ids.token!)).toEqual({ owner_id: "0f8e2a5c-1111-4222-8333-444455556666", owner_kind: "token" });
    expect(await owner(ids.static!)).toEqual({ owner_id: "static", owner_kind: "static" });
    expect(await owner(ids.user!)).toEqual({ owner_id: "u_fedcba9876543210fedcba9876543210", owner_kind: "user" });
    expect(await owner(ids.oidcKind!)).toEqual({ owner_id: null, owner_kind: null });
    expect(await owner(ids.idOnly!)).toEqual({ owner_id: null, owner_kind: null });
    expect(await q("SELECT count(*)::int AS n FROM dashboards WHERE (owner_id IS NULL) <> (owner_kind IS NULL)")).toEqual([{ n: 0 }]);
  });

  it("every dashboard and source is open, and the titles and names are those of before", async () => {
    expect(await q("SELECT id, title FROM dashboards ORDER BY id")).toEqual(before.dashboards);
    expect(await q("SELECT id, name FROM sources ORDER BY id")).toEqual(before.sources);
    expect(await q("SELECT DISTINCT access FROM dashboards UNION SELECT DISTINCT access FROM sources")).toEqual([{ access: "open" }]);
  });

  it("principal kinds are user, group and token on both grant tables; source grants are unique and go with their source", async () => {
    const { id: d } = await one("SELECT id FROM dashboards WHERE id = $1", [ids.user]);
    const { source_id: s } = await one("SELECT source_id FROM dashboards WHERE id = $1", [d]);
    for (const kind of ["role", "static", "job", "", "USER"]) {
      await expect(q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, $2, 'p', 'view')", [d, kind]), kind).rejects.toThrow(/check/i);
      await expect(q("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, $2, 'p', 'use')", [s, kind]), kind).rejects.toThrow(/check/i);
    }
    for (const kind of ["user", "group", "token"]) await q("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, $2, 'pt-p', 'use')", [s, kind]);
    await expect(q("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, 'group', 'pt-p', 'use')", [s])).rejects.toThrow(/unique|duplicate/i);
    for (const level of ["view", "edit", "manage", "USE", ""]) await expect(q("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, 'user', 'pt-q', $2)", [s, level]), level).rejects.toThrow(/check/i);
    for (const level of ["use", "VIEW", "owner"]) await expect(q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'user', 'pt-q', $2)", [d, level]), level).rejects.toThrow(/check/i);
    await q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', 'pt-t', 'manage')", [d]);
    // each grant goes with its resource: the dashboards first (dashboards.source_id does not cascade; the source delete
    // route removes them), then the source
    await q("DELETE FROM dashboards WHERE source_id = $1", [s]);
    expect(await q("SELECT count(*)::int AS n FROM dashboard_grants WHERE dashboard_id = $1", [d])).toEqual([{ n: 0 }]);
    expect(await q("SELECT count(*)::int AS n FROM source_grants WHERE source_id = $1", [s])).toEqual([{ n: 3 }]);
    await q("DELETE FROM sources WHERE id = $1", [s]);
    expect(await q("SELECT count(*)::int AS n FROM source_grants WHERE source_id = $1", [s])).toEqual([{ n: 0 }]);
  });

  it("people has an id, a label and a last-seen time, and no email column", async () => {
    const cols = (await q("SELECT column_name FROM information_schema.columns WHERE table_name = 'people' ORDER BY column_name")).map((r: Any) => r.column_name);
    expect(cols).toEqual(expect.arrayContaining(["id", "label", "last_seen_at"]));
    expect(cols.filter((c: string) => /mail|address|sub|issuer|claim/i.test(c))).toEqual([]);
  });

  it("the jobs columns: created_by_groups is not null with default {}, created_by_role is nullable with no default", async () => {
    const cols = await q("SELECT column_name, is_nullable, column_default, data_type FROM information_schema.columns WHERE table_name = 'jobs' AND column_name IN ('created_by_groups', 'created_by_role') ORDER BY column_name");
    expect(cols).toEqual([
      { column_name: "created_by_groups", is_nullable: "NO", column_default: expect.stringMatching(/^'\{\}'/), data_type: "ARRAY" },
      { column_name: "created_by_role", is_nullable: "YES", column_default: null, data_type: "text" },
    ]);
  });
});

describe("RESOURCE_ACCESS_DEFAULT at start-up", () => {
  it("private is a configuration error that names the variable", async () => {
    const p = spawnCli(["serve"], { DATABASE_URL, PORT: String(await freePort()), AUTH_TOKEN: TOKEN, SECRET_KEY: KEY, OLLAMA_HOST: "http://127.0.0.1:9", OLLAMA_MODEL: "m", RESOURCE_ACCESS_DEFAULT: "private" });
    // a service that does not refuse would keep running: stop it after 15 s, so the test fails without an orphan
    const guard = setTimeout(() => p.child.kill("SIGKILL"), 15_000);
    const code = await p.exit;
    clearTimeout(guard);
    expect(code).not.toBe(0);
    expect(p.stderr() + p.stdout()).toMatch(/RESOURCE_ACCESS_DEFAULT/);
  }, 60_000);

  it("Restricted by default (1e-b): the service starts; an editor's new dashboard is restricted with the editor as owner and other editors do not see it; an admin's new source is restricted with no grant", async () => {
    const r = await startService({ RESOURCE_ACCESS_DEFAULT: "restricted" }, { reset: false });
    try {
      const tk: Record<string, { token: string; id: string }> = {};
      for (const name of ["ed1", "ed2"]) {
        const t = await r.api("POST", "/api/v1/tokens", { name: `pt-def-${name}`, role: "editor", expiresInDays: 1 });
        tk[name] = { token: t.body.token, id: t.body.id };
      }
      const src = await r.api("POST", "/api/v1/sources", { name: "pt default src", key: "pt_default_src", type: "postgres", url: SRC_URL, schema: "crm" });
      expect(src.status, JSON.stringify(src.body)).toBe(201);
      expect((await q("SELECT access FROM sources WHERE id = $1", [src.body.id]))[0].access).toBe("restricted");
      expect((await r.api("GET", `/api/v1/sources/${src.body.id}`, undefined, { token: tk.ed1!.token })).status, "no grant on the new source").toBe(404);
      // an open source for the dashboard: made restricted by the default, then opened by the admin
      const src2 = await r.api("POST", "/api/v1/sources", { name: "pt default open", key: "pt_default_open", type: "postgres", url: SRC_URL, schema: "crm" });
      expect((await r.api("PATCH", `/api/v1/sources/${src2.body.id}/access`, { mode: "open" })).status).toBe(200);
      const open = { id: src2.body.id as string };
      const key = src2.body.key;
      const d = await r.api("POST", "/api/v1/dashboards", { sourceId: open.id, dashboard: { version: 2, title: "pt default dash", widgets: [] } }, { token: tk.ed1!.token });
      expect(d.status, `${key} ${JSON.stringify(d.body).slice(0, 200)}`).toBe(201);
      expect((await q("SELECT access, owner_id, owner_kind FROM dashboards WHERE id = $1", [d.body.id]))[0]).toEqual({ access: "restricted", owner_id: tk.ed1!.id, owner_kind: "token" });
      expect((await r.api("GET", `/api/v1/dashboards/${d.body.id}`, undefined, { token: tk.ed1!.token })).status).toBe(200);
      expect((await r.api("GET", `/api/v1/dashboards/${d.body.id}`, undefined, { token: tk.ed2!.token })).status).toBe(404);
    } finally {
      await r.stop();
    }
  }, 120_000);
});
