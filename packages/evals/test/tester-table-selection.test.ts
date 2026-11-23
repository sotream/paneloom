// Black-box tests for the eval-harness requirements of table-selection (tiers, generated seeds, the 13 cases, checks, report fields).
// From the specs and the committed case/scripted files only. Assumptions:
//  - @paneloom/evals exports tierOf, evalCases, runEvals, scriptedProviderForCase, toMarkdown, runCli, evaluateCheck, schemaForCase, seedSchemas
//  - an EvalOutcome carries the model result's `selection` key
//  - schemaForCase(case) returns a SchemaInput-like value that buildPrompt accepts
//  - a report case holds `selection`, summary holds `byTier`, as the spec names them
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildPrompt } from "@paneloom/model";
import { evalCases, evaluateCheck, runCli, runEvals, schemaForCase, scriptedProviderForCase, seedSchemas, tierOf, toMarkdown, type EvalOutcome } from "../src/index.js";
import { EXAMPLE_DASHBOARD } from "./helpers.js";

const here = (rel: string) => fileURLToPath(new URL(`../${rel}`, import.meta.url));
const readB = (rel: string) => readFileSync(here(rel));
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const MAIN = JSON.parse(readFileSync(here("test/tester-main-hashes.json"), "utf8")) as { scripted: Record<string, string>; seeds: Record<string, string>; cases: Record<string, string> };
const NEW = [
  "erp-open-work-orders", "erp-spend-by-supplier-country", "erp-stock-by-warehouse", "erp-chat-add-work-orders", "erp-unanswerable-satisfaction", "erp-fallback-filter",
  "ent-web-orders-per-month", "ent-shipments-by-carrier", "ent-overtime-by-department", "ent-chat-add-tickets-by-priority", "ent-view-account-revenue", "ent-unanswerable-carbon", "ent-fallback-timeout",
];
/** prompt-rules-mixed-value-and-entities changes this case file (options_among cpu|memory|disk), and adds two simple-tier cases: its new hash. */
// chat-answers-a-question: its not_uses_column on the missing "region" carries "absent": true (real-schema-adventureworks, the schema-name guard)
const CHANGED_CASES: Record<string, string> = { "infra-average-value-per-host": "24cb6d4ebc64eea63a089f3284e3268d1111feeedd46c8b70ee517cb05aaf727", "chat-answers-a-question": "6308cd21982ea48623c115ece6939f14787a010e79723e25080a98b78f3fae1d" };
const dsOf = (id: string) => (id.startsWith("erp-") ? "erp" : "enterprise");
const checksOf = (id: string) => (evalCases.find((c) => c.id === id)!.checks as { type: string; [k: string]: unknown }[]);
const NAMES = ["work_orders", "wh_shipments", "wh_carriers", "web_orders", "hr_employee_snapshot", "rpt_account_revenue", "sup_tickets", "crm_accounts", "purchase_orders", "ar_invoices", "no_such_table"];
type Rep = Awaited<ReturnType<typeof runEvals>> & { summary: { byTier: Record<string, Record<string, number>> }; cases: (Record<string, unknown> & { id: string; selection?: Record<string, unknown> })[] };
const scriptedRun = (cases = evalCases) => runEvals({ cases, provider: scriptedProviderForCase }) as unknown as Promise<Rep>;

