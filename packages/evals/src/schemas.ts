import type { SchemaInput } from "@paneloom/model";

type Col = [name: string, type: "number" | "text" | "boolean" | "date" | "timestamp", nativeType: string, nullable: boolean];
const table = (namespace: string, name: string, cols: Col[]): SchemaInput => ({
  namespace,
  tables: [{ name, kind: "table", columns: cols.map(([n, type, nativeType, nullable]) => ({ name: n, type, nativeType, nullable })) }],
});

/** The loaded seed tables as plain schemas, so cases run without a database. */
export const seedSchemas: { crm: SchemaInput; infra: SchemaInput } = {
  crm: table("crm", "leads", [
    ["id", "number", "integer", false], ["name", "text", "text", false], ["email", "text", "text", true], ["source", "text", "text", false],
    ["stage", "text", "text", false], ["owner", "text", "text", true], ["amount", "number", "numeric(12,2)", true],
    ["created_at", "timestamp", "timestamp with time zone", false], ["closed_at", "timestamp", "timestamp with time zone", true],
  ]),
  infra: table("infra", "metrics", [
    ["id", "number", "bigint", false], ["cluster", "text", "text", false], ["host", "text", "text", false], ["metric", "text", "text", false],
    ["value", "number", "double precision", true], ["ts", "timestamp", "timestamp with time zone", false],
  ]),
};
