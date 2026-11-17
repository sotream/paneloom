import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DataError, createPostgresAdapter, type ConnectionReason, type PostgresConnection } from "../src/index.js";
import { makeCert, type TestCert } from "./certs.js";
import { OWNER_URL, DATA_DB, PASSWORDS, port } from "./env.js";
import { startFakePg } from "./fake-pg.js";
import { TLS_ONLY_ROLE, TLS_ROLE, startTlsPostgres, type TlsServer } from "./tls-server.js";
import pg from "pg";

const adapter = createPostgresAdapter();
const reasonOf = async (config: Parameters<typeof adapter.connect>[0]): Promise<{ code: string; reason: ConnectionReason | undefined; text: string }> => {
  try {
    await adapter.connect(config);
  } catch (e) {
    expect(e).toBeInstanceOf(DataError);
    const err = e as DataError;
    return { code: err.code, reason: err.details?.["reason"] as ConnectionReason | undefined, text: JSON.stringify(err) + err.message + JSON.stringify(err.details) };
  }
  throw new Error("expected a rejection");
};
const ok = async (config: Parameters<typeof adapter.connect>[0]) => {
  const c = (await adapter.connect(config)) as PostgresConnection;
  const schema = await adapter.introspect(c);
  await c.close();
  return schema;
};

