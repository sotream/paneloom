import net from "node:net";
import mysql from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMysqlAdapter, DataError } from "../src/index.js";

/*
 * Black-box tests of an abort while a run waits for a pooled MySQL session (mysql-adapter: "Cancel": "execution aborted
 * through limits.signal SHALL end with cancelled, within 3 seconds"; "After a timeout, a cancel or any error the
 * connection SHALL remain usable"; "a pool of at most maxConnections sessions"), written by the tester from the specs and
 * the CHANGELOG entry of #360 ("A session that arrives after the abort is destroyed, never used and never returned to the
 * pool"). Two waits: for a free slot (maxConnections 1, the slot held by a run blocked on a table lock) and for the
 * handshake (a proxy that holds the server greeting). One server per run: MYSQL_TEST_URL or MARIADB_TEST_URL (root).
 * Every object is pt_ and dropped.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ROOT = process.env.MYSQL_TEST_URL ?? process.env.MARIADB_TEST_URL;
const A = ROOT ? new URL(ROOT) : new URL("mysql://u:p@127.0.0.1:1/x");
const PW = "reader-test-only";
const USER = "pt_gcreader";
const adapter = createMysqlAdapter();
let root: Any;
const codeOf = (e: unknown) => (e instanceof DataError ? e.code : `not a DataError: ${String(e)}`);
const url = (port = Number(A.port)) => `mysql://${USER}:${PW}@${A.hostname}:${port}/pt_gc?sslmode=disable`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const sessions = async () => Number((await root.query("SELECT COUNT(*) AS n FROM information_schema.PROCESSLIST WHERE USER = ?", [USER]))[0][0].n);
const COUNT = { source: "pt_gc", table: "orders", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 } as Any;

/** Waits until a session of the reader waits for the table lock, so the one pool slot is surely taken. */
async function untilLockWait() {
  for (let i = 0; i < 100; i++) {
    const [r] = await root.query("SELECT COUNT(*) AS n FROM information_schema.PROCESSLIST WHERE USER = ? AND STATE LIKE '%lock%'", [USER]);
    if (Number(r[0].n) > 0) return;
    await sleep(50);
  }
  throw new Error("no session of the reader waits for the lock");
}

/**
 * A TCP proxy to the server. While armed, a new connection gets the server's bytes (the greeting first) only after `ms`.
 * It records, per connection, when it was accepted, whether it was held, when the client side closed and what the client
 * sent after the hold ended.
 */
async function greetingProxy(ms: number) {
  let armed = false;
  type Conn = { held: boolean; releasedAt: number; closedAt: number; afterRelease: string; client: net.Socket };
  const conns: Conn[] = [];
  const sockets = new Set<net.Socket>();
  const srv = net.createServer((client) => {
    const up = net.connect(Number(A.port), A.hostname);
    const c: Conn = { held: armed, releasedAt: 0, closedAt: 0, afterRelease: "", client };
    conns.push(c);
    for (const x of [client, up]) {
      sockets.add(x);
      x.on("error", () => undefined);
      x.on("close", () => sockets.delete(x));
    }
    const pending: (Buffer | string)[] = [];
    let holding = c.held;
    if (holding)
      setTimeout(() => {
        holding = false;
        c.releasedAt = Date.now();
        if (!client.destroyed) for (const d of pending) client.write(d);
      }, ms);
    up.on("data", (d) => (holding ? pending.push(d) : client.write(d)));
    client.on("data", (d) => {
      if (c.releasedAt) c.afterRelease += d.toString("latin1");
      up.write(d);
    });
    client.on("close", () => {
      c.closedAt = Date.now();
      up.destroy();
    });
    up.on("close", () => client.destroy());
  });
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  return {
    port: (srv.address() as net.AddressInfo).port,
    arm: (on: boolean) => (armed = on),
    conns,
    /** Closes every connection open now, so the pool has to open a new one. */
    dropAll: () => {
      for (const c of conns) if (!c.closedAt) c.client.destroy();
    },
    close: () => {
      for (const x of sockets) x.destroy();
      return new Promise<void>((r) => srv.close(() => r()));
    },
  };
}

