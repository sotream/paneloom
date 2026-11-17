import { inflateRawSync, crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { buildTable } from "../src/api/export.js";
import { csvChunks, csvField, BOM, type Cell } from "../src/export/csv.js";
import { contentDisposition } from "../src/export/filename.js";
import { serial, xlsxChunks, xmlText, MAX_TEXT, type XlsxInput } from "../src/export/xlsx.js";

const collect = async (g: AsyncGenerator<string | Buffer>) => {
  const out: Buffer[] = [];
  for await (const c of g) out.push(Buffer.from(c));
  return Buffer.concat(out);
};

describe("the CSV writer", () => {
  it("quotes by RFC 4180, ends every record with CRLF and starts with the byte-order mark", async () => {
    const bytes = await collect(csvChunks(["a", "b"], [['He said "hi", then\nleft', "Київ"], [1.5, null]]));
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(bytes.toString("utf8")).toBe(`${BOM}a,b\r\n"He said ""hi"", then\nleft",Київ\r\n1.5,\r\n`);
  });

  it("numbers, booleans and empties", () => {
    expect([-5, 0.1, 1e21, -0, null, true, undefined].map((v) => csvField(v as Cell))).toEqual(["-5", "0.1", "1e+21", "0", "", "true", ""]);
  });

  // repro: the formula guard goes by the type of the value
  it("prefixes a text that starts like a formula, never a number, and leaves normal text alone", () => {
    const text = ["=1+1", "+7", "-2", "@SUM(A1)", "\tx", "\rx", "-5", "-infinity"];
    expect(text.map(csvField)).toEqual(["'=1+1", "'+7", "'-2", "'@SUM(A1)", "'\tx", `"'\rx"`, "'-5", "'-infinity"]);
    expect([-5, -0.25].map(csvField)).toEqual(["-5", "-0.25"]);
    expect(["Acme", "a-b", "x=1", "1+1"].map(csvField)).toEqual(["Acme", "a-b", "x=1", "1+1"]);
    expect(csvField(Number.NEGATIVE_INFINITY)).toBe("'-Infinity"); // not a number a sheet can hold: it is text, and guarded
  });

  it("guards a header and quotes after the prefix", async () => {
    const out = (await collect(csvChunks(['=HYPERLINK("http://x","go")'], []))).toString("utf8");
    expect(out).toBe(`${BOM}"'=HYPERLINK(""http://x"",""go"")"\r\n`);
  });

  it("writes more than one chunk of rows", async () => {
    const rows = Array.from({ length: 1201 }, (_, i) => [i]);
    expect((await collect(csvChunks(["n"], rows))).toString("utf8").split("\r\n")).toHaveLength(1203);
  });
});

/** A reader of the ZIP the writer makes, written independently of it: the central directory is the source of truth, every entry is checked against it. */
function unzip(zip: Buffer): Map<string, string> {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  expect(end).toBeGreaterThan(0);
  const entries = zip.readUInt16LE(end + 10);
  let p = zip.readUInt32LE(end + 16);
  expect(zip.readUInt32LE(end + 12) + p).toBe(end);
  const parts = new Map<string, string>();
  for (let i = 0; i < entries; i++) {
    expect(zip.readUInt32LE(p)).toBe(0x02014b50);
    const [crc, csize, usize] = [zip.readUInt32LE(p + 16), zip.readUInt32LE(p + 20), zip.readUInt32LE(p + 24)];
    const nameLen = zip.readUInt16LE(p + 28);
    const at = zip.readUInt32LE(p + 42);
    const name = zip.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    expect(zip.readUInt32LE(at)).toBe(0x04034b50);
    expect(zip.readUInt32LE(at + 14)).toBe(crc); // the local header agrees with the central directory
    const data = at + 30 + zip.readUInt16LE(at + 26) + zip.readUInt16LE(at + 28);
    const packed = zip.subarray(data, data + csize);
    const raw = inflateRawSync(packed);
    expect(raw.length).toBe(usize);
    expect(crc32(raw)).toBe(crc);
    parts.set(name, raw.toString("utf8"));
    p += 46 + nameLen;
  }
  return parts;
}

/** A small balanced-tag check: every start tag is closed in order. */
function balanced(xml: string): boolean {
  const stack: string[] = [];
  for (const m of xml.replace(/<\?[^>]*\?>/g, "").matchAll(/<(\/?)([A-Za-z:][^\s/>]*)[^>]*?(\/?)>/g)) {
    if (m[3] === "/") continue;
    if (m[1] === "/") {
      if (stack.pop() !== m[2]) return false;
    } else stack.push(m[2]!);
  }
  return stack.length === 0;
}

const input: XlsxInput = {
  columns: [{ header: '=HYPERLINK("x")', format: "general" }, { header: "Amount, USD", format: "currency" }, { header: "Day", format: "date" }, { header: "At", format: "timestamp" }, { header: "Ok", format: "general" }],
  rows: [
    ["=1+1", -5, "2026-03-01", "2026-03-01T14:30:00.000Z", true],
    ["+7", 1344500.5, "1850-01-01", null, false],
    ["-2", null, null, "nope", null],
    ["@SUM(A1)", 0.25, "2026-02-30", null, null],
    ['a <b> & "c"\u0008' + "x".repeat(40_000), 1, null, null, null],
  ],
  about: [{ label: "Widget", value: "Продажі" }, { label: "Rows", value: 5 }, { label: "Times are UTC." }],
};

describe("the xlsx writer", () => {
  it("writes a ZIP whose central directory, CRC-32 and sizes agree, with well-formed parts and the two sheets", async () => {
    const parts = unzip(await collect(xlsxChunks(input)));
    expect([...parts.keys()]).toEqual(["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml"]);
    for (const [name, xml] of parts) expect(balanced(xml), name).toBe(true);
    expect(parts.get("xl/workbook.xml")).toContain('<sheet name="Data" sheetId="1" r:id="rId1"/><sheet name="About" sheetId="2" r:id="rId2"/>');
    expect(parts.get("xl/worksheets/sheet2.xml")).toContain("Продажі");
  });

  // repro: no text can become a formula
  it("never writes a formula or a hyperlink and keeps every text unchanged", async () => {
    const parts = unzip(await collect(xlsxChunks(input)));
    for (const [name, xml] of parts) {
      expect(xml, name).not.toMatch(/<f[\s>/]/);
      expect(xml, name).not.toMatch(/<hyperlinks?[\s>/]/i);
    }
    const sheet = parts.get("xl/worksheets/sheet1.xml")!;
    for (const t of ["=1+1", "+7", "-2", "@SUM(A1)", "=HYPERLINK(&quot;x&quot;)"]) expect(sheet).toContain(`<t xml:space="preserve">${t}</t>`);
  });

  it("types the cells: serials, formats, booleans, text for what is no date, empties", async () => {
    const sheet = unzip(await collect(xlsxChunks(input))).get("xl/worksheets/sheet1.xml")!;
    expect(sheet).toContain('<c r="C2" s="2"><v>46082</v></c>');
    expect(sheet).toContain('<c r="D2" s="3"><v>46082.604166666664</v></c>');
    expect(sheet).toContain('<c r="B3" s="4"><v>1344500.5</v></c>');
    expect(sheet).toContain('<c r="E2" t="b"><v>1</v></c>');
    expect(sheet).toContain('<c r="C3" t="inlineStr"><is><t xml:space="preserve">1850-01-01</t></is></c>'); // before the 1900 system
    expect(sheet).toContain('<t xml:space="preserve">2026-02-30</t>'); // not a date
    expect(sheet).not.toContain('r="C4"'); // a missing value is no cell
    expect(serial("2026-03-01", false)).toBe(46082);
  });

  it("escapes markup, replaces forbidden characters and cuts a long text", () => {
    expect(xmlText('a <b> & "c"\u0008\ud800')).toBe("a &lt;b&gt; &amp; &quot;c&quot;��");
    expect(xmlText("x".repeat(40_000))).toHaveLength(MAX_TEXT);
    expect(xmlText("a\rb")).toBe("a&#13;b");
  });
});

describe("the file name", () => {
  const cd = (title: string | undefined, ext: "csv" | "xlsx" = "csv", cut = false) => contentDisposition(title, "w-1", ext, cut).header;

  it("a plain title and a Cyrillic one with an emoji", () => {
    expect(cd("Revenue by month", "xlsx")).toBe(`attachment; filename="Revenue by month.xlsx"; filename*=UTF-8''Revenue%20by%20month.xlsx`);
    const h = cd("Продажі за місяць 📈");
    expect(h).toContain(`filename*=UTF-8''${encodeURIComponent("Продажі за місяць 📈.csv")}`);
    expect(h).toContain('filename="_______ __ ______ _.csv"');
  });

  // repro: the header holds one name made of the title and nothing else
  it("a hostile title gives one header and no way out of it", () => {
    const h = cd('../../etc/pa"sswd\r\nX-Evil: 1');
    expect(h).not.toMatch(/[\r\n]/);
    const quoted = /^attachment; filename="([^"]*)"; filename\*=UTF-8''([A-Za-z0-9%._-]*)$/.exec(h);
    expect(quoted, h).not.toBeNull();
    expect(quoted![1]).not.toMatch(/[/\\]|^\./);
    expect(decodeURIComponent(quoted![2]!)).toBe("etc pa sswd X-Evil 1.csv");
    expect(cd("it's (a) title")).toContain("it%27s%20%28a%29%20title.csv");
  });

  it("a device name, an empty name and the cut result", () => {
    expect(contentDisposition("con", "w-1", "csv", false).name).toBe("_con.csv");
    expect(contentDisposition("NUL.txt", "w-1", "csv", false).name).toBe("_NUL.txt.csv");
    expect(contentDisposition("///", "w-1", "csv", false).name).toBe("w-1.csv");
    expect(contentDisposition(undefined, "", "xlsx", false).name).toBe("export.xlsx");
    expect(contentDisposition("Top", "w", "csv", true).name).toBe("Top-truncated.csv");
    expect([...contentDisposition("é".repeat(300), "w", "csv", false).name]).toHaveLength(104);
  });
});

describe("the row order of an export", () => {
  const bar = (props: object, orderBy: object[] = []) =>
    ({ component: "BarChart", props, query: { measures: [{ alias: "n" }], orderBy } }) as unknown as Widget;
  const result = {
    columns: [{ alias: "stage", kind: "dimension", type: "text" }, { alias: "n", kind: "measure", type: "number" }],
    rows: [{ stage: "lost", n: 5 }, { stage: "qualified", n: 9 }, { stage: "won", n: 9 }, { stage: "new", n: 2 }],
  } as unknown as Parameters<typeof buildTable>[1];
  const stages = (w: Widget) => buildTable(w, result, null).rows.map((r) => r[0]);

  it("a bar chart's file is largest first, ties in the query's order", () => {
    expect(stages(bar({}))).toEqual(["qualified", "won", "lost", "new"]);
  });
  it("a natural-order chart keeps its orderBy on the category", () => {
    expect(stages(bar({ categoryOrder: "natural" }, [{ by: "stage", dir: "desc" }]))).toEqual(["won", "qualified", "new", "lost"]);
  });
});