describe("tiers", () => {
  it("tierOf", () => {
    for (const d of ["crm", "infra", "helpdesk", "shop"]) expect(tierOf(d as never)).toBe("simple");
    expect(tierOf("erp" as never)).toBe("medium");
    expect(tierOf("enterprise" as never)).toBe("heavy");
  });
  it("the set grows by exactly the thirteen cases and keeps the 89", () => {
    expect(evalCases).toHaveLength(118); // 102, chat-join-add-by-market (eval-and-parse-fixes), two of prompt-rules-mixed-value-and-entities, one of filter-rule-and-case-fixes, 12 of real-schema-adventureworks
    const ids = new Set(evalCases.map((c) => c.id));
    for (const id of NEW) { expect(ids.has(id), id).toBe(true); expect(evalCases.find((c) => c.id === id)!.dataset).toBe(dsOf(id)); }
    expect(evalCases.filter((c) => c.dataset === "erp")).toHaveLength(6);
    expect(evalCases.filter((c) => c.dataset === "enterprise")).toHaveLength(7);
  });
  it("the 89 existing cases, scripted files and older seeds are byte for byte unchanged (hashes recorded from main)", () => {
    expect(Object.keys(MAIN.scripted)).toHaveLength(89);
    for (const [id, h] of Object.entries(MAIN.scripted)) expect(sha(readB(`scripted/${id}.json`)), `scripted/${id}`).toBe(h);
    for (const [id, h] of Object.entries(MAIN.cases)) expect(sha(readB(`cases/${id}.json`)), `cases/${id}`).toBe(CHANGED_CASES[id] ?? h);
    for (const [s, h] of Object.entries(MAIN.seeds)) expect(sha(readB(`seeds/${s}.sql`)), `seeds/${s}.sql`).toBe(h);
  });
  it("the new cases have scripted files whose first response is the selection answer or its stand-in", () => {
    for (const id of NEW) {
      const f = JSON.parse(readB(`scripted/${id}.json`).toString()) as { responses: unknown[] };
      expect(f.responses.length, id).toBeGreaterThanOrEqual(1);
      const first = f.responses[0];
      if (id === "ent-fallback-timeout") { expect(first).toEqual({ selectionTimeout: true }); continue; }
      const v = typeof first === "string" ? (JSON.parse(first) as Record<string, unknown>) : (first as Record<string, unknown>);
      expect("tables" in v || "clarification" in v, id).toBe(true);
    }
    expect(JSON.parse(JSON.parse(readB("scripted/erp-fallback-filter.json").toString()).responses[0])).toEqual({ tables: ["no_such_table"] });
  });
  it("the key checks of the cases", () => {
    // a check inside an any_of alternative counts too (eval-and-parse-fixes accepts the curated view path)
    const flat = (cs: { type: string; [k: string]: unknown }[]): { type: string; [k: string]: unknown }[] => cs.flatMap((c) => (c.type === "any_of" ? [c, ...flat((c["of"] as (typeof cs)[]).flat())] : [c]));
    const has = (id: string, type: string, pick?: (c: Record<string, unknown>) => boolean) => flat(checksOf(id)).some((c) => c.type === type && (!pick || pick(c)));
    expect(has("erp-open-work-orders", "selection_includes", (c) => (c["tables"] as string[]).includes("work_orders"))).toBe(true);
    expect(has("erp-open-work-orders", "result_scalar")).toBe(true);
    for (const id of ["erp-spend-by-supplier-country", "erp-stock-by-warehouse", "ent-web-orders-per-month", "ent-shipments-by-carrier", "ent-overtime-by-department", "ent-view-account-revenue"]) expect(has(id, "result_values"), id).toBe(true);
    for (const id of ["erp-fallback-filter", "ent-fallback-timeout"]) expect(has(id, "selection_via", (c) => c["equals"] === "filter" || (c["equals"] as string[]).includes("filter")), id).toBe(true);
    expect(has("erp-chat-add-work-orders", "selection_includes", (c) => ["ar_invoices", "work_orders"].every((t) => (c["tables"] as string[]).includes(t)))).toBe(true);
    expect(has("ent-chat-add-tickets-by-priority", "selection_includes", (c) => ["crm_accounts", "sup_tickets"].every((t) => (c["tables"] as string[]).includes(t)))).toBe(true);
    expect(has("ent-chat-add-tickets-by-priority", "added_groups_by")).toBe(true);
    expect(has("ent-view-account-revenue", "uses_table", (c) => c["table"] === "rpt_account_revenue")).toBe(true);
    expect(has("ent-view-account-revenue", "selection_includes", (c) => (c["tables"] as string[]).includes("rpt_account_revenue"))).toBe(true);
    for (const id of ["erp-unanswerable-satisfaction", "ent-unanswerable-carbon"]) expect(has(id, "status_in"), id).toBe(true);
    expect(has("erp-chat-add-work-orders", "chat_outcome")).toBe(true);
  });
  it("an unknown dataset is invalid_case as before", async () => {
    const c = { ...evalCases[0]!, dataset: "warehouse" } as never;
    await expect(runEvals({ cases: [c], provider: scriptedProviderForCase })).rejects.toMatchObject({ code: "invalid_case" });
  });
});

