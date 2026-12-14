import { afterEach, describe, expect, it, vi } from "vitest";
import pg from "pg";
import { createPostgresAdapter, type Connection } from "../src/index.js";
import { READER_URL } from "./env.js";
import { Q_COUNT } from "./fixtures.js";
import { lockEvents, sleep } from "./pg.js";

// A cancel runs on its own connection and may land late. A session whose query ended must not go back to the pool before the cancel of its abort
// has completed, or the cancel hits the next request's query on the same backend.
describe("a late cancel", () => {
  afterEach(() => vi.restoreAllMocks());
  it("never reaches the next query on the same pooled session", async () => {
    const adapter = createPostgresAdapter();
    const conn: Connection = await adapter.connect({ url: READER_URL(), schema: "fx", maxConnections: 1 });
    try {
      const schema = await adapter.introspect(conn);
      const run = (signal?: AbortSignal) => adapter.execute(conn, adapter.compile(Q_COUNT, schema), { timeoutMs: 30000, maxRows: 10, ...(signal && { signal }) });
      // the cancel request is held back for 1 s, as a slow network or a busy server would
      const real = pg.Client.prototype.query as (...a: unknown[]) => unknown;
      vi.spyOn(pg.Client.prototype, "query").mockImplementation(function (this: pg.Client, ...a: unknown[]) {
        if (typeof a[0] === "string" && a[0].includes("pg_cancel_backend")) return sleep(1000).then(() => real.apply(this, a));
        return real.apply(this, a);
      } as never);
      const first = await lockEvents();
      const ac = new AbortController();
      const a = run(ac.signal).then(() => "done", (e: { code: string }) => e.code);
      await sleep(300);
      ac.abort(); // the query is blocked on the lock: the cancel is sent, and held back
      await first.release(); // the query ends before the cancel lands
      const second = await lockEvents(); // the next request takes the same (only) session and blocks on this lock
      const b = run();
      await sleep(1600); // the held cancel has landed by now
      await second.release();
      await a;
      expect((await b).rows).toEqual([{ n: 12 }]);
    } finally {
      await conn.close();
    }
  }, 20000);
});
