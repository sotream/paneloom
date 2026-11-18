import { readFileSync } from "node:fs";
import type { Dashboard, SourceSchema } from "@paneloom/catalog";
import { seedSchemas, type Dataset } from "../src/index.js";

export const EXAMPLE_DASHBOARD = JSON.parse(readFileSync(new URL("../../catalog/fixtures/v2/crm-overview.json", import.meta.url), "utf8")) as Dashboard;
export const clone = <T>(v: T): T => structuredClone(v);
export const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

/** What the validator is given for a dataset: its tables without the hidden columns, and its relations. */
export const sourceSchemaFor = (ds: Dataset): SourceSchema => {
  const s = seedSchemas[ds];
  return {
    sources: {
      [ds]: {
        tables: s.tables.map((t) => ({ name: t.name, columns: t.columns.filter((c) => c.redacted !== true).map((c) => ({ name: c.name, type: c.type })) })),
        ...(s.relations && { relations: s.relations.map((r) => ({ name: r.name, from: r.from, to: r.to })) }),
      },
    },
  };
};
