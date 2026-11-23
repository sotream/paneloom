import { describe, expect, it } from "vitest";

// scripts/aw-csv.mjs, the port of update_csvs.rb, on small hand-written inputs (never the downloaded files)
const path = "../scripts/aw-csv.mjs";
const { convertCsv } = (await import(path)) as { convertCsv: (text: string) => string | null };

describe("convertCsv", () => {
  it("a +|/&| file: a NUL first part, an XML part, a GIF hex value, doubled quotes and a multi-line field", () => {
    const input = ["\u0000+|Alice+|<root>x</root>&|\n", '2+|say "hi"+|474946383961ff+|?<a>b</a>&|\n', "3+|line one\r\n", "line two+|z&|\n"].join("");
    expect(convertCsv(input)).toBe(['00\tAlice\t"<root>x</root>"\n', '2\tsay ""hi""\t\\x474946383961ff\t"<a>b</a>"\n', "3\tline one\\nline two\tz\n"].join(""));
  });
  it("a file with a BOM only: the BOM goes, the rest stays", () => {
    expect(convertCsv("﻿a\tb\n1\t2\n")).toBe("a\tb\n1\t2\n");
  });
  it("a file with &| line ends and a geospatial value", () => {
    expect(convertCsv('1\tx&|\n2\tE6100000010C01\t"q"&|\r\n')).toBe('1\tx\n2\t\\xE6100000010C01\t""q""\n');
  });
  it("a plain file needs no change", () => {
    expect(convertCsv("a\tb\n1\t2\n")).toBeNull();
    expect(convertCsv("")).toBeNull();
  });
});
