import { describe, expect, it } from "vitest";
import { DataError, analyzeCsv, csvDefaultLimits, sanitizeIdentifier } from "../src/index.js";

const enc = (s: string) => new TextEncoder().encode(s);
const bytes = (...b: number[]) => Uint8Array.from(b);
const fails = (fn: () => unknown): DataError => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(DataError);
    return e as DataError;
  }
  throw new Error("expected a DataError");
};
const typeOf = (cells: string[]) => analyzeCsv(enc(`c\n${cells.join("\n")}\n`)).columns[0]!.type;

describe("limits", () => {
  it("defaults", () => {
    expect(csvDefaultLimits).toEqual({ maxBytes: 52428800, maxRows: 1000000, maxColumns: 200, maxCellBytes: 65536, maxCells: 30000000 });
  });
  it("bytes", () => {
    const file = "a\n" + "x".repeat(98); // 100 bytes
    expect(fails(() => analyzeCsv(enc(file + "y"), { limits: { maxBytes: 100 } })).code).toBe("csv_too_large");
    expect(analyzeCsv(enc(file), { limits: { maxBytes: 100 } }).rowCount).toBe(1);
  });
  it("rows", () => {
    expect(fails(() => analyzeCsv(enc("a\n1\n2\n3\n"), { limits: { maxRows: 2 } })).code).toBe("csv_too_many_rows");
    expect(analyzeCsv(enc("a\n1\n2\n3\n"), { limits: { maxRows: 3 } }).rowCount).toBe(3);
  });
  it("columns", () => {
    expect(fails(() => analyzeCsv(enc("a,b,c,d\n1,2,3,4\n"), { limits: { maxColumns: 3 } })).code).toBe("csv_too_many_columns");
    expect(analyzeCsv(enc("a,b,c,d\n1,2,3,4\n"), { limits: { maxColumns: 4 } }).columns).toHaveLength(4);
  });
  it("cells (rows times columns, a short row counts as a full row)", () => {
    const file = "a,b,c\n1\n2\n3\n4\n";
    expect(fails(() => analyzeCsv(enc(file), { limits: { maxCells: 11 } })).code).toBe("csv_too_many_cells");
    expect(analyzeCsv(enc(file), { limits: { maxCells: 12 } }).rowCount).toBe(4);
  });
  it("cell size", () => {
    expect(fails(() => analyzeCsv(enc(`a\n${"x".repeat(70000)}\n`))).code).toBe("csv_cell_too_large");
    expect(analyzeCsv(enc(`a\n${"x".repeat(65536)}\n`)).rowCount).toBe(1);
    expect(fails(() => analyzeCsv(enc(`${"h".repeat(70000)}\n1\n`))).code).toBe("csv_cell_too_large");
  });
  it("invalid limit values", () => {
    for (const limits of [{ maxRows: 0 }, { maxBytes: 1.5 }, { maxColumns: "3" }])
      expect(fails(() => analyzeCsv(enc("a\n1\n"), { limits: limits as never })).code).toBe("invalid_config");
  });
});

