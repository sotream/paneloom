import net from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DATABASE_URL, appWithMigrations, baselineSql, dbProxy, freePort, get, lines, resetDatabase, spawnCli, waitFor,
  withClient, type Proc,
} from "./helpers.js";

const running: Proc[] = [];
const LOCK = "hashtextextended('paneloom:migrate', 0)";
const versions = async () =>
  (await withClient((c) => c.query("SELECT version FROM schema_migrations ORDER BY applied_at, version"))).rows.map(
    (r) => r.version as number,
  );

const serve = async (env: Record<string, string> = {}, cli?: string) => {
  const port = await freePort();
  const p = spawnCli(["serve"], { DATABASE_URL, PORT: String(port), ...env }, cli);
  running.push(p);
  await waitFor(async () => (await get(port, "/livez")).status === 200);
  return { p, port };
};

beforeEach(resetDatabase);
afterEach(async () => {
  for (const p of running.splice(0)) {
    p.child.kill("SIGKILL");
    await p.exit;
  }
});

describe("migrate with custom migration directories", () => {
  it("applies only pending migrations", async () => {
    const first = appWithMigrations({ "0001_baseline.sql": baselineSql() });
    expect(await spawnCli(["migrate"], { DATABASE_URL }, first).exit).toBe(0);
    const cli = appWithMigrations({ "0001_baseline.sql": baselineSql(), "0002_add_demo.sql": "CREATE TABLE demo (id int);" });
    const p = spawnCli(["migrate"], { DATABASE_URL }, cli);
    expect(await p.exit).toBe(0);
    expect(lines(p).filter((l) => l.msg === "migration applied").map((l) => l.version)).toEqual([2]);
    expect(await versions()).toEqual([1, 2]);
  });

  it("applies in version order", async () => {
    const fixed = appWithMigrations({
      "0001_baseline.sql": baselineSql(),
      "0002_a.sql": "CREATE TABLE a (id int PRIMARY KEY);",
      "0003_b.sql": "CREATE TABLE b (id int REFERENCES a (id));",
    });
    expect(await spawnCli(["migrate"], { DATABASE_URL }, fixed).exit).toBe(0);
    expect(await versions()).toEqual([1, 2, 3]);
  });

  it("a failing migration is atomic", async () => {
    const cli = appWithMigrations({
      "0001_baseline.sql": baselineSql(),
      "0002_bad.sql": "CREATE TABLE half_done (id int); SELECT * FROM does_not_exist;",
    });
    expect(await spawnCli(["migrate"], { DATABASE_URL }, cli).exit).toBe(1);
    expect(await versions()).toEqual([1]);
    const t = await withClient((c) => c.query("SELECT to_regclass('half_done') AS t"));
    expect(t.rows[0].t).toBeNull();
  });

  it("lock timeout exits 1 after about 60 seconds", async () => {
    await withClient(async (holder) => {
      await holder.query(`SELECT pg_advisory_lock(${LOCK})`);
      const t0 = Date.now();
      expect(await spawnCli(["migrate"], { DATABASE_URL }).exit).toBe(1);
      const s = (Date.now() - t0) / 1000;
      expect(s).toBeGreaterThan(55);
      expect(s).toBeLessThan(70);
    });
  });

  it("an unreachable store fails within 15 seconds", async () => {
    const t0 = Date.now();
    expect(await spawnCli(["migrate"], { DATABASE_URL: "postgres://u:p@10.255.255.1:5432/db" }).exit).toBe(1);
    expect(Date.now() - t0).toBeLessThan(15000);
  });
});

