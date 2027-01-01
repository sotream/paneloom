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
import {
  evalCases,
  evaluateCheck,
  runCli,
  runEvals,
  schemaForCase,
  scriptedProviderForCase,
  seedSchemas,
  tierOf,
  toMarkdown,
  type EvalOutcome,
} from "../src/index.js";
import { EXAMPLE_DASHBOARD } from "./helpers.js";

const here = (rel: string) => fileURLToPath(new URL(`../${rel}`, import.meta.url));
const readB = (rel: string) => readFileSync(here(rel));
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const MAIN = JSON.parse(readFileSync(here("test/tester-main-hashes.json"), "utf8")) as {
  scripted: Record<string, string>;
  seeds: Record<string, string>;
  cases: Record<string, string>;
};
const NEW = [
  "erp-open-work-orders",
  "erp-spend-by-supplier-country",
  "erp-stock-by-warehouse",
  "erp-chat-add-work-orders",
  "erp-unanswerable-satisfaction",
  "erp-fallback-filter",
  "ent-web-orders-per-month",
  "ent-shipments-by-carrier",
  "ent-overtime-by-department",
  "ent-chat-add-tickets-by-priority",
  "ent-view-account-revenue",
  "ent-unanswerable-carbon",
  "ent-fallback-timeout",
];
/** prompt-rules-mixed-value-and-entities changes this case file (options_among cpu|memory|disk), and adds two simple-tier cases: its new hash. */
// chat-answers-a-question: its not_uses_column on the missing "region" carries "absent": true (real-schema-adventureworks, the schema-name guard)
const CHANGED_CASES: Record<string, string> = {
  "ent-chat-add-tickets-by-priority":
    "bad7d3919e3060649f46299061a97cfd1c0df1d570d0604e341c2a6bb8c34bbe",
  "infra-average-value-per-host":
    "9af3eee4d1cbbb72511dd216707c1061c346d7090f2f750e77bfa58c66e284ca",
  "chat-answers-a-question": "6308cd21982ea48623c115ece6939f14787a010e79723e25080a98b78f3fae1d",
  // keep-money-and-mixed-bases: the assumption pattern also takes "one ticket" ("counts as one ticket")
  "hd-ticket-count": "b678e2de60df9eeed4897213c517ea2010556ffe145a4638b3c86f23d4434217",
};
// eval-case-fairness: the case files it edits (checks, `rule`); the guards of the cases (case-lints, case-rules, known answers, SQL) hold what each one must say
const FAIRNESS_CASES: Record<string, string> = {
  "chat-clarify-vague": "522c0d2947cb624ef998626e8a7c2a33583f6ee3d64b660886976faebe441454",
  "chat-join-add-widget": "56f42f512f031af958b9a5d14a715d6a00bab3f26e917a6f28876be4815a0c02",
  "chat-missing-column-no-candidate":
    "ea2c55d49b03670bb6923b004fa18e8e9548db62ca19606fefa535af17a1a0e6",
  "chat-person-means-owner": "60cf5547d9440b989e3001c864a6ad0f732848f90d52bcbf70352b4f7d6529aa",
  "chat-refuse-capability": "fa75889263c507f5f89d21e1c01b88800395ca519c1aea9ece1b6714be96ced1",
  "chat-refuse-scoped-add": "096f2a9f11eac89706b6e17342494776e7c1c95b6858091f2340e820e0e111a2",
  "crm-ambiguous": "6cc22d5b8da72ddcfa53a79238f7dd20b68e908b208a47f9471f532fbcaac14b",
  "crm-created-in-month": "45b080e799d57e4f3b58591b6ff225111fb570839f80f049733f469dcbeeaec4",
  "crm-customer-lifetime-value": "f3ad629577ce1cf64fbd90f7e8651e28a48d38122d2fc503ee4651eb9be4a4b1",
  "crm-direction-won-amount": "e15445f09bd23eaf67688565570419f2577dc9d3ec0e1cb2cef519b749080aff",
  "crm-filter-by-source": "99b60565136d42c53c78449b2649bd2c9bdca8cdcbd0f29ad6c0c86464062724",
  "crm-filter-by-stage-stays": "c7d02555f53ce4b71205684fc8b926aee0895a2c78863829380b0d178b876eca",
  "crm-forecast-next-quarter": "60a234e3d98cff7d6e314e078cdfb0a4789fb26915f2b5b166b3da501c03f774",
  "crm-how-are-we-doing": "59071f230a05b2bf964ccf7ae2a72a40b682efc015615282d0154b1b45ae70b9",
  "crm-largest-deal": "b73f55cef166cbb273b85cd9438d023780daef9e6bfcb220a8a15ac3813755fe",
  "crm-lead-name-filter-only": "4d5c1437fb8fb3567e10c8fe7041a217a86b7a2eebaa032be326280c5736e4d3",
  "crm-owner-leaderboard": "cedde180fde9288c2a4d87af70e71d4711236fb2183e28f6574d58aec4cc445a",
  "crm-period-ambiguous-month": "06975af3f3ffdcfaddb10ace0f1d532fad408e172931f2c091607dc7a79554dd",
  "crm-recent-leads": "d99f624e443e2725643675cb0978476688993030f44400e74b312d8d1be4876d",
  "crm-revenue-by-region": "7043082e36717e1d41ad1540dac8cde14a56dcf05eea0881e9934a6ca93e964f",
  "crm-source-filtered-trend": "4e5215ac9e1c7ea0efc63ea26a4f77a2b1296e7dc9bfdeb832fcbed8abd986ff",
  "crm-won-amount-by-owner": "9a46356608ed379ce8115a5d2875dfd1bb1ccbfeeb9a362fe1a82e1fb22c1f86",
  "crm-won-amount-per-month": "86770ca7259373e53354ab1e2dd21209e8ef4764462e81c56e1ee82381f2a416",
  "hd-avg-resolution-time": "34bfb0c0dfcf111edfdbec8a2da827e77fe6f655634b2f30b32945e0f2585082",
  "hd-direction-open-tickets": "9f1427abf7654ae3dc51d8f042fba964a62e4f6a9183dfc5614595add5206db8",
  "hd-satisfaction-score": "c16567e859147322c5a07bbad8d88e31d126520974bd2fc828211970302a355d",
  "hd-sla-by-priority-unit": "a5c4f43ebda58356ec023cdbf425afc6a6ec044185ab1b14acda68f7045a0db9",
  "hd-the-urgent-ones": "7057556a37ef2e8c554b7d4d723c50d7e447ac46a678b4a797892c741c585e78",
  "hd-tickets-by-channel": "fb84c40ca42d210b241e010ad167a63c8edfc4bfda56f0ea1cb4b9131a12df39",
  "infra-avg-memory-by-cluster": "5ad3624362f52a7a0e960c1fffd73996c8278909f29b23d5527cd957bfb9f930",
  "infra-cost-per-host": "a95623ab27085e3ecde2aec3aa14a0e7eae044fa827d9207cf0609c2afcb4260",
  "infra-direction-host-count": "30a4a47fe82e6a8f2b54a3120004f32219fd513d19109b8a49e37283e3b93c47",
  "infra-direction-peak-cpu": "5b9313fd48a34fcbb4194e9deb3b4f22dd5b7dc8e3547075d2ff86c92b15910c",
  "infra-max-memory": "42c8635049f5772ca4e2f6cda4c9d39fe36739177c2907668b13709de03bde65",
  "infra-memory-over-time": "9ffc733d4cb0a90f9c7f5f0d1ada619b425980c5d679fa2640613da425aaeaff",
  "infra-readings-per-cluster": "a49c020b4bca84417bdaf4519403b26870c8648d649e2125bf8e085268df66c9",
  "infra-what-changed": "79f26d73152bca99f8897915a8e26a8394eab1f4c796e0e13439117e191c18a0",
  "shop-avg-customer-age-by-status":
    "0db9ecf8334cbd7d4dec9cd1a48f263de54e3de11cd085b779b843c068ab2451",
  "shop-customer-order-totals": "29adee67f3d8fd15106a8c4cb1a09178b688bf8aa299a8bb6108b09859a9c84c",
  "shop-eu-revenue-filter": "cdf3ddc457bd291d43a0199cc41e6201f55f604834f14cf6f03a9c7e3a60115e",
  "shop-headcount-per-manager": "a6555d9c76671d3b493f4ce842c8f1a1150d2e2417460ae2155c4ee7e4040018",
  "shop-orders-by-city-ambiguous":
    "a3a1c3c31a5874054c396c4c5f67d2e4ae8a0ece357742622a0bfe1152a4a4e4",
  "shop-orders-per-audit-kind": "aad3b6761e42e2b3b06a1f59e7197982b30f85c50ec91d93ac348fe098f59738",
  "shop-revenue-by-card-brand": "1bf776ca7fde1ac81a9e1eef3a796b2b58062c0f5ff7e9cd24da11293818e516",
  "shop-revenue-by-category": "2cf0ed6e6789744015f026aca66b2c7fa7c86767ff181f1ee9e129d435c76f5e",
  "shop-revenue-by-region": "ff7ec6a19e99d2d92ded3dd8511f5d9aae6a301a2fce74979c074a7fd3a0bce4",
  "shop-segment-category-matrix":
    "84f870b42317aa8656e8a25d3ea5995be1df968c86ed0ab8ef97f63bcb60f2a1",
  "shop-top-customers-table": "9467aee2dd68f4e154a2eb5c4639e9460132a3ad578c8587cb2f84b3a70d2260",
};

