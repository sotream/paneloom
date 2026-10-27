import type { Schema } from "../src/index.js";

const c = (name: string, type: Schema["tables"][number]["columns"][number]["type"], nativeType: string, nullable = false) => ({ name, type, nativeType, nullable });

export const FX_SCHEMA: Schema = {
  namespace: "fx",
  truncated: false,
  tables: [
    { name: "accounts", kind: "table", columns: [c("id", "number", "integer"), c("email", "text", "text")] },
    {
      name: "events",
      kind: "table",
      columns: [
        c("id", "number", "integer"), c("kind", "text", "text"), c("amount", "number", "numeric(12,2)"),
        c("happened_at", "timestamp", "timestamp with time zone"), c("ok", "boolean", "boolean"), c("note", "text", "text", true),
      ],
    },
  ],
};

export const Q_COUNT = { source: "x", table: "events", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 };
export const Q_RAW = { source: "x", table: "events", measures: [], dimensions: [{ field: "id", alias: "id" }], filters: [], orderBy: [{ by: "id", dir: "asc" }], limit: 100 };
export const clone = <T>(v: T): T => structuredClone(v);
export const withQuery = (base: object, patch: Record<string, unknown>) => ({ ...clone(base), ...patch });
