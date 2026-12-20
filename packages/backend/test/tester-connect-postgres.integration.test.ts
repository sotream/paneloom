import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, KEY, SRC_URL, startService, TOKEN, WRITER_SRC_URL, CHANGING_ROLES, roleUrl, CREATOR_SRC_URL, SUPER_SRC_URL, type Service } from "./api-harness.js";
import { makeCert, type TestCert } from "./certs.js";
import { DATABASE_URL, freePort, spawnCli, waitFor, withClient } from "./helpers.js";
import { openSealed, startFake, type Fake } from "./tester-pg-fakes.js";

/*
 * Black-box tests written by the tester from the specs only (openspec/changes/connect-postgres-structured,
 * connect-postgres-tls-hardening, source-role-warnings; living sources-api, roles, rate-limits). Not fitted to the implementation.
 * A test that shows a difference from the spec is `it.fails("BUG: ...")`.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const DB = new URL(DATABASE_URL);
const target = { host: DB.hostname, port: Number(DB.port || 5432) };
const READER = { database: "pa_src", user: "pa_reader", password: "reader-test-only", schema: "crm" };
/** The field form for the reader of the fixture database; the CI database is reached by a service name, so the mode is explicit. */
const fields = (o: Record<string, unknown> = {}) => ({ host: target.host, port: target.port, ...READER, sslmode: "disable", ...o });
const reg = (name: string, o: Record<string, unknown> = {}) => ({ name, type: "postgres", ...fields(), ...o });
const issues = (r: { body: Any }) => (r.body?.issues ?? []) as { path: string; message: string }[];
const at = (r: { body: Any }, path: string) => issues(r).filter((i) => i.path === path).map((i) => i.message);
const paths = (r: { body: Any }) => issues(r).map((i) => i.path);
const NOT_A_VALUE = "the issue never repeats a value";

const S_BOTH = "Send either url or the separate fields, not both.";
const S_NEITHER = "Send url, or host, database, user and password.";
const S_MODE = "Use verify-full, no-verify or disable.";
const S_URL_MODE = "The sslmode of the URL must be verify-full, no-verify or disable.";
const S_TEST_URL = "Send the separate fields here: host, database, user and password.";
const S_USERPW = "The URL must include a user and a password.";
const S_QUERY = "The URL cannot name a host or certificate files in its query. Send a CA certificate as caCertificate.";
const S_TWO = "The URL has more than one sslmode.";
const S_FRAG = "The URL cannot have a # fragment.";
const S_ESC = "The URL has a character code that is not valid.";
const S_PEM = "The CA certificate must be one or more PEM certificates (-----BEGIN CERTIFICATE-----) and nothing else.";
const S_BIG = "The CA certificate is larger than 512 KB.";
const S_COUNT = "Send at most 256 certificates.";
const S_READ = "One of the certificates could not be read.";
const S_ONLYVF = "A CA certificate is used only with Verify full.";
const S_WRITABLE = "This database user can change data. Use a read-only role.";

const rowCounts = () =>
  withClient(async (c) => {
    const t = await c.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1");
    const out: Record<string, number> = {};
    for (const { table_name } of t.rows) out[table_name] = (await c.query(`SELECT count(*)::int AS n FROM public."${table_name}"`)).rows[0].n;
    return out;
  });
/** Every row of every table of the internal store as text. */
const storeText = () =>
  withClient(async (c) => {
    const t = await c.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'");
    let all = "";
    for (const { table_name } of t.rows) all += (await c.query(`SELECT t::text AS r FROM public."${table_name}" t`)).rows.map((r) => r.r).join("\n");
    return all;
  });
const sourceRow = (id: string) => withClient(async (c) => (await c.query("SELECT * FROM sources WHERE id = $1", [id])).rows[0] as Record<string, Any>);
const storedUrl = async (id: string) => openSealed((await sourceRow(id)).config_ciphertext, KEY, id);
const out = (s: Service) => s.proc.stdout() + s.proc.stderr();

