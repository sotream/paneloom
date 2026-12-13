// Black-box tests for the real-schema-adventureworks eval-harness requirements, offline part (tiers, byTier.real, compare on an older
// report, the 12 aw-* cases, the committed static schema counts and prompt budgets). No database, no download.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildPrompt } from "@paneloom/model";
import {
  compareReports,
  evalCases,
  runEvals,
  schemaForCase,
  scriptedProviderForCase,
  seedSchemas,
  tierOf,
  toMarkdown,
} from "../src/index.js";

const here = (rel: string) => fileURLToPath(new URL(`../${rel}`, import.meta.url));
type Tier = { total: number; passed: number; [k: string]: unknown };
type Rep = Awaited<ReturnType<typeof runEvals>> & {
  summary: { byTier: Record<string, Tier>; byDataset: Record<string, Tier> };
  cases: (Record<string, unknown> & {
    id: string;
    outcome?: string;
    selection?: { via?: Record<string, number>; catalogChars?: number; catalogTokensEst?: number };
  })[];
};
const run = (cases: typeof evalCases) =>
  runEvals({ cases, provider: scriptedProviderForCase }) as unknown as Promise<Rep>;
const aw = evalCases.filter((c) => c.dataset === ("adventureworks" as never));
const IDS = [
  "aw-order-count-smoke",
  "aw-revenue-by-territory",
  "aw-top-subcategories-units",
  "aw-units-by-category-too-deep",
  "aw-headcount-by-department",
  "aw-avg-list-price-by-product-line",
  "aw-orders-by-status-ambiguous",
  "aw-unanswerable-web-traffic",
  "aw-chat-add-scrap-by-reason",
  "aw-top-vendors-by-spend",
  "aw-online-orders-per-month-2024",
  "aw-inventory-by-location",
];

describe("tier and byTier.real", () => {
  it("tierOf", () => {
    expect(tierOf("adventureworks" as never)).toBe("real");
  });
  it("One tier: enterprise only gives the exact byTier with real 0 of 0", async () => {
    const r = await run(evalCases.filter((c) => c.dataset === "enterprise"));
    expect(r.cases.every((c) => c.id.startsWith("ent-"))).toBe(true);
    const bt = r.summary.byTier;
    expect(bt.simple).toMatchObject({ total: 0, passed: 0 });
    expect(bt.medium).toMatchObject({ total: 0, passed: 0 });
    expect(bt.heavy).toMatchObject({ total: 7, passed: 7 });
    expect(bt.real).toMatchObject({ total: 0, passed: 0 });
  });
  it("An older report: compare reads missing byTier, and byTier without real, as real 0 of 0 and does not fail", async () => {
    const r = await run(aw.slice(0, 2));
    const clone = () =>
      JSON.parse(JSON.stringify(r)) as Rep & { summary: { byTier?: Record<string, unknown> } };
    const noTier = clone();
    delete (noTier.summary as { byTier?: unknown }).byTier;
    const noReal = clone();
    delete (noReal.summary.byTier as Record<string, unknown>).real;
    for (const old of [noTier, noReal]) {
      expect(() => compareReports(old as never, r as never)).not.toThrow();
      expect(() => compareReports(r as never, old as never)).not.toThrow();
      expect(() => compareReports(old as never, old as never)).not.toThrow();
      expect(() => JSON.stringify(compareReports(old as never, r as never))).not.toThrow();
    }
  });
});

