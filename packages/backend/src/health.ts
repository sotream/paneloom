import type pg from "pg";
import type { Log } from "./logger.js";
import { READY_TIMEOUT_MS } from "./store/pool.js";

export type Readiness = { store: "ok" | "fail"; migrations: "ok" | "pending" | "unknown" };
export type ReadinessCheck = () => Promise<Readiness>;

/** One query per call against schema_migrations, limited to 2 seconds. No caching. */
export function createReadinessCheck(pool: pg.Pool, shipped: number[]): ReadinessCheck {
  return async () => {
    let timer: NodeJS.Timeout | undefined;
    const limit = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("timeout")), READY_TIMEOUT_MS);
    });
    try {
      const res = await Promise.race([
        pool.query<{ version: number }>("SELECT version FROM schema_migrations"),
        limit,
      ]);
      const applied = new Set(res.rows.map((r) => r.version));
      const ok = shipped.every((v) => applied.has(v));
      return { store: "ok", migrations: ok ? "ok" : "pending" };
    } catch (err) {
      if ((err as { code?: string }).code === "42P01") return { store: "ok", migrations: "pending" };
      return { store: "fail", migrations: "unknown" };
    } finally {
      clearTimeout(timer);
    }
  };
}

/** Logs `readiness changed` when the result differs from the previous call; first call is a baseline. */
export function withTransitionLog(check: ReadinessCheck, log: Log): ReadinessCheck {
  let last: boolean | undefined;
  return async () => {
    const r = await check();
    const ready = r.store === "ok" && r.migrations === "ok";
    if (last !== undefined && last !== ready) log.warn({ ready }, "readiness changed");
    last = ready;
    return r;
  };
}

export function readinessBody(r: Readiness): { status: number; body: object } {
  if (r.store === "ok" && r.migrations === "ok") {
    return {
      status: 200,
      body: { status: "ready", checks: { store: "ok", migrations: "ok" }, degraded: [] },
    };
  }
  return { status: 503, body: { status: "not_ready", checks: r } };
}