describe("checks", () => {
  const out = (selection?: unknown): EvalOutcome => ({ status: "ok", dashboard: EXAMPLE_DASHBOARD, widgets: [], ...(selection ? { selection } : {}) }) as never;
  const run = async (check: Record<string, unknown>, o: EvalOutcome) => (await evaluateCheck(check as never, o, {})).status;
  const sel = { via: "filter", tables: ["wh_shipments", "wh_carriers"], total: 200 };
  it("selection_includes and selection_via", async () => {
    expect(await run({ type: "selection_includes", tables: ["wh_carriers"] }, out(sel))).toBe("passed");
    expect(await run({ type: "selection_includes", tables: ["wh_carriers", "wh_shipments"] }, out(sel))).toBe("passed");
    expect(await run({ type: "selection_includes", tables: ["wh_carriers", "orders"] }, out(sel))).toBe("failed");
    expect(await run({ type: "selection_via", equals: "model" }, out(sel))).toBe("failed");
    expect(await run({ type: "selection_via", equals: "filter" }, out(sel))).toBe("passed");
    expect(await run({ type: "selection_via", equals: ["model", "filter"] }, out(sel))).toBe("passed");
  });
  it("a result without selection fails both", async () => {
    expect(await run({ type: "selection_includes", tables: ["a"] }, out())).toBe("failed");
    expect(await run({ type: "selection_via", equals: "model" }, out())).toBe("failed");
    expect(await run({ type: "selection_via", equals: ["model", "filter", "order"] }, out())).toBe("failed");
  });
});

