import { crc32, deflateRaw } from "node:zlib";
import { promisify } from "node:util";
import { setImmediate as yieldLoop } from "node:timers/promises";
import { CHUNK_ROWS, normalize, wellFormed, type Cell } from "./csv.js";

/**
 * A workbook written by hand: a ZIP container (`node:zlib` for the CRC and the compressor) holding a fixed, small subset of Office Open XML.
 * Text is always an inline string cell and no `<f>` (formula), hyperlink, drawing, shared string or defined name is ever written, so no text can become a formula.
 */

export type XlsxFormat = "general" | "currency" | "percent" | "date" | "timestamp";
export type XlsxColumn = { header: string; format: XlsxFormat };
/** A line of the "About" sheet: a bold label and an optional value. */
export type AboutLine = { label: string; value?: Cell };
export type XlsxInput = { columns: readonly XlsxColumn[]; rows: readonly (readonly Cell[])[]; about: readonly AboutLine[] };

const deflate = promisify(deflateRaw);
/** The longest text an Excel cell holds. */
export const MAX_TEXT = 32_767;

const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const NS_PKG = "http://schemas.openxmlformats.org/package/2006/relationships";
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/** Cell styles (`cellXfs` of styles.xml), by index. */
const STYLE = { general: 0, bold: 1, date: 2, timestamp: 3, currency: 4, percent: 5 } as const;

// XML 1.0 forbids these; a lone surrogate is not text either (`wellFormed` turns it into U+FFFD first)
// eslint-disable-next-line no-control-regex -- removing control characters is the point
const FORBIDDEN = new RegExp("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\uFFFE\\uFFFF]", "g");

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "\r": "&#13;" };

/** Text for an element: cut at the cell limit, XML-forbidden characters replaced by U+FFFD, markup escaped, CR kept as a reference (a parser would turn it into LF). */
export function xmlText(text: string): string {
  let t = text.length > MAX_TEXT ? text.slice(0, MAX_TEXT) : text;
  if (t.length === MAX_TEXT && /[\uD800-\uDBFF]/.test(t.at(-1)!)) t = t.slice(0, -1); // do not cut a pair in two
  return wellFormed(t).replace(FORBIDDEN, "\uFFFD").replace(/[&<>"\r]/g, (c) => ESCAPES[c]!);
}

/** `A`, `B`, ... `Z`, `AA`: the column of a zero-based index. */
export function columnName(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** Days since 1899-12-30 (Excel's 1900 system, with its 1900-02-29 that never existed): `undefined` for a text that is not a date of that system (before 1900-03-01). */
export function serial(text: string, withTime: boolean): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?Z)?$/.exec(text);
  if (!m || (m[4] !== undefined) !== withTime) return undefined;
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4] ?? "0", m[5] ?? "0", m[6] ?? "0"].map(Number) as [number, number, number, number, number, number];
  const at = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  if (at.getUTCFullYear() !== y || at.getUTCMonth() !== mo - 1 || at.getUTCDate() !== d || h > 23 || mi > 59 || s > 59) return undefined;
  const days = Math.floor(Date.UTC(y, mo - 1, d) / 86_400_000) + 25_569;
  if (days < 61) return undefined; // 1900-03-01
  const ms = m[7] === undefined ? 0 : Math.round(Number(`0.${m[7]}`) * 1000);
  return days + (h * 3600 + mi * 60 + s + ms / 1000) / 86_400;
}

const inline = (ref: string, text: string, style: number): string =>
  `<c r="${ref}"${style ? ` s="${style}"` : ""} t="inlineStr"><is><t xml:space="preserve">${xmlText(text)}</t></is></c>`;

/** One cell: a typed value by its JavaScript type and the column's format, or nothing for a missing value. */
function cell(ref: string, raw: Cell | undefined, format: XlsxFormat): string {
  const v = normalize(raw);
  if (v === null) return "";
  if (typeof v === "boolean") return `<c r="${ref}" t="b"><v>${v ? 1 : 0}</v></c>`;
  if (typeof v === "number") {
    const s = format === "currency" ? STYLE.currency : format === "percent" ? STYLE.percent : STYLE.general;
    return `<c r="${ref}"${s ? ` s="${s}"` : ""}><v>${v}</v></c>`;
  }
  if (format === "date" || format === "timestamp") {
    const n = serial(v, format === "timestamp");
    if (n !== undefined) return `<c r="${ref}" s="${STYLE[format]}"><v>${n}</v></c>`;
  }
  return inline(ref, v, 0);
}