const dsOf = (id: string) => (id.startsWith("erp-") ? "erp" : "enterprise");
const checksOf = (id: string) =>
  evalCases.find((c) => c.id === id)!.checks as { type: string; [k: string]: unknown }[];
const NAMES = [
  "work_orders",
  "wh_shipments",
  "wh_carriers",
  "web_orders",
  "hr_employee_snapshot",
  "rpt_account_revenue",
  "sup_tickets",
  "crm_accounts",
  "purchase_orders",
  "ar_invoices",
  "no_such_table",
];
type Rep = Awaited<ReturnType<typeof runEvals>> & {
  summary: { byTier: Record<string, Record<string, number>> };
  cases: (Record<string, unknown> & { id: string; selection?: Record<string, unknown> })[];
};
const scriptedRun = (cases = evalCases) =>
  runEvals({ cases, provider: scriptedProviderForCase }) as unknown as Promise<Rep>;

describe("tiers", () => {
  it("tierOf", () => {
    for (const d of ["crm", "infra", "helpdesk", "shop"]) expect(tierOf(d as never)).toBe("simple");
    expect(tierOf("erp" as never)).toBe("medium");
    expect(tierOf("enterprise" as never)).toBe("heavy");
    expect(tierOf("saas-daily" as never)).toBe("simple");
  });
  it("the set grows by exactly the thirteen cases and keeps the 89", () => {
    expect(evalCases).toHaveLength(144); // the 3 of answer-coverage; 102, the 12 sd-* cases of snapshot-measures (simple tier), the 8 rules-* cases of value-rules-in-prompt, chat-join-add-by-market (eval-and-parse-fixes), two of prompt-rules-mixed-value-and-entities, one of filter-rule-and-case-fixes, 12 of real-schema-adventureworks
    const ids = new Set(evalCases.map((c) => c.id));
    for (const id of NEW) {
      expect(ids.has(id), id).toBe(true);
      expect(evalCases.find((c) => c.id === id)!.dataset).toBe(dsOf(id));
    }
    expect(evalCases.filter((c) => c.dataset === "erp")).toHaveLength(6);
    expect(evalCases.filter((c) => c.dataset === "enterprise")).toHaveLength(7);
  });
  it("the 89 existing cases, scripted files and older seeds are byte for byte unchanged (hashes recorded from main)", () => {
    expect(Object.keys(MAIN.scripted)).toHaveLength(89);
    // eval-case-fairness: shop-customer-order-totals (grouped by id) and hd-tickets-by-channel (count_distinct) are the two scripted files that change; their new hashes are in tester-main-hashes.json
    for (const [id, h] of Object.entries(MAIN.scripted))
      expect(sha(readB(`scripted/${id}.json`)), `scripted/${id}`).toBe(h);
    // group-by-identifier edits the case files of eight cases (the id reading); their readings are guarded by tester-group-by-identifier-*, their scripted files stay byte for byte
    const GBI = [
      "shop-headcount-per-manager",
      "shop-relation-name-injection",
      "shop-revenue-by-category",
      "aw-top-vendors-by-spend",
      "aw-top-subcategories-units",
      "aw-inventory-by-location",
      "aw-headcount-by-department",
      "aw-revenue-by-territory",
    ];
    for (const [id, h] of Object.entries(MAIN.cases).filter(([id]) => !GBI.includes(id)))
      expect(sha(readB(`cases/${id}.json`)), `cases/${id}`).toBe(
        FAIRNESS_CASES[id] ?? CHANGED_CASES[id] ?? h,
      );
    for (const [s, h] of Object.entries(MAIN.seeds))
      expect(sha(readB(`seeds/${s}.sql`)), `seeds/${s}.sql`).toBe(h);
  });
  it("the new cases have scripted files whose first response is the selection answer or its stand-in", () => {
    for (const id of NEW) {
      const f = JSON.parse(readB(`scripted/${id}.json`).toString()) as { responses: unknown[] };
      expect(f.responses.length, id).toBeGreaterThanOrEqual(1);
      const first = f.responses[0];
      if (id === "ent-fallback-timeout") {
        expect(first).toEqual({ selectionTimeout: true });
        continue;
      }
      const v =
        typeof first === "string"
          ? (JSON.parse(first) as Record<string, unknown>)
          : (first as Record<string, unknown>);
      expect("tables" in v || "clarification" in v, id).toBe(true);
    }
    expect(
      JSON.parse(JSON.parse(readB("scripted/erp-fallback-filter.json").toString()).responses[0]),
    ).toEqual({ tables: ["no_such_table"] });
  });
  it("the key checks of the cases", () => {
    // a check inside an any_of alternative counts too (eval-and-parse-fixes accepts the curated view path)
    const flat = (
      cs: { type: string; [k: string]: unknown }[],
    ): { type: string; [k: string]: unknown }[] =>
      cs.flatMap((c) =>
        c.type === "any_of" ? [c, ...flat((c["of"] as (typeof cs)[]).flat())] : [c],
      );
    const has = (id: string, type: string, pick?: (c: Record<string, unknown>) => boolean) =>
      flat(checksOf(id)).some((c) => c.type === type && (!pick || pick(c)));
    expect(
      has("erp-open-work-orders", "selection_includes", (c) =>
        (c["tables"] as string[]).includes("work_orders"),
      ),
    ).toBe(true);
    expect(has("erp-open-work-orders", "result_scalar")).toBe(true);
    for (const id of [
      "erp-spend-by-supplier-country",
      "erp-stock-by-warehouse",
      "ent-web-orders-per-month",
      "ent-shipments-by-carrier",
      "ent-overtime-by-department",
      "ent-view-account-revenue",
    ])
      expect(has(id, "result_values"), id).toBe(true);
    for (const id of ["erp-fallback-filter", "ent-fallback-timeout"])
      expect(
        has(
          id,
          "selection_via",
          (c) => c["equals"] === "filter" || (c["equals"] as string[]).includes("filter"),
        ),
        id,
      ).toBe(true);
    expect(
      has("erp-chat-add-work-orders", "selection_includes", (c) =>
        ["ar_invoices", "work_orders"].every((t) => (c["tables"] as string[]).includes(t)),
      ),
    ).toBe(true);
    // full-run-check-fixes: alternative 1 (sup_tickets) lost its selection checks; the view alternative keeps them
    expect(
      has("ent-chat-add-tickets-by-priority", "selection_includes", (c) =>
        ["crm_accounts", "rpt_ticket_priority"].every((t) => (c["tables"] as string[]).includes(t)),
      ),
    ).toBe(true);
    expect(
      has("ent-chat-add-tickets-by-priority", "selection_includes", (c) =>
        (c["tables"] as string[]).includes("sup_tickets"),
      ),
    ).toBe(false);
    expect(has("ent-chat-add-tickets-by-priority", "added_groups_by")).toBe(true);
    expect(
      has("ent-view-account-revenue", "uses_table", (c) => c["table"] === "rpt_account_revenue"),
    ).toBe(true);
    expect(
      has("ent-view-account-revenue", "selection_includes", (c) =>
        (c["tables"] as string[]).includes("rpt_account_revenue"),
      ),
    ).toBe(true);
    for (const id of ["erp-unanswerable-satisfaction", "ent-unanswerable-carbon"])
      expect(has(id, "status"), id).toBe(true); // eval-case-fairness: a question, no longer status_in with failed
    expect(has("erp-chat-add-work-orders", "chat_outcome")).toBe(true);
  });
  it("an unknown dataset is invalid_case as before", async () => {
    const c = { ...evalCases[0]!, dataset: "warehouse" } as never;
    await expect(runEvals({ cases: [c], provider: scriptedProviderForCase })).rejects.toMatchObject(
      { code: "invalid_case" },
    );
  });
});