describe("the reasons of a failed connection, against the CI database", () => {
  const u = (user: string, password: string, host = "127.0.0.1", p = port(), db = DATA_DB, q = "") => `postgres://${user}:${password}@${host}:${p}/${db}${q}`;
  const reader = (over: { password?: string; host?: string; port?: string; db?: string } = {}) =>
    u("fx_reader", over.password ?? PASSWORDS.fx_reader, over.host, over.port, over.db);
  beforeAll(async () => {
    const c = new pg.Client({ connectionString: OWNER_URL() });
    await c.connect();
    await c.query("CREATE SCHEMA IF NOT EXISTS nousage");
    await c.query("CREATE TABLE IF NOT EXISTS nousage.t (a int)");
    await c.end();
  });
  it("auth_failed, database_missing, host_unreachable (closed port and unknown name), schema_missing (unknown and no USAGE)", async () => {
    expect(await reasonOf({ url: reader({ password: "pw-canary-2" }), schema: "fx" })).toMatchObject({ code: "connection_failed", reason: "auth_failed" });
    expect(await reasonOf({ url: reader({ db: "nonexistent_db" }), schema: "fx" })).toMatchObject({ code: "connection_failed", reason: "database_missing" });
    expect(await reasonOf({ url: reader({ host: "127.0.0.1", port: "1" }), schema: "fx" })).toMatchObject({ code: "connection_failed", reason: "host_unreachable" });
    expect(await reasonOf({ url: reader({ host: "nonexistent.invalid" }), schema: "fx" })).toMatchObject({ code: "connection_failed", reason: "host_unreachable" });
    expect(await reasonOf({ url: reader(), schema: "nope" })).toMatchObject({ code: "invalid_config", reason: "schema_missing" });
    expect(await reasonOf({ url: reader(), schema: "nousage" })).toMatchObject({ code: "invalid_config", reason: "schema_missing" });
  });
  it("holds no canary in the error, its details or its message", async () => {
    const r = await reasonOf({ url: "postgres://user-canary:pw-canary-1@host-canary.invalid:1/db-canary" });
    expect(r.text).not.toMatch(/user-canary|pw-canary-1|host-canary|db-canary|postgres:\/\//);
  });
  it("a server without TLS gives ssl_unsupported for verify-full and no-verify, and connects with disable", async () => {
    expect(await reasonOf({ url: reader() + "?sslmode=verify-full", schema: "fx" })).toMatchObject({ reason: "ssl_unsupported" });
    expect(await reasonOf({ url: reader() + "?sslmode=no-verify", schema: "fx" })).toMatchObject({ reason: "ssl_unsupported" });
    expect((await ok({ url: reader() + "?sslmode=disable", schema: "fx" })).tables.length).toBeGreaterThan(0);
  });
});

describe("a PostgreSQL with a self-signed certificate (container made by the test)", () => {
  let server: TlsServer;
  let good: TestCert;
  let other: TestCert;
  beforeAll(async () => {
    good = makeCert("localhost", "DNS:localhost");
    other = makeCert("localhost", "DNS:localhost");
    server = await startTlsPostgres(good);
  }, 120_000);
  afterAll(() => server?.stop());
  const url = (mode: string, o: { host?: string; user?: { name: string; password: string } } = {}) =>
    `postgres://${(o.user ?? TLS_ROLE).name}:${(o.user ?? TLS_ROLE).password}@${o.host ?? "localhost"}:${server.port}/postgres?sslmode=${mode}`;

  it("verify-full without a CA is certificate_untrusted; with the CA it connects and reads the schema", async () => {
    expect(await reasonOf({ url: url("verify-full"), schema: "s" })).toMatchObject({ code: "connection_failed", reason: "certificate_untrusted" });
    const schema = await ok({ url: url("verify-full"), schema: "s", ca: good.cert });
    expect(schema.tables.map((t) => t.name)).toEqual(["t"]);
  });
  it("no-verify connects", async () => {
    expect((await ok({ url: url("no-verify"), schema: "s" })).tables).toHaveLength(1);
  });
  it("a CA of another authority, and the right CA with an address the certificate does not name, are certificate_untrusted", async () => {
    expect(await reasonOf({ url: url("verify-full"), schema: "s", ca: other.cert })).toMatchObject({ reason: "certificate_untrusted" });
    expect(await reasonOf({ url: url("verify-full", { host: "127.0.0.1" }), schema: "s", ca: good.cert })).toMatchObject({ reason: "certificate_untrusted" });
  });
  it("disable connects where pg_hba.conf allows it and is ssl_required where only TLS is allowed", async () => {
    expect((await ok({ url: url("disable"), schema: "s" })).tables).toHaveLength(1);
    expect(await reasonOf({ url: url("disable", { user: TLS_ONLY_ROLE }), schema: "s" })).toMatchObject({ reason: "ssl_required" });
    expect((await ok({ url: url("no-verify", { user: TLS_ONLY_ROLE }), schema: "s" })).tables).toHaveLength(1);
  });
  it("a schema the role cannot use is schema_missing over TLS too; a wrong password is auth_failed", async () => {
    expect(await reasonOf({ url: url("no-verify"), schema: "closed" })).toMatchObject({ reason: "schema_missing" });
    expect(await reasonOf({ url: url("no-verify", { user: { name: "rd", password: "pw-canary" } }), schema: "s" })).toMatchObject({ reason: "auth_failed" });
  });
  it("a CA with a mode that does not verify is invalid_config before the network", async () => {
    expect(await reasonOf({ url: url("no-verify"), schema: "s", ca: good.cert })).toMatchObject({ code: "invalid_config" });
    expect(await reasonOf({ url: url("disable"), schema: "s", ca: good.cert })).toMatchObject({ code: "invalid_config" });
  });
});

describe("what the adapter sends, seen by a fake server", () => {
  it("an IP host: a DNS-only certificate is certificate_untrusted, an IP SAN connects (TLS completes)", async () => {
    const dnsOnly = makeCert("db.test", "DNS:db.test");
    const withIp = makeCert("db.test", "DNS:db.test,IP:127.0.0.1");
    const a = await startFakePg({ cert: dnsOnly });
    const b = await startFakePg({ cert: withIp });
    try {
      expect(await reasonOf({ url: `postgres://u:pw@127.0.0.1:${a.port}/db?sslmode=verify-full`, ca: dnsOnly.cert })).toMatchObject({ reason: "certificate_untrusted" });
      expect(a.seen.startup).toEqual([]);
      // past the handshake the fake server refuses the login: that is the proof the certificate was accepted
      expect(await reasonOf({ url: `postgres://u:pw@127.0.0.1:${b.port}/db?sslmode=verify-full`, ca: withIp.cert })).toMatchObject({ reason: "auth_failed" });
      expect(b.seen.startup).toHaveLength(1);
    } finally {
      await a.close();
      await b.close();
    }
  });
  it("an IPv6 host goes to the driver without brackets (when the host has ::1)", async () => {
    const cert = makeCert("db.test", "IP:::1");
    let fake;
    try {
      fake = await startFakePg({ cert, host: "::1" });
    } catch {
      return; // no IPv6 loopback on this host
    }
    try {
      expect(await reasonOf({ url: `postgres://u:pw@[::1]:${fake.port}/db?sslmode=verify-full`, ca: cert.cert })).toMatchObject({ reason: "auth_failed" });
    } finally {
      await fake.close();
    }
  });
  it("reads no PG* variable and no .pgpass: user, database, an SSL request and an empty password", async () => {
    const cert = makeCert("db.test", "DNS:db.test");
    const fake = await startFakePg({ cert, askPassword: true });
    const env = { PGPASSWORD: "env-pw-canary", PGUSER: "env-user-canary", PGHOST: "env-host-canary.invalid", PGDATABASE: "env-db-canary", PGSSLMODE: "disable", PGSSLROOTCERT: "/etc/passwd", PGPORT: "1", PGPASSFILE: "/etc/passwd" };
    const saved = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
    Object.assign(process.env, env);
    try {
      await reasonOf({ url: `postgres://u@127.0.0.1:${fake.port}/db?sslmode=no-verify` });
    } finally {
      for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k];
      else process.env[k] = v;
      await fake.close();
    }
    expect(fake.seen.sslRequest).toBe(true);
    expect(fake.seen.startup).toHaveLength(1);
    expect(fake.seen.startup[0]).toMatchObject({ user: "u", database: "db" });
    expect(fake.seen.passwords).toEqual([""]);
    expect(JSON.stringify(fake.seen)).not.toMatch(/canary/);
  });
  it("a URL with no mode sends no SSL request (a stored legacy URL), and ?host= does not name the server", async () => {
    const fake = await startFakePg({});
    try {
      await reasonOf({ url: `postgres://u:pw@127.0.0.1:${fake.port}/db?host=/tmp&sslrootcert=/etc/passwd` });
    } finally {
      await fake.close();
    }
    expect(fake.seen.sslRequest).toBe(false);
    expect(fake.seen.startup).toHaveLength(1);
  });
  it("a socket host, a missing user and a bad escape reject with invalid_config before the network", async () => {
    for (const url of ["postgres://u:p@%2Ftmp/db", "postgres://:p@127.0.0.1:1/db", "postgres://u:p%zz@127.0.0.1:1/db", "postgres://u%@127.0.0.1:1/db"])
      expect(await reasonOf({ url }), url).toMatchObject({ code: "invalid_config", reason: undefined });
  });
});