describe("the offline run", () => {
  it("simple tier: nothing selects, no selection key, no select@2", async () => {
    const r = await scriptedRun(evalCases.filter((c) => tierOf(c.dataset) === "simple"));
    expect(r.summary).toMatchObject({ total: 93, passed: 93 }); // the 89, chat-join-add-by-market, the two of prompt-rules-mixed-value-and-entities and hd-filter-by-ticket-number
    for (const c of r.cases) expect(c, c.id).not.toHaveProperty("selection");
    expect(r.promptVersions).not.toContain("select@2");
    expect(r.summary.byTier).toMatchObject({ simple: { total: 93, passed: 93 }, medium: { total: 0, passed: 0 }, heavy: { total: 0, passed: 0 } });
  });
  it("all 118 cases pass; the new ones selected; the fallback ones used the filter; fast", async () => {
    const t0 = Date.now();
    const r = await scriptedRun();
    expect(Date.now() - t0).toBeLessThan(25_000); // the timeout case does not wait 30 s
    expect(r.summary).toMatchObject({ total: 118, passed: 118, failed: 0, errored: 0 });
    expect(r.summary.byTier).toMatchObject({ simple: { total: 93, passed: 93 }, medium: { total: 6, passed: 6 }, heavy: { total: 7, passed: 7 }, real: { total: 12, passed: 12 } });
    expect(r.promptVersions).toContain("select@2");
    for (const c of r.cases) {
      if (NEW.includes(c.id) || c.id.startsWith("aw-")) expect(c.selection, c.id).toBeDefined();
      else expect(c, c.id).not.toHaveProperty("selection");
    }
    for (const id of ["erp-fallback-filter", "ent-fallback-timeout"]) {
      const s = r.cases.find((c) => c.id === id)!.selection as { runs: number; via: Record<string, number> };
      expect(s.via["filter"]).toBe(s.runs);
    }
  });
  it("the enterprise tier alone", async () => {
    const r = await scriptedRun(evalCases.filter((c) => c.dataset === "enterprise"));
    expect(r.summary.byTier).toMatchObject({ simple: { total: 0, passed: 0 }, medium: { total: 0, passed: 0 }, heavy: { total: 7, passed: 7 } });
  });
  it("report fields, sizes within the local context, determinism, markdown, no names", async () => {
    const a = await scriptedRun();
    const b = await scriptedRun();
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(a)).not.toContain("medianSelectionMs");
    for (const id of NEW) {
      const s = a.cases.find((c) => c.id === id)!.selection as Record<string, unknown> & { via: Record<string, number> };
      expect(Object.keys(s.via).sort()).toEqual(["clarification", "filter", "model", "order"]);
      expect(typeof s["runs"]).toBe("number");
      expect(s["catalogTokensEst"]).toBe(Math.ceil((s["catalogChars"] as number) / 3));
      expect(s["catalogChars"] as number).toBeGreaterThan(0);
      expect(s["step2Chars"] as number).toBeGreaterThanOrEqual(0); // 0 when the selection ended the call
      expect(s["selectionTokens"]).toBeDefined();
      expect(Object.values(s.via).reduce((x, y) => x + y, 0)).toBe(s["runs"]);
    }
    for (const tier of ["medium", "heavy"]) {
      const t = a.summary.byTier[tier]!;
      expect(t["maxCatalogTokensEst"]! + 256, tier).toBeLessThanOrEqual(8192);
      expect(t["maxCatalogChars"]).toBeGreaterThan(0);
      expect(t["maxCatalogTokensEst"]).toBe(Math.ceil(t["maxCatalogChars"]! / 3));
    }
    const md = toMarkdown(a as never);
    expect(md).toMatch(/Tier medium: 6\/6, catalog up to \d+ chars \(~\d+ tokens of 8192, the smallest local context the selection prompt must fit\)/);
    expect(md).toMatch(/Tier heavy: 7\/7, catalog up to \d+ chars \(~\d+ tokens of 8192, the smallest local context the selection prompt must fit\)/);
    expect(md).toMatch(/Tier simple: 93\/93/);
    for (const n of NAMES) { expect(JSON.stringify(a), n).not.toContain(n); expect(md, n).not.toContain(n); }
  });
  it("selection tokens are in the case's tokens", async () => {
    const r = (await runEvals({
      cases: evalCases.filter((c) => c.id === "ent-shipments-by-carrier"),
      provider: (c) => { const p = scriptedProviderForCase(c); return { ...p, chat: async (q, o) => ({ ...(await p.chat(q, o)), usage: { inputTokens: 100, outputTokens: 10 } }) }; },
    })) as unknown as Rep;
    const c = r.cases[0]! as unknown as { tokens: { input: number; output: number }; selection: { selectionTokens: number } };
    expect(c.tokens).toEqual({ input: 200, output: 20 });
    expect(c.selection.selectionTokens).toBe(110); // "input and output summed over the runs"
  });
  it("the CLI takes --dataset (repeatable) and --case together", async () => {
    const run = async (args: string[]) => { const dir = mkdtempSync(join(tmpdir(), "pa-ts-")); const code = await runCli(["run", "--out", dir, ...args], {}, { out: () => undefined, err: () => undefined }); return { code, report: JSON.parse(readFileSync(join(dir, "report.json"), "utf8")) as Rep }; };
    const a = await run(["--dataset", "enterprise"]);
    expect(a.code).toBe(0);
    expect(a.report.summary.byTier).toMatchObject({ heavy: { total: 7, passed: 7 }, simple: { total: 0 }, medium: { total: 0 } });
    const b = await run(["--dataset", "erp", "--dataset", "enterprise"]);
    expect(b.report.summary.total).toBe(13);
    const c = await run(["--dataset", "erp", "--case", "crm-total-leads"]);
    expect(c.report.summary.total).toBe(7);
  });
});

