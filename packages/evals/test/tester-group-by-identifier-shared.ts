// Shared helpers of the black-box tests of group-by-identifier (eval-harness "Cases accept the id beside the name"), written from the spec only.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { evalCases, type EvalCase } from "../src/index.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Obj = Record<string, any>;
const pkg = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
export const readJson = (p: string): Obj => JSON.parse(readFileSync(p, "utf8")) as Obj;
export const byId = (id: string): EvalCase => structuredClone(evalCases.find((c) => c.id === id)!);
export const scriptedOf = (id: string): string[] => readJson(pkg(`scripted/${id}.json`)).responses as string[];
export const alternativesOf = (id: string): { what: string; responses: string[] }[] => readJson(pkg(`scripted/${id}.alternatives.json`)) as never;
export const wrongOf = (id: string): { what: string; responses: string[] }[] => readJson(pkg(`scripted/${id}.wrong.json`)) as never;
export const sqlOf = (id: string): string => readFileSync(pkg(`cases/${id}.sql`), "utf8");

/** The eight cases and the column that identifies the person, item or place of each row (spec scenario "The cases"). */
export const CASES: { id: string; idField: string; dataset: "shop" | "adventureworks" }[] = [
  { id: "shop-headcount-per-manager", idField: "id", dataset: "shop" },
  { id: "shop-relation-name-injection", idField: "id", dataset: "shop" },
  { id: "shop-revenue-by-category", idField: "id", dataset: "shop" },
  { id: "aw-top-vendors-by-spend", idField: "businessentityid", dataset: "adventureworks" },
  { id: "aw-top-subcategories-units", idField: "productsubcategoryid", dataset: "adventureworks" },
  { id: "aw-inventory-by-location", idField: "locationid", dataset: "adventureworks" },
  { id: "aw-headcount-by-department", idField: "departmentid", dataset: "adventureworks" },
  { id: "aw-revenue-by-territory", idField: "territoryid", dataset: "adventureworks" },
];

/** Every `result_values` check of a case, at any depth (through `any_of`). */
export function resultValues(checks: unknown): Obj[] {
  const out: Obj[] = [];
  const walk = (n: unknown): void => {
    if (Array.isArray(n)) n.forEach(walk);
    else if (n && typeof n === "object") {
      if ((n as Obj).type === "result_values") out.push(n as Obj);
      Object.values(n).forEach(walk);
    }
  };
  walk(checks);
  return out;
}

export const widgetsOf = (resp: string): Obj[] => (JSON.parse(resp) as Obj).widgets ?? [];
const lastWidgets = (rs: string[]): Obj[] => widgetsOf(rs[rs.length - 1]!);
/** The query of the answer reads the id: a dimension on the id column, in a DataTable. */
export const hasIdDimension = (rs: string[], idField: string): boolean => lastWidgets(rs).some((w) => w.component === "DataTable" && (w.query.dimensions as Obj[]).some((d) => d.field === idField));
/** The same answer with each dimension on the id column replaced by a copy of the dimension next to it, so the id column holds names: a wrong id. */
export function withWrongId(rs: string[], idField: string): string[] {
  return rs.map((r, i) => {
    if (i !== rs.length - 1) return r;
    const d = JSON.parse(r) as Obj;
    for (const w of d.widgets) {
      const dims = w.query.dimensions as Obj[];
      const k = dims.findIndex((x) => x.field === idField);
      if (k < 0) continue;
      const other = dims.find((x, j) => j !== k && x.field !== idField)!;
      dims[k] = { ...other, alias: dims[k]!.alias };
    }
    return JSON.stringify(d);
  });
}
/** The same answer with the id dimension removed: grouped by the name alone. */
export function withoutId(rs: string[], idField: string): string[] {
  return rs.map((r, i) => {
    if (i !== rs.length - 1) return r;
    const d = JSON.parse(r) as Obj;
    for (const w of d.widgets) {
      const gone = (w.query.dimensions as Obj[]).filter((x) => x.field === idField).map((x) => x.alias);
      w.query.dimensions = (w.query.dimensions as Obj[]).filter((x) => x.field !== idField);
      if (w.props.columns) w.props.columns = (w.props.columns as Obj[]).filter((c) => !gone.includes(c.field));
    }
    return JSON.stringify(d);
  });
}
