import { createHash } from "node:crypto";
import net from "node:net";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DATABASE_URL, freePort, get, lines, resetDatabase, spawnCli, waitFor, withClient, type Proc,
} from "./helpers.js";

const BASELINE = readFileSync(join(import.meta.dirname, "../migrations/0001_baseline.sql"));
const running: Proc[] = [];

const serve = async (env: Record<string, string> = {}) => {
  const port = await freePort();
  const p = spawnCli(["serve"], { DATABASE_URL, PORT: String(port), ...env });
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

describe("migrate", () => {
  it("applies the baseline, then reports nothing pending, and detects edits", async () => {
    const first = spawnCli(["migrate"], { DATABASE_URL });
    expect(await first.exit).toBe(0);
    expect(lines(first).find((l) => l.msg === "migration applied")).toMatchObject({ version: 1, name: "baseline" });
    const rows = await withClient((c) => c.query("SELECT * FROM schema_migrations"));
    expect(rows.rows.map((r) => r.version)).toEqual([1, 2, 3, 4]);
    expect(rows.rows[0].checksum).toBe(createHash("sha256").update(BASELINE).digest("hex"));
    const info = await withClient((c) => c.query("SELECT * FROM store_info"));
    expect(info.rows).toEqual([{ key: "schema_family", value: "paneloom" }]);

    const second = spawnCli(["migrate"], { DATABASE_URL });
    expect(await second.exit).toBe(0);
    expect(lines(second).some((l) => l.msg === "no pending migrations")).toBe(true);

    await withClient((c) => c.query("UPDATE schema_migrations SET checksum = 'x' WHERE version = 1"));
    const bad = spawnCli(["migrate"], { DATABASE_URL });
    expect(await bad.exit).toBe(1);
    expect(bad.stderr()).toMatch(/0001|version 1/);
  });

  it("two at once apply each migration once", async () => {
    const a = spawnCli(["migrate"], { DATABASE_URL });
    const b = spawnCli(["migrate"], { DATABASE_URL });
    expect([await a.exit, await b.exit]).toEqual([0, 0]);
    expect((await withClient((c) => c.query("SELECT 1 FROM schema_migrations"))).rowCount).toBe(4);
  });

  it("waits for the advisory lock", async () => {
    await withClient(async (holder) => {
      await holder.query("SELECT pg_advisory_lock(hashtextextended('paneloom:migrate', 0))");
      const p = spawnCli(["migrate"], { DATABASE_URL });
      await new Promise((r) => setTimeout(r, 2000));
      expect(p.child.exitCode).toBeNull();
      await holder.query("SELECT pg_advisory_unlock(hashtextextended('paneloom:migrate', 0))");
      expect(await p.exit).toBe(0);
    });
  });

  it("does not leak the password when the store is unreachable", async () => {
    const p = spawnCli(["migrate"], { DATABASE_URL: "postgres://paneloom:pw-canary-9f2@127.0.0.1:1/paneloom" });
    expect(await p.exit).toBe(1);
    expect(p.stdout() + p.stderr()).not.toContain("pw-canary-9f2");
  });
});

describe("serve", () => {
  it("empty database, no auto migrate: starts, not ready, schema untouched", async () => {
    const { port } = await serve();
    await waitFor(async () => (await get(port, "/startupz")).status === 200);
    const r = await get(port, "/readyz");
    expect(r.status).toBe(503);
    expect(r.body).toEqual({ status: "not_ready", checks: { store: "ok", migrations: "pending" } });
    expect((await withClient((c) => c.query("SELECT 1 FROM pg_tables WHERE schemaname = 'public'"))).rowCount).toBe(0);
  });

  it("AUTO_MIGRATE makes it ready; sessions are named; SIGTERM is clean and closes sessions", async () => {
    const { p, port } = await serve({ AUTO_MIGRATE: "true" });
    await waitFor(async () => (await get(port, "/readyz")).status === 200);
    expect((await get(port, "/readyz")).body).toEqual({
      status: "ready", checks: { store: "ok", migrations: "ok" }, degraded: [],
    });
    const names = await withClient((c) => c.query("SELECT DISTINCT application_name FROM pg_stat_activity"));
    expect(names.rows.map((r) => r.application_name)).toContain("paneloom");
    const t0 = Date.now();
    p.child.kill("SIGTERM");
    expect(await p.exit).toBe(0);
    expect(Date.now() - t0).toBeLessThan(2000);
    const msgs = lines(p).map((l) => l.msg);
    expect(msgs.filter((m) => /listening/i.test(String(m)))).toEqual(["listening"]);
    expect(msgs.indexOf("shutdown started")).toBeLessThan(msgs.indexOf("shutdown complete"));
    for (const l of lines(p)) expect(l.time).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(p.stderr()).toBe("");
    const after = await withClient((c) => c.query("SELECT 1 FROM pg_stat_activity WHERE application_name = 'paneloom'"));
    expect(after.rowCount).toBe(0);
  });

  it("reads DATABASE_URL_FILE with CRLF", async () => {
    await spawnCli(["migrate"], { DATABASE_URL }).exit;
    const file = join(mkdtempSync(join(tmpdir(), "db-")), "url");
    writeFileSync(file, `${DATABASE_URL}\r\n`);
    const { port } = await serve({ DATABASE_URL_FILE: file, DATABASE_URL: "" });
    await waitFor(async () => (await get(port, "/readyz")).status === 200);
  });

  it("unreachable store: livez 200, startupz 503", async () => {
    const port = await freePort();
    const p = spawnCli(["serve"], { DATABASE_URL: "postgres://u:p@127.0.0.1:1/db", PORT: String(port) });
    running.push(p);
    await waitFor(async () => (await get(port, "/livez")).status === 200);
    expect(await get(port, "/startupz")).toMatchObject({ status: 503, body: { status: "starting" } });
  });

  it("port in use: exits 1 with a fatal line last", async () => {
    const { port } = await serve();
    const p = spawnCli(["serve"], { DATABASE_URL, PORT: String(port) });
    expect(await p.exit).toBe(1);
    expect(lines(p).at(-1)).toMatchObject({ level: "fatal" });
  });

  it("readiness: held query times out in ~2s, shutdown waits for it, timeout exits 1", async () => {
    await spawnCli(["migrate"], { DATABASE_URL }).exit;
    const { p, port } = await serve({ SHUTDOWN_TIMEOUT: "1" });
    await waitFor(async () => (await get(port, "/readyz")).status === 200);
    await withClient(async (locker) => {
      await locker.query("BEGIN; LOCK TABLE schema_migrations IN ACCESS EXCLUSIVE MODE");
      const t0 = Date.now();
      const slow = get(port, "/readyz").catch(() => undefined);
      await new Promise((r) => setTimeout(r, 300));
      p.child.kill("SIGTERM");
      const t1 = Date.now();
      expect(await p.exit).toBe(1);
      expect(Date.now() - t1).toBeLessThan(2500);
      expect(lines(p).find((l) => l.msg === "shutdown timeout")).toMatchObject({ level: "error" });
      await slow;
      expect(Date.now() - t0).toBeGreaterThan(1000);
      await locker.query("ROLLBACK");
    });
  });

  it("in-flight request is answered before exit 0", async () => {
    await spawnCli(["migrate"], { DATABASE_URL }).exit;
    const { p, port } = await serve({ SHUTDOWN_TIMEOUT: "10" });
    await waitFor(async () => (await get(port, "/readyz")).status === 200);
    await withClient(async (locker) => {
      await locker.query("BEGIN; LOCK TABLE schema_migrations IN ACCESS EXCLUSIVE MODE");
      const slow = get(port, "/readyz");
      await new Promise((r) => setTimeout(r, 300));
      p.child.kill("SIGTERM");
      const res = await slow;
      expect(res.status).toBe(503);
      expect(await p.exit).toBe(0);
      await locker.query("ROLLBACK");
    });
  });
});

describe("shutdown connections", () => {
  it("request in the parse stage still gets a complete response", async () => {
    const { p, port } = await serve({ SHUTDOWN_TIMEOUT: "10" });
    const sock = net.connect(port, "127.0.0.1");
    let data = "";
    sock.on("data", (d) => (data += d));
    sock.on("error", () => {});
    await new Promise((r) => sock.once("connect", r));
    sock.write("GET /readyz HTTP/1.1\r\nHost: x\r\n");
    await new Promise((r) => setTimeout(r, 200));
    p.child.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 300));
    sock.write("Connection: close\r\n\r\n");
    await new Promise((r) => sock.once("close", r));
    expect(data).toMatch(/^HTTP\/1\.1 \d{3}/);
    expect(data).toContain('"status"');
    expect(await p.exit).toBe(0);
  });

  it("idle keep-alive connection is closed and the process exits 0 within 2s", async () => {
    const { p, port } = await serve();
    const sock = net.connect(port, "127.0.0.1");
    sock.on("error", () => {});
    await new Promise((r) => sock.once("connect", r));
    sock.write("GET /livez HTTP/1.1\r\nHost: x\r\n\r\n");
    await new Promise((r) => sock.once("data", r));
    const t0 = Date.now();
    p.child.kill("SIGTERM");
    expect(await p.exit).toBe(0);
    expect(Date.now() - t0).toBeLessThan(2000);
    sock.destroy();
  });
});

describe("healthcheck", () => {
  it("0 against a live service, 1 for readyz when not ready", async () => {
    const { port } = await serve();
    expect(await spawnCli(["healthcheck"], { PORT: String(port) }).exit).toBe(0);
    expect(await spawnCli(["healthcheck", "readyz"], { PORT: String(port) }).exit).toBe(1);
    expect(await spawnCli(["healthcheck"], { PORT: String(await freePort()) }).exit).toBe(1);
  });
});
