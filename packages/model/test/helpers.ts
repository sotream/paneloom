import { readFileSync } from "node:fs";
import type { Dashboard, SourceSchema } from "@paneloom/catalog";
import type { SchemaInput } from "../src/index.js";

const read = (rel: string): unknown => JSON.parse(readFileSync(new URL(`../../catalog/fixtures/${rel}`, import.meta.url), "utf8"));
export const EXAMPLE_DASHBOARD = read("v2/crm-overview.json") as Dashboard;
export const EXAMPLE_SCHEMA = read("source-schema.crm.json") as SourceSchema;

/** The SchemaInput of EXAMPLE_SCHEMA: namespace crm, table leads. */
export const SCHEMA: SchemaInput = {
  namespace: "crm",
  tables: EXAMPLE_SCHEMA.sources["crm"]!.tables.map((t) => ({
    name: t.name,
    kind: "table",
    columns: t.columns.map((c) => ({ name: c.name, type: c.type })),
  })),
};
export const SOURCE = "crm";
export const REQUEST = "Show leads per month and per stage";
export const json = (v: unknown) => JSON.stringify(v);
export const clone = <T>(v: T): T => structuredClone(v);

export function BAD_COLUMN(d: Dashboard): Dashboard {
  const c = clone(d);
  c.widgets[1]!.query.dimensions[0]!.field = "createdat";
  return c;
}

export function edited<T extends object>(w: T, patch: Record<string, unknown>): T {
  return { ...clone(w), ...patch } as T;
}

export const BS = String.fromCharCode(92);
export const ch = (code: number) => String.fromCharCode(code);
