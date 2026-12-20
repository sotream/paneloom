import { afterAll, beforeAll, describe, expect, it } from "vitest";
import net from "node:net";
import { decryptSecret } from "../src/crypto.js";
import { CREATOR_SRC_URL, KEY, admin as adminSql, createFixtures, startService, TOKEN, type Service } from "./api-harness.js";
import { makeCert, type TestCert } from "./certs.js";
import { DATABASE_URL, withClient } from "./helpers.js";
import { startPgProxy, type PgProxy } from "./pg-proxy.js";

const target = { host: new URL(DATABASE_URL).hostname, port: Number(new URL(DATABASE_URL).port || 5432) };
const CREDS = { database: "pa_src", user: "pa_reader", password: "reader-test-only", schema: "crm" };
const SECRET = Buffer.from(KEY, "hex");
/** A host that the default does not treat as this machine, and that reaches a listener on 127.0.0.1 (an IPv4-mapped address). */
const REMOTE = "::ffff:127.0.0.1";
const ODD_USER = "a@b:c";
const ODD_PASSWORD = "p@ss:w/rd%20#?&=+ ü '\"\\";

let svc: Service;
let plain: PgProxy;
let tlsGood: PgProxy;
let tlsDns: PgProxy;
let tlsIp: PgProxy;
let good: TestCert;
let other: TestCert;
let dnsOnly: TestCert;
let withIp: TestCert;

beforeAll(async () => {
  await createFixtures();
  good = makeCert("localhost", "DNS:localhost");
  other = makeCert("localhost", "DNS:localhost");
  dnsOnly = makeCert("db.test", "DNS:db.test");
  withIp = makeCert("db.test", "DNS:db.test,IP:127.0.0.1");
  plain = await startPgProxy(target);
  tlsGood = await startPgProxy(target, good);
  tlsDns = await startPgProxy(target, dnsOnly);
  tlsIp = await startPgProxy(target, withIp);
  await adminSql(`DROP ROLE IF EXISTS "${ODD_USER}"`);
  await adminSql(`CREATE ROLE "${ODD_USER}" LOGIN PASSWORD '${ODD_PASSWORD.replaceAll("'", "''")}'`);
  await adminSql(`GRANT USAGE ON SCHEMA crm TO "${ODD_USER}"; GRANT SELECT ON ALL TABLES IN SCHEMA crm TO "${ODD_USER}"`, "pa_src");
  svc = await startService();
});
afterAll(async () => {
  await svc?.stop();
  for (const p of [plain, tlsGood, tlsDns, tlsIp]) await p?.close();
  // a role belongs to the cluster, not to the database that the next suite drops
  await adminSql(`DROP OWNED BY "${ODD_USER}"`, "pa_src").catch(() => undefined);
  await adminSql(`DROP ROLE IF EXISTS "${ODD_USER}"`).catch(() => undefined);
});

const api = (...a: Parameters<Service["api"]>) => svc.api(...a);
const fields = (over: Record<string, unknown> = {}) => ({ host: "127.0.0.1", port: plain.port, ...CREDS, ...over });
const register = (over: Record<string, unknown> = {}, s: Service = svc) => s.api("POST", "/api/v1/sources", { name: "N", type: "postgres", ...fields(), ...over });
const probe = (over: Record<string, unknown> = {}, s: Service = svc) => s.api("POST", "/api/v1/sources/test", fields(over));
const count = async (table: string) => (await withClient((c) => c.query(`SELECT count(*)::int AS n FROM ${table}`))).rows[0].n as number;
const clear = async (s: Service = svc) => {
  for (const x of (await s.api("GET", "/api/v1/sources")).body.sources as { id: string }[]) await s.api("DELETE", `/api/v1/sources/${x.id}`);
};
const row = async (id: string) => (await withClient((c) => c.query("SELECT * FROM sources WHERE id = $1", [id]))).rows[0] as { config_ciphertext: string; ca_ciphertext: string | null; role_warnings: unknown };
const storedUrl = async (id: string) => decryptSecret({ current: SECRET }, id, (await row(id)).config_ciphertext);
const body = (r: { body: unknown }) => JSON.stringify(r.body);
const stdoutFrom = (s: Service, from: number) => s.proc.stdout().slice(from);

