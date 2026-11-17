import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { describe, expect, it } from "vitest";
import { BOM, csvChunks, type Cell } from "../src/export/csv.js";
import { xlsxChunks, type XlsxInput } from "../src/export/xlsx.js";

/** Opens the writers' own files in LibreOffice (`soffice --headless --convert-to csv`, cells as shown) and compares them with what the table should display (1E+021 is LibreOffice's own exponent style). Skipped, with its reason in the title, when `soffice` is not on PATH and `SOFFICE_BIN` is unset; about 2 s when it runs. */
const soffice =
  process.env.SOFFICE_BIN ??
  (process.env.PATH ?? "")
    .split(delimiter)
    .map((d) => join(d, "soffice"))
    .find((p) => existsSync(p));

/** Converts `file` to CSV with a private profile; resolves the CSV text. Kills the process on a 60 s timeout. */
function convert(bin: string, file: string, dir: string): Promise<string> {
  const args = [
    `-env:UserInstallation=file://${join(dir, "profile")}`,
    "--headless",
    "--convert-to",
    "csv:Text - txt - csv (StarCalc):44,34,76,1,,0,false,true,true",
    "--outdir",
    join(dir, "out"),
    file,
  ];
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: "ignore" });
    const timer = setTimeout(() => {
      p.kill("SIGKILL");
      reject(new Error("soffice timed out after 60 s"));
    }, 60_000);
    p.on("error", reject);
    p.on("exit", (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error(`soffice exit ${code}`));
      const out = join(dir, "out", file.replace(/^.*\//, "").replace(/\.[^.]+$/, ".csv"));
      if (!existsSync(out)) return reject(new Error("no CSV written"));
      resolve(readFileSync(out, "utf8"));
    });
  });
}

/** A minimal RFC 4180 reader (LibreOffice writes `,` and `"`, rows end in LF). */
function parse(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let f = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (q && c === '"' && text[i + 1] === '"') {
      f += '"';
      i++;
    } else if (c === '"') q = !q;
    else if (q) f += c;
    else if (c === ",") {
      row.push(f);
      f = "";
    } else if (c === "\n") {
      row.push(f);
      rows.push(row);
      row = [];
      f = "";
    } else if (c !== "\r") f += c;
  }
  if (f !== "" || row.length) {
    row.push(f);
    rows.push(row);
  }
  return rows;
}

const collect = async (g: AsyncGenerator<string | Buffer>) => {
  const out: Buffer[] = [];
  for await (const c of g) out.push(Buffer.from(c));
  return Buffer.concat(out);
};

const input: XlsxInput = {
  columns: [
    { header: "text", format: "general" },
    { header: "num", format: "general" },
    { header: "day", format: "date" },
    { header: "ts", format: "timestamp" },
    { header: "flag", format: "general" },
    { header: "amount", format: "currency" },
    { header: "share", format: "percent" },
  ],
  rows: [
    ["=1+1", -5, "2024-02-29", "2024-02-29T13:45:10Z", true, 1234.5, 0.255],
    ["+7", 0.1, "1899-12-31", "1899-12-31T00:00:00Z", false, -2, 1],
    ["-2", 1e21, "1900-03-01", "1900-03-01T00:00:00Z", null, 0, 0],
    ["@SUM(A1)", null, null, null, null, null, null],
    ["\t=1", "-5" as Cell, "not a date", "x", "TRUE", "=A1", "-5"],
    ['He said "hi", then\nleft', 42, "2024-13-01", "2024-01-01", "false", "-", "+1"],
    ["Київ Ґ ї", 3, "", "", "", '=HYPERLINK("http://x","go")', ""],
  ],
  about: [
    { label: "Title", value: "=SUM(1,2)" },
    { label: "Rows", value: 7 },
  ],
};

// What a sheet shows for the table above, row by row (header first).
const expected: string[][] = [
  ["text", "num", "day", "ts", "flag", "amount", "share"],
  ["=1+1", "-5", "2024-02-29", "2024-02-29 13:45:10", "TRUE", "1234.50", "25.50%"],
  ["+7", "0.1", "1899-12-31", "1899-12-31T00:00:00Z", "FALSE", "-2.00", "100.00%"],
  ["-2", "1E+021", "1900-03-01", "1900-03-01 00:00:00", "", "0.00", "0.00%"],
  ["@SUM(A1)", "", "", "", "", "", ""],
  ["\t=1", "-5", "not a date", "x", "TRUE", "=A1", "-5"],
  ['He said "hi", then\nleft', "42", "2024-13-01", "2024-01-01", "false", "-", "+1"],
  ["Київ Ґ ї", "3", "", "", "", '=HYPERLINK("http://x","go")', ""],
];

describe.skipIf(!soffice)(
  `LibreOffice opens the export files (soffice: ${soffice ?? "not found: skipped, put it on PATH or set SOFFICE_BIN"})`,
  () => {
    const dir = mkdtempSync(join(tmpdir(), "paneloom-soffice-"));
    it("the xlsx opens without error and no cell is a formula", async () => {
      try {
        const file = join(dir, "t.xlsx");
        writeFileSync(file, await collect(xlsxChunks(input)));
        expect(parse(await convert(soffice!, file, dir))).toEqual(expected);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }, 90_000);
    it("the CSV with its BOM and quoting reads back the same", async () => {
      const d = mkdtempSync(join(tmpdir(), "paneloom-soffice-"));
      try {
        const file = join(d, "t.csv");
        const rows = [
          ['He said "hi", then\nleft', 5, "Київ"],
          ["=1+1", -5, "x"],
        ];
        const bytes = await collect(csvChunks(["a", "b", "c"], rows));
        expect(bytes.toString("utf8").startsWith(BOM)).toBe(true);
        writeFileSync(file, bytes);
        const back = parse(await convert(soffice!, file, d));
        expect(back).toEqual([
          ["a", "b", "c"],
          ['He said "hi", then\nleft', "5", "Київ"],
          ["'=1+1", "-5", "x"],
        ]);
      } finally {
        rmSync(d, { recursive: true, force: true });
      }
    }, 90_000);
  },
);
