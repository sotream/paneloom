import catalogFile from "@paneloom/catalog/schema/catalog.v2.json" with { type: "json" };
import { rowRules } from "@paneloom/catalog";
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
  const file = catalogFile as unknown as { layout: { columns: number; maxWidgets: number }; components: Json[] };
  const l = file.layout;
  const blocks = file.components.map((c) => {
    // the widgets of the rows take the row bounds (layout-rules "Row rules"); a Filter its catalog size
    const row = Object.hasOwn(rowRules.minW, c["name"] as string) ? (c["name"] as keyof typeof rowRules.minW) : undefined;
    const size = row
      ? { min: { w: rowRules.minW[row], h: rowRules.minH[row] }, max: { w: l.columns, h: rowRules.maxH } }
      : (c["size"] as { min: { w: number; h: number }; max: { w: number; h: number } });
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
    `Layout: widgets sit in rows of 1 to ${rowRules.maxPerRow} that fill the ${l.columns} columns and share one height; widgets with the same "row" are one row, in the order of "col"; w is a widget's share of the ${l.columns} columns and h its row's height in rows; the app sets the sizes, so change w or h, or move a widget, only when the request asks; a new widget goes below the others unless the request names a place, and joins a row by taking its "row"; at most ${l.maxWidgets} widgets.`,
    ...blocks,
    [`Aggregations: ${capabilities.aggregations.join(", ")}.`, `Operators: ${capabilities.operators.join(", ")}.`, `Buckets: ${capabilities.buckets.join(", ")}.`].join("\n"),
  ].join("\n\n");
}
