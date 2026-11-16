import type { SourceSchema } from "@paneloom/catalog";
import type { SchemaInput } from "./types.js";

/** The group 2 view of a schema, under the source id the model was told to use. */
export function sourceSchemaOf(schema: SchemaInput, source: string): SourceSchema {
  const sources: SourceSchema["sources"] = {};
  Object.defineProperty(sources, source, {
    enumerable: true,
    value: {
      tables: schema.tables.map((t) => ({
        name: t.name,
        columns: t.columns.map((c) => ({ name: c.name, type: c.type, ...(typeof c.distinct === "number" && { distinct: c.distinct }) })),
      })),
    },
  });
  return { sources };
}
