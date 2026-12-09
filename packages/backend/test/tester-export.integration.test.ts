import { spawnSync } from "node:child_process";
import http from "node:http";
import { crc32, inflateRawSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, KEY, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { DATABASE_URL, freePort, spawnCli } from "./helpers.js";

/*
 * Black-box tests written by the tester from openspec/changes/widget-data-export only (widget-export, rate-limits, metrics,
 * roles, audit-log). Not fitted to the implementation. The CSV parser, the ZIP reader and the XML checks below are written here
 * from the formats' specifications, not taken from the service. A difference from the spec is `it.fails("BUG: ...")`.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service | undefined;
let issuer: FakeIssuer;
const svc = () => s!;
let dashId = "";
let sourceId = "";
let mport = 0;

// ---------- the fixture ----------
const LONG = `<&"\u0008${"x".repeat(40_000)}`;
const ROWS: [number, string, number | null, string | null, string | null, boolean | null, string][] = [
  [1, "=1+1", 1344500.5, "2026-03-01", "2026-03-01T14:30:00Z", true, 'He said "hi", then\nleft'],
  [2, "+7", -5, "1850-01-01", null, false, "Київ"],
  [3, "-2", -0.25, null, "1899-12-31T23:00:00Z", null, "a,b"],
  [4, "@SUM(A1)", 0.1, "2026-03-02", "2026-03-02T00:00:00Z", true, "CANARY-ROW"],
  [5, "\tstart", 0, "2026-03-03", "2026-03-03T23:59:59Z", false, "\rcr"],
  [6, "Acme", null, "2026-03-04", null, null, LONG],
  [7, "a-b", 42, "2026-03-05", null, true, "x=1"],
  [8, "1+1", 7, "2026-03-06", null, true, "-5"],
];
const lit = (v: unknown) => (v === null ? "NULL" : typeof v === "string" ? `E'${v.replace(/\\/g, "\\\\").replace(/'/g, "''").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t").split("\u0008").join("\\b")}'` : String(v));

const Q = (o: Record<string, unknown>) => ({ source: "crm", table: "exp", measures: [], dimensions: [], filters: [], orderBy: [], limit: 1000, ...o });
const col = (field: string, label: string, type: string) => ({ field, label, type, priority: 1 });
const dims = (...f: string[]) => f.map((x) => ({ field: x, alias: x }));
let row = 1;
const L = (w = 6, h = 4) => {
  const r = row;
  row += h;
  return { col: 0, row: r, w, h };
};
const WIDGETS = [
  { id: "plan", component: "Filter", confidence: 0.9, layout: { col: 0, row: 0, w: 3, h: 1 }, props: { label: "Plan", control: "select", targets: ["table"] }, query: Q({ dimensions: dims("label"), limit: 50 }) },
  {
    id: "table", component: "DataTable", confidence: 0.9, layout: L(12, 6),
    props: { title: "Top accounts", columns: [col("id", "Id", "number"), col("label", "Label", "text"), col("amount", "Amount", "currency"), col("day", "Day", "date"), col("ts", "At", "date"), col("flag", "Flag", "text"), col("note", "Note", "text")] },
    query: Q({ dimensions: dims("id", "label", "amount", "day", "ts", "flag", "note"), orderBy: [{ by: "id", dir: "asc" }] }),
  },
  { id: "cut", component: "DataTable", confidence: 0.9, layout: L(), props: { title: "Cut table", columns: [col("id", "Id", "number"), col("label", "Label", "text"), col("amount", "Amount", "number")] }, query: Q({ dimensions: dims("id", "label", "amount"), orderBy: [{ by: "id", dir: "asc" }] }) },
  { id: "bars", component: "BarChart", confidence: 0.9, layout: L(), props: { title: "By cat", top: 7 }, query: { source: "crm", table: "cats", measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "cat", alias: "cat" }], filters: [], orderBy: [{ by: "n", dir: "desc" }], limit: 50 } },
  { id: "kpi", component: "KpiCard", confidence: 0.9, layout: L(3, 2), props: { title: "Per month" }, query: Q({ measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "ts", bucket: "month", alias: "month" }], orderBy: [{ by: "month", dir: "asc" }] }) },
  { id: "formula", component: "DataTable", confidence: 0.9, layout: L(), props: { title: "=HYPERLINK(\"x\")", columns: [col("label", "=HYPERLINK(\"x\")", "text")] }, query: Q({ dimensions: dims("label"), orderBy: [{ by: "label", dir: "asc" }] }) },
  ...["Revenue by month", "../../etc/pa\"sswd X-Evil: 1", "Продажі за місяць 📈", "con", "///", "CANARY-TITLE", "COM1.txt", "...dots and trailing. ", `${"é".normalize("NFD")}x`, "a".repeat(80)].map((title, i) => ({
    id: `name${i}`, component: "DataTable", confidence: 0.9, layout: L(4, 3), props: { title, columns: [col("id", "Id", "number")] }, query: Q({ dimensions: dims("id"), limit: 3 }),
  })),
  { id: "slow", component: "KpiCard", confidence: 0.9, layout: L(3, 2), props: { title: "Slow" }, query: { source: "crm", table: "slow", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 } },
  { id: "big", component: "DataTable", confidence: 0.9, layout: L(12, 6), props: { title: "Big", columns: ["a", "b", "c", "d", "e", "f", "g", "h"].map((c) => col(c, c.toUpperCase(), "text")) }, query: { source: "crm", table: "big8", measures: [], dimensions: dims("a", "b", "c", "d", "e", "f", "g", "h"), filters: [], orderBy: [], limit: 10000 } },
];

async function setup(env: Record<string, string | undefined> = {}) {
  await s?.stop();
  s = await startService({ METRICS_PORT: "{metricsPort}", RATE_LIMIT_EXPORT: "0", ...env });
  mport = s.metricsPort;
  const src = await svc().api("POST", "/api/v1/sources", { name: "CRM source name", key: "crm", type: "postgres", url: SRC_URL, schema: "crm", currency: "USD" });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  sourceId = src.body.id;
  const d = await svc().api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title: "Export", widgets: WIDGETS } });
  expect(d.status, JSON.stringify(d.body).slice(0, 600)).toBe(201);
  dashId = d.body.id;
}

type Res = { status: number; headers: http.IncomingHttpHeaders; body: Buffer; ended: boolean };
/** A raw request, so that the bytes and every header of the answer can be read. */
function exp(wid: string, format: string | null, body: unknown = {}, opts: { token?: string | null; raw?: string; dash?: string } = {}): Promise<Res> {
  return new Promise((resolve, reject) => {
    const qs = format === null ? "" : `?format=${encodeURIComponent(format)}`;
    const payload = opts.raw ?? JSON.stringify(body);
    const headers: Record<string, string> = { "content-type": "application/json", "content-length": String(Buffer.byteLength(payload)) };
    if (opts.token !== null) headers["authorization"] = `Bearer ${opts.token ?? TOKEN}`;
    const req = http.request({ host: "127.0.0.1", port: svc().port, method: "POST", path: `/api/v1/dashboards/${opts.dash ?? dashId}/widgets/${wid}/export${qs}`, headers }, (res) => {
      const chunks: Buffer[] = [];
      let ended = false;
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => (ended = true));
      res.on("close", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks), ended }));
    });
    req.on("error", reject);
    req.end(payload);
  });
}
const json = (r: Res) => JSON.parse(r.body.toString("utf8"));
const run = (wid: string, body: unknown = {}) => svc().api("POST", `/api/v1/dashboards/${dashId}/widgets/${wid}/run`, body);
const exportsAudit = async () => {
  const r = await svc().api("GET", "/api/v1/runs?kind=export");
  return (r.body.runs ?? r.body.items ?? r.body) as Any[];
};
const metric = async (name: string, labels: Record<string, string>) => {
  const text = await (await fetch(`http://127.0.0.1:${mport}/metrics`)).text();
  for (const line of text.split("\n")) if (line.startsWith(`${name}{`) && Object.entries(labels).every(([k, v]) => line.includes(`${k}="${v}"`))) return Number(line.split(" ").at(-1));
  return 0;
};

