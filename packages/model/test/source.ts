import type { SourceSchema } from "@paneloom/catalog";
import type { SchemaInput } from "../src/index.js";

export function toSourceSchemaLike(schema: SchemaInput, source: string): SourceSchema {
  return { sources: { [source]: { tables: schema.tables.map((t) => ({ name: t.name, columns: t.columns.map((c) => ({ name: c.name, type: c.type })) })) } } };
}