describe("AUTO_MIGRATE", () => {
  it("a failing migration is retried, startupz stays 503, errors are logged", async () => {
    const cli = appWithMigrations({ "0001_baseline.sql": baselineSql(), "0002_bad.sql": "SELECT * FROM does_not_exist;" });
    const { p, port } = await serve({ AUTO_MIGRATE: "true" }, cli);
    await new Promise((r) => setTimeout(r, 10500));
    expect((await get(port, "/startupz")).status).toBe(503);
    expect((await get(port, "/livez")).status).toBe(200);
    expect(lines(p).filter((l) => l.level === "error").length).toBeGreaterThanOrEqual(2);
  });

  it("three replicas migrate once", async () => {
    const ports = await Promise.all([serve({ AUTO_MIGRATE: "true" }), serve({ AUTO_MIGRATE: "true" }), serve({ AUTO_MIGRATE: "true" })]);
    for (const { port } of ports) await waitFor(async () => (await get(port, "/readyz")).status === 200, 30000);
    expect(await versions()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  });
});

describe("readiness", () => {
  it("newer schema is ready; losing schema_migrations flips readiness and logs each change once", async () => {
    await spawnCli(["migrate"], { DATABASE_URL }).exit;
    const { p, port } = await serve();
    await waitFor(async () => (await get(port, "/readyz")).status === 200);
    await withClient((c) => c.query("INSERT INTO schema_migrations (version, name, checksum) VALUES (9999, 'future', 'x')"));
    expect((await get(port, "/readyz")).status).toBe(200);
    await withClient((c) => c.query("DELETE FROM schema_migrations WHERE version = 9999; ALTER TABLE schema_migrations RENAME TO sm_off"));
    expect((await get(port, "/readyz")).status).toBe(503);
    expect((await get(port, "/readyz")).body).toEqual({ status: "not_ready", checks: { store: "ok", migrations: "pending" } });
    await withClient((c) => c.query("ALTER TABLE sm_off RENAME TO schema_migrations"));
    expect((await get(port, "/readyz")).status).toBe(200);
    const flips = lines(p).filter((l) => l.msg === "readiness changed");
    expect(flips.map((l) => [l.level, l.ready])).toEqual([["warn", false], ["warn", true]]);
  });

  it("a lock held on schema_migrations makes readyz fail after about 2 seconds without details", async () => {
    await spawnCli(["migrate"], { DATABASE_URL }).exit;
    const { port } = await serve();
    await withClient(async (locker) => {
      await locker.query("BEGIN; LOCK TABLE schema_migrations IN ACCESS EXCLUSIVE MODE");
      const t0 = Date.now();
      const r = await get(port, "/readyz");
      const ms = Date.now() - t0;
      expect(ms).toBeGreaterThan(1500);
      expect(ms).toBeLessThan(3500);
      expect(r).toMatchObject({ status: 503, body: { status: "not_ready", checks: { store: "fail", migrations: "unknown" } } });
      await locker.query("ROLLBACK");
    });
  });

  it("survives its sessions being terminated (reconnects)", async () => {
    await spawnCli(["migrate"], { DATABASE_URL }).exit;
    const { p, port } = await serve();
    await waitFor(async () => (await get(port, "/readyz")).status === 200);
    await withClient((c) => c.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = 'paneloom'"));
    await waitFor(async () => (await get(port, "/readyz")).status === 200, 30000);
    expect(p.child.exitCode).toBeNull();
  });
});

describe("shutdown", () => {
  it("SIGINT exits 0 quickly", async () => {
    const { p } = await serve();
    const t0 = Date.now();
    p.child.kill("SIGINT");
    expect(await p.exit).toBe(0);
    expect(Date.now() - t0).toBeLessThan(2000);
  });

  describe("with a request held by a lock", () => {
    const hold = async (timeout: string) => {
      await spawnCli(["migrate"], { DATABASE_URL }).exit;
      const { p, port } = await serve({ SHUTDOWN_TIMEOUT: timeout });
      await waitFor(async () => (await get(port, "/readyz")).status === 200);
      return { p, port };
    };

    it("refuses new connections, reports shutdown on open ones, ignores a second signal", async () => {
      const { p, port } = await hold("6");
      await withClient(async (locker) => {
        await locker.query("BEGIN; LOCK TABLE schema_migrations IN ACCESS EXCLUSIVE MODE");
        const open = net.connect(port, "127.0.0.1");
        await new Promise((r) => open.once("connect", r));
        const slow = get(port, "/readyz").catch(() => undefined);
        await new Promise((r) => setTimeout(r, 300));
        const t0 = Date.now();
        p.child.kill("SIGTERM");
        await new Promise((r) => setTimeout(r, 300));
        p.child.kill("SIGTERM");

        const fresh = net.connect(port, "127.0.0.1");
        const got = await new Promise<string>((resolveGot) => {
          let data = "";
          fresh.on("data", (d) => (data += d));
          fresh.on("error", () => resolveGot(data));
          fresh.on("close", () => resolveGot(data));
          setTimeout(() => resolveGot(data), 1500);
        });
        expect(got).toBe("");
        fresh.destroy();

        let reply = "";
        open.on("data", (d) => (reply += d));
        open.write("GET /readyz HTTP/1.1\r\nHost: x\r\n\r\n");
        await waitFor(async () => reply.includes("\r\n\r\n") && reply, 3000);
        expect(reply).toMatch(/^HTTP\/1\.1 503/);
        expect(reply.toLowerCase()).toContain("connection: close");
        expect(reply).toContain('"shutting_down"');
        open.destroy();

        await slow;
        await locker.query("ROLLBACK");
        const code = await p.exit;
        expect(code).toBe(0);
        // the held request finishes only after the 2 s query limit; a second signal must not cut it short
        expect(Date.now() - t0).toBeGreaterThan(1500);
      });
    });
  });
});

const BAD = "CREATE TABLE half_done (id int); SELECT * FROM does_not_exist;";
const migrateWith = (files: Record<string, string>, env: Record<string, string> = {}) =>
  spawnCli(["migrate"], { DATABASE_URL, ...env }, appWithMigrations(files));

describe("migrate, more cases", () => {
  it("sets application_name paneloom", async () => {
    await withClient(async (holder) => {
      await holder.query(`SELECT pg_advisory_lock(${LOCK})`);
      const p = spawnCli(["migrate"], { DATABASE_URL });
      const seen = await waitFor(async () => {
        const r = await withClient((c) => c.query("SELECT DISTINCT application_name FROM pg_stat_activity WHERE datname = current_database()"));
        return r.rows.some((x) => x.application_name === "paneloom");
      });
      expect(seen).toBe(true);
      await holder.query(`SELECT pg_advisory_unlock(${LOCK})`);
      expect(await p.exit).toBe(0);
    });
  });

  it("honours sslmode: require fails against a server without TLS and applies nothing, disable connects", async () => {
    expect(await spawnCli(["migrate"], { DATABASE_URL: `${DATABASE_URL}?sslmode=require` }).exit).toBe(1);
    expect((await withClient((c) => c.query("SELECT 1 FROM information_schema.tables WHERE table_schema = 'public'"))).rowCount).toBe(0);
    expect(await spawnCli(["migrate"], { DATABASE_URL: `${DATABASE_URL}?sslmode=disable` }).exit).toBe(0);
  });

  it("schema_migrations has the specified columns and a primary key", async () => {
    expect(await spawnCli(["migrate"], { DATABASE_URL }).exit).toBe(0);
    const cols = await withClient((c) =>
      c.query("SELECT column_name || ':' || data_type || ':' || is_nullable || ':' || coalesce(column_default, '') AS d FROM information_schema.columns WHERE table_name = 'schema_migrations' ORDER BY ordinal_position"),
    );
    expect(cols.rows.map((r) => r.d)).toEqual(["version:integer:NO:", "name:text:NO:", "checksum:text:NO:", "applied_at:timestamp with time zone:NO:now()"]);
    const pk = await withClient((c) => c.query("SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid WHERE c.relname = 'schema_migrations' AND i.indisprimary"));
    expect(pk.rowCount).toBe(1);
  });

  it("a failing migration stops the run: later migrations are not applied", async () => {
    const p = migrateWith({ "0001_baseline.sql": baselineSql(), "0002_bad.sql": BAD, "0003_after.sql": "CREATE TABLE after_bad (id int);" });
    expect(await p.exit).toBe(1);
    expect((await withClient((c) => c.query("SELECT to_regclass('public.after_bad') AS t"))).rows[0].t).toBeNull();
    expect(await versions()).toEqual([1]);
  });

  it("a checksum mismatch applies nothing, not even a pending later migration", async () => {
    expect(await spawnCli(["migrate"], { DATABASE_URL }).exit).toBe(0);
    await withClient((c) => c.query("DELETE FROM schema_migrations WHERE version > 1; UPDATE schema_migrations SET checksum = 'x' WHERE version = 1"));
    const p = migrateWith({ "0001_baseline.sql": baselineSql(), "0002_add_demo.sql": "CREATE TABLE demo (id int);" });
    expect(await p.exit).toBe(1);
    expect(p.stderr()).toMatch(/0001|version 1/);
    expect((await withClient((c) => c.query("SELECT to_regclass('public.demo') AS t"))).rows[0].t).toBeNull();
    expect(await versions()).toEqual([1]);
  });
});

describe("AUTO_MIGRATE, more cases", () => {
  it("retries succeed once the failing migration is fixed", async () => {
    const cli = appWithMigrations({ "0001_baseline.sql": baselineSql(), "0002_bad.sql": BAD });
    const { port } = await serve({ AUTO_MIGRATE: "true" }, cli);
    await new Promise((r) => setTimeout(r, 3000));
    expect((await get(port, "/startupz")).status).toBe(503);
    // the cause is fixed from the database side: the table the bad migration selects from now exists
    await withClient((c) => c.query("CREATE TABLE does_not_exist (id int)"));
    await waitFor(async () => (await get(port, "/startupz")).status === 200, 30000);
  }, 60_000);

  it("waits for the migrate advisory lock: /startupz stays 503 until it is released", async () => {
    await withClient(async (holder) => {
      await holder.query(`SELECT pg_advisory_lock(${LOCK})`);
      const { port } = await serve({ AUTO_MIGRATE: "true" });
      await new Promise((r) => setTimeout(r, 4000));
      expect((await get(port, "/startupz")).status).toBe(503);
      expect((await withClient((c) => c.query("SELECT 1 FROM information_schema.tables WHERE table_schema = 'public'"))).rowCount).toBe(0);
      await holder.query(`SELECT pg_advisory_unlock(${LOCK})`);
      await waitFor(async () => (await get(port, "/startupz")).status === 200, 30000);
    });
  }, 60_000);
});

describe("the store goes away and comes back", () => {
  const withProxy = async (env: Record<string, string> = {}) => {
    const proxyPort = await freePort();
    const proxy = dbProxy(proxyPort);
    await proxy.start();
    await spawnCli(["migrate"], { DATABASE_URL }).exit;
    const { p, port } = await serve({ DATABASE_URL: proxy.url(), ...env });
    await waitFor(async () => (await get(port, "/readyz")).status === 200);
    return { p, port, proxy };
  };

  it("livez stays 200, readyz is 503 within 3 s, readiness recovers in the same process, startupz stays 200", async () => {
    const { p, port, proxy } = await withProxy();
    await proxy.stop();
    const t0 = Date.now();
    const r = await get(port, "/readyz");
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(r).toMatchObject({ status: 503, body: { status: "not_ready", checks: { store: "fail" } } });
    expect(await get(port, "/livez")).toMatchObject({ status: 200, body: { status: "ok" } });
    expect(await get(port, "/startupz")).toMatchObject({ status: 200, body: { status: "started" } });
    await proxy.start();
    await waitFor(async () => (await get(port, "/readyz")).status === 200, 30000);
    expect(p.child.exitCode).toBeNull();
    await proxy.stop();
  }, 90_000);

  it("startupz turns 200 when the store becomes reachable later, without a restart", async () => {
    const proxyPort = await freePort();
    const proxy = dbProxy(proxyPort);
    await spawnCli(["migrate"], { DATABASE_URL }).exit;
    const { p, port } = await serve({ DATABASE_URL: proxy.url() });
    expect(await get(port, "/startupz")).toMatchObject({ status: 503, body: { status: "starting" } });
    await proxy.start();
    await waitFor(async () => (await get(port, "/startupz")).status === 200, 30000);
    expect((await get(port, "/startupz")).body).toEqual({ status: "started" });
    expect(p.child.exitCode).toBeNull();
    await proxy.stop();
  }, 90_000);

  it("readyz is 200 again after a lock on schema_migrations is released", async () => {
    await spawnCli(["migrate"], { DATABASE_URL }).exit;
    const { port } = await serve();
    await waitFor(async () => (await get(port, "/readyz")).status === 200);
    await withClient(async (locker) => {
      await locker.query("BEGIN; LOCK TABLE schema_migrations IN ACCESS EXCLUSIVE MODE");
      expect((await get(port, "/readyz")).status).toBe(503);
      await locker.query("ROLLBACK");
    });
    expect(await waitFor(async () => (await get(port, "/readyz")).status === 200, 15000)).toBe(true);
  });
});
