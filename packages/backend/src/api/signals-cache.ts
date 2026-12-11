import type { Schema, SchemaColumn, SchemaTable, VariantsOfColumn } from "@paneloom/data";

/**
 * The data checks of a source (quality-signals, "The data checks are cached per source"): in memory, per process, never stored.
 * One entry per source; the key is the hidden-column list and the redaction defaults it was computed with. Only the data-check fields are kept, never a value.
 */
const TTL_MS = 5 * 60_000;
const MAX_SOURCES = 200;
const COLUMN_KEYS = ["unique", "duplicates", "hasNegative", "hasZero"] as const;
type Fields = Record<string, unknown>;
type Entry = { key: string; at: number; tables: Map<string, { table: Fields; columns: Map<string, Fields> }> };
/** The variants part (`value-variants`): raw values, in memory only, a separate part of the same slot with its own time stamp. Never merged onto a schema that builds a prompt. */
type VariantsPart = { key: string; at: number; columns: Map<string, VariantsOfColumn> };
type Slot = { checks?: Entry; variants?: VariantsPart };

const pick = (o: object, keys: readonly string[]): Fields => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, (o as Fields)[k]]));

export class SignalCache {
  // a Map keeps insertion order: the first key is the oldest slot
  private readonly entries = new Map<string, Slot>();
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
    const slot = this.fresh(sourceId);
    const e = slot?.checks;
    return e !== undefined && e.key === key ? e : undefined;
  }

  /** The slot of a source with its expired parts removed (and itself, when nothing is left). */
  private fresh(sourceId: string): Slot | undefined {
    const slot = this.entries.get(sourceId);
    if (!slot) return undefined;
    if (slot.checks && this.now() - slot.checks.at >= TTL_MS) delete slot.checks;
    if (slot.variants && this.now() - slot.variants.at >= TTL_MS) delete slot.variants;
    if (!slot.checks && !slot.variants) {
      this.entries.delete(sourceId);
      return undefined;
    }
    return slot;
  }

  /** The fresh variants of a source for this key, by table then column name, or undefined. */
  takeVariants(sourceId: string, key: string): VariantsPart | undefined {
    const v = this.fresh(sourceId)?.variants;
    return v !== undefined && v.key === key ? v : undefined;
  }

  /** Keeps the variants of a schema read with `variants: true` (a separate part: the data-check part stays), unless dropped or cleared since `stamp`. */
  storeVariants(sourceId: string, key: string, schema: Schema, stamp: string = this.stamp(sourceId)): void {
    if (stamp !== this.stamp(sourceId)) return;
    const columns: VariantsPart["columns"] = new Map();
    for (const t of schema.tables) for (const c of t.columns) if (c.variants && c.redacted !== true) columns.set(`${t.name}\0${c.name}`, c.variants);
    this.put(sourceId, { variants: { key, at: this.now(), columns } });
  }

  /** Merges a taken variants part onto a schema read for the source screen, by table and column name; never a hidden column. */
  applyVariants(v: VariantsPart, schema: Schema): void {
    for (const t of schema.tables) for (const c of t.columns) {
      const x = v.columns.get(`${t.name}\0${c.name}`);
      if (x && c.redacted !== true) c.variants = x;
    }
  }

  private put(sourceId: string, part: Slot): void {
    const slot = { ...this.fresh(sourceId), ...part };
    this.entries.delete(sourceId);
    this.entries.set(sourceId, slot);
    while (this.entries.size > MAX_SOURCES) this.entries.delete(this.entries.keys().next().value!);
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
    this.put(sourceId, { checks: { key, at: this.now(), tables } });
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
