import catalogFile from "@paneloom/catalog/schema/catalog.v2.json" with { type: "json" };
import type { Capabilities } from "./types.js";

export const DEFAULT_CAPABILITIES: Capabilities = {
  aggregations: ["count", "count_distinct", "sum", "avg", "min", "max"],
  operators: ["eq", "neq", "gt", "gte", "lt", "lte", "contains", "starts_with", "in", "not_in", "between", "is_null", "is_not_null"],
  buckets: ["hour", "day", "week", "month", "quarter", "year"],
};

type Json = Record<string, unknown>;
const KIND_TEXT: Record<string, string> = {
  time: "every dimension needs a bucket",
  any: "a bucket is optional",
  plain: "no bucket",
};

function typeText(schema: Json): string {
  if (Array.isArray(schema["enum"])) return (schema["enum"] as string[]).join("|");
  switch (schema["type"]) {
    case "string":
      return schema["maxLength"] === undefined ? "string" : `string ${schema["minLength"] ?? 0}..${schema["maxLength"]}`;
    case "integer":
      return `integer ${schema["minimum"]}..${schema["maximum"]}`;
    case "number":
      return schema["minimum"] === undefined ? "number" : `number ${schema["minimum"]}..${schema["maximum"]}`;
    case "boolean":
      return "boolean";
    case "array": {
      const item = schema["items"] as Json;
      const itemText = item["type"] === "string" ? "string" : typeText(item);
      return `array of ${itemText} ${schema["minItems"] ?? 0}..${schema["maxItems"]}`;
    }
    case "object": {
      const props = (schema["properties"] ?? {}) as Record<string, Json>;
      const required = new Set((schema["required"] as string[] | undefined) ?? []);
      return `{ ${Object.entries(props).map(([k, v]) => `${k}${required.has(k) ? "" : "?"}: ${typeText(v)}`).join(", ")} }`;
    }
    default:
      return String(schema["type"]);
  }
}

/** The catalog as text for the model, derived from the generated catalog.v2.json (so it cannot drift from the validator). */
export function describeCatalog(capabilities: Capabilities = DEFAULT_CAPABILITIES): string {
  const file = catalogFile as unknown as { layout: { columns: number; maxRows: number; maxWidgets: number }; components: Json[] };
  const l = file.layout;
  const blocks = file.components.map((c) => {
    const size = c["size"] as { min: { w: number; h: number }; max: { w: number; h: number } };
    const data = c["data"] as { measures: { min: number; max: number }; dimensions: { min: number; max: number; kind: string }; maxTotal: number };
    const props = c["propsSchema"] as { properties: Record<string, Json>; required?: string[] };
    const required = new Set(props.required ?? []);
    const propText = Object.entries(props.properties).map(([name, s]) => `${name} (${typeText(s)}${required.has(name) ? ", required" : ""})`);
    const range = (r: { min: number; max: number }) => (r.min === r.max ? `${r.min}` : `${r.min} to ${r.max}`);
    return [
      `Component ${c["name"]}: ${c["usage"]}`,
      `  size ${size.min.w}x${size.min.h} to ${size.max.w}x${size.max.h}; measures ${range(data.measures)}; dimensions ${range(data.dimensions)} (${KIND_TEXT[data.dimensions.kind]})${data.maxTotal < data.measures.max + data.dimensions.max ? `; at most ${data.maxTotal} columns` : ""}`,
      `  props: ${propText.join(", ")}`,
    ].join("\n");
  });
  return [
    `Layout: ${l.columns} columns, rows 0..${l.maxRows - 1}, sizes are columns x rows, widgets must not overlap, at most ${l.maxWidgets} widgets.`,
    ...blocks,
    [`Aggregations: ${capabilities.aggregations.join(", ")}.`, `Operators: ${capabilities.operators.join(", ")}.`, `Buckets: ${capabilities.buckets.join(", ")}.`].join("\n"),
  ].join("\n\n");
}