// ---------- an RFC 4180 reader ----------
function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let rec: string[] = [];
  let f = "";
  let q = false;
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          f += '"';
          i += 2;
          continue;
        }
        q = false;
      } else f += c;
      i++;
      continue;
    }
    if (c === '"' && f === "") q = true;
    else if (c === ",") {
      rec.push(f);
      f = "";
    } else if (c === "\r" && text[i + 1] === "\n") {
      rec.push(f);
      out.push(rec);
      rec = [];
      f = "";
      i++;
    } else if (c === "\n" || c === "\r") throw new Error(`a bare line break outside quotes at ${i}`);
    else f += c;
    i++;
  }
  if (f !== "" || rec.length) throw new Error("the last record does not end with CRLF");
  return out;
}

// ---------- a ZIP reader ----------
type Entry = { name: string; data: Buffer };
function unzip(buf: Buffer): Entry[] {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("no end of central directory");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out: Entry[] = [];
  for (let k = 0; k < count; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("bad central directory entry");
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const csize = buf.readUInt32LE(p + 20);
    const usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString("utf8");
    if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error(`bad local header for ${name}`);
    const lstart = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(lstart, lstart + csize);
    const data = method === 0 ? Buffer.from(raw) : method === 8 ? inflateRawSync(raw) : (() => { throw new Error(`method ${method}`); })();
    if (data.length !== usize) throw new Error(`size of ${name}`);
    if (crc32(data) !== crc) throw new Error(`CRC-32 of ${name}`);
    out.push({ name, data });
    p += 46 + nlen + xlen + clen;
  }
  return out;
}
const hasPython = spawnSync("python3", ["-c", "import xml.etree.ElementTree"]).status === 0;
/** Every part is well-formed XML, read by Python's own parser (skipped when python3 is missing). */
function wellFormed(parts: Entry[]) {
  if (!hasPython) return;
  for (const p of parts.filter((e) => e.name.endsWith(".xml") || e.name.endsWith(".rels"))) {
    const r = spawnSync("python3", ["-I", "-c", "import sys,xml.etree.ElementTree as E; E.fromstring(sys.stdin.buffer.read())"], { input: p.data });
    expect(r.status, `${p.name}: ${r.stderr.toString().slice(0, 200)}`).toBe(0);
  }
}
const xmlText = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&amp;/g, "&");
type Cell = { ref: string; t?: string; s?: string; v?: string; text?: string; hasF: boolean };
function cells(sheetXml: string): Cell[] {
  const out: Cell[] = [];
  for (const m of sheetXml.matchAll(/<c\b([^>]*?)(\/>|>([\s\S]*?)<\/c>)/g)) {
    const attrs = m[1]!;
    const inner = m[3] ?? "";
    const a = (k: string) => attrs.match(new RegExp(`\\b${k}="([^"]*)"`))?.[1];
    const t = inner.match(/<t\b[^>]*>([\s\S]*?)<\/t>/)?.[1];
    out.push({ ref: a("r") ?? "", t: a("t"), s: a("s"), v: inner.match(/<v>([\s\S]*?)<\/v>/)?.[1], text: t === undefined ? undefined : xmlText(t), hasF: /<f[\s>]/.test(inner) });
  }
  return out;
}
const colOf = (ref: string) => ref.replace(/\d+$/, "");
const rowOf = (ref: string) => Number(ref.replace(/^[A-Z]+/, ""));