describe("checks", () => {
  const out = (selection?: unknown): EvalOutcome =>
    ({
      status: "ok",
      dashboard: EXAMPLE_DASHBOARD,
      widgets: [],
      ...(selection ? { selection } : {}),
    }) as never;
  const run = async (check: Record<string, unknown>, o: EvalOutcome) =>
    (await evaluateCheck(check as never, o, {})).status;
  const sel = { via: "filter", tables: ["wh_shipments", "wh_carriers"], total: 200 };
  it("selection_includes and selection_via", async () => {
    expect(await run({ type: "selection_includes", tables: ["wh_carriers"] }, out(sel))).toBe(
      "passed",
    );
    expect(
      await run({ type: "selection_includes", tables: ["wh_carriers", "wh_shipments"] }, out(sel)),
    ).toBe("passed");
    expect(
      await run({ type: "selection_includes", tables: ["wh_carriers", "orders"] }, out(sel)),
    ).toBe("failed");
    expect(await run({ type: "selection_via", equals: "model" }, out(sel))).toBe("failed");
    expect(await run({ type: "selection_via", equals: "filter" }, out(sel))).toBe("passed");
    expect(await run({ type: "selection_via", equals: ["model", "filter"] }, out(sel))).toBe(
      "passed",
    );
  });
  it("a result without selection fails both", async () => {
    expect(await run({ type: "selection_includes", tables: ["a"] }, out())).toBe("failed");
    expect(await run({ type: "selection_via", equals: "model" }, out())).toBe("failed");
    expect(await run({ type: "selection_via", equals: ["model", "filter", "order"] }, out())).toBe(
      "failed",
    );
  });
});

