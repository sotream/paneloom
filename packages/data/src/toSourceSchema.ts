import type { SourceSchema } from "@paneloom/catalog";
import type { Schema } from "./types.js";

/** The group 2 view of a schema: names and logical types only, without a hidden (redacted) column, so a query on one is an unknown column. Does not modify its input. */
export function toSourceSchema(sourceId: string, schema: Schema): SourceSchema {
  const sources = Object.create(null) as SourceSchema["sources"];
  sources[sourceId] = {
    tables: schema.tables.map((t) => ({
      name: t.name,
      columns: t.columns.filter((c) => c.redacted !== true).map((c) => ({ name: c.name, type: c.type, ...(c.distinct !== undefined && { distinct: c.distinct }) })),
    })),
    ...(schema.relations && { relations: schema.relations.map((r) => ({ name: r.name, from: r.from, to: r.to })) }),
  };
  return { sources: { ...sources } };
}
