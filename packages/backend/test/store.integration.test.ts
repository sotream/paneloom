import net from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DATABASE_URL, appWithMigrations, baselineSql, freePort, get, lines, resetDatabase, spawnCli, waitFor,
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
    expect(await versions()).toEqual([1, 2, 3, 4]);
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
