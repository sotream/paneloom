import { describe, expect, it } from "vitest";
import { DataError, toSourceSchema, type Schema, type SchemaTable } from "../src/index.js";
import { isHidden, resolveOptions } from "../src/introspect-shared.js";
import { filterRelations, type RawRelation } from "../src/relations.js";

const t = (name: string, cols: string[], over: Partial<SchemaTable> = {}, hidden: string[] = []): SchemaTable => ({
  name, kind: "table",
  columns: cols.map((c) => ({ name: c, type: "number" as const, nativeType: "integer", nullable: false, ...(hidden.includes(c) && { redacted: true as const }) })),
  ...over,
});
const raw = (name: string, from: string, to: string, cols: [string, string][] = [["a", "id"]], over: Partial<RawRelation> = {}): RawRelation => ({
  name, from, to, columns: cols.map(([f, x]) => ({ from: f, to: x })), childIndexed: false, parentUnique: true, ...over,
});
const tables = [t("orders", ["id", "a", "b"]), t("customers", ["id", "x", "y"])];

describe("filterRelations: the rules", () => {
  it("keeps a usable relation and copies it", () => {
    const r = raw("fk", "orders", "customers");
    const out = filterRelations([r], tables);
    expect(out).toEqual([{ name: "fk", from: "orders", to: "customers", columns: [{ from: "a", to: "id" }], childIndexed: false }]);
    expect(out[0]).not.toHaveProperty("parentUnique");
    expect(out[0]!.columns[0]).not.toBe(r.columns[0]);
  });
  it("leaves out each of the exclusions, without an error", () => {
    const cases: [string, RawRelation[], SchemaTable[]][] = [
      ["a table that is not listed", [raw("fk", "orders", "gone")], tables],
      ["a view as the child", [raw("fk", "orders", "customers")], [t("orders", ["id", "a"], { kind: "view" }), tables[1]!]],
      ["a materialized view as the parent", [raw("fk", "orders", "customers")], [tables[0]!, t("customers", ["id"], { kind: "materialized_view" })]],
      ["a key column that is not listed (no privilege or over the cap)", [raw("fk", "orders", "customers", [["zz", "id"]])], tables],
      ["a referenced column that is not listed", [raw("fk", "orders", "customers", [["a", "zz"]])], tables],
      ["a parent key that is not unique", [raw("fk", "orders", "customers", [["a", "id"]], { parentUnique: false })], tables],
      ["five key columns", [raw("fk", "orders", "customers", [["a", "id"], ["a", "x"], ["a", "y"], ["b", "x"], ["b", "y"]])], tables],
      ["no key column", [raw("fk", "orders", "customers", [])], tables],
      ["a name over 128 characters", [raw("n".repeat(129), "orders", "customers")], tables],
    ];
    for (const [what, rows, tbls] of cases) expect(filterRelations(rows, tbls), what).toEqual([]);
    expect(filterRelations([raw("n".repeat(128), "orders", "customers")], tables)).toHaveLength(1);
    expect(filterRelations([raw("fk", "orders", "customers", [["a", "x"], ["b", "y"]])], tables)).toHaveLength(1);
  });
  it("allows a self relation", () => {
    expect(filterRelations([raw("self", "orders", "orders", [["a", "id"]])], tables)).toHaveLength(1);
  });
  it("orders by from then name in byte order and caps at 500", () => {
    const rows = [raw("b", "orders", "customers"), raw("B", "orders", "customers"), raw("a", "orders", "customers"), raw("z", "customers", "orders", [["x", "id"]])];
    expect(filterRelations(rows, tables).map((r) => `${r.from}.${r.name}`)).toEqual(["customers.z", "orders.B", "orders.a", "orders.b"]);
    // an accented letter sorts after "z" in bytes, a code unit order would put an astral character before a character of the BMP above it
    expect(filterRelations([raw("é", "orders", "customers"), raw("z", "orders", "customers")], tables).map((r) => r.name)).toEqual(["z", "é"]);
    const many = Array.from({ length: 700 }, (_, i) => raw(`fk${String(i).padStart(4, "0")}`, "orders", "customers"));
    const out = filterRelations(many.reverse(), tables);
    expect(out).toHaveLength(500);
    expect(out[0]!.name).toBe("fk0000");
    expect(out[499]!.name).toBe("fk0499");
  });
  it("does not modify its input", () => {
    const rows = [raw("b", "orders", "customers"), raw("a", "orders", "customers")];
    const copy = structuredClone(rows);
    filterRelations(rows, tables);
    expect(rows).toEqual(copy);
  });
  it("keeps a hostile name as plain text", () => {
    const name = 'fk "x\'; DROP TABLE t; --\n`';
    expect(filterRelations([raw(name, "orders", "customers")], tables)[0]!.name).toBe(name);
  });
});