describe("registering with the fields and with the URL", () => {
  it("both forms are 201, the view has hasCaCertificate, the stored URL carries the resolved mode, and nothing leaks", async () => {
    const before = svc.proc.stdout().length;
    const a = await register({ name: "Fields" });
    const b = await api("POST", "/api/v1/sources", { name: "URL", type: "postgres", schema: "crm", url: `postgres://pa_reader:reader-test-only@127.0.0.1:${plain.port}/pa_src` });
    expect([a.status, b.status]).toEqual([201, 201]);
    for (const r of [a, b]) expect(Object.keys(r.body).sort()).toEqual(["createdAt", "currency", "hasCaCertificate", "id", "key", "name", "tableCount", "type"]);
    expect([a.body.key, b.body.key, a.body.hasCaCertificate]).toEqual(["fields", "url", false]);
    expect(await storedUrl(a.body.id)).toBe(`postgresql://pa_reader:reader-test-only@127.0.0.1:${plain.port}/pa_src?sslmode=disable`);
    expect(await storedUrl(b.body.id)).toBe(`postgres://pa_reader:reader-test-only@127.0.0.1:${plain.port}/pa_src?sslmode=disable`);
    expect((await row(a.body.id)).config_ciphertext).toMatch(/^v2\./);
    const list = await api("GET", "/api/v1/sources");
    expect(list.body.sources.map((s: { id: string }) => s.id)).toEqual([a.body.id, b.body.id]);
    expect(((await api("GET", `/api/v1/sources/${a.body.id}/schema`)).body.tables as unknown[]).length).toBeGreaterThan(0);
    const text = body(a) + body(b) + body(list) + stdoutFrom(svc, before);
    for (const secret of ["reader-test-only", "pa_reader"]) expect(text).not.toContain(secret);
    for (const t of ["sources", "dashboards", "audit", "settings"]) expect(JSON.stringify((await withClient((c) => c.query(`SELECT * FROM ${t}`))).rows)).not.toContain("reader-test-only");
    await clear();
  });

  it("both forms, neither, only host, and a mode with a URL are 400 with the paths and store nothing", async () => {
    const url = `postgres://pa_reader:reader-test-only@127.0.0.1:${plain.port}/pa_src`;
    const paths = async (b: unknown) => {
      const r = await api("POST", "/api/v1/sources", b);
      expect(r.status).toBe(400);
      return (r.body.issues as { path: string }[]).map((i) => i.path);
    };
    expect(await paths({ name: "N", type: "postgres", url, host: "h" })).toEqual(["/url", "/host"]);
    expect(await paths({ name: "N", type: "postgres", url, sslmode: "disable" })).toEqual(["/url", "/sslmode"]);
    expect(await paths({ name: "N", type: "postgres" })).toEqual(["/url"]);
    expect(await paths({ name: "N", type: "postgres", host: "h" })).toEqual(["/database", "/user", "/password"]);
    expect(await paths({ type: "postgres", ...fields() })).toEqual(["/name"]);
    expect(await paths({ name: "N", type: "oracle", ...fields() })).toEqual(["/type"]);
    expect(await paths({ name: "N", type: "postgres", ...fields(), key: "CRM" })).toEqual(["/key"]);
    expect(await paths({ name: "N", type: "postgres", ...fields(), x: 1 })).toEqual(["/x"]);
    expect(await count("sources")).toBe(0);
  });

  it("a user and a password that need encoding work: the stored URL decodes to the same credentials", async () => {
    const r = await register({ user: ODD_USER, password: ODD_PASSWORD });
    expect(r.status).toBe(201);
    expect(((await api("GET", `/api/v1/sources/${r.body.id}/schema`)).body.tables as unknown[]).length).toBeGreaterThan(0);
    await clear();
  });

  it("the URL form is checked: no password, a socket, files, a fragment, two modes, require, a bad escape (never 500, no connection)", async () => {
    const base = `127.0.0.1:${plain.port}/pa_src`;
    const urls = [
      `postgres://pa_reader@${base}`, `postgres://pa_reader:@${base}`, `postgres://:p@${base}`, "postgres://u:p@%2Fvar%2Frun%2Fpostgresql/db", `postgres://u:p@${base}?host=/var/run/postgresql`,
      `postgres://u:p@${base}?sslrootcert=/etc/passwd`, `postgres://u:p@${base}#a`, `postgres://u:p@${base}?sslmode=disable#a`, `postgres://u:p@${base}?sslmode=verify-full&sslmode=disable`,
      `postgres://u:p@${base}?sslmode=require`, `postgres://u:p%zz@${base}`, `postgres://u%@${base}`, "postgres://u:p@db.exämple.com/x",
    ];
    for (const url of urls) {
      const r = await api("POST", "/api/v1/sources", { name: "N", type: "postgres", url });
      expect([r.status, r.body.error, r.body.issues[0].path], url).toEqual([400, "invalid_request", "/url"]);
      expect(body(r)).not.toMatch(/127\.0\.0\.1|postgres:|etc\/passwd/);
    }
    expect(await count("sources")).toBe(0);
  });
});