describe("the offline run", () => {
  it("simple tier: nothing selects, no selection key, no select@3", async () => {
    const r = await scriptedRun(evalCases.filter((c) => tierOf(c.dataset) === "simple"));
    expect(r.summary).toMatchObject({ total: 119, passed: 119 }); // the 3 of answer-coverage; the 12 sd-* cases of snapshot-measures, the 89, chat-join-add-by-market, the two of prompt-rules-mixed-value-and-entities and hd-filter-by-ticket-number
    for (const c of r.cases) expect(c, c.id).not.toHaveProperty("selection");
    expect(r.promptVersions).not.toContain("select@3");
    expect(r.summary.byTier).toMatchObject({
      simple: { total: 119, passed: 119 },
      medium: { total: 0, passed: 0 },
      heavy: { total: 0, passed: 0 },
    });
  });
  it("all 144 cases pass; the new ones selected; the fallback ones used the filter; fast", async () => {
    const t0 = Date.now();
    const r = await scriptedRun();
    expect(Date.now() - t0).toBeLessThan(25_000); // the timeout case does not wait 30 s
    expect(r.summary).toMatchObject({ total: 144, passed: 144, failed: 0, errored: 0 });
    expect(r.summary.byTier).toMatchObject({
      simple: { total: 119, passed: 119 },
      medium: { total: 6, passed: 6 },
      heavy: { total: 7, passed: 7 },
      real: { total: 12, passed: 12 },
    });
    expect(r.promptVersions).toContain("select@3");
    for (const c of r.cases) {
      if (NEW.includes(c.id) || c.id.startsWith("aw-")) expect(c.selection, c.id).toBeDefined();
      else expect(c, c.id).not.toHaveProperty("selection");
    }
    for (const id of ["erp-fallback-filter", "ent-fallback-timeout"]) {
      const s = r.cases.find((c) => c.id === id)!.selection as {
        runs: number;
        via: Record<string, number>;
      };
      expect(s.via["filter"]).toBe(s.runs);
    }
  });
  it("the enterprise tier alone", async () => {
    const r = await scriptedRun(evalCases.filter((c) => c.dataset === "enterprise"));
    expect(r.summary.byTier).toMatchObject({
      simple: { total: 0, passed: 0 },
      medium: { total: 0, passed: 0 },
      heavy: { total: 7, passed: 7 },
    });
  });
  it("report fields, sizes within the local context, determinism, markdown, no names", async () => {
    const a = await scriptedRun();
    const b = await scriptedRun();
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(a)).not.toContain("medianSelectionMs");
    for (const id of NEW) {
      const s = a.cases.find((c) => c.id === id)!.selection as Record<string, unknown> & {
        via: Record<string, number>;
      };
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
    expect(md).toMatch(
      /Tier medium: 6\/6, catalog up to \d+ chars \(~\d+ tokens of 8192, the smallest local context the selection prompt must fit\)/,
    );
    expect(md).toMatch(
      /Tier heavy: 7\/7, catalog up to \d+ chars \(~\d+ tokens of 8192, the smallest local context the selection prompt must fit\)/,
    );
    expect(md).toMatch(/Tier simple: 119\/119/);
    for (const n of NAMES) {
      expect(JSON.stringify(a), n).not.toContain(n);
      expect(md, n).not.toContain(n);
    }
  });
  it("selection tokens are in the case's tokens", async () => {
    const r = (await runEvals({
      cases: evalCases.filter((c) => c.id === "ent-shipments-by-carrier"),
      provider: (c) => {
        const p = scriptedProviderForCase(c);
        return {
          ...p,
          chat: async (q, o) => ({
            ...(await p.chat(q, o)),
            usage: { inputTokens: 100, outputTokens: 10 },
          }),
        };
      },
    })) as unknown as Rep;
    const c = r.cases[0]! as unknown as {
      tokens: { input: number; output: number };
      selection: { selectionTokens: number };
    };
    expect(c.tokens).toEqual({ input: 200, output: 20 });
    expect(c.selection.selectionTokens).toBe(110); // "input and output summed over the runs"
  });
  it("the CLI takes --dataset (repeatable) and --case together", async () => {
    const run = async (args: string[]) => {
      const dir = mkdtempSync(join(tmpdir(), "pa-ts-"));
      const code = await runCli(
        ["run", "--out", dir, ...args],
        {},
        { out: () => undefined, err: () => undefined },
      );
      return { code, report: JSON.parse(readFileSync(join(dir, "report.json"), "utf8")) as Rep };
    };
    const a = await run(["--dataset", "enterprise"]);
    expect(a.code).toBe(0);
    expect(a.report.summary.byTier).toMatchObject({
      heavy: { total: 7, passed: 7 },
      simple: { total: 0 },
      medium: { total: 0 },
    });
    const b = await run(["--dataset", "erp", "--dataset", "enterprise"]);
    expect(b.report.summary.total).toBe(13);
    const c = await run(["--dataset", "erp", "--case", "crm-total-leads"]);
    expect(c.report.summary.total).toBe(7);
  });
});