function pem(kind: "key" | "csr"): string {
  const dir = mkdtempSync(join(tmpdir(), "paneloom-tester-"));
  try {
    const args =
      kind === "key"
        ? ["genpkey", "-algorithm", "EC", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-out", join(dir, "o.pem")]
        : ["req", "-new", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-keyout", join(dir, "k.pem"), "-out", join(dir, "o.pem"), "-subj", "/CN=x"];
    execFileSync("openssl", args, { stdio: "ignore" });
    return readFileSync(join(dir, "o.pem"), "utf8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

let s: Service;
let tlsCert: TestCert; // DNS:localhost
let ipCert: TestCert; // IP:127.0.0.1
let otherCa: TestCert;
let plain: Fake; // forwards to the database, which has no TLS
let tlsOpt: Fake; // TLS with tlsCert or plain, forwards to the database
let tlsIp: Fake; // TLS with ipCert or plain
let tlsOnly: Fake; // TLS with tlsCert only
const NONLOCAL = "::ffff:127.0.0.1"; // reaches this machine, but is not one of the three local names

beforeAll(async () => {
  await createFixtures();
  // roles are cluster-wide and pa_src (with their grants) was just recreated, so a previous run's roles can simply be dropped
  await admin(`DROP ROLE IF EXISTS "user-canary"; DROP ROLE IF EXISTS "a@b:c"; DROP ROLE IF EXISTS pa_spaced; DROP ROLE IF EXISTS pa_pct;`);
  await admin(
    `CREATE SCHEMA hidden; CREATE TABLE hidden.t (id int);
     CREATE ROLE "user-canary" LOGIN PASSWORD 'pw-canary-ok'; GRANT USAGE ON SCHEMA crm TO "user-canary"; GRANT SELECT ON ALL TABLES IN SCHEMA crm TO "user-canary";
     CREATE ROLE "a@b:c" LOGIN PASSWORD 'p@ss:w/rd%20#?&=+ ü ''"\\'; GRANT USAGE ON SCHEMA crm TO "a@b:c"; GRANT SELECT ON ALL TABLES IN SCHEMA crm TO "a@b:c";
     CREATE ROLE pa_spaced LOGIN PASSWORD ' sp ace '; GRANT USAGE ON SCHEMA crm TO pa_spaced; GRANT SELECT ON ALL TABLES IN SCHEMA crm TO pa_spaced;
     CREATE ROLE pa_pct LOGIN PASSWORD 'pw@x%'; GRANT USAGE ON SCHEMA crm TO pa_pct; GRANT SELECT ON ALL TABLES IN SCHEMA crm TO pa_pct;`,
    "pa_src",
  );
  tlsCert = makeCert("localhost", "DNS:localhost");
  ipCert = makeCert("ip", "IP:127.0.0.1");
  otherCa = makeCert("other", "DNS:other.example");
  plain = await startFake({ kind: "forward", target });
  tlsOpt = await startFake({ kind: "tls-optional", cert: tlsCert, target });
  tlsIp = await startFake({ kind: "tls-optional", cert: ipCert, target });
  tlsOnly = await startFake({ kind: "tls-only", cert: tlsCert, target });
  s = await startService();
});
afterAll(async () => {
  await s?.stop();
  for (const f of [plain, tlsOpt, tlsIp, tlsOnly]) await f?.close();
});

describe("POST /sources: the two forms", () => {
  it("registers with a URL: 201, exact keys, listed", async () => {
    const r = await s.api("POST", "/api/v1/sources", { name: "CRM url", type: "postgres", key: "crm_url", url: SRC_URL, schema: "crm" });
    expect(r.status).toBe(201);
    // ask-ai-source-select: a postgres view carries tableCount (the connect check wrote it) while it is not null
    expect(Object.keys(r.body).sort()).toEqual(["createdAt", "currency", "hasCaCertificate", "id", "key", "name", "tableCount", "type"]);
    expect(Number.isInteger(r.body.tableCount) && r.body.tableCount >= 0).toBe(true);
    expect(r.body).toMatchObject({ key: "crm_url", type: "postgres", hasCaCertificate: false });
    const list = await s.api("GET", "/api/v1/sources");
    expect(list.body.sources.map((x: Any) => x.id)).toContain(r.body.id);
  });

  // it.fails until secret-key-rotation is merged: a new value is v2.<kid>.<iv>.<data>.
  it.fails("registers with the fields: key derived from the name, schema readable, stored as a sealed URL only", async () => {
    const before = out(s).length;
    const r = await s.api("POST", "/api/v1/sources", { name: "CRM", type: "postgres", ...fields({ user: "user-canary", password: "pw-canary-ok" }) });
    expect(r.status).toBe(201);
    expect(r.body.key).toBe("crm");
    // ask-ai-source-select: a postgres view carries tableCount (the connect check wrote it) while it is not null
    expect(Object.keys(r.body).sort()).toEqual(["createdAt", "currency", "hasCaCertificate", "id", "key", "name", "tableCount", "type"]);
    expect(Number.isInteger(r.body.tableCount) && r.body.tableCount >= 0).toBe(true);
    const schema = await s.api("GET", `/api/v1/sources/${r.body.id}/schema`);
    expect(schema.status).toBe(200);
    expect(JSON.stringify(schema.body)).toContain("leads");
    const text = JSON.stringify(r.body) + JSON.stringify(schema.body) + out(s).slice(before) + (await storeText());
    expect(text).not.toContain("pw-canary");
    expect(text).not.toContain("user-canary");
    const row = await sourceRow(r.body.id);
    expect(String(row.config_ciphertext)).toMatch(/^v2\.[A-Za-z0-9_-]{8}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(row.ca_ciphertext).toBeNull();
  });

  it("both forms is 400 at /url and at every field sent; neither is 400 at /url; nothing stored", async () => {
    const n = (await rowCounts()).sources;
    const a = await s.api("POST", "/api/v1/sources", { name: "B1", type: "postgres", url: SRC_URL, host: "h" });
    expect(a.status).toBe(400);
    expect(a.body.error).toBe("invalid_request");
    expect(at(a, "/url")).toContain(S_BOTH);
    expect(at(a, "/host")).toContain(S_BOTH);
    const b = await s.api("POST", "/api/v1/sources", { name: "B2", type: "postgres", url: SRC_URL, sslmode: "disable" });
    expect(b.status).toBe(400);
    expect(at(b, "/url")).toContain(S_BOTH);
    expect(at(b, "/sslmode")).toContain(S_BOTH);
    const all = await s.api("POST", "/api/v1/sources", { name: "B3", type: "postgres", url: SRC_URL, ...fields() });
    expect(all.status).toBe(400);
    for (const p of ["/url", "/host", "/port", "/database", "/user", "/password", "/sslmode"]) expect(at(all, p), p).toContain(S_BOTH);
    const c = await s.api("POST", "/api/v1/sources", { name: "B4", type: "postgres" });
    expect(c.status).toBe(400);
    expect(at(c, "/url")).toEqual([S_NEITHER]);
    const d = await s.api("POST", "/api/v1/sources", { name: "B5", type: "postgres", schema: "crm" });
    expect(at(d, "/url")).toEqual([S_NEITHER]);
    expect((await rowCounts()).sources).toBe(n);
  });

  it("an incomplete field form: Required. at each missing field", async () => {
    const r = await s.api("POST", "/api/v1/sources", { name: "I", type: "postgres", host: "db.example.com" });
    expect(r.status).toBe(400);
    for (const p of ["/database", "/user", "/password"]) expect(at(r, p), p).toEqual(["Required."]);
    expect(paths(r)).not.toContain("/host");
    // only sslmode makes it a field form too
    const m = await s.api("POST", "/api/v1/sources", { name: "I", type: "postgres", sslmode: "disable" });
    for (const p of ["/host", "/database", "/user", "/password"]) expect(at(m, p), p).toEqual(["Required."]);
  });

  it("invalid bodies are 400 and store nothing", async () => {
    const n = (await rowCounts()).sources;
    const bad: [string, unknown, string?][] = [
      ["key CRM", reg("K", { key: "CRM" })],
      ["empty name", reg("")],
      ["name 81", reg("n".repeat(81))],
      ["name with control", reg("a\u0007b")],
      ["no name", { type: "postgres", ...fields() }],
      ["type mysql", reg("T", { type: "mysql" })],
      ["no type", { name: "T", ...fields() }],
      ["url http", { name: "U", type: "postgres", url: "http://x" }],
      ["extra key", reg("X", { x: 1 })],
      ["port as string", reg("P", { port: "5432" })],
      ["array body", [1]],
      ["null body", null],
    ];
    for (const [label, body] of bad) {
      const r = await s.api("POST", "/api/v1/sources", body);
      expect(r.status, label).toBe(400);
      expect(r.body.error, label).toBe("invalid_request");
    }
    const raw = await s.api("POST", "/api/v1/sources", undefined, { raw: "{not json", headers: { "content-type": "application/json" } });
    expect(raw.status).toBe(400);
    expect(raw.body.error).toBe("invalid_request");
    expect((await rowCounts()).sources).toBe(n);
  });

  it("a name of exactly 80 characters is accepted", async () => {
    const r = await s.api("POST", "/api/v1/sources", reg("N".repeat(80)));
    expect(r.status).toBe(201);
    expect(r.body.name).toBe("N".repeat(80));
  });
});

describe("the field rules (validation only: another field is wrong so nothing connects)", () => {
  // `port: 0` is always refused, so a body with it is a 400 that tells whether the other value was accepted
  const check = (o: Record<string, unknown>) => s.api("POST", "/api/v1/sources", reg("V", { port: 0, ...o }));

  it("accepts the hosts of the spec", async () => {
    const ok = ["db.internal", "my_service", "10.0.0.5", "::1", "[::1]", "DB.Example.com", "db.example.com.", "a".repeat(63) + ".b", `${"a".repeat(63)}.`.repeat(3) + "a".repeat(61), "2001:db8::1", "[2001:db8::1]", "x"];
    for (const host of ok) {
      expect(host.replace(/\.$/, "").length <= 253).toBe(true);
      const r = await check({ host });
      expect(r.status, host).toBe(400);
      expect(at(r, "/port"), host).not.toEqual([]);
      expect(at(r, "/host"), host).toEqual([]);
    }
  });

  it("refuses the hosts of the spec at /host with a sentence that does not repeat the host", async () => {
    const bad = ["postgres://h", "user@h", "h/x", "h?x", "h#x", "h:5432", "127.1", "0x7f.1", "a..b", "-a.b", "a-.b", "fe80::1%eth0", "/var/run/postgresql", "/tmp", "db.exämple.com", "", " h", "h ", "h\tx", "a".repeat(64) + ".b", "a".repeat(254), "db.example.com..", "[::1", "1.2.3.4.5", ".a"];
    for (const host of bad) {
      const r = await s.api("POST", "/api/v1/sources", reg("V", { host }));
      expect(r.status, JSON.stringify(host)).toBe(400);
      expect(at(r, "/host").length, JSON.stringify(host)).toBeGreaterThan(0);
      if (host.length > 3) expect(JSON.stringify(r.body), NOT_A_VALUE).not.toContain(host);
    }
    const num = await s.api("POST", "/api/v1/sources", reg("V", { host: 5 }));
    expect(at(num, "/host").length).toBeGreaterThan(0);
  });

  it("a 253-character name is accepted and 254 refused", async () => {
    const h253 = [61, 63, 63, 63].map((n) => "a".repeat(n)).join(".");
    expect(h253.length).toBe(253);
    expect(at(await check({ host: h253 }), "/host")).toEqual([]);
    expect(at(await check({ host: `b${h253}` }), "/host").length).toBeGreaterThan(0);
  });

  it("ports: 0, 65536, a string, a fraction, negative, null are refused; 1 and 65535 accepted", async () => {
    for (const port of [0, 65536, "5432", 5432.5, -1, null, 1e10]) {
      const r = await s.api("POST", "/api/v1/sources", reg("V", { port }));
      expect(r.status, String(port)).toBe(400);
      expect(at(r, "/port").length, String(port)).toBeGreaterThan(0);
    }
    for (const port of [1, 65535]) {
      const r = await s.api("POST", "/api/v1/sources", reg("V", { port, database: "a/b" }));
      expect(r.status).toBe(400);
      expect(at(r, "/port"), String(port)).toEqual([]);
    }
  });

  it("database: the refused characters, . and .., empty, 64 characters and a control character are 400; my db and 63 are accepted", async () => {
    for (const database of ["a/b", "a?b", "a#b", "a;b", "a:b", "a@b", "a&b", "a=b", "a+b", "a$b", "a,b", ".", "..", "", "d".repeat(64), "a\nb", "a\u0000b"]) {
      const r = await s.api("POST", "/api/v1/sources", reg("V", { database }));
      expect(r.status, JSON.stringify(database)).toBe(400);
      expect(at(r, "/database").length, JSON.stringify(database)).toBeGreaterThan(0);
    }
    for (const database of ["my db", "d".repeat(63), "база", "a.b", "a%b", "a'b"]) expect(at(await check({ database }), "/database"), database).toEqual([]);
  });

  it("user: empty, 64 characters and a control character are 400; 63 characters and any other character are accepted", async () => {
    for (const user of ["", "u".repeat(64), "a\u0001b", "a\u007fb"]) expect(at(await s.api("POST", "/api/v1/sources", reg("V", { user })), "/user").length, JSON.stringify(user)).toBeGreaterThan(0);
    for (const user of ["u".repeat(63), "a@b:c/d?e#f", "користувач", " lead"]) expect(at(await check({ user }), "/user"), user).toEqual([]);
  });

  it("password: empty, 1025 characters and a NUL are 400; 1024 characters and spaces are accepted", async () => {
    for (const password of ["", "p".repeat(1025), "a\u0000b"]) expect(at(await s.api("POST", "/api/v1/sources", reg("V", { password })), "/password").length, JSON.stringify(password).slice(0, 20)).toBeGreaterThan(0);
    for (const password of ["p".repeat(1024), " ", "\t\n"]) expect(at(await check({ password }), "/password")).toEqual([]);
  });

  it("schema: empty, 64 characters and a NUL are 400 at /schema", async () => {
    for (const schema of ["", "s".repeat(64), "a\u0000b", 5]) expect(at(await s.api("POST", "/api/v1/sources", reg("V", { schema })), "/schema").length, JSON.stringify(schema)).toBeGreaterThan(0);
  });

  it("sslmode vocabulary: only verify-full, no-verify and disable (case sensitive)", async () => {
    for (const sslmode of ["require", "prefer", "verify-ca", "allow", "VERIFY-FULL", "Disable", "", 5, null]) {
      const r = await s.api("POST", "/api/v1/sources", reg("V", { sslmode }));
      expect(r.status, String(sslmode)).toBe(400);
      expect(at(r, "/sslmode"), String(sslmode)).toEqual([S_MODE]);
    }
    for (const sslmode of ["disable", "no-verify", "verify-full"]) expect(at(await check({ sslmode }), "/sslmode")).toEqual([]);
  });

  it("the same field rules apply to POST /sources/test", async () => {
    const r = await s.api("POST", "/api/v1/sources/test", fields({ host: "h/x", port: 0, sslmode: "require", database: "..", user: "", password: "" }));
    expect(r.status).toBe(400);
    for (const p of ["/host", "/port", "/sslmode", "/database", "/user", "/password"]) expect(at(r, p).length, p).toBeGreaterThan(0);
  });

  it("the password is not in a message", async () => {
    const r = await s.api("POST", "/api/v1/sources", reg("V", { password: "pw-canary-1", port: 0, host: "x/y" }));
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).not.toContain("pw-canary-1");
    const t = await s.api("POST", "/api/v1/sources/test", fields({ password: "pw-canary-1", port: 0, host: "x/y" }));
    expect(JSON.stringify(t.body)).not.toContain("pw-canary-1");
    expect(out(s)).not.toContain("pw-canary-1");
  });
});

describe("connections that work", () => {
  it("characters that need encoding: the user a@b:c and a password full of URL characters", async () => {
    const r = await s.api("POST", "/api/v1/sources", reg("Enc", { user: "a@b:c", password: `p@ss:w/rd%20#?&=+ ü '"\\` }));
    expect(r.status).toBe(201);
  });

  it("the password is not trimmed", async () => {
    expect((await s.api("POST", "/api/v1/sources/test", fields({ user: "pa_spaced", password: " sp ace " }))).status).toBe(200);
    const t = await s.api("POST", "/api/v1/sources/test", fields({ user: "pa_spaced", password: "sp ace" }));
    expect(t.status).toBe(422);
    expect(t.body.reason).toBe("auth_failed");
  });

  it("a database name with a space connects (my db)", async () => {
    await admin(`DROP DATABASE IF EXISTS "my db" WITH (FORCE)`);
    await admin(`CREATE DATABASE "my db"`);
    await admin(`GRANT CONNECT ON DATABASE "my db" TO pa_reader`);
    const r = await s.api("POST", "/api/v1/sources/test", fields({ database: "my db", schema: "public" }));
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(true);
    await admin(`DROP DATABASE IF EXISTS "my db" WITH (FORCE)`);
  });

  it("an IPv6 host in brackets and without", async () => {
    for (const host of ["::1", "[::1]"]) {
      const r = await s.api("POST", "/api/v1/sources/test", fields({ host, port: plain.port, sslmode: "disable" }));
      expect(r.status, host).toBe(200);
    }
  });
});

describe("POST /sources/test", () => {
  it("a working connection: 200 { ok, tables } and nothing stored", async () => {
    const before = await rowCounts();
    const list = await s.api("GET", "/api/v1/sources");
    const r = await s.api("POST", "/api/v1/sources/test", fields());
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true, tables: 2 }); // crm.leads and the view crm.slow
    expect(await rowCounts()).toEqual(before);
    expect((await s.api("GET", "/api/v1/sources")).body).toEqual(list.body);
  });

  it("type postgres is allowed, another type is 400", async () => {
    expect((await s.api("POST", "/api/v1/sources/test", { type: "postgres", ...fields() })).status).toBe(200);
    expect((await s.api("POST", "/api/v1/sources/test", { type: "csv", ...fields() })).status).toBe(400);
  });

  it("the URL form is not accepted, alone or with the fields, before any connection", async () => {
    const before = plain.connections;
    const url = `postgres://pa_reader:reader-test-only@127.0.0.1:${plain.port}/pa_src?sslmode=disable`;
    for (const body of [{ url }, { url, ...fields({ host: "127.0.0.1", port: plain.port }) }]) {
      const r = await s.api("POST", "/api/v1/sources/test", body);
      expect(r.status).toBe(400);
      expect(r.body.error).toBe("invalid_request");
      expect(at(r, "/url")).toEqual([S_TEST_URL]);
    }
    expect(plain.connections).toBe(before);
  });

  it("name, key, currency and other keys are Unknown key.", async () => {
    for (const [k, v] of [["name", "N"], ["key", "k"], ["currency", "EUR"], ["x", 1]] as const) {
      const r = await s.api("POST", "/api/v1/sources/test", { ...fields(), [k]: v });
      expect(r.status, k).toBe(400);
      expect(at(r, `/${k}`), k).toEqual(["Unknown key."]);
    }
  });

  it("methods other than POST are 405", async () => {
    for (const m of ["GET", "PUT", "PATCH", "DELETE"]) expect((await s.api(m, "/api/v1/sources/test")).status, m).toBe(405);
  });

  it("needs a credential", async () => {
    expect((await s.api("POST", "/api/v1/sources/test", fields(), { token: null })).status).toBe(401);
  });

  it("one info log line per probe with actor, outcome, reason and duration, and no value of the request", async () => {
    const before = s.proc.stdout().length;
    await s.api("POST", "/api/v1/sources/test", fields({ user: "user-canary", password: "pw-canary-9", port: 1, host: "127.0.0.1" }));
    await new Promise((r) => setTimeout(r, 300));
    const fresh = s.proc.stdout().slice(before).split("\n").filter(Boolean);
    const probe = fresh.filter((l) => /source test/i.test(l));
    expect(probe.length).toBe(1);
    const line = JSON.parse(probe[0]!);
    expect(line.level === 30 || line.level === "info").toBe(true);
    expect(JSON.stringify(line)).toContain("host_unreachable");
    for (const l of fresh) {
      expect(l).not.toContain("user-canary");
      expect(l).not.toContain("pw-canary-9");
    }
  });

  it("nothing leaks: canaries and the word postgres are in neither the answer nor the log", async () => {
    const before = out(s).length;
    const r = await s.api("POST", "/api/v1/sources/test", { host: "127.0.0.1", port: 1, database: "db-canary", user: "user-canary", password: "pw-canary-9", sslmode: "disable" });
    expect(r.status).toBe(422);
    const text = JSON.stringify(r.body) + out(s).slice(before);
    for (const c of ["db-canary", "user-canary", "pw-canary-9", "postgres"]) expect(text, c).not.toContain(c);
  });

  it("a probe leaves no trace of its values in the store, success or failure", async () => {
    const before = await rowCounts();
    await s.api("POST", "/api/v1/sources/test", fields({ user: "user-canary", password: "pw-canary-ok" }));
    await s.api("POST", "/api/v1/sources/test", fields({ user: "user-canary", password: "pw-canary-bad" }));
    expect(await rowCounts()).toEqual(before);
    const text = await storeText();
    expect(text).not.toContain("pw-canary-bad");
  });

  it("a role that can change data is refused as a registration is", async () => {
    const r = await s.api("POST", "/api/v1/sources/test", fields({ user: "pa_writer", password: "writer-src-test-only" }));
    expect(r.status).toBe(422);
    expect(r.body).toEqual({ error: "source_role_writable", message: S_WRITABLE });
  });
});

describe("failure reasons", () => {
  const expectReason = (r: { status: number; body: Any }, reason: string, label = reason) => {
    expect(r.status, label).toBe(422);
    expect(Object.keys(r.body).sort(), label).toEqual(["error", "message", "reason"]);
    expect(r.body.error, label).toBe("source_unreachable");
    expect(r.body.reason, label).toBe(reason);
  };
  const both = async (body: Record<string, unknown>, reason: string, label: string) => {
    expectReason(await s.api("POST", "/api/v1/sources/test", body), reason, `test: ${label}`);
    expectReason(await s.api("POST", "/api/v1/sources", { name: `R ${label}`, type: "postgres", ...body }), reason, `register: ${label}`);
  };

  it("wrong password, unknown database, closed port, unknown schema, schema without USAGE (fields, both routes)", async () => {
    const n = (await rowCounts()).sources;
    await both(fields({ password: "wrong-password" }), "auth_failed", "password");
    await both(fields({ database: "no_such_db" }), "database_missing", "database");
    await both(fields({ host: "127.0.0.1", port: 1 }), "host_unreachable", "port");
    await both(fields({ schema: "nope" }), "schema_missing", "schema");
    await both(fields({ schema: "hidden" }), "schema_missing", "usage");
    expect((await rowCounts()).sources).toBe(n);
  });

  it("the URL form of a registration gives the same reasons", async () => {
    const u = (o: { pw?: string; port?: number; schema?: string }) => ({
      name: "Rurl", type: "postgres", url: `postgres://pa_reader:${o.pw ?? "reader-test-only"}@127.0.0.1:${o.port ?? plain.port}/pa_src?sslmode=disable`, schema: o.schema ?? "crm",
    });
    expectReason(await s.api("POST", "/api/v1/sources", u({ pw: "wrong" })), "auth_failed");
    expectReason(await s.api("POST", "/api/v1/sources", u({ port: 1 })), "host_unreachable");
    expectReason(await s.api("POST", "/api/v1/sources", u({ schema: "nope" })), "schema_missing");
  });

  it("every failure has the same message", async () => {
    const msgs = new Set<string>();
    for (const o of [{ password: "wrong" }, { database: "no_such_db" }, { host: "127.0.0.1", port: 1 }, { schema: "nope" }]) msgs.add((await s.api("POST", "/api/v1/sources/test", fields(o))).body.message);
    expect(msgs.size).toBe(1);
  });

  it("a server without TLS reached by an address that is not local: ssl_unsupported for verify-full, no-verify and the default; disable connects", async () => {
    const f = (o: Record<string, unknown>) => fields({ host: NONLOCAL, port: plain.port, ...o });
    for (const sslmode of ["verify-full", "no-verify", undefined]) await both(f({ sslmode }), "ssl_unsupported", String(sslmode));
    expect((await s.api("POST", "/api/v1/sources/test", f({ sslmode: "disable" }))).status).toBe(200);
    const reg201 = await s.api("POST", "/api/v1/sources", { name: "Explicit disable", type: "postgres", ...f({ sslmode: "disable" }) });
    expect(reg201.status).toBe(201);
    expect(await storedUrl(reg201.body.id)).toContain("sslmode=disable");
  });

  it("the local names default to plaintext: localhost, 127.0.0.1, [::1], LOCALHOST, localhost.", async () => {
    for (const host of ["localhost", "127.0.0.1", "[::1]", "::1", "LOCALHOST", "localhost."]) {
      const r = await s.api("POST", "/api/v1/sources/test", fields({ host, port: plain.port, sslmode: undefined }));
      expect(r.status, host).toBe(200);
    }
    // and to the TLS server they use no TLS
    const ssl = tlsOpt.sslRequests;
    expect((await s.api("POST", "/api/v1/sources/test", fields({ host: "localhost", port: tlsOpt.port, sslmode: undefined }))).status).toBe(200);
    expect(tlsOpt.sslRequests).toBe(ssl);
  });

  it("explicit verify-full and disable to localhost are accepted", async () => {
    expect((await s.api("POST", "/api/v1/sources/test", fields({ host: "localhost", port: plain.port, sslmode: "disable" }))).status).toBe(200);
    expectReason(await s.api("POST", "/api/v1/sources/test", fields({ host: "localhost", port: plain.port, sslmode: "verify-full" })), "ssl_unsupported");
  });

  it("a server that accepts only TLS: disable is ssl_required, no-verify connects, verify-full without a CA is certificate_untrusted, with the CA connects", async () => {
    const f = (o: Record<string, unknown>) => fields({ host: "localhost", port: tlsOnly.port, ...o });
    await both(f({ sslmode: "disable" }), "ssl_required", "disable");
    expect((await s.api("POST", "/api/v1/sources/test", f({ sslmode: "no-verify" }))).status).toBe(200);
    await both(f({ sslmode: "verify-full" }), "certificate_untrusted", "verify-full");
    expect((await s.api("POST", "/api/v1/sources/test", f({ sslmode: "verify-full", caCertificate: tlsCert.cert }))).status).toBe(200);
    const r = await s.api("POST", "/api/v1/sources", { name: "Tls only", type: "postgres", ...f({ sslmode: "verify-full", caCertificate: tlsCert.cert }) });
    expect(r.status).toBe(201);
    expect(r.body.hasCaCertificate).toBe(true);
    // a query on the stored source runs through the pool with the stored CA
    expect((await s.api("GET", `/api/v1/sources/${r.body.id}/schema`)).status).toBe(200);
  });

  it("a remote host with TLS defaults to verification: certificate_untrusted without a CA, success with it and verify-full stored", async () => {
    // the certificate names localhost, so with the CA the name check passes only for localhost: a CA forces verify-full there too
    await both(fields({ host: NONLOCAL, port: tlsOpt.port, sslmode: undefined }), "certificate_untrusted", "remote default");
    const r = await s.api("POST", "/api/v1/sources", { name: "Ca default", type: "postgres", ...fields({ host: "localhost", port: tlsOpt.port, sslmode: undefined, caCertificate: tlsCert.cert }) });
    expect(r.status).toBe(201);
    expect(await storedUrl(r.body.id)).toContain("sslmode=verify-full");
  });

  it("a CA certificate with localhost and no sslmode means verify-full (a CA of another authority is refused)", async () => {
    await both(fields({ host: "localhost", port: tlsOpt.port, sslmode: undefined, caCertificate: otherCa.cert }), "certificate_untrusted", "localhost + other CA");
  });

  it("the right CA for an address the certificate does not name is certificate_untrusted; an IP SAN connects", async () => {
    await both(fields({ host: "127.0.0.1", port: tlsOpt.port, sslmode: "verify-full", caCertificate: tlsCert.cert }), "certificate_untrusted", "name mismatch");
    expect((await s.api("POST", "/api/v1/sources/test", fields({ host: "127.0.0.1", port: tlsIp.port, sslmode: "verify-full", caCertificate: ipCert.cert }))).status).toBe(200);
  });

  it("no-verify to a TLS server connects and is stored as no-verify", async () => {
    const r = await s.api("POST", "/api/v1/sources", { name: "No verify", type: "postgres", ...fields({ host: NONLOCAL, port: tlsOpt.port, sslmode: "no-verify" }) });
    expect(r.status).toBe(201);
    expect(await storedUrl(r.body.id)).toContain("sslmode=no-verify");
  });

  it("a TLS handshake error (ERR_SSL_WRONG_VERSION_NUMBER) is ssl_failed", async () => {
    const bad = await startFake({ kind: "bad-tls" });
    try {
      await both(fields({ host: "127.0.0.1", port: bad.port, sslmode: "no-verify" }), "ssl_failed", "bad tls");
    } finally {
      await bad.close();
    }
  });

  it("server errors are classified by their SQLSTATE and, for SSL, their text", async () => {
    const cases: [string, string, string][] = [
      ["28P01", 'password authentication failed for user "x"', "auth_failed"],
      ["28000", 'role "x" is not permitted to log in', "auth_failed"],
      ["28000", 'pg_hba.conf rejects connection for host "1.2.3.4", user "x", database "d", no encryption', "ssl_required"],
      ["28000", "SSL off", "ssl_required"],
      ["28P01", "SSL/TLS required", "ssl_required"],
      ["3D000", 'database "d" does not exist', "database_missing"],
      ["42501", 'permission denied for database "d"', "auth_failed"],
      ["53300", "sorry, too many clients already", "other"],
      ["57P03", "the database system is starting up", "other"],
      ["08P01", "invalid startup packet", "other"],
      ["XX000", "something odd", "other"],
    ];
    for (const [code, message, reason] of cases) {
      const f = await startFake({ kind: "error", code, message });
      try {
        const r = await s.api("POST", "/api/v1/sources/test", fields({ host: "127.0.0.1", port: f.port, sslmode: "disable" }));
        expectReason(r, reason, `${code} ${message}`);
        expect(JSON.stringify(r.body)).not.toContain(message);
      } finally {
        await f.close();
      }
    }
  });

  it("a server that never answers: 422 other within 21 seconds", async () => {
    const silent = await startFake({ kind: "silent" });
    try {
      const t0 = Date.now();
      const r = await s.api("POST", "/api/v1/sources/test", fields({ host: "127.0.0.1", port: silent.port, sslmode: "disable" }));
      expect(Date.now() - t0).toBeLessThan(21_000);
      expectReason(r, "other");
    } finally {
      await silent.close();
    }
  }, 40_000);

  it("after a probe of a server that never answers, the listener sees the connection closed", async () => {
    const silent = await startFake({ kind: "silent" });
    try {
      await s.api("POST", "/api/v1/sources/test", fields({ host: "127.0.0.1", port: silent.port, sslmode: "disable" }));
      await waitFor(async () => silent.connections > 0 && silent.closed >= silent.connections, 5000);
    } finally {
      await silent.close();
    }
  }, 40_000);

  it("no failure body holds the host, port, user, database, password or the certificate", async () => {
    const bodies: string[] = [];
    bodies.push(JSON.stringify((await s.api("POST", "/api/v1/sources/test", fields({ host: "localhost", port: tlsOnly.port, sslmode: "verify-full", user: "user-canary", password: "pw-canary-x", database: "db-canary" }))).body));
    bodies.push(JSON.stringify((await s.api("POST", "/api/v1/sources/test", fields({ host: "localhost", port: tlsOnly.port, sslmode: "verify-full", caCertificate: otherCa.cert }))).body));
    for (const b of bodies) for (const c of ["user-canary", "pw-canary-x", "db-canary", "localhost", String(tlsOnly.port), "BEGIN CERTIFICATE", otherCa.cert.split("\n")[1]!]) expect(b, c).not.toContain(c);
  });
});

describe("the URL form is checked", () => {
  const post = (url: string) => s.api("POST", "/api/v1/sources", { name: "U", type: "postgres", url });
  const refused = async (url: string, sentence?: string) => {
    const before = plain.connections;
    const r = await post(url);
    expect(r.status, url).toBe(400);
    expect(at(r, "/url").length, url).toBeGreaterThan(0);
    if (sentence) expect(at(r, "/url"), url).toEqual([sentence]);
    expect(JSON.stringify(r.body), url).not.toContain("pw-canary");
    expect(plain.connections, `${url} made a connection`).toBe(before);
  };
  const P = () => `127.0.0.1:${plain.port}`;

  it("no password, an empty one, no user", async () => {
    for (const u of [`postgres://u@${P()}/db`, `postgres://u:@${P()}/db`, `postgres://:pw-canary@${P()}/db`]) await refused(u, S_USERPW);
  });

  it("sockets", async () => {
    for (const u of ["postgres://u:pw-canary@%2Fvar%2Frun%2Fpostgresql/db", "postgres://u:pw-canary@h/db?host=/var/run/postgresql", "postgres://u:pw-canary@/db", "postgres://u:pw-canary@%2Ftmp/db"]) await refused(u);
  });

  it("host and file parameters", async () => {
    for (const q of ["sslrootcert=/etc/passwd", "sslcert=/x", "sslkey=/x", "sslcrl=/x", "hostaddr=127.0.0.1", "host=h2"]) await refused(`postgres://u:pw-canary@${P()}/db?${q}`, S_QUERY);
  });

  it("the host rule applies to a URL", async () => {
    for (const u of ["postgres://u:pw-canary@db.exämple.com/x", "postgres://u:pw-canary@h..x/db", "postgres://u:pw-canary@127.1/db", "postgres://u:pw-canary@-a.b/db"]) await refused(u);
  });

  it("a fragment", async () => {
    for (const u of [`postgres://u:pw-canary@${P()}/x#a`, `postgres://u:pw-canary@${P()}/x?sslmode=disable#a`, `postgres://u:pw-canary@${P()}/x#`]) await refused(u, S_FRAG);
  });

  it("two modes", async () => {
    for (const q of ["sslmode=verify-full&sslmode=disable", "sslmode=disable&sslmode=disable"]) await refused(`postgres://u:pw-canary@${P()}/x?${q}`, S_TWO);
  });

  it("a mode outside the three", async () => {
    for (const m of ["require", "prefer", "verify-ca", "allow", "VERIFY-FULL", ""]) await refused(`postgres://u:pw-canary@${P()}/x?sslmode=${m}`, S_URL_MODE);
  });

  it("a bad percent escape is 400, never 500", async () => {
    for (const u of [`postgres://u:p%zz@${P()}/db`, `postgres://u%:pw-canary@${P()}/db`, `postgres://u:pw-canary@${P()}/db%`, `postgres://u:pw-canary@h%zz/db`]) await refused(u, S_ESC);
  });

  it("another scheme", async () => {
    for (const u of [`mysql://u:pw-canary@${P()}/db`, `http://u:pw-canary@${P()}/db`, "postgres:/x", "not a url", ""]) await refused(u);
  });

  it("a URL with extra parameters is accepted; the URL forms default to the local rule", async () => {
    const ok = await post(`postgresql://pa_reader:reader-test-only@127.0.0.1:${plain.port}/pa_src?sslmode=disable&application_name=a`);
    // schema public is empty for the reader: still a connection
    expect(ok.status).toBe(201);
    const local = await post(`postgres://pa_reader:reader-test-only@localhost:${plain.port}/pa_src`);
    expect(local.status).toBe(201);
    const u = await storedUrl(local.body.id);
    expect(u.match(/sslmode=/g)?.length).toBe(1);
    expect(u).toContain("sslmode=disable");
    expect(u.startsWith(`postgres://pa_reader:reader-test-only@localhost:${plain.port}/pa_src`)).toBe(true);
    const v6 = await post(`postgres://pa_reader:reader-test-only@[::1]:${plain.port}/pa_src?application_name=a`);
    expect(v6.status).toBe(201);
    expect(await storedUrl(v6.body.id)).toContain("sslmode=disable");
  });

  it("a remote URL without a mode asks for verification (ssl_unsupported against a server without TLS), also with an empty query", async () => {
    for (const q of ["", "?"]) {
      const r = await post(`postgres://pa_reader:reader-test-only@[${NONLOCAL}]:${plain.port}/pa_src${q}`);
      expect(r.status, q).toBe(422);
      expect(r.body.reason, q).toBe("ssl_unsupported");
    }
  });

  it("a URL that names no-verify keeps it once; the rest of the URL is kept as written", async () => {
    const r = await post(`postgres://pa_pct:pw%40x%25@[${NONLOCAL}]:${tlsOpt.port}/pa_src?sslmode=no-verify`);
    expect(r.status).toBe(201);
    const u = await storedUrl(r.body.id);
    expect(u.match(/sslmode=/g)?.length).toBe(1);
    expect(u).toContain("pa_pct:pw%40x%25@");
  });
});

describe("caCertificate", () => {
  const ca = (caCertificate: unknown, o: Record<string, unknown> = {}) =>
    s.api("POST", "/api/v1/sources", { name: "Ca", type: "postgres", ...fields({ host: "localhost", port: tlsOpt.port, sslmode: undefined, caCertificate, ...o }) });
  const refusedWith = async (value: unknown, sentence: string, o: Record<string, unknown> = {}) => {
    const n = (await rowCounts()).sources;
    const r = await ca(value, o);
    expect(r.status).toBe(400);
    expect(at(r, "/caCertificate")).toEqual([sentence]);
    expect((await rowCounts()).sources).toBe(n);
    return r;
  };
  const bundle = (n: number) => Array.from({ length: n }, (_, i) => (i === 0 ? tlsCert.cert : [otherCa.cert, ipCert.cert][i % 2]!)).join("");

  it("one certificate, \\r\\n with a blank line after it, and a bundle of 3 are accepted", async () => {
    for (const v of [tlsCert.cert, tlsCert.cert.replace(/\n/g, "\r\n") + "\r\n", bundle(3)]) {
      const r = await ca(v);
      expect(r.status).toBe(201);
      expect(r.body.hasCaCertificate).toBe(true);
    }
  });

  // it.fails until secret-key-rotation is merged: a new value is v2.<kid>.<iv>.<data>.
  it.fails("the stored value is sealed with <id>:ca and normalised", async () => {
    const r = await ca(tlsCert.cert.replace(/\n/g, "\r\n") + "\r\n\r\n");
    expect(r.status).toBe(201);
    const row = await sourceRow(r.body.id);
    expect(String(row.ca_ciphertext)).toMatch(/^v2\.[A-Za-z0-9_-]{8}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    const opened = openSealed(row.ca_ciphertext, KEY, `${r.body.id}:ca`);
    expect(opened).toBe(tlsCert.cert.trim() + "\n");
    expect(() => openSealed(row.ca_ciphertext, KEY, r.body.id)).toThrow();
    expect(await storeText()).not.toContain("BEGIN CERTIFICATE");
  });

  it("the same certificate twice gives two different ciphertexts", async () => {
    const a = await ca(tlsCert.cert);
    const b = await ca(tlsCert.cert);
    expect((await sourceRow(a.body.id)).ca_ciphertext).not.toBe((await sourceRow(b.body.id)).ca_ciphertext);
  });

  it("a bundle of 100, of exactly 256, and 256 certificates of exactly 524288 characters are accepted and all stored", async () => {
    for (const v of [bundle(100), bundle(256)]) {
      const r = await ca(v);
      expect(r.status).toBe(201);
      const opened = openSealed((await sourceRow(r.body.id)).ca_ciphertext, KEY, `${r.body.id}:ca`);
      expect(opened.match(/BEGIN CERTIFICATE/g)?.length).toBe(v.match(/BEGIN CERTIFICATE/g)?.length);
    }
    const b = bundle(256);
    const exact = b + "\n".repeat(524288 - b.length);
    expect(exact.length).toBe(524288);
    const r = await ca(exact);
    expect(r.status).toBe(201);
  });

  it("257 certificates and 524289 characters are refused with their sentences", async () => {
    await refusedWith(bundle(257), S_COUNT);
    const b = bundle(256);
    await refusedWith(b + "\n".repeat(524289 - b.length), S_BIG);
  });

  it("the checks run in order: size before structure, count before reading", async () => {
    await refusedWith("x".repeat(524289), S_BIG);
    const unreadable = "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n";
    await refusedWith(unreadable.repeat(257), S_COUNT);
  });

  it("invalid values: private key, text before, an unreadable body, empty, a number, a CSR, another label, a path", async () => {
    const key = pem("key");
    const r = await refusedWith(key, S_PEM);
    for (const line of key.split("\n").slice(1, 3)) expect(JSON.stringify(r.body) + out(s)).not.toContain(line);
    await refusedWith(`hello\n${tlsCert.cert}`, S_PEM);
    await refusedWith(`${tlsCert.cert}trailer`, S_PEM);
    await refusedWith("-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----", S_READ);
    await refusedWith("", S_PEM);
    await refusedWith(5, S_PEM);
    await refusedWith(pem("csr"), S_PEM);
    await refusedWith(tlsCert.cert.replace(/CERTIFICATE/g, "TRUSTED CERTIFICATE"), S_PEM);
    await refusedWith("/etc/ssl/certs/ca-certificates.crt", S_PEM);
    await refusedWith(tlsCert.key + tlsCert.cert, S_PEM);
  });

  it("with no-verify or disable it is refused", async () => {
    await refusedWith(tlsCert.cert, S_ONLYVF, { sslmode: "no-verify" });
    await refusedWith(tlsCert.cert, S_ONLYVF, { sslmode: "disable" });
    const t = await s.api("POST", "/api/v1/sources/test", fields({ host: "localhost", port: tlsOpt.port, sslmode: "no-verify", caCertificate: tlsCert.cert }));
    expect(at(t, "/caCertificate")).toEqual([S_ONLYVF]);
  });

  it("in the URL form too", async () => {
    const r = await s.api("POST", "/api/v1/sources", { name: "Ca url", type: "postgres", url: `postgres://pa_reader:reader-test-only@localhost:${tlsOpt.port}/pa_src`, schema: "crm", caCertificate: tlsCert.cert });
    expect(r.status).toBe(201);
    expect(r.body.hasCaCertificate).toBe(true);
    expect(await storedUrl(r.body.id)).toContain("sslmode=verify-full");
  });

  it("the body limit: 1048577 bytes is 413, a body holding a 524288-character value is not", async () => {
    const big = `{"name":"${"a".repeat(1048577 - 11)}"}`;
    expect(Buffer.byteLength(big)).toBe(1048577);
    const r = await s.api("POST", "/api/v1/sources", undefined, { raw: big, headers: { "content-type": "application/json" } });
    expect(r.status).toBe(413);
    expect(r.body.error).toBe("payload_too_large");
    const v = "x".repeat(524288);
    expect((await ca(v)).status).toBe(400);
  });

  it("the list says hasCaCertificate and never holds the certificate; a csv source has no such key", async () => {
    const csv = await s.api("POST", "/api/v1/sources/csv?name=Ca%20csv", undefined, { raw: "a,b\n1,2\n", headers: { "content-type": "text/csv" } });
    expect(csv.status).toBe(201);
    expect(csv.body).not.toHaveProperty("hasCaCertificate");
    const list = await s.api("GET", "/api/v1/sources");
    const text = JSON.stringify(list.body);
    expect(text).not.toContain("BEGIN CERTIFICATE");
    expect(text).not.toContain(tlsCert.cert.split("\n")[1]!);
    const pg = list.body.sources.filter((x: Any) => x.type === "postgres");
    expect(pg.some((x: Any) => x.hasCaCertificate === true)).toBe(true);
    expect(pg.some((x: Any) => x.hasCaCertificate === false)).toBe(true);
    expect(list.body.sources.find((x: Any) => x.id === csv.body.id)).not.toHaveProperty("hasCaCertificate");
    expect((await sourceRow(csv.body.id)).ca_ciphertext).toBeNull();
    const one = await s.api("GET", `/api/v1/sources/${pg.find((x: Any) => x.hasCaCertificate).id}`);
    expect(one.body.hasCaCertificate).toBe(true);
  });

  it("a ciphertext moved to another row or column makes the source fail with 500 and secret_decrypt_failed", async () => {
    const a = await ca(tlsCert.cert);
    const b = await ca(tlsCert.cert);
    const rowA = await sourceRow(a.body.id);
    const rowB = await sourceRow(b.body.id);
    await withClient((c) => c.query("UPDATE sources SET ca_ciphertext = $1 WHERE id = $2", [rowA.ca_ciphertext, b.body.id]));
    let before = out(s).length;
    let r = await s.api("GET", `/api/v1/sources/${b.body.id}/schema`);
    expect(r.status).toBe(500);
    expect(r.body).toEqual({ error: "internal_error" });
    let log = out(s).slice(before);
    expect(log).toContain(b.body.id);
    expect(log).toContain("secret_decrypt_failed");
    expect(log).not.toContain("BEGIN CERTIFICATE");
    await withClient((c) => c.query("UPDATE sources SET ca_ciphertext = $1, config_ciphertext = $1 WHERE id = $2", [rowB.ca_ciphertext, b.body.id]));
    before = out(s).length;
    r = await s.api("GET", `/api/v1/sources/${b.body.id}/schema`);
    expect(r.status).toBe(500);
    log = out(s).slice(before);
    expect(log).toContain("secret_decrypt_failed");
    expect(log).not.toContain("pa_reader");
  });
});

describe("the derived key", () => {
  const make = (name: string, o: Record<string, unknown> = {}) => s.api("POST", "/api/v1/sources", reg(name, o));

  it("slugs of the spec", async () => {
    const want: [string, string][] = [
      ["Shop orders", "shop_orders"], ["Production replica", "production_replica"], ["Продажі 2024", "prodazhi_2024"],
      ["2024 Sales", "s_2024_sales"], ["Café Münster", "cafe_munster"], ["销售", "source"],
    ];
    for (const [name, key] of want) {
      const r = await make(name);
      expect(r.status, name).toBe(201);
      expect(r.body.key, name).toBe(key);
      expect(r.body.name, name).toBe(name);
    }
  });

  it("collisions: _2 then _3; a symbol-only name after source is source_2", async () => {
    expect((await make("Shop orders")).body.key).toBe("shop_orders_2");
    expect((await make("Shop orders")).body.key).toBe("shop_orders_3");
    expect((await make("!!!")).body.key).toBe("source_2");
  });

  it("an explicit key that holds _2 is skipped by derivation", async () => {
    expect((await make("Busy", { key: "busy_2" })).body.key).toBe("busy_2");
    expect((await make("Busy")).body.key).toBe("busy");
    expect((await make("Busy")).body.key).toBe("busy_3");
  });

  it("truncation: 40 letters a, then the same name again", async () => {
    expect((await make("a".repeat(40))).body.key).toBe("a".repeat(32));
    expect((await make("a".repeat(40))).body.key).toBe(`${"a".repeat(30)}_2`);
  });

  it("two and three requests at once with the same name all succeed with different keys", async () => {
    const rs = await Promise.all([make("Race orders"), make("Race orders"), make("Race orders")]);
    expect(rs.map((r) => r.status)).toEqual([201, 201, 201]);
    expect(rs.map((r) => r.body.key).sort()).toEqual(["race_orders", "race_orders_2", "race_orders_3"]);
  });

  it("a key that was sent: kept, 409 when taken, 400 at /key when it breaks the pattern", async () => {
    const a = await make("Shop orders", { key: "sales" });
    expect(a.status).toBe(201);
    expect(a.body.key).toBe("sales");
    const b = await make("Other", { key: "sales" });
    expect(b.status).toBe(409);
    expect(b.body.error).toBe("source_key_taken");
    for (const key of ["Sales", "1abc", "a-b", "", "a".repeat(33), "_a", 5]) {
      const r = await make("K", { key });
      expect(r.status, String(key)).toBe(400);
      expect(at(r, "/key").length, String(key)).toBeGreaterThan(0);
    }
    expect((await make("K", { key: "k".repeat(32) })).status).toBe(201);
  });

  it("the key never changes: PATCH accepts name and currency, a key is 400", async () => {
    const r = await make("Immutable");
    const id = r.body.id;
    expect((await s.api("PATCH", `/api/v1/sources/${id}`, { key: "other" })).status).toBe(400);
    expect((await s.api("PATCH", `/api/v1/sources/${id}`, { name: "Other", key: "other" })).status).toBe(400);
    const n = await s.api("PATCH", `/api/v1/sources/${id}`, { name: "Other" });
    expect(n.status).toBe(200);
    expect(n.body.key).toBe("immutable");
    const c = await s.api("PATCH", `/api/v1/sources/${id}`, { currency: "EUR" });
    expect(c.status).toBe(200);
    expect(c.body.key).toBe("immutable");
    expect((await s.api("GET", `/api/v1/sources/${id}`)).body.key).toBe("immutable");
  });

  it("CSV uploads without a key derive it too, against postgres keys as well", async () => {
    const up = (name: string) => s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: "id,name,amount\n1,a,10\n2,b,20\n", headers: { "content-type": "text/csv" } });
    const a = await up("Upload orders");
    const b = await up("Upload orders");
    expect([a.status, b.status]).toEqual([201, 201]);
    expect([a.body.key, b.body.key]).toEqual(["upload_orders", "upload_orders_2"]);
    const c = await up("Immutable");
    expect(c.body.key).toBe("immutable_2");
    const bad = await s.api("POST", "/api/v1/sources/csv?name=X&key=Bad", undefined, { raw: "a\n1\n", headers: { "content-type": "text/csv" } });
    expect(bad.status).toBe(400);
    const taken = await s.api("POST", "/api/v1/sources/csv?name=X&key=sales", undefined, { raw: "a\n1\n", headers: { "content-type": "text/csv" } });
    expect(taken.status).toBe(409);
  });
});

describe("roles that can change data, and the role warnings", () => {
  it("a role with INSERT, UPDATE, DELETE or TRUNCATE, a server-file role member and a superuser are refused", async () => {
    const n = (await rowCounts()).sources;
    const urls = [WRITER_SRC_URL, ...CHANGING_ROLES.map(roleUrl), SUPER_SRC_URL];
    for (const url of urls) {
      const r = await s.api("POST", "/api/v1/sources", { name: "W", type: "postgres", url, schema: "crm" });
      expect(r.status, url.replace(/:[^:@]*@/, ":***@")).toBe(422);
      expect(r.body).toEqual({ error: "source_role_writable", message: S_WRITABLE });
      const u = new URL(url);
      expect(JSON.stringify(r.body)).not.toContain(u.password);
    }
    const f = await s.api("POST", "/api/v1/sources", reg("W", { user: "pa_writer", password: "writer-src-test-only" }));
    expect(f.status).toBe(422);
    expect(f.body.error).toBe("source_role_writable");
    expect((await rowCounts()).sources).toBe(n);
  });

  it("a role that can only create: 201 with warnings, the same in the list, by id, in the column and after a restart", async () => {
    const r = await s.api("POST", "/api/v1/sources", { name: "Creator", type: "postgres", url: CREATOR_SRC_URL, schema: "crm" });
    expect(r.status).toBe(201);
    const w = [{ code: "role_can_create", schema: "crm" }];
    expect(r.body.warnings).toEqual(w);
    const read = async (svc: Service) => {
      expect((await svc.api("GET", "/api/v1/sources")).body.sources.find((x: Any) => x.id === r.body.id).warnings).toEqual(w);
      expect((await svc.api("GET", `/api/v1/sources/${r.body.id}`)).body.warnings).toEqual(w);
    };
    await read(s);
    expect((await sourceRow(r.body.id)).role_warnings).toEqual(w);
    await s.stop();
    s = await startService({}, { reset: false });
    await read(s);
  });

  it("a read-only role and a csv source have no warnings key and a NULL column; no session stays open", async () => {
    const r = await s.api("POST", "/api/v1/sources", reg("Reader only"));
    expect(r.status).toBe(201);
    expect(r.body).not.toHaveProperty("warnings");
    expect((await s.api("GET", `/api/v1/sources/${r.body.id}`)).body).not.toHaveProperty("warnings");
    expect((await sourceRow(r.body.id)).role_warnings).toBeNull();
    const csv = await s.api("POST", "/api/v1/sources/csv?name=Warn%20csv", undefined, { raw: "a\n1\n", headers: { "content-type": "text/csv" } });
    expect(csv.body).not.toHaveProperty("warnings");
    expect((await sourceRow(csv.body.id)).role_warnings).toBeNull();
    await waitFor(async () =>
      withClient(async (c) => (await c.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE usename = 'pa_reader' AND datname = 'pa_src'")).rows[0].n === 0),
    );
  });

  it("a test of a creator role succeeds (the warning is not a refusal)", async () => {
    const u = new URL(CREATOR_SRC_URL);
    const r = await s.api("POST", "/api/v1/sources/test", fields({ user: u.username, password: decodeURIComponent(u.password) }));
    expect(r.status).toBe(200);
  });
});

describe("GET /sources/:id", () => {
  it("404 for an unknown id and for an id that is not a UUID", async () => {
    for (const id of ["00000000-0000-4000-8000-000000000000", "x"]) {
      const r = await s.api("GET", `/api/v1/sources/${id}`);
      expect(r.status).toBe(404);
      expect(r.body.error).toBe("source_not_found");
    }
  });

  it("the schema route keeps 502 without a reason when the database is gone", async () => {
    const f = await startFake({ kind: "forward", target });
    const r = await s.api("POST", "/api/v1/sources", reg("Gone", { host: "127.0.0.1", port: f.port }));
    expect(r.status).toBe(201);
    await f.close();
    const sc = await s.api("GET", `/api/v1/sources/${r.body.id}/schema`);
    expect(sc.status).toBe(502);
    expect(sc.body.error).toBe("source_unreachable");
    expect(sc.body).not.toHaveProperty("reason");
  });
});

void TOKEN;

describe("roles and limits (separate services)", () => {
  type Issuer = Awaited<ReturnType<typeof import("./fake-issuer.js").startFakeIssuer>>;
  let issuer: Issuer;
  beforeAll(async () => {
    const { startFakeIssuer } = await import("./fake-issuer.js");
    issuer = await startFakeIssuer();
  });
  afterAll(async () => {
    await issuer?.close();
  });
  const oidc = (env: Record<string, string>) => ({
    AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}",
    OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform", ...env,
  });
  const as = (sub: string, group: string | null) => issuer.token({ sub, groups: group ? [group] : [] });
  const metric = async (port: number, limit: string) => {
    const text = await (await fetch(`http://127.0.0.1:${port}/metrics`)).text();
    const m = text.match(new RegExp(`paneloom_rate_limited_total\\{[^}]*limit="${limit}"[^}]*\\} (\\d+)`));
    return m ? Number(m[1]) : 0;
  };

  it("viewer, editor and no role get 403 on the admin routes before the body is read", async () => {
    await s.stop();
    s = await startService(oidc({}), { reset: false });
    for (const [who, group] of [["viewer", "eng"], ["editor", "analytics"], ["none", null]] as const) {
      const token = as(`u-${who}`, group);
      for (const path of ["/api/v1/sources", "/api/v1/sources/test", "/api/v1/sources/csv?name=x"]) {
        const r = await s.api("POST", path, undefined, { token, raw: "{not json", headers: { "content-type": "application/json" } });
        expect(r.status, `${who} ${path}`).toBe(403);
      }
    }
    const adminTok = as("u-admin", "platform");
    expect((await s.api("POST", "/api/v1/sources/test", fields(), { token: adminTok })).status).toBe(200);
    expect((await s.api("GET", "/api/v1/sources", undefined, { token: as("u-viewer", "eng") })).status).toBe(200);
  });

  it("RATE_LIMIT_SOURCE_TEST: tests and registrations share one per-actor window; GET is not limited; refused before the body", async () => {
    await s.stop();
    s = await startService({ RATE_LIMIT_SOURCE_TEST: "2", METRICS_PORT: "{metricsPort}" });
    const mp = s.metricsPort;
    expect((await s.api("POST", "/api/v1/sources/test", fields())).status).toBe(200);
    expect((await s.api("POST", "/api/v1/sources/test", {})).status).toBe(400);
    const third = await s.api("POST", "/api/v1/sources/test", fields());
    expect(third.status).toBe(429);
    expect(third.body).toEqual({ error: "rate_limited" });
    expect(Number(third.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    expect((await s.api("GET", "/api/v1/sources")).status).toBe(200);
    expect(await metric(mp, "source_test")).toBe(1);
    const reg429 = await s.api("POST", "/api/v1/sources", undefined, { raw: "{not json", headers: { "content-type": "application/json" } });
    expect(reg429.status).toBe(429);
    expect(await metric(mp, "source_test")).toBe(2);
  });

  it("the ceiling over all actors, a refusal by the actor limit does not spend it, probes cannot block registration", async () => {
    await s.stop();
    s = await startService(oidc({ RATE_LIMIT_SOURCE_TEST: "2", RATE_LIMIT_SOURCE_TEST_GLOBAL: "3", METRICS_PORT: "{metricsPort}" }));
    const mp = s.metricsPort;
    const [A, B, C, D] = ["a", "b", "c", "d"].map((x) => as(`admin-${x}`, "platform")) as [string, string, string, string];
    const t = (token: string) => s.api("POST", "/api/v1/sources/test", {}, { token });
    // A: 2 pass, 3rd is the actor limit and must not spend the ceiling
    expect((await t(A)).status).toBe(400);
    expect((await t(A)).status).toBe(400);
    expect((await t(A)).status).toBe(429);
    expect(await metric(mp, "source_test")).toBe(1);
    expect((await t(B)).status).toBe(400); // third place of the ceiling
    const b2 = await t(B);
    expect(b2.status).toBe(429);
    expect(Number(b2.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    expect((await t(C)).status).toBe(429);
    expect(await metric(mp, "source_test_global")).toBe(2);
    for (const tok of [A, B, C]) expect((await s.api("GET", "/api/v1/sources", undefined, { token: tok })).status).toBe(200);
    // D registers: not refused by the full ceiling, but by its own actor limit after 2
    const r1 = await s.api("POST", "/api/v1/sources", reg("Limit reg"), { token: D });
    expect([201, 422]).toContain(r1.status);
    expect((await s.api("POST", "/api/v1/sources", {}, { token: D })).status).toBe(400);
    expect((await s.api("POST", "/api/v1/sources", {}, { token: D })).status).toBe(429);
    expect(await metric(mp, "source_test_global")).toBe(2);
  });

  it("defaults: 20 per actor, then the ceiling of 60 when the actor limit is off", async () => {
    await s.stop();
    s = await startService({ RATE_LIMIT_SOURCE_TEST: undefined, RATE_LIMIT_SOURCE_TEST_GLOBAL: undefined });
    for (let i = 0; i < 20; i++) expect((await s.api("POST", "/api/v1/sources/test", {})).status, String(i)).toBe(400);
    expect((await s.api("POST", "/api/v1/sources/test", {})).status).toBe(429);
    await s.stop();
    s = await startService({ RATE_LIMIT_SOURCE_TEST: "0", RATE_LIMIT_SOURCE_TEST_GLOBAL: undefined });
    for (let i = 0; i < 60; i++) expect((await s.api("POST", "/api/v1/sources/test", {})).status, String(i)).toBe(400);
    expect((await s.api("POST", "/api/v1/sources/test", {})).status).toBe(429);
    // registrations are not under the ceiling
    expect((await s.api("POST", "/api/v1/sources", {})).status).toBe(400);
  });

  it("the ceiling configured as 100001 or x is a configuration error naming the variable", async () => {
    for (const v of ["100001", "x", "-1", "1.5"]) {
      const p = spawnCli(["serve"], { DATABASE_URL, PORT: String(await freePort()), AUTH_TOKEN: TOKEN, SECRET_KEY: KEY, RATE_LIMIT_SOURCE_TEST_GLOBAL: v });
      const timer = setTimeout(() => p.child.kill("SIGKILL"), 15_000);
      const code = await p.exit;
      clearTimeout(timer);
      expect(code, v).not.toBe(0);
      expect(code, v).not.toBeNull();
      expect(p.stdout() + p.stderr(), v).toContain("RATE_LIMIT_SOURCE_TEST_GLOBAL");
    }
  });
});