describe("derived keys", () => {
  it("derives from the name, adds _2 and _3, derives for two at once, keeps an explicit key, and 409s a taken one", async () => {
    const names = ["Shop orders", "Production replica", "Продажі 2024", "2024 Sales", "Café Münster", "销售"];
    const keys: string[] = [];
    for (const name of names) keys.push((await register({ name })).body.key);
    expect(keys).toEqual(["shop_orders", "production_replica", "prodazhi_2024", "s_2024_sales", "cafe_munster", "source"]);
    expect([(await register({ name: "Shop orders" })).body.key, (await register({ name: "Shop orders" })).body.key]).toEqual(["shop_orders_2", "shop_orders_3"]);
    await clear();
    const both = await Promise.all([register({ name: "Race" }), register({ name: "Race" })]);
    expect(both.map((r) => r.status)).toEqual([201, 201]);
    expect(both.map((r) => r.body.key).sort()).toEqual(["race", "race_2"]);
    const k = await register({ name: "Shop orders", key: "sales" });
    expect(k.body.key).toBe("sales");
    expect((await register({ name: "Other", key: "sales" })).body.error).toBe("source_key_taken");
    expect((await register({ name: "Other", key: "Sales" })).status).toBe(400);
    await clear();
  });

  it("a name whose key has 32 characters gets _2 on a base cut to 30", async () => {
    const name = "a".repeat(40);
    expect((await register({ name })).body.key).toBe("a".repeat(32));
    expect((await register({ name })).body.key).toBe(`${"a".repeat(30)}_2`);
    await clear();
  });

  it("the key never changes: PATCH takes name and currency, never key", async () => {
    const r = await register({ name: "Keeper" });
    expect((await api("PATCH", `/api/v1/sources/${r.body.id}`, { key: "other" })).status).toBe(400);
    expect((await api("PATCH", `/api/v1/sources/${r.body.id}`, { name: "Other" })).status).toBe(200);
    expect((await api("PATCH", `/api/v1/sources/${r.body.id}`, { currency: "EUR" })).status).toBe(200);
    expect((await api("GET", `/api/v1/sources/${r.body.id}`)).body).toMatchObject({ key: "keeper", name: "Other", currency: "EUR" });
    await clear();
  });

  it("an upload without a key derives it from the name; with a key it is used", async () => {
    const up = (q: string) => api("POST", `/api/v1/sources/csv?${q}`, undefined, { raw: "id,name\n1,a\n", headers: { "content-type": "text/csv" } });
    const a = await up("name=Shop%20orders");
    const b = await up("name=Shop%20orders");
    const c = await up("name=Other&key=mine");
    expect([a.status, b.status, c.status]).toEqual([201, 201, 201]);
    expect([a.body.key, b.body.key, c.body.key]).toEqual(["shop_orders", "shop_orders_2", "mine"]);
    expect((await up("name=X&key=mine")).body.error).toBe("source_key_taken");
    expect((await up("name=X&key=BAD")).status).toBe(400);
    await clear();
  });
});

