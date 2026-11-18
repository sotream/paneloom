import type { SourceSchema } from "@paneloom/catalog";
import type { SchemaInput } from "./types.js";

/** The group 2 view of a schema, under the source id the model was told to use. A hidden (redacted) column is left out, so a query on it is an unknown column. */
export function sourceSchemaOf(schema: SchemaInput, source: string): SourceSchema {
  const sources: SourceSchema["sources"] = {};
  Object.defineProperty(sources, source, {
    enumerable: true,
    value: {
      tables: schema.tables.map((t) => ({
        name: t.name,
        columns: t.columns.filter((c) => c.redacted !== true).map((c) => ({ name: c.name, type: c.type, ...(typeof c.distinct === "number" && { distinct: c.distinct }) })),
      })),
      ...(Array.isArray(schema.relations) && { relations: schema.relations.map((r) => ({ name: r.name, from: r.from, to: r.to })) }),
    },
  });
  return { sources };
}