describe("generated seeds", () => {
  const schema = (d: "erp" | "enterprise") => seedSchemas[d] as unknown as { tables: { name: string; kind?: string; columns: { name: string }[] }[]; relations?: { name: string; from: string; to: string }[] };
  const idx = (d: "erp" | "enterprise", name: string) => schema(d).tables.findIndex((t) => t.name === name);
  it("erp: 45 tables of 10 to 20 columns, targets after position 30, distractors, first ten", () => {
    const s = schema("erp");
    expect(s.tables).toHaveLength(45);
    for (const t of s.tables) { expect(t.columns.length, t.name).toBeGreaterThanOrEqual(10); expect(t.columns.length, t.name).toBeLessThanOrEqual(20); }
    for (const n of ["purchase_orders", "purchase_order_lines", "suppliers", "stock_levels", "warehouses", "work_orders"]) expect(idx("erp", n), n).toBeGreaterThanOrEqual(30);
    for (const n of ["order_templates", "orders_archive", "purchase_order_drafts", "work_order_templates"]) expect(idx("erp", n), n).toBeGreaterThanOrEqual(0);
    for (const n of ["ar_invoices", "customers"]) { expect(idx("erp", n), n).toBeGreaterThanOrEqual(0); expect(idx("erp", n), n).toBeLessThan(10); }
    expect(s.relations!.length).toBeGreaterThan(0);
    for (const r of s.relations!) expect(r.name.length).toBeGreaterThan(0);
  });
  it("enterprise: 200 tables, 12 wide, 6 views, targets after 150, orders distractors", () => {
    const s = schema("enterprise");
    const tables = s.tables.filter((t) => (t.kind ?? "table") === "table");
    const views = s.tables.filter((t) => t.kind === "view");
    expect(tables).toHaveLength(200);
    expect(views.map((v) => v.name).sort()).toEqual(["rpt_account_revenue", "rpt_employee_headcount", "rpt_orders_legacy", "rpt_shipment_carrier", "rpt_ticket_priority", "rpt_web_order_summary"]);
    expect(tables.filter((t) => t.columns.length >= 80 && t.columns.length <= 160)).toHaveLength(12);
    const snap = tables.find((t) => t.name === "hr_employee_snapshot")!;
    expect(snap.columns).toHaveLength(150);
    expect([109, 110]).toContain(snap.columns.findIndex((c) => c.name === "overtime_hours"));
    for (const n of ["orders", "orders_archive", "orders_staging", "sales_orders", "web_orders"]) expect(idx("enterprise", n), n).toBeGreaterThanOrEqual(0);
    for (const n of ["web_orders", "wh_shipments", "wh_carriers", "sup_tickets"]) expect(idx("enterprise", n), n).toBeGreaterThanOrEqual(150);
    expect(idx("enterprise", "crm_accounts")).toBeLessThan(40);
    const prefixes = ["crm_", "fin_", "hr_", "mkt_", "ops_", "prj_", "sup_", "web_", "wh_", "zz_legacy_"];
    for (const p of prefixes) expect(tables.some((t) => t.name.startsWith(p)), p).toBe(true);
    const viewNames = new Set(views.map((v) => v.name));
    for (const r of s.relations ?? []) { expect(viewNames.has(r.from)).toBe(false); expect(viewNames.has(r.to)).toBe(false); }
    expect(s.tables.find((t) => t.name === "rpt_account_revenue")!.columns.map((c) => c.name)).toEqual(["account_id", "segment", "revenue"]);
  });
  it("neither seed fits the prompt budget", () => {
    for (const c of evalCases.filter((x) => x.dataset === "erp" || x.dataset === "enterprise")) {
      const schema = schemaForCase(c as never);
      const b = buildPrompt({ kind: "generate", request: "Show something", schema, source: c.dataset } as never);
      expect(b.stats.tablesOmitted, c.id).toBeGreaterThan(0);
    }
  });
  it("the committed SQL equals what gen:seeds writes, twice (deterministic)", () => {
    const files = ["seeds/erp.sql", "seeds/enterprise.sql"];
    for (const f of files) expect(existsSync(here(f)), f).toBe(true);
    const before = files.map((f) => readB(f));
    const gen = () => spawnSync("pnpm", ["run", "gen:seeds"], { cwd: here("."), encoding: "utf8", timeout: 120_000 });
    const r1 = gen();
    expect(r1.status, r1.stderr).toBe(0);
    const mid = files.map((f) => readB(f));
    const r2 = gen();
    expect(r2.status, r2.stderr).toBe(0);
    const after = files.map((f) => readB(f));
    files.forEach((_f, i) => { expect(mid[i]!.equals(before[i]!), files[i]).toBe(true); expect(after[i]!.equals(mid[i]!), files[i]).toBe(true); });
    expect(before[1]!.toString().toLowerCase()).toContain("create view");
  });
});