describe("reasons, on Connect and on Test", () => {
  const cases: [string, Record<string, unknown>, string][] = [
    ["wrong password", { password: "pw-canary-2" }, "auth_failed"],
    ["unknown database", { database: "nonexistent_db" }, "database_missing"],
    ["closed port", { port: 1 }, "host_unreachable"],
    ["unknown name", { host: "nonexistent.invalid" }, "host_unreachable"],
    ["unknown schema", { schema: "nope" }, "schema_missing"],
  ];
  it.each(cases)("%s is %s", async (_n, over, reason) => {
    const before = svc.proc.stdout().length;
    for (const r of [await register(over), await probe(over)]) {
      expect([r.status, r.body]).toEqual([422, { error: "source_unreachable", message: "The data source could not be reached.", reason }]);
    }
    expect(stdoutFrom(svc, before)).not.toContain("pw-canary-2");
    expect(await count("sources")).toBe(0);
  });

  it("a URL with a wrong password gives the reason on Connect, and the schema route of a stopped database keeps its 502 without one", async () => {
    const r = await api("POST", "/api/v1/sources", { name: "N", type: "postgres", schema: "crm", url: `postgres://pa_reader:pw-canary-2@127.0.0.1:${plain.port}/pa_src` });
    expect([r.status, r.body.reason]).toEqual([422, "auth_failed"]);
    expect(body(r)).not.toContain("pw-canary-2");
    const own = await startPgProxy(target);
    const ok = await register({ name: "Stops", port: own.port });
    expect(ok.status).toBe(201);
    await own.close();
    const schema = await api("GET", `/api/v1/sources/${ok.body.id}/schema`);
    expect([schema.status, schema.body.error, schema.body.reason]).toEqual([502, "source_unreachable", undefined]);
    await clear();
  });
});

