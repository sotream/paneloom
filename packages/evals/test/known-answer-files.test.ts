import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { caseIds, evalCases, sqlStatements } from "../src/index.js";

const file = (rel: string) => new URL(`../${rel}`, import.meta.url);
const entries = (rel: string) => JSON.parse(readFileSync(file(rel), "utf8")) as { what: string; responses: unknown[] }[];

/** The cases that the three changing requirements of eval-case-fairness name: each has a wrong file. The 11 cases that only gained a `rule` have none. */
const WRONG = [
  "shop-customer-order-totals", "shop-revenue-by-region", "shop-eu-revenue-filter", "shop-segment-category-matrix", "shop-headcount-per-manager", "shop-revenue-by-category", "aw-top-vendors-by-spend",
  "crm-won-amount-by-owner", "crm-largest-deal", "crm-won-amount-per-month", "infra-max-memory", "infra-avg-memory-by-cluster", "infra-readings-per-cluster",
  "ent-web-orders-per-month", "erp-spend-by-supplier-country", "aw-units-by-category-too-deep", "hd-avg-resolution-time",
  "aw-online-orders-per-month-2024", "crm-direction-won-amount", "crm-owner-leaderboard", "crm-period-ambiguous-month", "crm-created-in-month", "erp-chat-add-work-orders", "hd-direction-open-tickets", "infra-direction-peak-cpu",
  "crm-filter-by-source", "crm-filter-by-stage-stays", "crm-recent-leads", "crm-source-filtered-trend", "infra-direction-host-count", "infra-memory-over-time", "hd-sla-by-priority-unit", "hd-tickets-by-channel", "shop-orders-by-city-ambiguous",
  "shop-top-customers-table", "shop-revenue-by-card-brand", "chat-missing-column-no-candidate", "chat-person-means-owner", "aw-orders-by-status-ambiguous",
  "aw-unanswerable-web-traffic", "erp-unanswerable-satisfaction", "ent-unanswerable-carbon", "crm-revenue-by-region", "crm-customer-lifetime-value", "crm-won-amount-per-customer", "crm-forecast-next-quarter", "infra-cost-per-host", "hd-satisfaction-score", "shop-orders-per-audit-kind",
];
const ONLY_RULE = ["crm-ambiguous", "crm-how-are-we-doing", "infra-what-changed", "hd-the-urgent-ones", "chat-clarify-vague", "infra-average-value-per-host", "chat-average-value-asks", "crm-lead-name-filter-only", "chat-join-add-widget", "chat-refuse-scoped-add", "chat-refuse-capability"];

describe("the known-answer and SQL files of the cases", () => {
  it("every wrong file belongs to a case of the three changing requirements, and each of those has one", () => {
    const wrongFiles = readdirSync(file("scripted")).filter((f) => f.endsWith(".wrong.json")).map((f) => f.replace(".wrong.json", ""));
    expect(wrongFiles.sort()).toEqual([...WRONG].sort());
    for (const id of ONLY_RULE) expect(existsSync(file(`scripted/${id}.wrong.json`)), id).toBe(false);
    for (const id of WRONG) for (const e of entries(`scripted/${id}.wrong.json`)) expect(e.what.length > 0 && e.responses.length > 0, id).toBe(true);
  });
  it("every alternatives and wrong file is an array of { what, responses } of a case of the set", () => {
    for (const f of readdirSync(file("scripted")).filter((x) => /\.(alternatives|wrong)\.json$/.test(x))) {
      expect(caseIds as readonly string[], f).toContain(f.replace(/\.(alternatives|wrong)\.json$/, ""));
      const list = entries(`scripted/${f}`);
      expect(Array.isArray(list) && list.length > 0, f).toBe(true);
      for (const e of list) expect(typeof e.what === "string" && Array.isArray(e.responses) && e.responses.length > 0, f).toBe(true);
    }
  });
  it("the in-code alternatives and view paths became entries: six of adventureworks, three views of enterprise", () => {
    const names = (id: string) => entries(`scripted/${id}.alternatives.json`).map((e) => e.what);
    expect(names("aw-revenue-by-territory")).toEqual(["totaldue", "by id and name", "totaldue, by id and name"]);
    expect(names("aw-avg-list-price-by-product-line")).toEqual(["the null group kept", "list price above 0, null group kept"]);
    expect(names("aw-chat-add-scrap-by-reason")).toEqual(["the null group kept"]);
    expect(names("aw-headcount-by-department")).toEqual(["the history table and department", "the history view with open rows", "the history table and department, by id and name"]);
    expect(names("ent-shipments-by-carrier")).toEqual(["the view, by carrier code", "the view, by carrier name", "the base tables, by carrier name"]);
    expect(names("ent-web-orders-per-month")).toContain("the view of web orders");
  });
  it("every case with a result_values or result_scalar check has a cases/<id>.sql with one statement per such check", () => {
    type Def = { type: string; of?: Def[][] };
    const count = (cs: Def[]): number => cs.reduce((n, k) => n + (k.type === "any_of" ? count((k.of ?? []).flat()) : k.type === "result_values" || k.type === "result_scalar" || k.type === "result_series" ? 1 : 0), 0);
    let statements = 0;
    for (const c of evalCases) {
      const n = count(c.checks as Def[]);
      const has = existsSync(file(`cases/${c.id}.sql`));
      expect(has, c.id).toBe(n > 0);
      if (!has) continue;
      const got = sqlStatements(readFileSync(file(`cases/${c.id}.sql`), "utf8")).length;
      expect(got, c.id).toBe(n);
      statements += got;
    }
    expect(statements).toBeGreaterThan(60);
  });
  it("the SQL is a hand-written SELECT, read-only by its text", () => {
    for (const c of evalCases.filter((x) => existsSync(file(`cases/${x.id}.sql`)))) for (const s of sqlStatements(readFileSync(file(`cases/${c.id}.sql`), "utf8"))) expect(s, c.id).toMatch(/^select\b/i);
  });
});