describe("generated seeds", () => {
  const schema = (d: "erp" | "enterprise") =>
    seedSchemas[d] as unknown as {
      tables: { name: string; kind?: string; columns: { name: string }[] }[];
      relations?: { name: string; from: string; to: string }[];
    };
  const idx = (d: "erp" | "enterprise", name: string) =>
    schema(d).tables.findIndex((t) => t.name === name);
  it("erp: 45 tables of 10 to 20 columns, targets after position 30, distractors, first ten", () => {
    const s = schema("erp");
    expect(s.tables).toHaveLength(45);
    for (const t of s.tables) {
      expect(t.columns.length, t.name).toBeGreaterThanOrEqual(10);
      expect(t.columns.length, t.name).toBeLessThanOrEqual(20);
    }
    for (const n of [
      "purchase_orders",
      "purchase_order_lines",
      "suppliers",
      "stock_levels",
      "warehouses",
      "work_orders",
    ])
      expect(idx("erp", n), n).toBeGreaterThanOrEqual(30);
    for (const n of [
      "order_templates",
      "orders_archive",
      "purchase_order_drafts",
      "work_order_templates",
    ])
      expect(idx("erp", n), n).toBeGreaterThanOrEqual(0);
    for (const n of ["ar_invoices", "customers"]) {
      expect(idx("erp", n), n).toBeGreaterThanOrEqual(0);
      expect(idx("erp", n), n).toBeLessThan(10);
    }
    expect(s.relations!.length).toBeGreaterThan(0);
    for (const r of s.relations!) expect(r.name.length).toBeGreaterThan(0);
  });
  it("enterprise: 200 tables, 12 wide, 6 views, targets after 150, orders distractors", () => {
    const s = schema("enterprise");
    const tables = s.tables.filter((t) => (t.kind ?? "table") === "table");
    const views = s.tables.filter((t) => t.kind === "view");
    expect(tables).toHaveLength(200);
    expect(views.map((v) => v.name).sort()).toEqual([
      "rpt_account_revenue",
      "rpt_employee_headcount",
      "rpt_orders_legacy",
      "rpt_shipment_carrier",
      "rpt_ticket_priority",
      "rpt_web_order_summary",
    ]);
    expect(tables.filter((t) => t.columns.length >= 80 && t.columns.length <= 160)).toHaveLength(
      12,
    );
    const snap = tables.find((t) => t.name === "hr_employee_snapshot")!;
    expect(snap.columns).toHaveLength(150);
    expect([109, 110]).toContain(snap.columns.findIndex((c) => c.name === "overtime_hours"));
    for (const n of ["orders", "orders_archive", "orders_staging", "sales_orders", "web_orders"])
      expect(idx("enterprise", n), n).toBeGreaterThanOrEqual(0);
    for (const n of ["web_orders", "wh_shipments", "wh_carriers", "sup_tickets"])
      expect(idx("enterprise", n), n).toBeGreaterThanOrEqual(150);
    expect(idx("enterprise", "crm_accounts")).toBeLessThan(40);
    const prefixes = [
      "crm_",
      "fin_",
      "hr_",
      "mkt_",
      "ops_",
      "prj_",
      "sup_",
      "web_",
      "wh_",
      "zz_legacy_",
    ];
    for (const p of prefixes)
      expect(
        tables.some((t) => t.name.startsWith(p)),
        p,
      ).toBe(true);
    const viewNames = new Set(views.map((v) => v.name));
    for (const r of s.relations ?? []) {
      expect(viewNames.has(r.from)).toBe(false);
      expect(viewNames.has(r.to)).toBe(false);
    }
    expect(
      s.tables.find((t) => t.name === "rpt_account_revenue")!.columns.map((c) => c.name),
    ).toEqual(["account_id", "segment", "revenue"]);
  });
  it("neither seed fits the prompt budget", () => {
    for (const c of evalCases.filter((x) => x.dataset === "erp" || x.dataset === "enterprise")) {
      const schema = schemaForCase(c as never);
      const b = buildPrompt({
        kind: "generate",
        request: "Show something",
        schema,
        source: c.dataset,
      } as never);
      expect(b.stats.tablesOmitted, c.id).toBeGreaterThan(0);
    }
  });
  it("the committed SQL equals what gen:seeds writes, twice (deterministic)", () => {
    const files = ["seeds/erp.sql", "seeds/enterprise.sql"];
    for (const f of files) expect(existsSync(here(f)), f).toBe(true);
    const before = files.map((f) => readB(f));
    const gen = () =>
      spawnSync("pnpm", ["run", "gen:seeds"], {
        cwd: here("."),
        encoding: "utf8",
        timeout: 120_000,
      });
    const r1 = gen();
    expect(r1.status, r1.stderr).toBe(0);
    const mid = files.map((f) => readB(f));
    const r2 = gen();
    expect(r2.status, r2.stderr).toBe(0);
    const after = files.map((f) => readB(f));
    files.forEach((_f, i) => {
      expect(mid[i]!.equals(before[i]!), files[i]).toBe(true);
      expect(after[i]!.equals(mid[i]!), files[i]).toBe(true);
    });
    expect(before[1]!.toString().toLowerCase()).toContain("create view");
  });
});
