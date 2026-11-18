import type { SchemaRelation, SchemaTable } from "./types.js";

/** What an adapter reads from its catalog for one foreign key, before any filter. `parentUnique`: the referenced columns are a primary key or a unique key. */
export type RawRelation = SchemaRelation & { parentUnique: boolean };

export const MAX_RELATIONS = 500;
export const MAX_RELATION_COLUMNS = 4;
export const MAX_RELATION_NAME = 128;

const byteOrder = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));

/**
 * The relations a join may use, from the raw foreign keys of an adapter: both tables are listed (so they passed the privilege filter and the table cap)
 * and are of kind `table`, every key column of both sides is listed (privilege filter, column cap) and is not hidden, the referenced key is unique, at most
 * 4 key columns, a name of at most 128 characters; ordered by `from` then `name` in byte order, at most 500. A foreign key that fails any rule is dropped
 * silently: nothing is thrown and nothing records why, so no caller can tell a hidden key from an absent one. Pure; does not modify its input.
 */
export function filterRelations(raw: readonly RawRelation[], tables: readonly SchemaTable[]): SchemaRelation[] {
  const byName = new Map(tables.map((t) => [t.name, t]));
  const usable = (table: string, cols: string[]): boolean => {
    const t = byName.get(table);
    if (!t || t.kind !== "table") return false;
    return cols.every((c) => {
      const col = t.columns.find((x) => x.name === c);
      return col !== undefined && col.redacted !== true;
    });
  };
  return raw
    .filter(
      (r) =>
        r.parentUnique === true &&
        r.name.length <= MAX_RELATION_NAME &&
        r.columns.length >= 1 &&
        r.columns.length <= MAX_RELATION_COLUMNS &&
        usable(r.from, r.columns.map((c) => c.from)) &&
        usable(r.to, r.columns.map((c) => c.to)),
    )
    .sort((a, b) => byteOrder(a.from, b.from) || byteOrder(a.name, b.name))
    .slice(0, MAX_RELATIONS)
    .map((r) => ({ name: r.name, from: r.from, to: r.to, columns: r.columns.map((c) => ({ from: c.from, to: c.to })), childIndexed: r.childIndexed === true }));
}
