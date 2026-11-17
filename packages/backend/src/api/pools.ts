import type { Connection } from "@paneloom/data";

type Entry = { fp: string; conn: Promise<Connection>; uses: number; last: number; retired: boolean };

const IDLE_MS = 5 * 60_000;

/**
 * One shared connection (one bounded pool) per source, reused by every run. It is found by the id of the source,
 * never by its address or credentials; `fp` says which version of the source the pool was opened for, so a pool is
 * replaced when the source changed. A pool nobody used for `idleMs` is closed, and all of them on shutdown.
 * In memory, so per replica.
 */
export class SourcePools {
  private entries = new Map<string, Entry>();
  private timer: NodeJS.Timeout;

  constructor(
    private readonly idleMs: number = IDLE_MS,
    private readonly now: () => number = Date.now,
  ) {
    this.timer = setInterval(() => void this.sweep(), 60_000);
    this.timer.unref();
  }

  get size(): number {
    return this.entries.size;
  }

  keys(): IterableIterator<string> {
    return this.entries.keys();
  }

  /** Runs `fn` on the pool of source `id`, opening it with `open` when there is none for this `fp`. A failed open is not kept. */
  async use<T>(id: string, fp: string, open: () => Promise<Connection>, fn: (conn: Connection) => Promise<T>): Promise<T> {
    let entry = this.entries.get(id);
    if (entry && entry.fp !== fp) {
      this.entries.delete(id);
      void this.retire(entry);
      entry = undefined;
    }
    if (!entry) {
      const fresh: Entry = { fp, conn: open(), uses: 0, last: this.now(), retired: false };
      fresh.conn.catch(() => {
        if (this.entries.get(id) === fresh) this.entries.delete(id);
      });
      this.entries.set(id, fresh);
      entry = fresh;
    }
    const held = entry;
    held.uses++;
    try {
      return await fn(await held.conn);
    } finally {
      held.uses--;
      held.last = this.now();
      if (held.retired && held.uses === 0) await this.close(held);
    }
  }

  /** Closes the pool of a source that was deleted or changed. Runs still using it end with `connection_closed`. */
  async drop(id: string): Promise<void> {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.entries.delete(id);
    await this.close(entry);
  }

  /** Takes the pool of a source whose data was replaced out of use: runs in flight finish on it, then it closes. */
  async retireSource(id: string): Promise<void> {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.entries.delete(id);
    await this.retire(entry);
  }

  /** Closes the pools nobody has used for the idle time. */
  async sweep(): Promise<void> {
    const t = this.now();
    for (const [id, e] of [...this.entries]) {
      if (e.uses === 0 && t - e.last >= this.idleMs) {
        this.entries.delete(id);
        await this.close(e);
      }
    }
  }

  async closeAll(): Promise<void> {
    clearInterval(this.timer);
    const all = [...this.entries.values()];
    this.entries.clear();
    await Promise.all(all.map((e) => this.close(e)));
  }

  /** Closes a replaced pool once its last run is done. */
  private async retire(e: Entry): Promise<void> {
    e.retired = true;
    if (e.uses === 0) await this.close(e);
  }

  private async close(e: Entry): Promise<void> {
    e.retired = true;
    await (await e.conn.catch(() => undefined))?.close().catch(() => undefined);
  }
}
