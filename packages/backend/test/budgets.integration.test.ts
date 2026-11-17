import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Budgets, MINUTE_MS } from "../src/limits/budget.js";
import { createLogger } from "../src/logger.js";
import { defaultMigrationsDir, migrate } from "../src/store/migrate.js";
import { DATABASE_URL, resetDatabase, withClient } from "./helpers.js";

const log = createLogger("silent");
const HOUR = 3_600_000;
let pool: pg.Pool;
let t = Date.UTC(2026, 9, 29, 12, 0, 30);
const budgets = (p: pg.Pool = pool) => new Budgets(p, log, () => t);

beforeAll(async () => {
  await resetDatabase();
  await migrate({ databaseUrl: DATABASE_URL, dir: defaultMigrationsDir(), log });
  pool = new pg.Pool({ connectionString: DATABASE_URL, max: 12 });
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE usage");
  t = Date.UTC(2026, 9, 29, 12, 0, 30);
});

describe("consume", () => {
  it("counts up to the limit, then refuses with a wait that ends when the oldest bucket leaves", async () => {
    const b = budgets();
    expect(await b.consume("source_queries", "s1", 2, HOUR)).toEqual({ ok: true });
    expect(await b.consume("source_queries", "s1", 2, HOUR)).toEqual({ ok: true });
    const refused = await b.consume("source_queries", "s1", 2, HOUR);
    expect(refused.ok).toBe(false);
    // the bucket started at 12:00:00, so it leaves the one hour window at 13:00:00; now is 12:00:30
    expect(refused).toEqual({ ok: false, retryAfter: 3570 });
    expect(await b.consume("source_queries", "s2", 2, HOUR)).toEqual({ ok: true });
  });

  it("lets calls through again once the window has moved", async () => {
    const b = budgets();
    await b.consume("source_queries", "s1", 1, HOUR);
    expect((await b.consume("source_queries", "s1", 1, HOUR)).ok).toBe(false);
    t += HOUR + MINUTE_MS;
    expect(await b.consume("source_queries", "s1", 1, HOUR)).toEqual({ ok: true });
  });

  it("is off at 0", async () => {
    const b = budgets();
    for (let i = 0; i < 5; i++) expect(await b.consume("source_queries", "s1", 0, HOUR)).toEqual({ ok: true });
    expect((await pool.query("SELECT 1 FROM usage")).rowCount).toBe(0);
  });

  it("never lets concurrent callers on separate pools go over the limit", async () => {
    const other = new pg.Pool({ connectionString: DATABASE_URL, max: 12 });
    try {
      const a = budgets(pool);
      const b = budgets(other);
      const results = await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? a : b).consume("source_queries", "race", 5, HOUR)));
      expect(results.filter((r) => r.ok)).toHaveLength(5);
    } finally {
      await other.end();
    }
  });

  it("stores only the kind, the key and the counts", async () => {
    await budgets().consume("source_queries", "s1", 5, HOUR);
    const { rows } = await pool.query("SELECT * FROM usage");
    expect(Object.keys(rows[0]).sort()).toEqual(["amount", "bucket_start", "key", "kind"]);
  });
});

describe("tokens", () => {
  const DAY = 24 * HOUR;
  it("reserves, settles to the reported use, reports when spent and recovers after the day", async () => {
    const b = budgets();
    expect(await b.reserve("model_tokens", "static", 1000, DAY, 800)).toEqual({ ok: true });
    await b.record("model_tokens", "static", 600 - 800); // the call used 600
    expect(await b.reserve("model_tokens", "static", 1000, DAY, 800)).toEqual({ ok: true });
    await b.record("model_tokens", "static", 600 - 800);
    expect((await pool.query("SELECT sum(amount)::int AS n FROM usage")).rows[0].n).toBe(1200);
    expect((await b.reserve("model_tokens", "static", 1000, DAY, 800)).ok).toBe(false);
    t += DAY + MINUTE_MS;
    expect(await b.reserve("model_tokens", "static", 1000, DAY, 800)).toEqual({ ok: true });
  });

  it("holds the reservation of a call that has not ended, so calls that arrive together see each other", async () => {
    const other = new pg.Pool({ connectionString: DATABASE_URL, max: 12 });
    try {
      const results = await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? budgets(pool) : budgets(other)).reserve("model_tokens", "race", 1000, DAY, 600)));
      // 600 each: the second sees 600 < 1000 and passes, the third sees 1200
      expect(results.filter((r) => r.ok)).toHaveLength(2);
    } finally {
      await other.end();
    }
  });

  it("gives a reservation back with a negative amount, also in a later bucket", async () => {
    const b = budgets();
    await b.reserve("model_tokens", "static", 1000, DAY, 500);
    t += 2 * MINUTE_MS;
    await b.record("model_tokens", "static", -500);
    expect((await pool.query("SELECT COALESCE(sum(amount), 0)::int AS n FROM usage")).rows[0].n).toBe(0);
  });

  it("ignores a zero amount", async () => {
    await budgets().record("model_tokens", "static", 0);
    expect((await pool.query("SELECT 1 FROM usage")).rowCount).toBe(0);
  });
});

describe("cleanup and failure", () => {
  it("deletes buckets older than 48 hours when a new bucket is opened", async () => {
    await withClient((c) => c.query("INSERT INTO usage VALUES ('source_queries', 'old', $1, 1), ('source_queries', 'recent', $2, 1)", [new Date(t - 72 * HOUR), new Date(t - 10 * HOUR)]));
    await budgets().consume("source_queries", "s1", 5, HOUR);
    expect((await pool.query("SELECT key FROM usage ORDER BY key")).rows.map((r) => r.key)).toEqual(["recent", "s1"]);
  });

  it("the source query count fails open and the token reservation fails closed when the store cannot be reached", async () => {
    const dead = new pg.Pool({ connectionString: "postgres://127.0.0.1:1/none", connectionTimeoutMillis: 300 });
    dead.on("error", () => undefined);
    const b = budgets(dead);
    expect(await b.consume("source_queries", "s1", 1, HOUR)).toEqual({ ok: true });
    expect(await b.reserve("model_tokens", "static", 1, HOUR, 1)).toEqual({ ok: false, retryAfter: 5, unavailable: true });
    await expect(b.record("model_tokens", "static", 5)).resolves.toBeUndefined();
    await dead.end();
  });
});
