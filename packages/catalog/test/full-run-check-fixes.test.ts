import { describe, expect, it } from "vitest";
import { validateWidget, type SourceSchema } from "../src/index.js";

const col = (name: string, type: "number" | "text" = "text") => ({ name, type });
const SCHEMA: SourceSchema = {
  sources: {
    shop: {
      tables: [
        { name: "employees", columns: [col("id", "number"), col("name"), col("manager_id", "number"), col("department_id", "number")] },
      ],
      relations: [{ name: "employees_manager_fk", from: "employees", to: "employees" }],
    },
  },
};
const widget = (dimensions: unknown[], joins: unknown[] = [{ table: "employees", as: "manager" }], props: Record<string, unknown> = { title: "Headcount", columns: [{ field: "manager_id", label: "Manager", type: "number", priority: 1 }, { field: "headcount", label: "Headcount", type: "number", priority: 1 }] }) => ({
  id: "w1",
  component: "DataTable",
  props,
  query: {
    source: "shop", table: "employees", joins,
    measures: [{ agg: "count", field: "id", alias: "headcount" }],
    dimensions, filters: [], orderBy: [{ by: "headcount", dir: "desc" }], limit: 50,
  },
  layout: { col: 0, row: 0, w: 6, h: 4 },
  confidence: 0.9,
  assumptions: ["Counts employees per manager."],
});
const shadows = (w: unknown) => {
  const r = validateWidget(w, { schema: SCHEMA, requireReason: true });
  return r.ok ? [] : r.errors.filter((e) => e.code === "alias_shadows_column").map((e) => e.path);
};
const name = { table: "manager", field: "name", alias: "manager_name" };

describe("alias_shadows_column: the id of a join under its own name", () => {
  it("manager.id as manager_id is valid (the billed run)", () => {
    const w = widget([{ table: "manager", field: "id", alias: "manager_id" }, name]);
    expect(validateWidget(w, { schema: SCHEMA, requireReason: true }).ok).toBe(true);
  });
  it("is case-insensitive", () => {
    expect(shadows(widget([{ table: "manager", field: "ID", alias: "Manager_Id" }, name]))).toEqual([]);
  });
  it("near misses still fire", () => {
    expect(shadows(widget([{ table: "manager", field: "id", alias: "department_id" }, name]))).toEqual(["/query/dimensions/0/alias"]);
    expect(shadows(widget([{ table: "manager", field: "name", alias: "manager_id" }]))).toHaveLength(1);
    expect(shadows(widget([{ table: "boss", field: "id", alias: "manager_id" }], [{ table: "employees", as: "boss" }]))).toHaveLength(1);
  });
  it("without a table it still fires", () => {
    expect(shadows(widget([{ field: "id", alias: "manager_id" }], []))).toHaveLength(1);
  });
});

describe("unknown_key for assumptions inside props", () => {
  const msg = (props: Record<string, unknown>) => {
    const r = validateWidget(widget([name], [{ table: "employees", as: "manager" }], props), { schema: SCHEMA, requireReason: true });
    return r.ok ? [] : r.errors.filter((e) => e.code === "unknown_key").map((e) => [e.path, e.message]);
  };
  it("names the place", () => {
    expect(msg({ title: "T", assumptions: ["x"] })).toEqual([[expect.stringMatching(/\/props\/assumptions$/), 'Move "assumptions" out of "props": it is a key of the widget, beside "query" and "layout".']]);
  });
  it("other keys keep the old message", () => {
    expect(msg({ title: "T", colour: "red" })).toEqual([[expect.stringMatching(/\/props\/colour$/), 'Unknown key "colour".']]);
    expect(msg({ title: "T", columns: [{ field: "a", assumptions: "x" }] }).map((m) => m[1])).not.toContain('Move "assumptions" out of "props": it is a key of the widget, beside "query" and "layout".');
  });
});
