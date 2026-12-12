import { describe, expect, it, vi } from "vitest";
import { cityKeysOf, isCityName, readCityKeys, synonymColumn, SYNONYM_MAX_CHARS, SYNONYM_MAX_KEYS } from "../src/index.js";
import type { Connection, DataSourceAdapter, SchemaColumn, SchemaTable } from "../src/index.js";

const r = (value: string, rows = 1) => ({ value, rows });
const col = (name: string, extra: Partial<SchemaColumn> = {}): SchemaColumn => ({ name, type: "text", nullable: true, ...extra }) as SchemaColumn;
const table = (columns: SchemaColumn[], kind: SchemaTable["kind"] = "table"): SchemaTable => ({ name: "orders", kind, columns }) as SchemaTable;

describe("isCityName: whole words, as PERSONAL splits", () => {
  it("billing_city, City and city_name qualify; capacity and electricity do not", () => {
    for (const n of ["city", "billing_city", "City", "city_name", "ship-city", "city2"]) expect(isCityName(n), n).toBe(true);
    for (const n of ["capacity", "electricity", "country", "first_name", "email", "phone", "address", "zip", "latitude", "geo", "owner", "description"]) expect(isCityName(n), n).toBe(false);
  });
});

describe("isCityName: city only, nothing personal beside it", () => {
  it("city, city_name, billing_city and shipping_city qualify", () => {
    for (const n of ["city", "city_name", "billing_city", "shipping_city", "City Name", "ship-city"]) expect(isCityName(n), n).toBe(true);
  });
  it("a personal word beside city never qualifies", () => {
    for (const n of ["city_email", "city_phone", "city_address", "home_city_street", "city_notes", "city_description", "city_zip", "first_name_city", "customer_name_city", "city_owner", "city_lat", "city_comment"]) expect(isCityName(n), n).toBe(false);
  });
});

describe("synonymColumn: which column may be read", () => {
  it("a text city column of a table qualifies", () => {
    expect(synonymColumn(table([]), col("city"))).toBe(true);
    expect(synonymColumn({ kind: "materialized_view" }, col("city"))).toBe(true);
  });
  it("never a view, a hidden or a non-text column", () => {
    expect(synonymColumn({ kind: "view" }, col("city"))).toBe(false);
    expect(synonymColumn(table([]), col("city", { redacted: true }))).toBe(false);
    expect(synonymColumn(table([]), col("city", { type: "number" }))).toBe(false);
  });
});

describe("cityKeysOf: the cap", () => {
  it("groups by the variant key and takes the best spelling as the representative", () => {
    const keys = cityKeysOf([r("Kyiv", 5), r("kyiv", 3), r("KYIV", 2), r("Kyiv ", 1), r("Kiev", 4), r("Київ", 6), r("Lviv", 2)])!;
    expect(keys.map((k) => k.rep)).toEqual(["Kiev", "Kyiv", "Lviv", "Київ"]);
    expect(keys.find((k) => k.rep === "Kyiv")!.values).toHaveLength(4);
  });
  it("20 keys pass, 21 do not; 64 characters pass, 65 do not", () => {
    const n = (k: number) => Array.from({ length: k }, (_, i) => r(`c${i}`));
    expect(cityKeysOf(n(SYNONYM_MAX_KEYS))).toHaveLength(20);
    expect(cityKeysOf(n(SYNONYM_MAX_KEYS + 1))).toBeUndefined();
    expect(cityKeysOf([r("a".repeat(SYNONYM_MAX_CHARS)), r("b")])).toHaveLength(2);
    expect(cityKeysOf([r("a".repeat(SYNONYM_MAX_CHARS + 1)), r("b")])).toBeUndefined();
  });
  it("keys of one spelling in case variants count once (21 spellings, 20 keys)", () => {
    const rows = [...Array.from({ length: 20 }, (_, i) => r(`c${i}`)), r("C0")];
    expect(cityKeysOf(rows)).toHaveLength(20);
  });
});

describe("readCityKeys: one bounded read, never a column that may not go", () => {
  const conn = {} as Connection;
  const adapter = (rows: { value: string; rows: number }[] | undefined, unique: string[] | null = []) => {
    const readValues = vi.fn().mockResolvedValue(rows);
    return { adapter: { readValues, uniqueColumns: vi.fn().mockResolvedValue(unique ?? undefined) } as unknown as DataSourceAdapter, readValues };
  };
  it("reads the first 10 000 rows in 5 seconds", async () => {
    const a = adapter([r("Kyiv"), r("Kiev")]);
    const keys = await readCityKeys(a.adapter, conn, table([col("city")]), "city");
    expect(keys).toHaveLength(2);
    expect(a.readValues).toHaveBeenCalledOnce();
    expect(a.readValues).toHaveBeenCalledWith(conn, "orders", "city", { timeoutMs: 5000, rows: 10000 });
  });
  it("sends no query for a hidden, unique, non-city or non-text column, or a view", async () => {
    const a = adapter([r("x"), r("y")]);
    for (const [t, c] of [
      [table([col("city", { redacted: true })]), "city"],
      [table([col("first_name")]), "first_name"],
      [table([col("city", { type: "number" })]), "city"],
      [table([col("city")], "view"), "city"],
      [table([col("city")]), "missing"],
    ] as const) expect(await readCityKeys(a.adapter, conn, t, c)).toBeUndefined();
    expect(a.readValues).not.toHaveBeenCalled();
  });
  it("a column unique by the catalog is not read; nor is one whose uniqueness cannot be told (fail closed)", async () => {
    const a = adapter([r("x"), r("y")], ["city"]);
    expect(await readCityKeys(a.adapter, conn, table([col("city")]), "city")).toBeUndefined();
    const b = adapter([r("x"), r("y")], null);
    expect(await readCityKeys(b.adapter, conn, table([col("city")]), "city")).toBeUndefined();
    expect(await readCityKeys(adapter([r("x"), r("y")], ["id"]).adapter, conn, table([col("city")]), "city")).toHaveLength(2);
    expect(a.readValues).not.toHaveBeenCalled();
    expect(b.readValues).not.toHaveBeenCalled();
  });
  it("a failed read, an over-cap column and an adapter without the read give nothing", async () => {
    expect(await readCityKeys(adapter(undefined).adapter, conn, table([col("city")]), "city")).toBeUndefined();
    expect(await readCityKeys(adapter(Array.from({ length: 21 }, (_, i) => r(`c${i}`))).adapter, conn, table([col("city")]), "city")).toBeUndefined();
    expect(await readCityKeys({ uniqueColumns: async () => [] } as unknown as DataSourceAdapter, conn, table([col("city")]), "city")).toBeUndefined();
  });
});