describe.skipIf(!ROOT)("mysql-adapter: an abort while the run waits for a session", () => {
  let flavor = "";
  beforeAll(async () => {
    root = await mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password) });
    const [[v]] = await root.query("SELECT VERSION() AS v");
    flavor = /mariadb/i.test(v.v) ? "mariadb" : "mysql";
    for (const sql of [
      "DROP DATABASE IF EXISTS `pt_gc`",
      "CREATE DATABASE `pt_gc`",
      "CREATE TABLE `pt_gc`.`orders` (`id` int PRIMARY KEY) DEFAULT CHARSET=utf8mb4",
      "INSERT INTO `pt_gc`.`orders` VALUES (1), (2), (3), (4)",
      `DROP USER IF EXISTS '${USER}'@'%'`,
      `CREATE USER '${USER}'@'%' IDENTIFIED BY '${PW}'`,
      `GRANT SELECT ON \`pt_gc\`.* TO '${USER}'@'%'`,
    ])
      await root.query(sql);
  }, 60_000);
  afterAll(async () => {
    if (!root) return;
    await root.query("UNLOCK TABLES");
    for (const sql of ["DROP DATABASE IF EXISTS `pt_gc`", `DROP USER IF EXISTS '${USER}'@'%'`]) await root.query(sql);
    await root.end();
  });

  /** One pool slot, taken by a run that waits for a WRITE lock root holds; `release()` unlocks and awaits that run. */
  async function busySlot(c: Any, q: Any) {
    await root.query("LOCK TABLES `pt_gc`.`orders` WRITE");
    const busy = adapter.execute(c, q, { timeoutMs: 20_000, maxRows: 10 }).then((x: Any) => Number(x.rows[0].n), (e) => codeOf(e));
    await untilLockWait();
    return {
      release: async () => {
        await root.query("UNLOCK TABLES");
        return busy;
      },
    };
  }

  it("control: with the one slot busy and no abort, a second run waits and then returns its rows", async () => {
    const c = await adapter.connect({ url: url(), maxConnections: 1 });
    try {
      const q = adapter.compile(COUNT, await adapter.introspect(c));
      const slot = await busySlot(c, q);
      let second: unknown = "pending";
      const run = adapter.execute(c, q, { timeoutMs: 20_000, maxRows: 10 }).then((x: Any) => (second = Number(x.rows[0].n)), (e) => (second = codeOf(e)));
      await sleep(1000);
      expect(second, "the second run waited for the slot").toBe("pending");
      expect(await sessions(), "at most maxConnections sessions").toBeLessThanOrEqual(1);
      expect(await slot.release()).toBe(4);
      await run;
      expect(second).toBe(4);
    } finally {
      await root.query("UNLOCK TABLES");
      await c.close();
    }
  }, 60_000);

  it("an abort while waiting for a free slot is cancelled within 3 s; the busy run and a later run return their rows", async () => {
    const c = await adapter.connect({ url: url(), maxConnections: 1 });
    try {
      const q = adapter.compile(COUNT, await adapter.introspect(c));
      const slot = await busySlot(c, q);
      const ac = new AbortController();
      let abortedAt = 0;
      const run = adapter.execute(c, q, { timeoutMs: 20_000, maxRows: 10, signal: ac.signal } as Any).then(() => "resolved", (e) => codeOf(e));
      setTimeout(() => {
        abortedAt = Date.now();
        ac.abort();
      }, 300);
      const got = await run;
      const cancelledAt = Date.now();
      expect(got, flavor).toBe("cancelled");
      expect(abortedAt).toBeGreaterThan(0);
      expect(cancelledAt - abortedAt).toBeLessThan(3000);
      expect(await slot.release(), "the run that held the slot").toBe(4);
      // the slot the aborted waiter would have got is freed: the next run gets a session at once
      const t0 = Date.now();
      const ok = await adapter.execute(c, q, { timeoutMs: 5000, maxRows: 10 }).then((x: Any) => Number(x.rows[0].n), (e) => codeOf(e));
      expect([ok, Date.now() - t0 < 3000]).toEqual([4, true]);
      expect(await sessions(), "at most maxConnections sessions").toBeLessThanOrEqual(1);
    } finally {
      await root.query("UNLOCK TABLES");
      await c.close();
    }
  }, 60_000);

  it("five waiters aborted while the slot is busy leave the connection usable: three runs in a row return at once", async () => {
    const c = await adapter.connect({ url: url(), maxConnections: 1 });
    try {
      const q = adapter.compile(COUNT, await adapter.introspect(c));
      const slot = await busySlot(c, q);
      const waiters = Array.from({ length: 5 }, () => {
        const ac = new AbortController();
        const run = adapter.execute(c, q, { timeoutMs: 20_000, maxRows: 10, signal: ac.signal } as Any).then(() => "resolved", (e) => codeOf(e));
        return { ac, run };
      });
      await sleep(300);
      for (const w of waiters) w.ac.abort();
      expect(await Promise.all(waiters.map((w) => w.run))).toEqual(Array(5).fill("cancelled"));
      expect(await slot.release()).toBe(4);
      for (let i = 0; i < 3; i++) {
        const t0 = Date.now();
        const ok = await adapter.execute(c, q, { timeoutMs: 5000, maxRows: 10 }).then((x: Any) => Number(x.rows[0].n), (e) => codeOf(e));
        expect([i, ok, Date.now() - t0 < 3000]).toEqual([i, 4, true]);
      }
      await sleep(500);
      expect(await sessions(), "at most maxConnections sessions").toBeLessThanOrEqual(1);
    } finally {
      await root.query("UNLOCK TABLES");
      await c.close();
    }
  }, 60_000);

  it("control: with the server greeting held 3 s and no abort, the run returns its rows", async () => {
    const p = await greetingProxy(3000);
    const c = await adapter.connect({ url: url(p.port), maxConnections: 1 });
    try {
      const q = adapter.compile(COUNT, await adapter.introspect(c));
      p.dropAll();
      await sleep(300);
      p.arm(true);
      const t0 = Date.now();
      const r = await adapter.execute(c, q, { timeoutMs: 20_000, maxRows: 10 }).then((x: Any) => Number(x.rows[0].n), (e) => codeOf(e));
      expect(p.conns.filter((x) => x.held).length, "the run opened a new connection while the proxy held").toBeGreaterThan(0);
      expect([r, Date.now() - t0 < 8000]).toEqual([4, true]);
    } finally {
      await c.close();
      await p.close();
    }
  }, 60_000);

  it("an abort while waiting for the handshake is cancelled within 3 s; the late session is closed unused, and the slot is freed", async () => {
    const p = await greetingProxy(3000);
    const c = await adapter.connect({ url: url(p.port), maxConnections: 1 });
    try {
      const q = adapter.compile(COUNT, await adapter.introspect(c));
      p.dropAll();
      await sleep(300);
      p.arm(true);
      const ac = new AbortController();
      let abortedAt = 0;
      const run = adapter.execute(c, q, { timeoutMs: 20_000, maxRows: 10, signal: ac.signal } as Any).then(() => "resolved", (e) => codeOf(e));
      setTimeout(() => {
        abortedAt = Date.now();
        ac.abort();
      }, 300);
      const got = await run;
      const cancelledAt = Date.now();
      p.arm(false);
      const held = p.conns.filter((x) => x.held);
      expect(held.length, "the run opened a new connection while the proxy held").toBeGreaterThan(0);
      expect(got, flavor).toBe("cancelled");
      expect(cancelledAt - abortedAt).toBeLessThan(3000);
      // the greeting is released 3 s after the connection was opened; give the late session 3 s more to be closed
      await sleep(6000);
      for (const h of held) {
        expect(h.closedAt, "the late session's socket is closed").toBeGreaterThan(0);
        expect(h.afterRelease, "no statement is sent on the late session").not.toMatch(/START\s+TRANSACTION|SELECT|SET\s+SESSION/i);
      }
      const before = p.conns.length;
      const t0 = Date.now();
      const ok = await adapter.execute(c, q, { timeoutMs: 5000, maxRows: 10 }).then((x: Any) => Number(x.rows[0].n), (e) => codeOf(e));
      expect([ok, Date.now() - t0 < 3000], "the next run gets the one slot at once").toEqual([4, true]);
      expect(p.conns.length, "the next run opens a fresh session, it does not reuse the late one").toBeGreaterThan(before);
    } finally {
      await c.close();
      await p.close();
    }
  }, 60_000);
});
