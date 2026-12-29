import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createScriptedProvider } from "@paneloom/model";
import * as evals from "../src/index.js";
import { compareReports, evalCases, runCli, runEvals, schemaForCase, type EvalReport } from "../src/index.js";

/*
 * Black-box tests of schema-quality-signals eval-harness "Static data checks of the seeds", from the spec only. No database here:
 * "Static equals introspection" needs the seeds loaded and lives with the integration suites (seeds.integration.test.ts is the implementer's);
 * the report field is read from the run; the prompt ids (generate@9 / generate@6) are asserted in the model package tests, the run does not expose them on success. `seedSignals` is read by name from the package index.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const seedSignals = (evals as Any).seedSignals as Record<string, { rows: Record<string, number>; columns: Record<string, Any> }>;
const byId = (id: string) => evalCases.find((c) => c.id === id)!;
const FIELDS = ["unique", "duplicates", "hasNegative", "hasZero"];
const tmp = () => mkdtempSync(join(tmpdir(), "pa-eval-sqs-"));

describe("seedSignals", () => {
  it("has the nine seeds (billing since keep-money-and-mixed-bases), each with rows and columns", () => {
    expect(Object.keys(seedSignals).sort()).toEqual(["adventureworks", "billing", "crm", "enterprise", "erp", "helpdesk", "infra", "saas-daily", "shop"]);
    for (const d of Object.values(seedSignals)) {
      expect(Object.keys(d).sort()).toEqual(["columns", "rows"]);
      for (const n of Object.values(d.rows)) expect(Number.isInteger(n) && n >= 0 && n <= 100000).toBe(true);
      for (const c of Object.values(d.columns)) {
        expect(Object.keys(c).every((k) => FIELDS.includes(k))).toBe(true);
        for (const k of ["unique", "hasNegative", "hasZero"]) if (k in c) expect(c[k]).toBe(true);
        if ("duplicates" in c) expect(Number.isInteger(c.duplicates) && c.duplicates >= 1).toBe(true);
        expect("unique" in c && "duplicates" in c).toBe(false);
      }
    }
  });
  it("helpdesk, as the spec gives it", () => {
    expect(seedSignals["helpdesk"]!.rows).toEqual({ tickets: 400 });
    expect(seedSignals["helpdesk"]!.columns).toMatchObject({ id: { unique: true }, ticket_no: { duplicates: 20 }, resolution_minutes: { hasNegative: true } });
    expect(seedSignals["helpdesk"]!.columns["resolution_minutes"]).not.toHaveProperty("hasZero");
  });
  it("shop columns are keyed table.column; the others by column name", () => {
    for (const k of Object.keys(seedSignals["shop"]!.columns)) expect(k).toMatch(/^[a-z_]+\.[a-z_]+$/);
    for (const d of ["crm", "infra", "helpdesk"]) for (const k of Object.keys(seedSignals[d]!.columns)) expect(k).not.toContain(".");
  });
});

describe("schemaForCase", () => {
  it("adds them to the schema of every case, and not with qualitySignals false", () => {
    for (const c of evalCases) {
      const on = schemaForCase(c) as Any;
      const off = schemaForCase(c, { qualitySignals: false } as Any) as Any;
      expect(on.tables.some((t: Any) => "rows" in t), c.id).toBe(true);
      for (const t of off.tables) {
        expect("rows" in t, c.id).toBe(false);
        for (const col of t.columns) for (const f of [...FIELDS, "rowsMore"]) expect(f in col, `${c.id}.${col.name}.${f}`).toBe(false);
      }
    }
  });
  it("the helpdesk case carries the pinned values", () => {
    const t = (schemaForCase(byId("hd-ticket-count")) as Any).tables[0];
    expect(t.rows).toBe(400);
    expect("rowsMore" in t).toBe(false);
    const col = (n: string) => t.columns.find((c: Any) => c.name === n);
    expect(col("id").unique).toBe(true);
    expect(col("ticket_no").duplicates).toBe(20);
    expect(col("resolution_minutes").hasNegative).toBe(true);
  });
});

describe("the two helpdesk cases", () => {
  const checks = (id: string) => byId(id).checks as Any[];
  it("hd-ticket-count gains assumptions_include", () => {
    expect(checks("hd-ticket-count")).toContainEqual({ type: "assumptions_include", pattern: "once|repeat|duplicate|distinct|one ticket" });
  });
  it("hd-avg-resolution-time gains assumptions_include and accepts gte 0", () => {
    expect(checks("hd-avg-resolution-time")).toContainEqual({ type: "assumptions_include", pattern: "negative|below 0|less than 0" });
    const f = checks("hd-avg-resolution-time").find((c) => c.type === "filter_on_any")!;
    expect(f.field).toBe("resolution_minutes");
    expect(f.anyOf).toContainEqual({ op: "gte", value: 0 });
    expect(f.anyOf).toContainEqual({ op: "gt", value: 0 });
    expect(checks("hd-avg-resolution-time").find((c) => c.type === "result_scalar")).toMatchObject({ value: 525.772853 });
  });
});

describe("runs", () => {
  it("the offline run passes every case, the two helpdesk cases included, and the report says qualitySignals true", async () => {
    const dir = tmp();
    let out = "";
    const code = await runCli(["run", "--provider", "scripted", "--out", dir], {}, { out: (t) => (out += t), err: () => undefined });
    expect([code, out]).toEqual([0, `Pass rate: 100.0% (${evalCases.length}/${evalCases.length})\n`]);
    expect((JSON.parse(readFileSync(join(dir, "report.json"), "utf8")) as Any).qualitySignals).toBe(true);
  });
  it("--no-quality-signals: the report says false, the run succeeds", async () => {
    const dir = tmp();
    let err = "";
    const code = await runCli(["run", "--provider", "scripted", "--no-quality-signals", "--case", "hd-ticket-count", "--out", dir], {}, { out: () => undefined, err: (t) => (err += t) });
    expect([code, err]).toEqual([0, ""]);
    expect((JSON.parse(readFileSync(join(dir, "report.json"), "utf8")) as Any).qualitySignals).toBe(false);
  });
  it("a case sends them: the request has rows 400 and duplicates 20", async () => {
    const answer = JSON.parse(readFileSync(new URL("../scripted/hd-ticket-count.json", import.meta.url), "utf8")).responses[0] as string;
    const provider = createScriptedProvider({ responses: [answer] }) as Any;
    const rpt = await runEvals({ cases: [byId("hd-ticket-count")], provider: () => provider } as Any);
    expect((rpt as Any).qualitySignals).toBe(true);
    const text = JSON.stringify(provider.calls[0].messages);
    expect(text).toContain('\\"rows\\":400');
    expect(text).toContain('\\"duplicates\\":20');
    expect(rpt.summary.passed).toBe(1);
  });
  it("without them: none of the fields", async () => {
    const answer = JSON.parse(readFileSync(new URL("../scripted/hd-ticket-count.json", import.meta.url), "utf8")).responses[0] as string;
    const provider = createScriptedProvider({ responses: [answer] }) as Any;
    const rpt = await runEvals({ cases: [byId("hd-ticket-count")], provider: () => provider, qualitySignals: false } as Any);
    expect((rpt as Any).qualitySignals).toBe(false);
    const text = JSON.stringify(provider.calls[0].messages);
    for (const f of ["rows", "duplicates", "unique", "hasNegative", "hasZero"]) expect(text, f).not.toContain(`\\"${f}\\"`);
  });
});

describe("compare", () => {
  const rep = (extra: object): EvalReport =>
    ({ reportVersion: 1, provider: "p", model: "m", mode: "static", deterministic: false, summary: { total: 0, passed: 0, failed: 0, errored: 0, skippedChecks: 0, passRate: 0, runs: 0, passedRuns: 0, byDataset: {} }, cases: [], ...extra }) as Any;
  it("a report without the field is read as qualitySignals false", () => {
    const same = JSON.stringify(compareReports(rep({}), rep({})));
    expect(JSON.stringify(compareReports(rep({}), rep({ qualitySignals: false })))).toBe(same);
    expect(JSON.stringify(compareReports(rep({ qualitySignals: false }), rep({})))).toBe(same);
    expect(() => compareReports(rep({}), rep({ qualitySignals: true }))).not.toThrow();
  });
  it("two reports without the field compare as before", () => {
    expect(() => compareReports(rep({}), rep({}))).not.toThrow();
  });
});
