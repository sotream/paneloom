import type { Schema, SchemaColumn, SchemaTable } from "@paneloom/data";

/**
 * The data checks of a source (quality-signals, "The data checks are cached per source"): in memory, per process, never stored.
 * One entry per source; the key is the hidden-column list and the redaction defaults it was computed with. Only the data-check fields are kept, never a value.
 */
const TTL_MS = 5 * 60_000;
const MAX_SOURCES = 200;
const COLUMN_KEYS = ["unique", "duplicates", "hasNegative", "hasZero"] as const;
type Fields = Record<string, unknown>;
type Entry = { key: string; at: number; tables: Map<string, { table: Fields; columns: Map<string, Fields> }> };

const pick = (o: object, keys: readonly string[]): Fields => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, (o as Fields)[k]]));

export class SignalCache {
  // a Map keeps insertion order: the first key is the oldest entry
  private readonly entries = new Map<string, Entry>();
  // generation counters: bumped by `drop` (per source) and `clear` (all), so a read in flight cannot store what was invalidated meanwhile
  // ponytail: one counter per dropped source id is kept for the life of the process (a few bytes each); prune if sources churn a lot
  private readonly gen = new Map<string, number>();
  private all = 0;
  constructor(private readonly now: () => number = Date.now) {}

  /** The redaction defaults are always on (`redactDefaults: true` in `introspect`); `d1` names that choice so a change of it is a new key. */
  static key(hidden: readonly string[] | undefined): string {
    return JSON.stringify([[...(hidden ?? [])].sort(), "d1"]);
  }

  /** The fresh entry for this key, or undefined. Taken once before a read, so an entry that expires mid-read still applies. */
  take(sourceId: string, key: string): Entry | undefined {
    const e = this.entries.get(sourceId);
    if (e && this.now() - e.at >= TTL_MS) this.entries.delete(sourceId);
    return e !== undefined && e.key === key && this.now() - e.at < TTL_MS ? e : undefined;
  }

  has(sourceId: string, key: string): boolean {
    return this.take(sourceId, key) !== undefined;
  }

  /** Merges a taken entry onto a schema read without the checks, by table and column name. */
  apply(e: Entry, schema: Schema): void {
    for (const t of schema.tables) {
      const ct = e.tables.get(t.name);
      if (!ct) continue;
      Object.assign(t, ct.table);
      for (const c of t.columns) Object.assign(c, ct.columns.get(c.name));
    }
  }

  /** Read before a read that will `store`: a `drop` of the source or a `clear` meanwhile makes `store` a no-op, so a stale read is never kept. */
  stamp(sourceId: string): string {
    return `${this.all}:${this.gen.get(sourceId) ?? 0}`;
  }

  /** Keeps the data-check fields of a schema read with `signals: true`, unless the source was dropped or the cache cleared since `stamp` was taken. */
  store(sourceId: string, key: string, schema: Schema, stamp: string = this.stamp(sourceId)): void {
    if (stamp !== this.stamp(sourceId)) return;
    const tables: Entry["tables"] = new Map();
    for (const t of schema.tables) {
      tables.set(t.name, { table: pick(t, ["rows", "rowsMore"] satisfies (keyof SchemaTable)[]), columns: new Map(t.columns.map((c) => [c.name, pick(c, COLUMN_KEYS satisfies readonly (keyof SchemaColumn)[])])) });
    }
    this.entries.delete(sourceId);
    this.entries.set(sourceId, { key, at: this.now(), tables });
    while (this.entries.size > MAX_SOURCES) this.entries.delete(this.entries.keys().next().value!);
  }

  drop(sourceId: string): void {
    this.gen.set(sourceId, (this.gen.get(sourceId) ?? 0) + 1);
    this.entries.delete(sourceId);
  }

  clear(): void {
    this.all++;
    this.entries.clear();
  }

  get size(): number {
    return this.entries.size;
  }
}

/** The process's cache. */
export const signalCache = new SignalCache();