// ---------- the file name rule, written from the spec ----------
function expectedName(title: string | undefined, id: string, ext: string, truncated = false): { ascii: string; star: string } {
  let n = (title ?? "").normalize("NFC");
  // eslint-disable-next-line no-control-regex -- the spec lists control characters by name
  n = n.replace(/[/\\:*?"<>|\u0000-\u001f\u007f\u2028\u2029\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, " ");
  // assumed: the leading dots and hyphens are removed together with the spaces between them ("../../x" is "x")
  n = n.replace(/\s+/g, " ").trim().replace(/^[.\- ]+/, "").replace(/[. ]+$/, "");
  n = [...n].slice(0, 100).join("");
  if (!n) n = id || "export";
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(n)) n = `_${n}`;
  if (truncated) n += "-truncated";
  n += `.${ext}`;
  const star = encodeURIComponent(n).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return { ascii: n.replace(/[^A-Za-z0-9 ._-]/gu, "_"), star };
}

beforeAll(async () => {
  await createFixtures();
  await admin(
    `CREATE TABLE crm.exp (id int, label text, amount numeric, day date, ts timestamptz, flag boolean, note text);
     INSERT INTO crm.exp VALUES ${ROWS.map((r) => `(${r.map(lit).join(", ")})`).join(", ")};
     CREATE TABLE crm.cats (cat text);
     INSERT INTO crm.cats SELECT 'cat' || lpad((g % 16)::text, 2, '0') FROM generate_series(1, 200) g;
     CREATE TABLE crm.big8 AS SELECT md5(g::text) a, md5((g+1)::text) b, md5((g+2)::text) c, md5((g+3)::text) d, md5((g+4)::text) e, md5((g+5)::text) f, md5((g+6)::text) g, md5((g+7)::text) h FROM generate_series(1, 10000) g;
     GRANT SELECT ON crm.exp, crm.cats, crm.big8 TO pa_reader;`,
    "pa_src",
  );
  issuer = await startFakeIssuer();
  await setup();
}, 120_000);
afterAll(async () => {
  await s?.stop();
  await issuer?.close();
});

describe("CSV", () => {
  it("a CSV file: the type, the BOM, CRLF records, the headers, the same rows as a run", async () => {
    const r = await exp("table", "csv");
    expect(r.status).toBe(200);
    expect(r.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect([...r.body.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(r.headers["cache-control"]).toContain("no-store");
    expect(r.headers["x-content-type-options"]).toBe("nosniff");
    expect(r.headers["x-paneloom-truncated"]).toBe("false");
    expect(r.headers["x-paneloom-rows"]).toBe(String(ROWS.length));
    const text = r.body.subarray(3).toString("utf8");
    expect(text.endsWith("\r\n")).toBe(true);
    expect(text.startsWith("sep=")).toBe(false);
    const recs = parseCsv(text);
    expect(recs).toHaveLength(ROWS.length + 1);
    expect(recs[0]).toEqual(["Id", "Label", "Amount, USD", "Day", "At", "Flag", "Note"]);
  });

  it("quoting, unicode, numbers, booleans, dates, timestamps in UTC and empties", async () => {
    const recs = parseCsv((await exp("table", "csv")).body.subarray(3).toString("utf8"));
    const byId = Object.fromEntries(recs.slice(1).map((x) => [x[0], x]));
    expect(byId["1"]![6]).toBe('He said "hi", then\nleft');
    expect(byId["2"]![6]).toBe("Київ");
    expect(byId["3"]![6]).toBe("a,b");
    expect(byId["1"]![2]).toBe("1344500.5");
    expect(byId["2"]![2]).toBe("-5");
    expect(byId["3"]![2]).toBe("-0.25");
    expect(byId["4"]![2]).toBe("0.1");
    expect(byId["5"]![2]).toBe("0");
    expect(byId["6"]![2]).toBe("");
    expect(byId["1"]![3]).toBe("2026-03-01");
    expect(byId["2"]![3]).toBe("1850-01-01");
    expect(byId["3"]![3]).toBe("");
    expect(byId["1"]![4]).toBe("2026-03-01T14:30:00.000Z");
    expect(byId["3"]![4]).toBe("1899-12-31T23:00:00.000Z");
    expect(byId["1"]![5]).toBe("true");
    expect(byId["2"]![5]).toBe("false");
    expect(byId["3"]![5]).toBe("");
    expect(byId["6"]![6]).toBe(LONG); // CSV keeps the whole text
    // the raw bytes of the quoted field
    const raw = (await exp("table", "csv")).body.toString("utf8");
    expect(raw).toContain('"He said ""hi"", then\nleft"');
  });

  it("the formula guard goes by the type: strings get a quote, numbers never", async () => {
    const recs = parseCsv((await exp("table", "csv")).body.subarray(3).toString("utf8"));
    const byId = Object.fromEntries(recs.slice(1).map((x) => [x[0], x]));
    expect(byId["1"]![1]).toBe("'=1+1");
    expect(byId["2"]![1]).toBe("'+7");
    expect(byId["3"]![1]).toBe("'-2");
    expect(byId["4"]![1]).toBe("'@SUM(A1)");
    expect(byId["5"]![1]).toBe("'\tstart");
    expect(byId["5"]![6]).toBe("'\rcr");
    expect(byId["8"]![6]).toBe("'-5"); // text that looks like a number
    expect(byId["2"]![2]).toBe("-5"); // a number
    for (const [id, v] of [["6", "Acme"], ["7", "a-b"], ["8", "1+1"]] as const) expect(byId[id]![1]).toBe(v);
    expect(byId["7"]![6]).toBe("x=1");
  });

  it("a header is guarded too", async () => {
    const r = await exp("formula", "csv");
    expect(r.status).toBe(200);
    const text = r.body.subarray(3).toString("utf8");
    expect(text.startsWith(`"'=HYPERLINK(""x"")"\r\n`)).toBe(true);
  });

  it("filters apply exactly as in a run", async () => {
    const body = { filters: [{ filterId: "plan", value: "Acme" }] };
    const runRows = (await run("table", body)).body.rows as Any[];
    const recs = parseCsv((await exp("table", "csv", body)).body.subarray(3).toString("utf8"));
    expect(recs.length - 1).toBe(runRows.length);
    expect(recs.slice(1).map((x) => x[0])).toEqual(runRows.map((x: Any) => String(x.id)));
  });

  it("a chart's rows are all there, in the query's order, with no Other row", async () => {
    const recs = parseCsv((await exp("bars", "csv")).body.subarray(3).toString("utf8"));
    expect(recs[0]!.slice().sort()).toEqual(["cat", "n"]);
    expect(recs.length - 1).toBe(16);
    expect(recs.some((x) => x.includes("Other"))).toBe(false);
    const runRows = (await run("bars")).body.rows as Any[];
    expect(recs.slice(1).map((x) => x[recs[0]!.indexOf("cat")])).toEqual(runRows.map((x: Any) => x.cat));
  });

  it("a KPI card: one row per bucket, no comparison column", async () => {
    const recs = parseCsv((await exp("kpi", "csv")).body.subarray(3).toString("utf8"));
    expect(recs[0]!.slice().sort()).toEqual(["month", "n"]);
    const runRows = (await run("kpi")).body.rows as Any[];
    expect(recs.length - 1).toBe(runRows.length);
  });

  it("no SQL, source name or table name in the file", async () => {
    for (const f of ["csv", "xlsx"]) {
      const r = await exp("table", f);
      const bytes = f === "csv" ? r.body.toString("utf8") : unzip(r.body).map((e) => e.data.toString("utf8")).join("\n");
      for (const w of ["SELECT", "CRM source name", '"exp"', "crm.exp", "pa_reader"]) expect(bytes, `${f} ${w}`).not.toContain(w);
    }
  });
});

describe("xlsx", () => {
  it("a well-formed ZIP of well-formed parts, Data then About, numbers numeric, nothing active", async () => {
    const r = await exp("table", "xlsx");
    expect(r.status).toBe(200);
    expect(r.headers["content-type"]).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    const parts = unzip(r.body);
    const names = parts.map((p) => p.name);
    for (const n of ["[Content_Types].xml", "xl/workbook.xml"]) expect(names).toContain(n);
    expect(names.filter((n) => /^xl\/worksheets\/.+\.xml$/.test(n))).toHaveLength(2);
    for (const bad of [/externalLink/i, /vbaProject/i, /drawing/i, /connections\.xml/i, /queryTable/i, /\.bin$/i, /activeX/i]) expect(names.some((n) => bad.test(n)), String(bad)).toBe(false);
    wellFormed(parts);
    const all = parts.map((p) => p.data.toString("utf8")).join("\n");
    expect(all).not.toMatch(/<f[\s>]/);
    expect(all).not.toMatch(/<hyperlink/i);
    expect(all).not.toMatch(/TargetMode="External"/i);
    const wb = parts.find((p) => p.name === "xl/workbook.xml")!.data.toString("utf8");
    const sheetNames = [...wb.matchAll(/<sheet\b[^>]*\bname="([^"]*)"/g)].map((m) => m[1]);
    expect(sheetNames).toEqual(["Data", "About"]);
  });

  it("the Data sheet: inline strings unchanged, numeric numbers, serial dates, text before 1900, booleans, empties, cut text", async () => {
    const parts = unzip((await exp("table", "xlsx")).body);
    const sheets = parts.filter((p) => /^xl\/worksheets\/.+\.xml$/.test(p.name)).sort((a, b) => a.name.localeCompare(b.name));
    const data = sheets[0]!.data.toString("utf8");
    expect(data).toMatch(/<pane\b[^>]*state="frozen"/);
    const cs = cells(data);
    const at = (rowNo: number, c: string) => cs.find((x) => rowOf(x.ref) === rowNo && colOf(x.ref) === c);
    // header in row 1, data from row 2 in id order
    expect(at(1, "C")?.text).toBe("Amount, USD");
    expect(cs.some((x) => x.hasF)).toBe(false);
    expect(at(2, "B")).toMatchObject({ t: "inlineStr", text: "=1+1" });
    expect(at(3, "B")?.text).toBe("+7");
    expect(at(4, "B")?.text).toBe("-2");
    expect(at(5, "B")?.text).toBe("@SUM(A1)");
    expect(at(2, "C")?.t ?? "n").toBe("n");
    expect(Number(at(2, "C")?.v)).toBe(1344500.5);
    expect(Number(at(3, "C")?.v)).toBe(-5);
    expect(Number(at(2, "D")?.v)).toBe(46082);
    expect(at(2, "D")?.s).toBeDefined();
    expect(Number(at(2, "E")?.v)).toBeCloseTo(46082.604166666664, 9);
    expect(at(3, "D")).toMatchObject({ text: "1850-01-01" }); // before 1900-03-01: text
    expect(at(4, "E")?.text).toBe("1899-12-31T23:00:00.000Z");
    expect(at(2, "F")).toMatchObject({ t: "b", v: "1" });
    expect(at(3, "F")).toMatchObject({ t: "b", v: "0" });
    expect(at(4, "F")?.v ?? "").toBe(""); // a missing value is an empty cell
    const long = at(7, "G")!.text!;
    expect([...long].length).toBe(32767);
    expect(long.startsWith('<&"�')).toBe(true);
    const styles = parts.find((p) => p.name === "xl/styles.xml")?.data.toString("utf8") ?? "";
    // a format code may escape its literal characters ("yyyy\-mm\-dd"); 0.00 and 0.00% are the built-in formats 2 and 10
    const codes = [...styles.matchAll(/<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)].map((m) => [m[1], m[2]!.replace(/\\(.)/g, "$1")]);
    const xfs = [...(styles.match(/<cellXfs\b[\s\S]*?<\/cellXfs>/)?.[0] ?? "").matchAll(/<xf\b[^>]*numFmtId="(\d+)"/g)].map((m) => m[1]);
    const fmtOf = (cell: Cell | undefined) => {
      const id = xfs[Number(cell?.s ?? 0)];
      return id === "2" ? "0.00" : id === "10" ? "0.00%" : (codes.find((c) => c[0] === id)?.[1] ?? `builtin ${id}`);
    };
    expect(fmtOf(at(2, "D"))).toBe("yyyy-mm-dd");
    expect(fmtOf(at(2, "E"))).toBe("yyyy-mm-dd hh:mm:ss");
    expect(fmtOf(at(2, "C"))).toBe("0.00");
  });

  it("the About sheet: title, UTC time, filters, rows, Times are UTC., and nothing of the source", async () => {
    const r = await exp("table", "xlsx", { filters: [{ filterId: "plan", value: "Acme" }] });
    const parts = unzip(r.body);
    const sheets = parts.filter((p) => /^xl\/worksheets\/.+\.xml$/.test(p.name)).sort((a, b) => a.name.localeCompare(b.name));
    const about = cells(sheets[1]!.data.toString("utf8")).map((c) => c.text ?? c.v ?? "").join("\n");
    expect(about).toContain("Top accounts");
    expect(about).toContain("Times are UTC.");
    expect(about).toMatch(/Acme/);
    expect(about).toMatch(/\b1\b/);
    expect(about).toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(about).not.toContain("The result was cut");
    for (const w of ["CRM source name", "exp", "SELECT", "Admin", "static"]) expect(about, w).not.toContain(w);
  });

  it("an independent reader (python zipfile) finds no broken entry", async () => {
    if (!hasPython) return;
    const r = await exp("table", "xlsx");
    const p = spawnSync("python3", ["-I", "-c", "import sys,io,zipfile; z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())); bad=z.testzip(); print(bad); sys.exit(1 if bad else 0)"], { input: r.body });
    expect(p.status, p.stdout.toString()).toBe(0);
  });
});

describe("headers and the file name", () => {
  it("each title gives the spec's name in both forms, and nothing else is in the header", async () => {
    const titles = WIDGETS.filter((w) => w.id.startsWith("name"));
    for (const w of titles) {
      for (const f of ["csv", "xlsx"]) {
        const r = await exp(w.id, f);
        expect(r.status, w.id).toBe(200);
        const cd = String(r.headers["content-disposition"]);
        const e = expectedName((w.props as Any).title, w.id, f);
        expect(cd, `${w.id} ${JSON.stringify((w.props as Any).title)}`).toBe(`attachment; filename="${e.ascii}"; filename*=UTF-8''${e.star}`);
        expect(cd).not.toMatch(/[\r\n]/);
        expect(r.headers["x-evil"]).toBeUndefined();
      }
    }
  });

  it("the spec's examples", async () => {
    expect(String((await exp("name0", "xlsx")).headers["content-disposition"])).toBe(`attachment; filename="Revenue by month.xlsx"; filename*=UTF-8''Revenue%20by%20month.xlsx`);
    expect(String((await exp("name3", "csv")).headers["content-disposition"])).toContain('filename="_con.csv"');
    expect(String((await exp("name4", "csv")).headers["content-disposition"])).toContain('filename="name4.csv"');
    const cy = String((await exp("name2", "csv")).headers["content-disposition"]);
    expect(cy).toContain(`filename*=UTF-8''${encodeURIComponent("Продажі за місяць 📈.csv")}`);
    expect(cy).toContain('filename="_______ __ ______ _.csv"'); // one _ per code point, the emoji too
  });
});

describe("refusals before the query", () => {
  it("format, dashboard, widget, Filter and bad filters: the statuses, and no audit row", async () => {
    const before = (await exportsAudit()).length;
    for (const f of [null, "pdf", "CSV", ""]) {
      const r = await exp("table", f);
      expect(r.status, String(f)).toBe(400);
      expect(json(r).error).toBe("invalid_request");
      expect(json(r).issues?.map((i: Any) => i.path)).toContain("/format");
    }
    const nd = await exp("table", "csv", {}, { dash: "00000000-0000-4000-8000-000000000000" });
    expect([nd.status, json(nd).error]).toEqual([404, "dashboard_not_found"]);
    const nw = await exp("nope", "csv");
    expect([nw.status, json(nw).error]).toEqual([404, "widget_not_found"]);
    const fw = await exp("plan", "csv");
    expect([fw.status, json(fw).error]).toEqual([422, "not_exportable"]);
    const bf = await exp("table", "csv", { filters: [{ filterId: "table", value: "x" }] });
    expect(bf.status).toBe(400);
    const nj = await exp("table", "csv", undefined, { raw: "{not json" });
    expect(nj.status).toBe(400);
    for (const r of [nd, nw, fw, bf]) expect(r.headers["content-disposition"]).toBeUndefined();
    expect((await exportsAudit()).length).toBe(before);
  });

  it("the order: a Filter with a bad format is 400 (format before not_exportable); an unknown widget with a bad format is 404", async () => {
    expect((await exp("plan", "pdf")).status).toBe(400);
    expect((await exp("nope", "pdf")).status).toBe(404);
  });

  it("a filter that is not a Filter widget's id gets the run route's 400 (invalid_filters or invalid_request)", async () => {
    // assumed: the spec says both "invalid_request" and "the same 400 as the run", whose code is invalid_filters
    const bf = await exp("table", "csv", { filters: [{ filterId: "table", value: "x" }] });
    expect(["invalid_request", "invalid_filters"]).toContain(json(bf).error);
    const runBad = await run("table", { filters: [{ filterId: "table", value: "x" }] });
    expect(json(bf).error).toBe(runBad.body.error);
  });
});

describe("the audit and the log", () => {
  it("an ok entry with the counts text, the sql and params of the run, nothing of the data", async () => {
    const before = (await exportsAudit()).length;
    const start = svc().proc.stdout().length + svc().proc.stderr().length;
    await exp("table", "xlsx", { filters: [{ filterId: "plan", value: "CANARY-FILTER" }] });
    const r = await exp("name5", "csv");
    expect(r.status).toBe(200);
    const list = await exportsAudit();
    expect(list.length).toBe(before + 2);
    const e = list.find((x: Any) => x.text?.startsWith("Exported as csv"))!;
    expect(e).toMatchObject({ status: "ok", text: "Exported as csv: 3 rows, 1 columns" });
    expect(e.sql).toBeTruthy();
    // audit-log "An entry names its widget": a widget title may appear, only as widgetTitle; never a data cell
    const all = JSON.stringify(list.map((x: Any) => ({ ...x, widgetTitle: undefined })));
    for (const c of ["CANARY-ROW", "CANARY-TITLE"]) expect(all, c).not.toContain(c);
    for (const x of list) if ("widgetTitle" in x) expect(typeof x.widgetTitle).toBe("string");
    for (const x of list) expect(String(x.text), "text").not.toContain("CANARY-FILTER");
    const log = (svc().proc.stdout() + svc().proc.stderr()).slice(start);
    for (const c of ["CANARY-ROW", "CANARY-TITLE", "CANARY-FILTER", ".csv", ".xlsx"]) expect(log, c).not.toContain(c);
    const unknown = await svc().api("GET", "/api/v1/runs?kind=nope");
    expect(JSON.stringify(unknown.body)).toContain("Must be generate, edit, run, delete, chat, replace, export, alert, report, notify, job, access or settings.");
  });

  it("metrics count exports by kind and status", async () => {
    const ok0 = await metric("paneloom_runs_total", { kind: "export", status: "ok" });
    await exp("cut", "csv");
    expect(await metric("paneloom_runs_total", { kind: "export", status: "ok" })).toBe(ok0 + 1);
    const text = await (await fetch(`http://127.0.0.1:${mport}/metrics`)).text();
    expect(text).not.toContain("Top accounts");
    expect(text).not.toMatch(/format="/);
  });

  it("a hidden column: 422 query_rejected with no file, an export row rejected", async () => {
    const cur = (await svc().api("GET", "/api/v1/settings")).body;
    expect((await svc().api("PUT", "/api/v1/settings", { includeSamples: cur.includeSamples ?? false, redactColumns: ["note"] })).status).toBe(200);
    try {
      for (const f of ["csv", "xlsx"]) {
        const r = await exp("table", f);
        expect(r.status, f).toBe(422);
        expect(json(r)).toMatchObject({ error: "query_rejected", message: "The query was rejected (column_hidden)." });
        expect(r.headers["content-disposition"]).toBeUndefined();
      }
      const list = await exportsAudit();
      expect(list.filter((x: Any) => x.status === "rejected").length).toBeGreaterThanOrEqual(2);
    } finally {
      await svc().api("PUT", "/api/v1/settings", { includeSamples: cur.includeSamples ?? false, redactColumns: [] });
    }
  });
});

describe("limits, slots, budget, timeout, cost guard and truncation", () => {
  it("truncation: the headers, the -truncated name, the About line and the audit text", async () => {
    await setup({ QUERY_MAX_ROWS: "2" });
    const r = await exp("cut", "csv");
    expect(r.headers["x-paneloom-truncated"]).toBe("true");
    expect(r.headers["x-paneloom-rows"]).toBe("2");
    expect(String(r.headers["content-disposition"])).toContain('filename="Cut table-truncated.csv"');
    expect(parseCsv(r.body.subarray(3).toString("utf8"))).toHaveLength(3);
    const x = await exp("cut", "xlsx");
    const sheets = unzip(x.body).filter((p) => /^xl\/worksheets\/.+\.xml$/.test(p.name)).sort((a, b) => a.name.localeCompare(b.name));
    expect(cells(sheets[1]!.data.toString("utf8")).map((c) => c.text ?? "").join("\n")).toContain("The result was cut at 2 rows.");
    const list = await exportsAudit();
    expect(list.map((e: Any) => e.text)).toContain("Exported as csv: 2 rows, 3 columns, cut at the row limit");
  });

  it("RATE_LIMIT_EXPORT: the third in a minute is 429 before the body; reads go on; counted; 0 is off", async () => {
    await setup({ RATE_LIMIT_EXPORT: "2" });
    expect((await exp("cut", "csv")).status).toBe(200);
    expect((await exp("cut", "csv")).status).toBe(200);
    const third = await exp("cut", "csv", undefined, { raw: "{not json" });
    expect(third.status).toBe(429);
    expect(json(third)).toEqual({ error: "rate_limited" });
    expect(Number(third.headers["retry-after"])).toBeGreaterThanOrEqual(1);
    expect((await svc().api("GET", "/api/v1/dashboards")).status).toBe(200);
    expect((await run("cut")).status).toBe(200);
    expect(await metric("paneloom_rate_limited_total", { limit: "export" })).toBe(1);
    await setup({ RATE_LIMIT_EXPORT: "0" });
    for (let i = 0; i < 35; i++) expect((await exp("name0", "csv")).status, String(i)).toBe(200);
  });

  it("the window is per actor", async () => {
    await setup({ RATE_LIMIT_EXPORT: "1", AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,admin=platform" });
    const a = issuer.token({ sub: "va", groups: ["eng"] });
    const b = issuer.token({ sub: "vb", groups: ["eng"] });
    expect((await exp("cut", "csv", {}, { token: a })).status).toBe(200);
    expect((await exp("cut", "csv", {}, { token: a })).status).toBe(429);
    expect((await exp("cut", "csv", {}, { token: b })).status).toBe(200);
  });

  it("roles: a viewer exports both formats; no credential is 401; no role is 403 no_access", async () => {
    await setup({ AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform" });
    for (const g of ["eng", "analytics", "platform"]) {
      const t = issuer.token({ sub: `u-${g}`, groups: [g] });
      for (const f of ["csv", "xlsx"]) expect((await exp("cut", f, {}, { token: t })).status, `${g} ${f}`).toBe(200);
    }
    expect((await exp("cut", "csv", {}, { token: null })).status).toBe(401);
    const none = await exp("cut", "csv", {}, { token: issuer.token({ sub: "nobody", groups: ["other"] }) });
    expect([none.status, json(none).error]).toEqual([403, "no_access"]);
  });

  it("the budget is shared with runs: a run then an export is 429 budget_exceeded and a rejected export row", async () => {
    await setup({ SOURCE_QUERY_BUDGET: "1" });
    expect((await run("cut")).status).toBe(200);
    const r = await exp("cut", "csv");
    expect(r.status).toBe(429);
    expect(json(r).error).toBe("budget_exceeded");
    expect((await exportsAudit()).map((e: Any) => e.status)).toContain("rejected");
  });

  it("the slots are shared with runs: an export while the actor's run is in flight is 429 with retry-after 1, and no audit row", async () => {
    await setup({ RUN_CONCURRENCY_ACTOR: "1" });
    const slow = run("slow");
    await new Promise((r) => setTimeout(r, 500));
    const r = await exp("cut", "csv");
    expect(r.status).toBe(429);
    expect(json(r)).toEqual({ error: "rate_limited" });
    expect(r.headers["retry-after"]).toBe("1");
    expect((await slow).status).toBe(200);
    expect(await exportsAudit()).toHaveLength(0);
    expect((await exp("cut", "csv")).status).toBe(200);
  }, 60_000);

  it("the client leaves: the query is cancelled and the slot comes back", async () => {
    await setup({ RUN_CONCURRENCY_ACTOR: "1" });
    await new Promise<void>((resolve) => {
      const req = http.request({ host: "127.0.0.1", port: svc().port, method: "POST", path: `/api/v1/dashboards/${dashId}/widgets/slow/export?format=csv`, headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" } });
      req.on("error", () => resolve());
      req.end("{}");
      setTimeout(() => {
        req.destroy();
        resolve();
      }, 700);
    });
    // the slow view sleeps 6 s; the slot must come back well before that
    const t0 = Date.now();
    let ok = 0;
    while (Date.now() - t0 < 4000) {
      ok = (await exp("cut", "csv")).status;
      if (ok === 200) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    expect(ok).toBe(200);
    expect(Date.now() - t0).toBeLessThan(4000);
  }, 60_000);

  it("a timeout is 504 query_timeout with no partial file", async () => {
    await setup({ QUERY_TIMEOUT: "1" });
    const r = await exp("slow", "csv");
    expect(r.status).toBe(504);
    expect(json(r).error).toBe("query_timeout");
    expect(r.headers["content-disposition"]).toBeUndefined();
    expect((await exportsAudit()).map((e: Any) => e.status)).toContain("timeout");
  }, 60_000);

  it("the cost guard applies: 422 query_too_expensive, no file, an export row", async () => {
    await setup({ QUERY_MAX_COST: "1" });
    const r = await exp("big", "xlsx");
    expect(r.status).toBe(422);
    expect(json(r)).toMatchObject({ error: "query_too_expensive", reason: "cost", limit: 1 });
    expect(r.headers["content-disposition"]).toBeUndefined();
    const list = await exportsAudit();
    expect(list.length).toBe(1);
    expect(list[0].status).toBe("refused"); // as a refused run is (query-cost-guard, audit-log)
  });

  it("10 000 rows of 8 columns in both formats are complete, and the event loop stays free", async () => {
    await setup({});
    for (const f of ["csv", "xlsx"]) {
      let worst = 0;
      let stop = false;
      const poll = (async () => {
        while (!stop) {
          const t0 = Date.now();
          await fetch(`http://127.0.0.1:${svc().port}/livez`);
          worst = Math.max(worst, Date.now() - t0);
          await new Promise((r) => setTimeout(r, 10));
        }
      })();
      const r = await exp("big", f);
      stop = true;
      await poll;
      expect(r.status, f).toBe(200);
      expect(r.headers["x-paneloom-rows"], f).toBe("10000");
      if (f === "csv") expect(parseCsv(r.body.subarray(3).toString("utf8"))).toHaveLength(10001);
      else {
        const sheet = unzip(r.body).filter((p) => /^xl\/worksheets\/.+\.xml$/.test(p.name)).sort((a, b) => a.name.localeCompare(b.name))[0]!;
        expect((sheet.data.toString("utf8").match(/<row\b/g) ?? []).length).toBe(10001);
      }
      expect(worst, `${f}: the longest /livez wait`).toBeLessThan(250);
    }
  }, 120_000);

  it("RATE_LIMIT_EXPORT=-1 and abc are configuration errors naming it", async () => {
    for (const v of ["-1", "abc", "100001"]) {
      const p = spawnCli(["serve"], { DATABASE_URL, PORT: String(await freePort()), AUTH_TOKEN: TOKEN, SECRET_KEY: KEY, RATE_LIMIT_EXPORT: v });
      const timer = setTimeout(() => p.child.kill("SIGKILL"), 15_000);
      const code = await p.exit;
      clearTimeout(timer);
      expect(code, v).toBe(1);
      expect(p.stderr(), v).toContain("RATE_LIMIT_EXPORT");
    }
  });
});