describe("encoding and structure", () => {
  it("a plain file", () => {
    expect(analyzeCsv(enc("Name,Age\nAnn,30\nBob,\n"))).toMatchObject({ encoding: "utf-8", delimiter: ",", rowCount: 2, skippedEmptyLines: 0, rows: [["Ann", "30"], ["Bob", null]] });
  });
  it("line endings", () => {
    const rows = [["Ann", "30"], ["Bob", null]];
    for (const text of ["Name,Age\r\nAnn,30\r\nBob,\r\n", "Name,Age\rAnn,30\rBob,\r", "Name,Age\nAnn,30\nBob,"]) expect(analyzeCsv(enc(text)).rows).toEqual(rows);
  });
  it("quotes", () => {
    expect(analyzeCsv(enc('a,b\n"x, ""y""","line1\nline2"\n')).rows).toEqual([['x, "y"', "line1\nline2"]]);
  });
  it("a quote in the middle is data", () => {
    expect(analyzeCsv(enc('a,b\n5" pipe,2\n')).rows).toEqual([['5" pipe', "2"]]);
  });
  it("short and long rows", () => {
    expect(analyzeCsv(enc("a,b,c\n1,,3\n4\n")).rows).toEqual([["1", null, "3"], ["4", null, null]]);
    const e = fails(() => analyzeCsv(enc("a,b\n1,2,3\n")));
    expect(e).toMatchObject({ code: "csv_malformed", details: { row: 2, reason: "too_many_fields" } });
  });
  it("empty lines", () => {
    expect(analyzeCsv(enc("a,b\n\n1,2\n\n\n3,4\n"))).toMatchObject({ rowCount: 2, skippedEmptyLines: 3 });
  });
  it("bad quotes", () => {
    expect(fails(() => analyzeCsv(enc('a,b\n1,"oops\n')))).toMatchObject({ code: "csv_malformed", details: { row: 2, reason: "unterminated_quote" } });
    expect(fails(() => analyzeCsv(enc('a,b\n"x"y,2\n')))).toMatchObject({ code: "csv_malformed", details: { row: 2, reason: "bad_quote" } });
  });
  it("whitespace is kept", () => {
    expect(analyzeCsv(enc("a\n  x \n")).rows).toEqual([["  x "]]);
  });
  it("empty input", () => {
    for (const input of [bytes(), bytes(0xef, 0xbb, 0xbf), enc("\n\r\n")]) expect(fails(() => analyzeCsv(input)).code).toBe("csv_empty");
  });
  it("header only", () => {
    const a = analyzeCsv(enc("a,b\n"));
    expect(a).toMatchObject({ rowCount: 0, rows: [] });
    expect(a.columns.map((c) => c.type)).toEqual(["text", "text"]);
  });
  it("encodings", () => {
    const utf16 = (s: string, le: boolean) => {
      const out: number[] = le ? [0xff, 0xfe] : [0xfe, 0xff];
      for (const ch of s) out.push(...(le ? [ch.charCodeAt(0), 0] : [0, ch.charCodeAt(0)]));
      return Uint8Array.from(out);
    };
    const cases: [Uint8Array, string, string][] = [
      [Uint8Array.from([0xef, 0xbb, 0xbf, ...enc("a\nx\n")]), "utf-8", "x"],
      [utf16("a\nx\n", true), "utf-16le", "x"],
      [utf16("a\nx\n", false), "utf-16be", "x"],
      [bytes(0x61, 0x0a, 0xe9, 0x0a), "windows-1252", "é"],
      [enc("a\nsmiley 😀 é\n"), "utf-8", "smiley 😀 é"],
    ];
    for (const [input, encoding, cell] of cases) {
      const a = analyzeCsv(input);
      expect(a.encoding).toBe(encoding);
      expect(a.rows).toEqual([[cell]]);
    }
  });
  it("NUL", () => {
    expect(fails(() => analyzeCsv(bytes(0x61, 0x0a, 0x78, 0x00, 0x79, 0x0a))).code).toBe("csv_invalid_encoding");
  });
});

describe("delimiters", () => {
  it("each", () => {
    for (const [text, d] of [["a,b\n1,2\n", ","], ["a;b\n1;2\n", ";"], ["a\tb\n1\t2\n", "\t"], ["a|b\n1|2\n", "|"]] as const) {
      const a = analyzeCsv(enc(text));
      expect(a.delimiter).toBe(d);
      expect(a.columns.map((c) => c.name)).toEqual(["a", "b"]);
      expect(a.rows).toEqual([["1", "2"]]);
    }
  });
  it("decimal commas", () => {
    const a = analyzeCsv(enc("price;qty\n1,5;2\n2,25;3\n"));
    expect(a.delimiter).toBe(";");
    expect(a.rows).toEqual([["1,5", "2"], ["2,25", "3"]]);
  });
  it("one column and override", () => {
    const one = analyzeCsv(enc("a\n1\n2\n"));
    expect(one).toMatchObject({ delimiter: ",", columns: [{ name: "a" }] });
    expect(analyzeCsv(enc("a,b;c\n1,2;3\n"), { delimiter: ";" }).columns.map((c) => c.label)).toEqual(["a,b", "c"]);
    expect(fails(() => analyzeCsv(enc("a\n1\n"), { delimiter: "x" })).code).toBe("invalid_config");
  });
});

describe("analysis, more cases", () => {
  it("skipped empty lines do not count against maxRows", () => {
    expect(analyzeCsv(enc("a\n1\n\n\n2\n"), { limits: { maxRows: 2 } }).rowCount).toBe(2);
  });
  it("cell size counts UTF-8 bytes", () => {
    expect(fails(() => analyzeCsv(enc("a\n" + "é".repeat(32769) + "\n"))).code).toBe("csv_cell_too_large");
    expect(analyzeCsv(enc("a\n" + "é".repeat(32768) + "\n")).rowCount).toBe(1);
  });
  it("the malformed row number skips empty lines", () => {
    expect(fails(() => analyzeCsv(enc("a,b\n\n1,2\n\n3,4,5\n")))).toMatchObject({ code: "csv_malformed", details: { row: 3, reason: "too_many_fields" } });
  });
  it("windows-1252 maps 0x80 to the euro sign", () => {
    const a = analyzeCsv(bytes(0x61, 0x0a, 0x80, 0x0a));
    expect([a.encoding, a.rows]).toEqual(["windows-1252", [["€"]]]);
  });
  it("is synchronous", () => {
    expect(analyzeCsv(enc("a\n1\n"))).not.toBeInstanceOf(Promise);
  });
  it("a delimiter tie goes to the earlier candidate", () => {
    expect(analyzeCsv(enc("a,b;c\n1,2;3\n")).delimiter).toBe(",");
  });
});