describe("TLS: the mode, the CA certificate and the host default", () => {
  const tls = (over: Record<string, unknown> = {}) => ({ host: "localhost", port: tlsGood.port, ...over });
  const reasonOf = (r: { status: number; body: { reason?: string } }) => [r.status, r.body.reason];

  it("a remote host defaults to verify-full: certificate_untrusted without the CA, success with it, no-verify succeeds", async () => {
    expect(reasonOf(await probe(tls({ host: REMOTE })))).toEqual([422, "certificate_untrusted"]);
    expect(reasonOf(await register(tls({ host: REMOTE })))).toEqual([422, "certificate_untrusted"]);
    expect((await probe(tls({ sslmode: "verify-full" }))).body.reason).toBe("certificate_untrusted");
    const ok = await probe(tls({ caCertificate: good.cert }));
    expect([ok.status, ok.body]).toEqual([200, { ok: true, tables: 2 }]);
    expect((await probe(tls({ host: REMOTE, sslmode: "no-verify" }))).body).toEqual({ ok: true, tables: 2 });
    expect(await count("sources")).toBe(0);
  });

  it("a CA certificate means verify-full even for localhost; the source stores it sealed, never shows it, and uses it for every query", async () => {
    const before = svc.proc.stdout().length;
    const r = await register(tls({ name: "TLS", caCertificate: good.cert }));
    expect([r.status, r.body.hasCaCertificate]).toEqual([201, true]);
    expect(await storedUrl(r.body.id)).toContain("sslmode=verify-full");
    const rw = await row(r.body.id);
    expect(rw.ca_ciphertext).toMatch(/^v2\./);
    const bodyLine = good.cert.split("\n")[2]!;
    const all = JSON.stringify((await withClient((c) => c.query("SELECT * FROM sources"))).rows);
    expect(all).not.toContain("BEGIN CERTIFICATE");
    expect(all).not.toContain(bodyLine);
    expect(decryptSecret({ current: SECRET }, `${r.body.id}:ca`, rw.ca_ciphertext!)).toBe(`${good.cert.trim()}\n`);
    expect(() => decryptSecret({ current: SECRET }, r.body.id, rw.ca_ciphertext!)).toThrow();
    expect(((await api("GET", `/api/v1/sources/${r.body.id}/schema`)).body.tables as unknown[]).length).toBe(2);
    const text = body(r) + body(await api("GET", "/api/v1/sources")) + stdoutFrom(svc, before);
    expect(text).not.toContain(bodyLine);
    expect(text).not.toContain("BEGIN CERTIFICATE");
    await clear();
  });

  it("the ca_ciphertext is bound to its column and its row", async () => {
    const a = await register(tls({ name: "A", caCertificate: good.cert }));
    const b = await register(tls({ name: "B", caCertificate: good.cert }));
    await withClient((c) => c.query("UPDATE sources SET ca_ciphertext = (SELECT ca_ciphertext FROM sources WHERE id = $1) WHERE id = $2", [a.body.id, b.body.id]));
    const before = svc.proc.stdout().length;
    expect(await api("GET", `/api/v1/sources/${b.body.id}/schema`)).toMatchObject({ status: 500, body: { error: "internal_error" } });
    await new Promise((r) => setTimeout(r, 200));
    expect(stdoutFrom(svc, before)).toContain("secret_decrypt_failed");
    expect(stdoutFrom(svc, before)).toContain(b.body.id);
    await withClient((c) => c.query("UPDATE sources SET ca_ciphertext = (SELECT ca_ciphertext FROM sources WHERE id = $1) WHERE id = $1", [b.body.id]));
    await withClient((c) => c.query("UPDATE sources SET config_ciphertext = ca_ciphertext WHERE id = $1", [b.body.id]));
    expect((await api("GET", `/api/v1/sources/${b.body.id}/schema`)).status).toBe(500);
    await clear();
  });

  it("a CA of another authority, and the right CA with an address the certificate does not name, are certificate_untrusted", async () => {
    expect(reasonOf(await probe(tls({ caCertificate: other.cert })))).toEqual([422, "certificate_untrusted"]);
    expect(reasonOf(await register(tls({ caCertificate: other.cert })))).toEqual([422, "certificate_untrusted"]);
    expect(reasonOf(await probe(tls({ host: "127.0.0.1", caCertificate: good.cert })))).toEqual([422, "certificate_untrusted"]);
  });

  it("an IP host: a certificate with only a DNS name fails, one with an IP SAN connects", async () => {
    expect(reasonOf(await probe({ port: tlsDns.port, caCertificate: dnsOnly.cert }))).toEqual([422, "certificate_untrusted"]);
    expect((await probe({ port: tlsIp.port, caCertificate: withIp.cert })).body).toEqual({ ok: true, tables: 2 });
    expect((await register({ name: "Ip", port: tlsIp.port, caCertificate: withIp.cert })).status).toBe(201);
    await clear();
  });

  it("a CA with a mode that does not verify is 400, and a value that is not a certificate is 400 without echo", async () => {
    for (const sslmode of ["no-verify", "disable"]) {
      const r = await register(tls({ sslmode, caCertificate: good.cert }));
      expect([r.status, r.body.issues]).toEqual([400, [{ path: "/caCertificate", message: "A CA certificate is used only with Verify full." }]]);
    }
    const key = [`-----BEGIN ${"PRIVATE"} KEY-----`, "KEYLINE-CANARY", `-----END ${"PRIVATE"} KEY-----`].join("\n");
    const before = svc.proc.stdout().length;
    const r = await register(tls({ caCertificate: key }));
    expect([r.status, r.body.issues[0].path]).toEqual([400, "/caCertificate"]);
    expect(body(r) + stdoutFrom(svc, before)).not.toContain("KEYLINE-CANARY");
    expect((await register(tls({ caCertificate: "/etc/ssl/certs/ca-certificates.crt" }))).body.issues[0].path).toBe("/caCertificate");
    expect(await count("sources")).toBe(0);
  });

  it("a server without TLS: ssl_unsupported for verify-full, no-verify and an omitted mode on a remote host; disable and a local host connect", async () => {
    for (const over of [{ sslmode: "verify-full" }, { sslmode: "no-verify" }, { host: REMOTE }])
      for (const r of [await probe(over), await register(over)]) expect(reasonOf(r), JSON.stringify(over)).toEqual([422, "ssl_unsupported"]);
    expect((await probe({ host: REMOTE, sslmode: "disable" })).status).toBe(200);
    expect((await register({ host: REMOTE, sslmode: "disable" })).status).toBe(201);
    for (const host of ["localhost", "LOCALHOST", "127.0.0.1", "localhost."]) expect((await probe({ host })).status, host).toBe(200);
    await clear();
  });

  it("the URL form gets the same default, and the stored URLs carry it", async () => {
    const local = await api("POST", "/api/v1/sources", { name: "L", type: "postgres", schema: "crm", url: `postgres://pa_reader:reader-test-only@localhost:${plain.port}/pa_src?application_name=a` });
    expect(local.status).toBe(201);
    expect(await storedUrl(local.body.id)).toBe(`postgres://pa_reader:reader-test-only@localhost:${plain.port}/pa_src?application_name=a&sslmode=disable`);
    const remote = await api("POST", "/api/v1/sources", { name: "R", type: "postgres", schema: "crm", url: `postgres://pa_reader:reader-test-only@[${REMOTE}]:${plain.port}/pa_src` });
    expect([remote.status, remote.body.reason]).toEqual([422, "ssl_unsupported"]);
    await clear();
  });
});

