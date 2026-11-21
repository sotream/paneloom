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
  constructor(private readonly now: () => number = Date.now) {}

  /** The redaction defaults are always on (`redactDefaults: true` in `introspect`); `d1` names that choice so a change of it is a new key. */
  static key(hidden: readonly string[] | undefined): string {
    return JSON.stringify([[...(hidden ?? [])].sort(), "d1"]);
  }

  /** Whether a fresh entry exists for this key. */
  has(sourceId: string, key: string): boolean {
    const e = this.entries.get(sourceId);
    if (e && this.now() - e.at >= TTL_MS) this.entries.delete(sourceId);
    return e !== undefined && e.key === key && this.now() - e.at < TTL_MS;
  }

  /** Merges the cached checks onto a schema read without them. Returns false (and changes nothing) when there is no fresh entry for this key. */
  apply(sourceId: string, key: string, schema: Schema): boolean {
    if (!this.has(sourceId, key)) return false;
    const e = this.entries.get(sourceId)!;
    for (const t of schema.tables) {
      const ct = e.tables.get(t.name);
      if (!ct) continue;
      Object.assign(t, ct.table);
      for (const c of t.columns) Object.assign(c, ct.columns.get(c.name));
    }
    return true;
  }

  /** Keeps the data-check fields of a schema read with `signals: true`. */
  store(sourceId: string, key: string, schema: Schema): void {
    const tables: Entry["tables"] = new Map();
    for (const t of schema.tables) {
      tables.set(t.name, { table: pick(t, ["rows", "rowsMore"] satisfies (keyof SchemaTable)[]), columns: new Map(t.columns.map((c) => [c.name, pick(c, COLUMN_KEYS satisfies readonly (keyof SchemaColumn)[])])) });
    }
    this.entries.delete(sourceId);
    this.entries.set(sourceId, { key, at: this.now(), tables });
    while (this.entries.size > MAX_SOURCES) this.entries.delete(this.entries.keys().next().value!);
  }

  drop(sourceId: string): void {
    this.entries.delete(sourceId);
  }

  clear(): void {
    this.entries.clear();
  }

  get size(): number {
    return this.entries.size;
  }
}

/** The process's cache. */
export const signalCache = new SignalCache();