describe("sanitizeIdentifier", () => {
  it("examples", () => {
    const got = ["Order ID", "ORDER-ID", "1st", "select", "", "xmin", "Ünïcode", "売上", "  a  b  ", 'x"; DROP TABLE y; --', "a".repeat(80)].map((l) => sanitizeIdentifier(l));
    expect(got).toEqual(["order_id", "order_id", "c_1st", "select", "column", "xmin_", "unicode", "column", "a_b", "x_drop_table_y", "a".repeat(63)]);
  });
  it("uniqueness", () => {
    const used = new Set<string>();
    const got = ["Order ID", "order id", "ORDER-ID", "", "売上", "a".repeat(70), "a".repeat(70)].map((l) => sanitizeIdentifier(l, used));
    expect(got).toEqual(["order_id", "order_id_2", "order_id_3", "column", "column_2", "a".repeat(63), "a".repeat(61) + "_2"]);
  });
  it("every system column name gets a trailing underscore", () => {
    for (const n of ["tableoid", "cmax", "xmax", "cmin", "xmin", "ctid"]) expect(sanitizeIdentifier(n)).toBe(`${n}_`);
  });
  it("labels: control characters become spaces, are trimmed and cut to 200 characters", () => {
    const a = analyzeCsv(enc(`"  x\u0001y  ",${"L".repeat(250)}\n1,2\n`));
    expect(a.columns[0]!.label).toBe("x y");
    expect(a.columns[1]!.label).toBe("L".repeat(200));
  });
  it("names in the analysis", () => {
    const a = analyzeCsv(enc('Order ID,order id,1st,"x""; DROP TABLE y; --",\n1,2,3,4,5\n'));
    expect(a.columns.map((c) => c.name)).toEqual(["order_id", "order_id_2", "c_1st", "x_drop_table_y", "column"]);
    expect(a.columns.map((c) => c.label)).toEqual(["Order ID", "order id", "1st", 'x"; DROP TABLE y; --', ""]);
  });
});

describe("type inference", () => {
  it("a mixed file", () => {
    const a = analyzeCsv(enc('Name,Age,Joined,Active,Score\nAnn,30,2026-01-05,true,1.5\nBob,,2026-02-10,false,2\n"Smith, J",41,2026-03-01 10:30:00,yes,3.25\n'));
    expect(a.columns.map((c) => [c.name, c.type, c.logicalType])).toEqual([
      ["name", "text", "text"], ["age", "bigint", "number"], ["joined", "timestamptz", "timestamp"], ["active", "boolean", "boolean"], ["score", "numeric", "number"],
    ]);
    expect(a.rowCount).toBe(3);
  });
  it.each([
    [["9223372036854775807"], "bigint"], [["-9223372036854775808"], "bigint"], [["9223372036854775808"], "numeric"], [["007"], "text"],
    [["1e5"], "numeric"], [[".5"], "numeric"], [["+5"], "bigint"], [["1."], "text"], [["0x10"], "text"], [["true", "false", "TRUE"], "boolean"],
    [["1", "0"], "bigint"], [["2026-02-30"], "text"], [["2026-02-28T23:59:60"], "text"], [["1", "2.5", "3"], "numeric"], [["1", "x"], "text"],
    [["2026-01-05", "2026-01-06"], "date"], [["2026-01-05", "2026-01-06 07:08"], "timestamptz"], [["2026-01-05T07:08:09.123456Z", "2026-01-05T07:08+02:00"], "timestamptz"],
    [["=1+1", "@SUM(A1)", "-2+3", "+cmd|' /C calc'!A0"], "text"],
    [["Yes", "NO", "true"], "boolean"], [["2024-02-29"], "date"], [["2026-02-29"], "text"], [["1".repeat(101) + ".5"], "text"],
    [["2026-01-05T07:08:09.1234567Z"], "text"],
  ])("%j is %s", (cells, type) => {
    expect(typeOf(cells)).toBe(type);
  });
  it("a column with no non-null cell is text", () => {
    expect(analyzeCsv(enc("a,b\n1,\n2,\n")).columns[1]!.type).toBe("text");
  });
  it("formulas are kept verbatim", () => {
    const cells = ["=1+1", "@SUM(A1)", "-2+3"];
    expect(analyzeCsv(enc(`c\n${cells.join("\n")}\n`)).rows).toEqual(cells.map((c) => [c]));
  });
  it("typing looks at the whole file", () => {
    const lines = Array.from({ length: 5000 }, (_, i) => String(i)).concat("n/a");
    expect(typeOf(lines)).toBe("text");
  });
});