describe("the test route", () => {
  it("answers 200 with the number of tables, stores nothing and writes no audit row", async () => {
    await register({ name: "Pre" });
    const before = { sources: await count("sources"), audit: await count("audit") };
    const r = await probe();
    expect([r.status, r.body]).toEqual([200, { ok: true, tables: 2 }]);
    expect(await count("sources")).toBe(before.sources);
    expect(await count("audit")).toBe(before.audit);
    await clear();
  });

  it("takes the fields only: a URL is 400 before any connection, and name, key and currency are unknown keys", async () => {
    const url = `postgres://pa_reader:reader-test-only@127.0.0.1:${plain.port}/pa_src`;
    for (const b of [{ url }, { url, ...fields() }]) {
      const r = await api("POST", "/api/v1/sources/test", b);
      expect([r.status, r.body.issues]).toEqual([400, [{ path: "/url", message: "Send the separate fields here: host, database, user and password." }]]);
    }
    for (const k of ["name", "key", "currency"]) expect((await api("POST", "/api/v1/sources/test", { ...fields(), [k]: "x" })).body.issues).toEqual([{ path: `/${k}`, message: "Unknown key." }]);
    expect((await api("GET", "/api/v1/sources/test")).status).toBe(405);
  });

  it("refuses a role that can change data, as a registration does", async () => {
    const r = await probe({ user: "pa_writer", password: "writer-src-test-only" });
    expect([r.status, r.body.error]).toEqual([422, "source_role_writable"]);
    expect(body(r)).not.toContain("pa_writer");
  });

  it("is for admins: an editor and a viewer get 403 before the body is read", async () => {
    for (const role of ["editor", "viewer"]) {
      const t = await api("POST", "/api/v1/tokens", { name: role, role });
      const r = await api("POST", "/api/v1/sources/test", undefined, { token: t.body.token, raw: "not json", headers: { "content-type": "application/json" } });
      expect([r.status, r.body]).toEqual([403, { error: "forbidden" }]);
    }
  });

  it("leaves no canary in the answer or the log", async () => {
    const before = svc.proc.stdout().length;
    const r = await api("POST", "/api/v1/sources/test", { host: "host-canary.invalid", database: "db-canary", user: "user-canary", password: "pw-canary-9" });
    expect([r.status, r.body.reason]).toEqual([422, "host_unreachable"]);
    await new Promise((x) => setTimeout(x, 200));
    const log = stdoutFrom(svc, before);
    expect(log).toContain("source test");
    for (const canary of ["host-canary", "db-canary", "user-canary", "pw-canary-9", "postgres"]) expect(body(r) + log).not.toContain(canary);
  });

  it("a server that accepts and never answers ends 422 within 21 seconds with the connection closed", async () => {
    const open = new Set<net.Socket>();
    const server = net.createServer((s) => {
      open.add(s);
      s.resume(); // read, so that the end of the client's side is seen
      s.on("error", () => undefined);
      s.on("close", () => open.delete(s));
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as net.AddressInfo).port;
    const started = Date.now();
    const r = await probe({ port });
    expect(r.status).toBe(422);
    // the driver's own connect timeout (10 s) comes before the route's deadline of 20 s; it is a host_unreachable (see the reasons table)
    expect(["host_unreachable", "other"]).toContain(r.body.reason);
    expect(Date.now() - started).toBeLessThan(21_000);
    await new Promise((x) => setTimeout(x, 300));
    expect(open.size).toBe(0);
    server.close();
  }, 30_000);
});

describe("sizes", () => {
  it("a bundle of 100 and of 256 certificates, and one of exactly 524288 characters, register; 257 and 524289 do not; the body limit stays 1 MiB", async () => {
    const one = good.cert.trim();
    const bundle = (n: number) => Array.from({ length: n }, () => one).join("\n");
    for (const pem of [bundle(100), bundle(256), bundle(256).padEnd(524288, " ")]) {
      const r = await register({ name: "Big", host: "localhost", port: tlsGood.port, caCertificate: pem });
      expect([r.status, r.body.hasCaCertificate]).toEqual([201, true]);
      expect(decryptSecret({ current: SECRET }, `${r.body.id}:ca`, (await row(r.body.id)).ca_ciphertext!).split("END CERTIFICATE").length - 1).toBe(pem === bundle(100) ? 100 : 256);
      await api("DELETE", `/api/v1/sources/${r.body.id}`);
    }
    expect((await register({ host: "localhost", port: tlsGood.port, caCertificate: bundle(257) })).body.issues[0].message).toBe("Send at most 256 certificates.");
    expect((await register({ host: "localhost", port: tlsGood.port, caCertificate: `${one}\n`.padEnd(524289, " ") })).body.issues[0].message).toBe("The CA certificate is larger than 512 KB.");
    const huge = await api("POST", "/api/v1/sources", undefined, { raw: JSON.stringify({ name: "x".repeat(1_048_577) }), headers: { "content-type": "application/json" } });
    expect([huge.status, huge.body.error]).toEqual([413, "payload_too_large"]);
    expect(await count("sources")).toBe(0);
  });
});

describe("the role warning is stored", () => {
  it("is in the 201, the list and the source after a reload, and not for a read-only role", async () => {
    const creator = await api("POST", "/api/v1/sources", { name: "Creator", type: "postgres", schema: "crm", url: CREATOR_SRC_URL });
    expect(creator.status).toBe(201);
    expect(creator.body.warnings).toEqual([{ code: "role_can_create", schema: "crm" }]);
    const readOnly = await register({ name: "Reader" });
    expect(readOnly.body.warnings).toBeUndefined();
    expect((await row(creator.body.id)).role_warnings).toEqual([{ code: "role_can_create", schema: "crm" }]);
    expect((await row(readOnly.body.id)).role_warnings).toBeNull();
    // a new process (a reload) reads it from the store
    const again = await startService({}, { reset: false });
    try {
      const list = (await again.api("GET", "/api/v1/sources")).body.sources as { id: string; warnings?: unknown }[];
      expect(list.find((s) => s.id === creator.body.id)?.warnings).toEqual([{ code: "role_can_create", schema: "crm" }]);
      expect(list.find((s) => s.id === readOnly.body.id)?.warnings).toBeUndefined();
      expect((await again.api("GET", `/api/v1/sources/${creator.body.id}`)).body.warnings).toEqual([{ code: "role_can_create", schema: "crm" }]);
    } finally {
      await again.stop();
    }
    await clear();
  });
});

describe("the limits of the test route", () => {
  const closed = { port: 1 };
  const mint = async (s: Service) => (await s.api("POST", "/api/v1/tokens", { name: "t", role: "admin" })).body.token as string;
  const post = (s: Service, token: string) => s.api("POST", "/api/v1/sources/test", fields(closed), { token });
  const metric = async (port: number, limit: string) => {
    const m = /paneloom_rate_limited_total\{limit="([a-z_]+)"\} (\d+)/g;
    const text = await (await fetch(`http://127.0.0.1:${port}/metrics`)).text();
    return Object.fromEntries([...text.matchAll(m)].map((x) => [x[1], Number(x[2])]))[limit] ?? 0;
  };

  it("a limit per actor, and a ceiling over all actors that counts only the test route", async () => {
    const s = await startService({ RATE_LIMIT_SOURCE_TEST: "2", RATE_LIMIT_SOURCE_TEST_GLOBAL: "3", METRICS_PORT: "{metricsPort}" });
    const port = s.metricsPort;
    try {
      const [a, b, c] = [await mint(s), await mint(s), await mint(s)];
      const results: number[] = [];
      for (const t of [a, a, b, b, c, c]) results.push((await post(s, t)).status);
      expect(results).toEqual([422, 422, 422, 429, 429, 429]);
      const refused = await post(s, c);
      expect(refused.status).toBe(429);
      expect(Number(refused.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
      expect(await metric(port, "source_test_global")).toBeGreaterThanOrEqual(3);
      for (const t of [a, b, c]) expect((await s.api("GET", "/api/v1/sources", undefined, { token: t })).status).toBe(200);
      // a registration is not refused by the ceiling (a fourth token has its own window), and is still limited per token
      const d = await mint(s);
      const reg = await s.api("POST", "/api/v1/sources", { name: "N", type: "postgres", ...fields() }, { token: d });
      expect(reg.status).toBe(201);
      expect(await metric(port, "source_test")).toBe(1); // the extra call of C, refused by C's own window
      expect((await s.api("POST", "/api/v1/sources", { name: "N2", type: "postgres", ...fields() }, { token: d })).status).toBe(201);
      expect((await s.api("POST", "/api/v1/sources", { name: "N3", type: "postgres", ...fields() }, { token: d })).status).toBe(429);
      expect(await metric(port, "source_test")).toBe(2);
      await clear(s);
    } finally {
      await s.stop();
    }
  });

  it("a refusal by the actor limit does not spend the ceiling; 0 turns both off", async () => {
    const s = await startService({ RATE_LIMIT_SOURCE_TEST: "1", RATE_LIMIT_SOURCE_TEST_GLOBAL: "2" });
    try {
      const [a, b] = [await mint(s), await mint(s)];
      const results: number[] = [];
      for (let i = 0; i < 5; i++) results.push((await post(s, a)).status);
      results.push((await post(s, b)).status);
      expect(results).toEqual([422, 429, 429, 429, 429, 422]);
    } finally {
      await s.stop();
    }
    const off = await startService({ RATE_LIMIT_SOURCE_TEST: "0", RATE_LIMIT_SOURCE_TEST_GLOBAL: "0" });
    try {
      const t = await mint(off);
      for (let i = 0; i < 25; i++) expect((await post(off, t)).status).toBe(422);
    } finally {
      await off.stop();
    }
  });

  it("is refused before the body is read", async () => {
    const s = await startService({ RATE_LIMIT_SOURCE_TEST: "1" });
    try {
      await post(s, TOKEN);
      const r = await s.api("POST", "/api/v1/sources/test", undefined, { raw: "not json", headers: { "content-type": "application/json" } });
      expect(r.status).toBe(429);
    } finally {
      await s.stop();
    }
  });
});
