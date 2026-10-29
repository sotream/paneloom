import type pg from "pg";
import type { Log } from "../logger.js";

export const MINUTE_MS = 60_000;
const KEEP_MS = 48 * 3_600_000;

export type Verdict = { ok: true } | { ok: false; retryAfter: number };

/** Counts shared by every replica through the internal store, in one-minute buckets. */
export class Budgets {
  constructor(
    private readonly pool: pg.Pool,
    private readonly log: Log,
    private readonly now: () => number = Date.now,
  ) {}

  private bucket(): Date {
    return new Date(Math.floor(this.now() / MINUTE_MS) * MINUTE_MS);
  }

  private refusal(oldest: Date | null, windowMs: number): Verdict {
    const at = oldest ? oldest.getTime() + windowMs : this.now() + MINUTE_MS;
    return { ok: false, retryAfter: Math.max(1, Math.ceil((at - this.now()) / 1000)) };
  }

  /** Counts one unit unless the window is already at `limit`. Atomic across replicas; fails open. */
  async consume(kind: string, key: string, limit: number, windowMs: number): Promise<Verdict> {
    if (limit <= 0) return { ok: true };
    const c = await this.pool.connect().catch(() => undefined);
    if (!c) {
      this.log.error({ budget: kind }, "budget count unavailable");
      return { ok: true };
    }
    try {
      await c.query("BEGIN");
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`${kind}:${key}`]);
      const since = new Date(this.now() - windowMs);
      const { rows } = await c.query<{ used: string; oldest: Date | null }>(
        "SELECT COALESCE(sum(amount), 0) AS used, min(bucket_start) AS oldest FROM usage WHERE kind = $1 AND key = $2 AND bucket_start > $3",
        [kind, key, since],
      );
      if (Number(rows[0]!.used) >= limit) {
        await c.query("COMMIT");
        return this.refusal(rows[0]!.oldest, windowMs);
      }
      await this.add(c, kind, key, 1);
      await c.query("COMMIT");
      return { ok: true };
    } catch {
      await c.query("ROLLBACK").catch(() => undefined);
      this.log.error({ budget: kind }, "budget count failed");
      return { ok: true };
    } finally {
      c.release();
    }
  }

  /** Whether the window is already at `limit`; counts nothing. Fails open. */
  async exhausted(kind: string, key: string, limit: number, windowMs: number): Promise<Verdict> {
    if (limit <= 0) return { ok: true };
    try {
      const { rows } = await this.pool.query<{ used: string; oldest: Date | null }>(
        "SELECT COALESCE(sum(amount), 0) AS used, min(bucket_start) AS oldest FROM usage WHERE kind = $1 AND key = $2 AND bucket_start > $3",
        [kind, key, new Date(this.now() - windowMs)],
      );
      return Number(rows[0]!.used) >= limit ? this.refusal(rows[0]!.oldest, windowMs) : { ok: true };
    } catch {
      this.log.error({ budget: kind }, "budget read failed");
      return { ok: true };
    }
  }

  /** Adds to the current bucket; a failure is logged and ignored. */
  async record(kind: string, key: string, amount: number): Promise<void> {
    if (amount <= 0) return;
    try {
      await this.add(this.pool, kind, key, amount);
    } catch {
      this.log.error({ budget: kind }, "budget count failed");
    }
  }

  private async add(db: pg.Pool | pg.PoolClient, kind: string, key: string, amount: number): Promise<void> {
    const { rows } = await db.query<{ inserted: boolean }>(
      `INSERT INTO usage (kind, key, bucket_start, amount) VALUES ($1, $2, $3, $4)
       ON CONFLICT (kind, key, bucket_start) DO UPDATE SET amount = usage.amount + EXCLUDED.amount
       RETURNING (xmax = 0) AS inserted`,
      [kind, key, this.bucket(), amount],
    );
    // the writer that opens a bucket also drops the old ones: no timer needed
    if (rows[0]?.inserted) await db.query("DELETE FROM usage WHERE bucket_start < $1", [new Date(this.now() - KEEP_MS)]);
  }
}
