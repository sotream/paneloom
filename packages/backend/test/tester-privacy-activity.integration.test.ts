import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, SRC_URL, startService, type Service } from "./api-harness.js";
import { DATABASE_URL, migrationVersions, resetDatabase, spawnCli, withClient } from "./helpers.js";

/*
 * Black-box API tests of privacy-activity (audit-log "Settings, new sources and access tokens are recorded"),
 * written by the tester from openspec/changes/privacy-activity only.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let editor: { token: string; id: string };

const src = new URL(SRC_URL);
const PASSWORD = decodeURIComponent(src.password);
const fields = (name: string, over: Record<string, unknown> = {}) => ({
  name, type: "postgres", host: src.hostname, port: Number(src.port), database: src.pathname.slice(1), user: decodeURIComponent(src.username), password: PASSWORD, sslmode: "disable", schema: "crm", ...over,
});
const runs = async (q = "") => (await s.api("GET", `/api/v1/runs?limit=200${q}`)).body.runs as Any[];
const settingsEntries = async () => (await runs("&kind=settings")).reverse();
const texts = (l: Any[]) => l.map((e) => e.text as string);
const put = (body: unknown, token?: string) => s.api("PUT", "/api/v1/settings", body, token ? { token } : {});
const csv = (name: string, filename = "orders.csv") =>
  s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: "id,amount\n1,10\n2,20\n", headers: { "content-type": "text/csv", "x-paneloom-filename": filename } });
const mkToken = async (name: string, role: string, token?: string) => s.api("POST", "/api/v1/tokens", { name, role, expiresInDays: 1 }, token ? { token } : {});
const sha = (x: string) => createHash("sha256").update(x).digest("hex");
const count = async () => (await runs()).length;

beforeAll(async () => {
  await createFixtures();
  s = await startService();
  const t = await mkToken("pa-editor", "editor");
  expect(t.status, JSON.stringify(t.body)).toBe(201);
  editor = { token: (t.body as Any).token, id: (t.body as Any).id };
}, 120_000);
afterAll(async () => {
  await s?.stop();
});

describe("A privacy switch", () => {
  it("each changed switch writes one settings entry with the Data & privacy label", async () => {
    const before = (await s.api("GET", "/api/v1/settings")).body as Any;
    const n0 = (await settingsEntries()).length;
    const r = await put({ includeSamples: !before.includeSamples });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const l = await settingsEntries();
    expect(l).toHaveLength(n0 + 1);
    const e = l.at(-1)!;
    expect(e.text).toBe(`Sample values: ${before.includeSamples ? "off" : "on"}`);
    expect(e).toMatchObject({ kind: "settings", status: "ok", durationMs: 0 });
    expect(e.sql ?? null).toBeNull();
    expect(e.params ?? null).toBeNull();
    expect(e.widgetId ?? null).toBeNull();
    expect(e.actor, "the acting person's actor").toBeTruthy();
    const me = (await s.api("GET", "/api/v1/session")).body as Any;
    expect(JSON.stringify(e.actor)).toContain(me.actor.label);
    await put({ includeSamples: before.includeSamples });
  });

  it("three switches in one call: one entry each, in the words of their rows", async () => {
    const before = (await s.api("GET", "/api/v1/settings")).body as Any;
    const next = { includeSamples: !before.includeSamples, categoryValues: !before.categoryValues, qualitySignals: !before.qualitySignals };
    const n0 = (await settingsEntries()).length;
    expect((await put(next)).status).toBe(200);
    const added = texts((await settingsEntries()).slice(n0));
    const w = (b: boolean) => (b ? "on" : "off");
    expect(added.sort()).toEqual([`Sample values: ${w(next.includeSamples)}`, `Category values: ${w(next.categoryValues)}`, `Row counts and data checks: ${w(next.qualitySignals)}`].sort());
    // back to the old values: three more entries
    expect((await put(before.qualitySignals === undefined ? { includeSamples: before.includeSamples, categoryValues: before.categoryValues } : { includeSamples: before.includeSamples, categoryValues: before.categoryValues, qualitySignals: before.qualitySignals })).status).toBe(200);
  });

  it("a switch sent with its stored value, and an invalid body, write nothing", async () => {
    const cur = (await s.api("GET", "/api/v1/settings")).body as Any;
    const n0 = await count();
    expect((await put({ includeSamples: cur.includeSamples, categoryValues: cur.categoryValues })).status).toBe(200);
    expect((await put({ includeSamples: "yes" })).status).toBe(400);
    expect((await put({ jobs: {} })).status).toBe(400);
    expect(await count()).toBe(n0);
  });
});

describe("A hidden column", () => {
  it("adds and removes: one entry each, names only", async () => {
    const cur = (await s.api("GET", "/api/v1/settings")).body as Any;
    expect((await put({ includeSamples: cur.includeSamples, redactColumns: ["email"] })).status).toBe(200);
    const n0 = (await settingsEntries()).length;
    expect(texts(await settingsEntries()).at(-1)).toBe("Column email hidden");
    const r = await put({ includeSamples: cur.includeSamples, redactColumns: ["leads.name"] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const added = texts((await settingsEntries()).slice(n0));
    expect(added.sort()).toEqual(["Column email no longer hidden", "Column leads.name hidden"]);
    // a pattern is written as the admin wrote it
    expect((await put({ includeSamples: cur.includeSamples, redactColumns: ["leads.name", "*.email"] })).status).toBe(200);
    expect(texts(await settingsEntries()).at(-1)).toBe("Column *.email hidden");
  });

  it("the same list, the same list in another order, and an omitted list write nothing", async () => {
    const cur = (await s.api("GET", "/api/v1/settings")).body as Any;
    const n0 = await count();
    expect((await put({ includeSamples: cur.includeSamples, redactColumns: ["*.email", "leads.name"] })).status).toBe(200);
    expect((await put({ includeSamples: cur.includeSamples, redactColumns: ["leads.name", "*.email"] })).status).toBe(200);
    expect((await put({ includeSamples: cur.includeSamples })).status).toBe(200);
    expect(await count()).toBe(n0);
  });

  it("no entry holds a value of a column", async () => {
    const all = JSON.stringify(await runs());
    for (const e of await settingsEntries()) expect(e.text).toMatch(/^(Column \S+ (hidden|no longer hidden)|(Sample values|Category values|Row counts and data checks): (on|off)|Added source .+)$/);
    expect(all).not.toMatch(/@example/);
  });
});

describe("A new source", () => {
  it("PostgreSQL and CSV: one entry each, with the source id and no connection detail", async () => {
    const n0 = (await settingsEntries()).length;
    const pgSrc = await s.api("POST", "/api/v1/sources", fields("Shop"));
    expect(pgSrc.status, JSON.stringify(pgSrc.body)).toBe(201);
    const csvSrc = await csv("Orders", "orders-secret-name.csv");
    expect(csvSrc.status, JSON.stringify(csvSrc.body)).toBe(201);
    const added = (await settingsEntries()).slice(n0);
    expect(texts(added)).toEqual(["Added source Shop (PostgreSQL)", "Added source Orders (CSV)"]);
    expect(added[0]).toMatchObject({ sourceId: (pgSrc.body as Any).id, kind: "settings", status: "ok" });
    expect(added[1]).toMatchObject({ sourceId: (csvSrc.body as Any).id, kind: "settings", status: "ok" });
    const dump = JSON.stringify(await runs()) + s.proc.stdout() + s.proc.stderr();
    for (const c of [PASSWORD, src.hostname + ":" + src.port, "orders-secret-name", "orders.csv"]) expect(dump, c).not.toContain(c);
    const auditDump = JSON.stringify(added);
    for (const c of [PASSWORD, src.hostname, decodeURIComponent(src.username), "pa_src", "postgres://", ".csv"]) expect(auditDump, c).not.toContain(c);
  });

  it("the URL form writes the same text", async () => {
    const n0 = (await settingsEntries()).length;
    const r = await s.api("POST", "/api/v1/sources", { name: "By URL", key: "by_url", type: "postgres", url: SRC_URL, schema: "crm" });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const added = (await settingsEntries()).slice(n0);
    expect(texts(added)).toEqual(["Added source By URL (PostgreSQL)"]);
    expect(JSON.stringify(added)).not.toContain(PASSWORD);
  });

  it("a refused source (unreachable host, bad body, an editor) writes nothing", async () => {
    const n0 = await count();
    const bad = await s.api("POST", "/api/v1/sources", fields("Nowhere", { host: "127.0.0.1", port: 1 }));
    expect(bad.status, JSON.stringify(bad.body)).toBe(422);
    expect((await s.api("POST", "/api/v1/sources", { name: "Broken" })).status).toBe(400);
    expect((await s.api("POST", "/api/v1/sources", fields("By editor"), { token: editor.token })).status).toBe(403);
    expect(await count()).toBe(n0);
  });
});

describe("An access token", () => {
  it("create, revoke, revoke again: two access entries and no secret anywhere", async () => {
    const n0 = (await runs("&kind=access")).length;
    const log0 = s.proc.stdout().length + s.proc.stderr().length;
    const t = await mkToken("Grafana sync", "editor");
    expect(t.status, JSON.stringify(t.body)).toBe(201);
    const { token, id } = t.body as Any;
    expect((await s.api("DELETE", `/api/v1/tokens/${id}`)).status).toBe(204);
    const again = await s.api("DELETE", `/api/v1/tokens/${id}`);
    expect(again.status).toBe(204);
    const added = (await runs("&kind=access")).slice(0, (await runs("&kind=access")).length - n0).reverse();
    expect(texts(added)).toEqual(["Created token Grafana sync (editor)", "Revoked token Grafana sync (editor)"]);
    // the id the caller itself sent in the DELETE path is in the request log; no other line and no entry may hold it
    const log = (s.proc.stdout() + s.proc.stderr()).slice(log0).split("\n").filter((l) => !l.includes('"msg":"request completed"')).join("\n");
    const dump = JSON.stringify(await runs()) + log;
    const secrets = [token as string, (token as string).slice(0, 8), (token as string).slice(-8), sha(token), id as string];
    for (const c of secrets) expect(dump, c).not.toContain(c);
    const reqLog = (s.proc.stdout() + s.proc.stderr()).slice(log0);
    for (const c of [token as string, sha(token)]) expect(reqLog, c).not.toContain(c);
    for (const e of added) {
      expect(e).toMatchObject({ kind: "access", status: "ok", durationMs: 0 });
      expect(e.actor).toBeTruthy();
      expect(e.sql ?? null).toBeNull();
      expect(e.widgetId ?? null).toBeNull();
    }
  });

  it("each role is written as created", async () => {
    for (const role of ["viewer", "admin"]) {
      const t = await mkToken(`pa-${role}-tok`, role);
      expect(t.status, JSON.stringify(t.body)).toBe(201);
      expect(texts(await runs("&kind=access"))[0]).toBe(`Created token pa-${role}-tok (${role})`);
      expect((await s.api("DELETE", `/api/v1/tokens/${(t.body as Any).id}`)).status).toBe(204);
      expect(texts(await runs("&kind=access"))[0]).toBe(`Revoked token pa-${role}-tok (${role})`);
    }
  });

  it("revoking an unknown id and a request with a role above the creator's write nothing", async () => {
    const n0 = await count();
    const missing = await s.api("DELETE", "/api/v1/tokens/00000000-0000-4000-8000-000000000000");
    expect([204, 404]).toContain(missing.status);
    const above = await mkToken("pa-above", "admin", editor.token);
    expect([400, 403]).toContain(above.status);
    expect(await count()).toBe(n0);
  });
});

describe("Failed calls and who reads", () => {
  it("an editor's PUT /settings is 403 and writes nothing", async () => {
    const n0 = await count();
    expect((await put({ includeSamples: true }, editor.token)).status).toBe(403);
    expect(await count()).toBe(n0);
  });

  it("only an admin reads kind=settings", async () => {
    const e = await s.api("GET", "/api/v1/runs?kind=settings", undefined, { token: editor.token });
    expect(e.status).toBe(403);
    const a = await s.api("GET", "/api/v1/runs?kind=settings");
    expect(a.status).toBe(200);
    expect((a.body as Any).runs.length).toBeGreaterThan(0);
    for (const x of (a.body as Any).runs) expect(x.kind).toBe("settings");
  });

  it("an unknown kind lists settings", async () => {
    const r = await s.api("GET", "/api/v1/runs?kind=nope");
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain("Must be generate, edit, run, delete, chat, replace, export, alert, report, notify, job, access or settings.");
  });

  it("no GET /runs dump or log line holds a secret of any change", async () => {
    const dump = JSON.stringify(await runs()) + s.proc.stdout() + s.proc.stderr();
    expect(dump).not.toContain(PASSWORD);
    expect(dump).not.toContain(editor.token);
    expect(dump).not.toContain(sha(editor.token));
    expect(JSON.stringify(await runs())).not.toContain(editor.id);
  });
});

describe("The migration", () => {
  it("the fixture of the store before it migrates, keeps old checksums and accepts a settings entry", async () => {
    const c0 = new pg.Client({ connectionString: DATABASE_URL });
    await resetDatabase();
    await c0.connect();
    let before: Any[];
    try {
      await c0.query(readFileSync(resolve(import.meta.dirname, "fixtures/upgrade/store-0024-v2.sql"), "utf8"));
      before = (await c0.query("SELECT version, checksum FROM public.schema_migrations ORDER BY version")).rows;
    } finally {
      await c0.end();
    }
    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    const after = (await withClient((x) => x.query("SELECT version, checksum FROM schema_migrations ORDER BY version"))).rows as Any[];
    expect(after.map((r) => r.version)).toEqual(migrationVersions());
    expect(after.length).toBeGreaterThan(before.length);
    for (const b of before) expect(after.find((a) => a.version === b.version)?.checksum).toBe(b.checksum);
    const t = await startService({}, { reset: false });
    try {
      expect((await t.api("PUT", "/api/v1/settings", { includeSamples: true })).status).toBe(200);
      const l = (await t.api("GET", "/api/v1/runs?kind=settings")).body as Any;
      expect(texts(l.runs)).toContain("Sample values: on");
    } finally {
      await t.stop();
    }
  }, 180_000);
});