describe("the 12 aw-* cases", () => {
  it("exist with these ids, dataset adventureworks, none offlineOnly; the set is 126 (118 and the 8 rules-* cases of value-rules-in-prompt)", () => {
    expect(evalCases).toHaveLength(126);
    expect(aw.map((c) => c.id).sort()).toEqual([...IDS].sort());
    for (const c of aw) expect((c as { offlineOnly?: boolean }).offlineOnly, c.id).not.toBe(true);
  });
  it("scripted files hold the selection answer first", () => {
    for (const id of IDS) {
      const f = JSON.parse(readFileSync(here(`scripted/${id}.json`), "utf8")) as {
        responses: unknown[];
      };
      expect(f.responses.length, id).toBeGreaterThanOrEqual(
        2 -
          (id === "aw-unanswerable-web-traffic" || id === "aw-orders-by-status-ambiguous" ? 1 : 0),
      );
      const first = f.responses[0];
      const v = (typeof first === "string" ? JSON.parse(first) : first) as Record<string, unknown>;
      expect("tables" in v || "clarification" in v, id).toBe(true);
    }
  });
  it("The real tier offline: 12 cases, all pass, result checks skipped, trace starts with select@3, via model or clarification", async () => {
    const r = await run(aw);
    expect(r.cases).toHaveLength(12);
    expect(r.summary.byTier.real).toMatchObject({ total: 12, passed: 12 });
    expect(r.summary.byTier.heavy).toMatchObject({ total: 0, passed: 0 });
    expect(r.summary.byDataset["adventureworks"]).toMatchObject({ total: 12, passed: 12 });
    expect(r.promptVersions).toContain("select@3");
    for (const c of r.cases) {
      expect(c.outcome, c.id).toBe("passed");
      const want =
        c.id === "aw-orders-by-status-ambiguous" || c.id === "aw-unanswerable-web-traffic"
          ? "clarification"
          : "model";
      expect(c.selection?.via?.[want], c.id).toBe(1);
      const checks = ((c as { checks?: { type: string; status?: string }[] }).checks ?? []).filter(
        (k) => k.type === "result_scalar" || k.type === "result_values",
      );
      for (const k of checks) expect(k.status, c.id).toBe("skipped");
    }
  });
  it("byTier.real carries maxCatalogChars and maxCatalogTokensEst; toMarkdown has a real line", async () => {
    const r = await run(aw);
    const real = r.summary.byTier.real;
    expect(typeof real.maxCatalogChars).toBe("number");
    expect(typeof real.maxCatalogTokensEst).toBe("number");
    expect(toMarkdown(r as never)).toMatch(/real/i);
  });
  it("the full offline run passes every case", async () => {
    const r = await run(evalCases);
    expect(r.cases.filter((c) => c.outcome !== "passed").map((c) => c.id)).toEqual([]);
  });
});

describe("static schema from the committed file", () => {
  const file = JSON.parse(readFileSync(here("seeds/adventureworks.schema.json"), "utf8")) as {
    pins: unknown;
    schema: { namespace?: string; tables: { kind?: string }[] };
  };
  const kinds = (xs: { kind?: string }[], k: string) =>
    xs.filter((t) => (t.kind ?? "table") === k).length;
  it("68 tables, 19 views, 2 materialized views, 89 relations in total (88 per spec's offline-test line; see report)", () => {
    const t = (seedSchemas as unknown as Record<string, { tables: { kind?: string }[] }>)[
      "adventureworks"
    ]!.tables;
    expect(kinds(t, "table")).toBe(68);
    expect(kinds(t, "view")).toBe(19);
    expect(kinds(t, "materialized_view")).toBe(2);
    expect(t.length).toBe(89);
  });
  it("namespace adventureworks and pins as the spec", () => {
    expect(file.schema.namespace).toBe("adventureworks");
    expect(JSON.stringify(file.pins)).toContain(
      "27f71c99365aa5f44dba5d3b7ca092a654fcf50e6931c4dbe96ba2a13f8b7e0e",
    );
    expect(JSON.stringify(file.pins)).toContain(
      "58962e94ea386ef7cd3d8a08211bfd42a79d9b81bdd68fd4b6b0051de6c5bd42",
    );
    expect(JSON.stringify(file.pins)).toContain("b474991f0df1c4bf55ca4735eb0254ca0709eed2");
  });
  it("does not fit: buildPrompt on the full schema leaves tables out (72 measured)", () => {
    for (const c of aw) {
      const b = buildPrompt({
        kind: "generate",
        request: "Show something",
        schema: schemaForCase(c as never),
        source: c.dataset,
      } as never);
      expect(b.stats.tablesOmitted, c.id).toBeGreaterThan(0);
    }
  });
  it("its catalog fits: every aw-* selection prompt (report catalogChars) is within 8192 estimated tokens with 256 to spare", async () => {
    const r = await run(aw);
    for (const c of r.cases) {
      const ch = c.selection!.catalogChars!;
      expect(ch, c.id).toBeGreaterThan(0);
      expect(Math.ceil(ch / 3) + 256, c.id).toBeLessThanOrEqual(8192);
    }
  });
});
