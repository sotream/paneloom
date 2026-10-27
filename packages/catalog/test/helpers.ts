import { readFileSync } from "node:fs";
import type { SourceSchema, Widget } from "../src/index.js";

export const read = (rel: string): unknown => JSON.parse(readFileSync(new URL(`../${rel}`, import.meta.url), "utf8"));
export const EXAMPLE = read("fixtures/v1/crm-overview.json") as { version: number; title: string; widgets: Widget[] };
export const SCHEMA = read("fixtures/source-schema.crm.json") as SourceSchema;

export const clone = <T>(v: T): T => structuredClone(v);

/** A copy of EXAMPLE with the value at a JSON Pointer replaced; `undefined` removes the key. */
export function mutate(...edits: [string, unknown][]): typeof EXAMPLE {
  const doc = clone(EXAMPLE) as unknown as Record<string, unknown>;
  for (const [pointer, value] of edits) {
    const keys = pointer.split("/").slice(1);
    let cur = doc as Record<string, unknown>;
    for (const k of keys.slice(0, -1)) cur = cur[k] as Record<string, unknown>;
    const last = keys[keys.length - 1]!;
    if (value === undefined) delete cur[last];
    else cur[last] = value;
  }
  return doc as unknown as typeof EXAMPLE;
}

export const withWidgets = (...extra: unknown[]) =>
  ({ ...clone(EXAMPLE), widgets: [...clone(EXAMPLE).widgets, ...extra] }) as typeof EXAMPLE;

export const STAGE_FILTER = {
  id: "stage-filter",
  component: "Filter",
  props: { label: "Stage", control: "select" },
  query: { source: "crm", table: "leads", measures: [], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 50 },
  layout: { col: 0, row: 8, w: 3, h: 1 },
  confidence: 0.7,
};
