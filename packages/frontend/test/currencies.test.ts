import { isValidElement } from "react";
import { describe, expect, it } from "vitest";
import { CURRENCIES, currencyExample, currencyMatch, currencyOptions, suggestedCurrencies } from "../src/currencies.js";
import { readFileSync } from "node:fs";

const codes = CURRENCIES.map((c) => c.code);
const rows = currencyOptions();
const row = (code: string) => rows.find((r) => r.value === code)!;
const found = (q: string) => rows.filter((r) => currencyMatch(r, q)).map((r) => r.label);
const text = (n: unknown): string => (isValidElement(n) ? [(n.props as { children?: unknown }).children].flat().map(text).join("") : String(n));

describe("the list", () => {
  it("is sound: unique, sorted, named regions, no funds or metals, the regional currencies, 140 to 170 rows", () => {
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toEqual([...codes].sort());
    const reg = new Intl.DisplayNames(["en"], { type: "region" });
    for (const c of CURRENCIES) for (const r of c.regions) expect(reg.of(r), `${c.code} ${r}`).not.toBe(r);
    for (const no of "BOV CHE CHW CLF COU MXV USN UYI UYW XAD XAG XAU XBA XBB XBC XBD XDR XPD XPT XSU XTS XUA XXX".split(" ")) expect(codes).not.toContain(no);
    for (const yes of "XAF XCD XCG XOF XPF UAH USD EUR GBP".split(" ")) expect(codes).toContain(yes);
    expect(codes.length).toBeGreaterThanOrEqual(140);
    expect(codes.length).toBeLessThanOrEqual(170);
  });
  it("every code is one the server's check accepts, and the file names its amendment and date", () => {
    const known = new Set(Intl.supportedValuesOf("currency"));
    for (const c of codes) expect(known.has(c), c).toBe(true);
    expect(readFileSync("src/currencies.ts", "utf8")).toMatch(/published \d{4}-\d{2}-\d{2}/);
  });
});

describe("rows", () => {
  it("labels and trailing texts, the symbol in bdi", () => {
    expect(row("UAH").label).toBe("Ukrainian Hryvnia");
    expect(text(row("UAH").trailing)).toBe("UAH · ₴");
    expect(text(row("USD").trailing)).toBe("USD · $");
    expect(row("AED").trailing).toBe("AED");
    expect(text(row("AFN").trailing)).toBe("AFN · ؋");
    expect((row("UAH").trailing as { props: { children: unknown[] } }).props.children[1]).toMatchObject({ type: "bdi" });
  });
  it("a stored code outside the list is one more row by code", () => {
    const withHrk = currencyOptions("HRK").map((r) => r.value);
    const i = withHrk.indexOf("HRK");
    expect(withHrk[i - 1]).toBe("HNL");
    expect(withHrk[i + 1]).toBe("HTG");
    expect(currencyOptions("USD")).toHaveLength(rows.length);
  });
});

describe("suggested", () => {
  it("the locale's currency, then USD EUR GBP, no repeats", () => {
    expect(suggestedCurrencies("uk-UA")).toEqual(["UAH", "USD", "EUR", "GBP"]);
    expect(suggestedCurrencies("en-US")).toEqual(["USD", "EUR", "GBP"]);
    expect(suggestedCurrencies("de-DE")).toEqual(["EUR", "USD", "GBP"]);
    expect(suggestedCurrencies("eo")).toEqual(["USD", "EUR", "GBP"]);
    expect(suggestedCurrencies("not a locale")).toEqual(["USD", "EUR", "GBP"]);
  });
});

describe("search", () => {
  it("by name in code order, ignoring case", () => {
    expect(found("PESO").slice(0, 8)).toEqual(["Argentine Peso", "Chilean Peso", "Colombian Peso", "Cuban Peso", "Dominican Peso", "Mexican Peso", "Philippine Peso", "Uruguayan Peso"]);
  });
  it("by code, symbol and country", () => {
    for (const q of ["uah", "₴", "ukraine"]) expect(found(q)).toContain("Ukrainian Hryvnia");
    expect(found("germany")).toContain("Euro");
  });
  it("by a country that uses a currency besides its own", () => {
    expect(found("panama")).toEqual(expect.arrayContaining(["US Dollar", "Panamanian Balboa"]));
  });
  it("ignoring accents", () => {
    expect(found("bolivar")).toContain("Venezuelan Bolívar");
  });
  it("None is not a row, so never a result", () => {
    expect(found("none")).not.toContain("None — show plain numbers");
  });
});

describe("the example", () => {
  it("is 1240.5 as a table cell shows it", () => {
    expect(["USD", "EUR", "UAH", "JPY", "KWD"].map((c) => currencyExample(c).replace(/\u00a0/g, " "))).toEqual(["$1,240.50", "€1,240.50", "UAH 1,240.50", "¥1,241", "KWD 1,240.500"]);
    expect(currencyExample(null)).toBe("1,240.5");
  });
});

describe("suggested order", () => {
  it("keeps the order the rule gives, not code order", () => {
    expect(suggestedCurrencies("uk-UA")).toEqual(["UAH", "USD", "EUR", "GBP"]);
    expect(suggestedCurrencies("de-DE")).toEqual(["EUR", "USD", "GBP"]);
  });
});
