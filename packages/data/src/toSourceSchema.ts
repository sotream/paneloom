import type { SourceSchema } from "@paneloom/catalog";
import type { Schema } from "./types.js";

/** The group 2 view of a schema: names and logical types only. Does not modify its input. */
export function toSourceSchema(sourceId: string, schema: Schema): SourceSchema {
  const sources = Object.create(null) as SourceSchema["sources"];
  sources[sourceId] = {
    tables: schema.tables.map((t) => ({
      name: t.name,
      columns: t.columns.map((c) => ({ name: c.name, type: c.type, ...(c.distinct !== undefined && { distinct: c.distinct }) })),
    })),
  };
  return { sources: { ...sources } };
}