/** The rows of a sheet, as strings in chunks: the caller yields the event loop between them. */
function* rowChunks(first: number, rows: readonly (readonly Cell[])[], formats: readonly XlsxFormat[]): Generator<string> {
  for (let i = 0; i < rows.length; i += CHUNK_ROWS) {
    yield rows
      .slice(i, i + CHUNK_ROWS)
      .map((r, j) => {
        const n = first + i + j;
        return `<row r="${n}">${formats.map((f, c) => cell(`${columnName(c)}${n}`, r[c], f)).join("")}</row>`;
      })
      .join("");
  }
}

const widthOf = (header: string): number => Math.min(40, Math.max(10, [...header].length + 2));

async function dataSheet(input: XlsxInput): Promise<string> {
  const head = input.columns.map((c, i) => inline(`${columnName(i)}1`, c.header, STYLE.bold)).join("");
  const cols = input.columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${widthOf(c.header)}" customWidth="1"/>`).join("");
  const parts = [
    `${XML}<worksheet xmlns="${NS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${cols}</cols><sheetData><row r="1">${head}</row>`,
  ];
  for (const chunk of rowChunks(2, input.rows, input.columns.map((c) => c.format))) {
    parts.push(chunk);
    await yieldLoop();
  }
  parts.push("</sheetData></worksheet>");
  return parts.join("");
}

function aboutSheet(lines: readonly AboutLine[]): string {
  const rows = lines.map((l, i) => `<row r="${i + 1}">${inline(`A${i + 1}`, l.label, STYLE.bold)}${l.value === undefined ? "" : cell(`B${i + 1}`, l.value, "general")}</row>`).join("");
  return `${XML}<worksheet xmlns="${NS}"><cols><col min="1" max="1" width="24" customWidth="1"/><col min="2" max="2" width="60" customWidth="1"/></cols><sheetData>${rows}</sheetData></worksheet>`;
}

const CONTENT_TYPES = `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `${XML}<Relationships xmlns="${NS_PKG}"><Relationship Id="rId1" Type="${NS_REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `${XML}<workbook xmlns="${NS}" xmlns:r="${NS_REL}"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/><sheet name="About" sheetId="2" r:id="rId2"/></sheets></workbook>`;
const WORKBOOK_RELS = `${XML}<Relationships xmlns="${NS_PKG}"><Relationship Id="rId1" Type="${NS_REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${NS_REL}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${NS_REL}/styles" Target="styles.xml"/></Relationships>`;
// cellXfs, by index: general, bold header, yyyy-mm-dd, yyyy-mm-dd hh:mm:ss, 0.00, 0.00%
const STYLES = `${XML}<styleSheet xmlns="${NS}"><numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="165" formatCode="yyyy\\-mm\\-dd\\ hh:mm:ss"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** The parts of the workbook, in the order they are written (`[Content_Types].xml` first). */
export async function xlsxParts(input: XlsxInput): Promise<{ name: string; data: Buffer }[]> {
  const sheet1 = await dataSheet(input);
  return [
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", sheet1],
    ["xl/worksheets/sheet2.xml", aboutSheet(input.about)],
  ].map(([name, xml]) => ({ name: name!, data: Buffer.from(xml!, "utf8") }));
}

// the DOS date and time of every entry: 1980-01-01 00:00 (the file has no use for a time, and the same input gives the same bytes)
const DOS_DATE = 0x21;

/** The ZIP file as chunks: each entry compressed asynchronously, its CRC and sizes known before its header is written (no data descriptor, no zip64). */
export async function* xlsxChunks(input: XlsxInput): AsyncGenerator<Buffer> {
  const central: Buffer[] = [];
  let offset = 0;
  for (const part of await xlsxParts(input)) {
    const name = Buffer.from(part.name, "utf8");
    const packed = await deflate(part.data);
    const crc = crc32(part.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // names are UTF-8
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(part.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4); // version made by
    local.copy(dir, 6, 4, 30); // version needed .. extra length: the same fields as the local header
    dir.writeUInt16LE(0, 32); // comment length
    dir.writeUInt32LE(offset, 42);
    central.push(dir, name);
    yield local;
    yield name;
    yield packed;
    offset += 30 + name.length + packed.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length / 2, 8);
  end.writeUInt16LE(central.length / 2, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  yield dir;
  yield end;
}
