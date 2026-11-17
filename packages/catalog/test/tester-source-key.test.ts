import { describe, expect, it } from "vitest";
import { deriveSourceKey } from "../src/index.js";

// Black-box cases written from openspec/changes/connect-postgres-structured (sources-api "The key of a source is derived from its name",
// design decision 7). Not fitted to the implementation.
const PATTERN = /^[a-z][a-z0-9_]{0,31}$/;
const k = (name: string, taken: string[] = []) => deriveSourceKey(name, taken);

describe("deriveSourceKey (spec examples)", () => {
  it.each([
    ["Shop orders", "shop_orders"],
    ["Production replica", "production_replica"],
    ["Продажі 2024", "prodazhi_2024"],
    ["2024 Sales", "s_2024_sales"],
    ["Café Münster", "cafe_munster"],
    ["销售", "source"],
  ])("%s -> %s", (name, key) => expect(k(name)).toBe(key));

  it("collisions add _2, _3", () => {
    expect(k("Shop orders", ["shop_orders"])).toBe("shop_orders_2");
    expect(k("Shop orders", ["shop_orders", "shop_orders_2"])).toBe("shop_orders_3");
  });

  it("a taken key of 32 letters gets the base cut to 30 and _2", () => {
    const name = "a".repeat(40);
    expect(k(name)).toBe("a".repeat(32));
    expect(k(name, ["a".repeat(32)])).toBe(`${"a".repeat(30)}_2`);
  });
});

describe("deriveSourceKey (edges)", () => {
  it("transliterates every Ukrainian and Russian letter of the table, before decomposition (й, ї keep their letters)", () => {
    const table: [string, string][] = [
      ["а", "a"], ["б", "b"], ["в", "v"], ["г", "h"], ["ґ", "g"], ["д", "d"], ["е", "e"], ["є", "ye"], ["ж", "zh"], ["з", "z"],
      ["и", "y"], ["і", "i"], ["ї", "yi"], ["й", "y"], ["к", "k"], ["л", "l"], ["м", "m"], ["н", "n"], ["о", "o"], ["п", "p"],
      ["р", "r"], ["с", "s"], ["т", "t"], ["у", "u"], ["ф", "f"], ["х", "kh"], ["ц", "ts"], ["ч", "ch"], ["ш", "sh"], ["щ", "shch"],
      ["ю", "yu"], ["я", "ya"], ["ы", "y"], ["э", "e"], ["ё", "yo"],
    ];
    for (const [cyr, lat] of table) expect(k(`x${cyr}x`), cyr).toBe(`x${lat}x`);
  });

  it("drops ь, ъ and apostrophes inside a word", () => {
    expect(k("сіль")).toBe("sil");
    expect(k("съезд")).toBe("sezd");
    expect(k("Ком'юніті")).toBe("komyuniti");
    expect(k("Ком’юніті")).toBe("komyuniti");
  });

  it("upper-case Cyrillic and a decomposed й (NFD input) give the same key", () => {
    expect(k("ПРОДАЖІ")).toBe("prodazhi");
    expect(k("Мій".normalize("NFD"))).toBe("miy");
    expect(k("Їжак".normalize("NFD"))).toBe("yizhak");
  });

  it("runs of other characters become one underscore, ends trimmed", () => {
    expect(k("  --Sales!!  📈  2024--  ")).toBe("sales_2024");
    expect(k("a___b")).toBe("a_b");
  });

  it("only symbols, empty and whitespace give source", () => {
    expect(k("!!!")).toBe("source");
    expect(k("")).toBe("source");
    expect(k("   ")).toBe("source");
    expect(k("!!!", ["source"])).toBe("source_2");
  });

  it("a trailing underscore after the cut is removed", () => {
    expect(k(`${"a".repeat(31)} b`)).toBe("a".repeat(31));
  });

  it("the s_ prefix counts toward 32", () => {
    expect(k("1".repeat(40))).toBe(`s_${"1".repeat(30)}`);
  });

  it("a cut base that ends in _ loses it before the suffix", () => {
    // base 32 chars "aaaa…a_b…" cut to 30 ends on "_" -> removed, then _2
    const name = `${"a".repeat(29)} bbb`;
    expect(k(name)).toBe(`${"a".repeat(29)}_bb`);
    expect(k(name, [`${"a".repeat(29)}_bb`])).toBe(`${"a".repeat(29)}_2`);
  });

  it("suffixes beyond 9 still fit 32 characters", () => {
    const base = "a".repeat(32);
    const taken = [base, ...Array.from({ length: 8 }, (_, i) => `${"a".repeat(30)}_${i + 2}`)];
    expect(k(base, taken)).toBe(`${"a".repeat(29)}_10`);
  });

  it("every result matches the key pattern, over awkward names", () => {
    for (const name of ["", "_", "9", "é", "ß", "ǅ", "İstanbul", "Ωmega", "a\u0000b", "x".repeat(500), "١٢٣", "😀", "Ⅻ", "ｆｕｌｌ"]) {
      const key = k(name);
      expect(key, name).toMatch(PATTERN);
      expect(k(name, [key]), name).toMatch(PATTERN);
    }
  });

  it("is pure: the taken list is not changed", () => {
    const taken = ["shop_orders"];
    k("Shop orders", taken);
    expect(taken).toEqual(["shop_orders"]);
  });
});