// Security: a relation with a hidden key is not returned, and nothing says it exists.
describe("filterRelations: a hidden key never appears", () => {
  const hiddenTables = (child: string[], parent: string[]) => [t("orders", ["id", "a", "card_ref"], {}, child), t("customers", ["id", "x"], {}, parent)];
  const secret = "orders_card_ref_fk";
  it("leaves out a relation whose child key is hidden", () => {
    const out = filterRelations([raw(secret, "orders", "customers", [["card_ref", "id"]]), raw("ok", "orders", "customers")], hiddenTables(["card_ref"], []));
    expect(out.map((r) => r.name)).toEqual(["ok"]);
    expect(JSON.stringify(out)).not.toContain("card_ref");
    expect(JSON.stringify(out)).not.toContain(secret);
  });
  it("leaves out a relation whose parent key is hidden", () => {
    const out = filterRelations([raw(secret, "orders", "customers", [["a", "x"]]), raw("ok", "orders", "customers")], hiddenTables([], ["x"]));
    expect(out.map((r) => r.name)).toEqual(["ok"]);
    expect(JSON.stringify(out)).not.toContain(secret);
  });
  it("leaves out a composite relation when one of its columns is hidden", () => {
    expect(filterRelations([raw(secret, "orders", "customers", [["a", "id"], ["card_ref", "x"]])], hiddenTables(["card_ref"], []))).toEqual([]);
  });
  it("does not throw and does not leave a trace when everything is hidden", () => {
    expect(filterRelations([raw(secret, "orders", "customers", [["card_ref", "id"]])], hiddenTables(["card_ref", "id"], ["id"]))).toEqual([]);
  });
});

describe("the option and the mapping", () => {
  it("relations must be a boolean", () => {
    expect(resolveOptions({ relations: true }).relations).toBe(true);
    expect(resolveOptions({}).relations).toBe(false);
    expect(resolveOptions(undefined).relations).toBe(false);
    for (const bad of ["yes", 1, 0, {}, []]) expect(() => resolveOptions({ relations: bad })).toThrowError(expect.objectContaining({ code: "invalid_config" }));
    expect(() => resolveOptions({ relations: "x" })).toThrow(DataError);
  });
  const base: Schema = { namespace: "n", tables: [t("orders", ["id", "a"]), t("customers", ["id"])], truncated: false };
  it("toSourceSchema maps name, from and to only, in order", () => {
    const schema: Schema = { ...base, relations: [{ name: "fk", from: "orders", to: "customers", columns: [{ from: "a", to: "id" }], childIndexed: true }] };
    const src = toSourceSchema("s", schema).sources["s"]!;
    expect(src.relations).toEqual([{ name: "fk", from: "orders", to: "customers" }]);
    expect(JSON.stringify(src.relations)).not.toMatch(/"a"|childIndexed|columns/);
    expect(schema.relations![0]!.columns).toEqual([{ from: "a", to: "id" }]);
  });
  it("toSourceSchema has no relations key without relations", () => {
    expect(toSourceSchema("s", base).sources["s"]).not.toHaveProperty("relations");
  });
});

describe("isHidden: a bare name in redactColumns", () => {
  const col = (name: string) => ({ name, type: "text" as const, nativeType: "text", nullable: false });
  const opts = (redactColumns: string[]) => ({ ...resolveOptions({ redactColumns, redactDefaults: false }) });
  it("hides the column in every table; table.column hides one; another name hides nothing", () => {
    expect(isHidden(opts(["region"]), "customers", col("region"))).toBe(true);
    expect(isHidden(opts(["region"]), "orders", col("region"))).toBe(true);
    expect(isHidden(opts(["region"]), "orders", col("amount"))).toBe(false);
    expect(isHidden(opts(["orders.region"]), "customers", col("region"))).toBe(false);
    expect(isHidden(opts(["orders.region"]), "orders", col("region"))).toBe(true);
    expect(isHidden(opts(["*.region"]), "customers", col("region"))).toBe(true);
  });
});
