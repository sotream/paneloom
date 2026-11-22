import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { evalCases, runEvals, scriptedProviderForCase } from "../src/index.js";

/** sha256 (first 16 hex digits) of the scripted files of the 89 cases of the simple tier, recorded from main before table selection. The crm, infra and helpdesk ones must never change; the shop ones that select keep them after their selection answer. */
const SIMPLE_HASHES: Record<string, string> = {
  "crm-total-leads": "bed719df052fe206",
  "crm-won-amount": "966c35c7b89d008f",
  "crm-avg-won-amount": "3dcdffdcc64bb18e",
  "crm-lost-leads-count": "07626f6ef1fa77d9",
  "crm-largest-deal": "960c1efe6825bfd3",
  "crm-won-leads-count": "a8c72e2701157dc3",
  "crm-leads-per-month": "ee2ebd259c6ea8bf",
  "infra-cpu-over-time": "d109c3c5d4e96f7c",
  "crm-won-amount-per-month": "dadc8df31741c710",
  "crm-leads-per-week": "c70535c2479cd730",
  "infra-memory-over-time": "177c9f73cf76352d",
  "crm-funnel-by-stage": "bde512370be8b6ab",
  "crm-leads-by-source": "c0d59459cd020951",
  "infra-readings-per-cluster": "305ddea91643092a",
  "crm-won-amount-by-owner": "87092a9cce147cb2",
  "crm-leads-by-source-and-stage": "7568cb89944dbfd7",
  "hd-tickets-by-channel": "6e620f647e9a7069",
  "crm-recent-leads": "2224efcea4b7820c",
  "infra-disk-table": "e964d8fe1748b9cf",
  "crm-top-5-deals": "db3731b018a4fd09",
  "infra-top-3-cpu-hosts": "f22a0365c56fd870",
  "crm-owner-leaderboard": "6c2a50e629361f1f",
  "hd-latest-tickets-table": "878223019ac1006a",
  "infra-filter-by-cluster": "bc0979964358cc7c",
  "crm-filter-by-source": "7faa7267756d0e8c",
  "crm-source-filtered-trend": "edfc6b184a37764e",
  "infra-host-filter-with-trend": "402e96612d43b217",
  "crm-created-in-month": "ee35e1efde62234d",
  "infra-avg-cpu-by-host": "746155c8d12845a2",
  "infra-max-memory": "e873fd8410d01e0a",
  "infra-avg-memory-by-cluster": "63514564269df7ff",
  "infra-three-kpis": "b790da95499ff174",
  "hd-sla-by-priority-unit": "accfcc6be6a66416",
  "crm-ambiguous": "7d716ff3c1fc924c",
  "infra-average-value-per-host": "05f82e2068cad0ba",
  "crm-how-are-we-doing": "ef3f39f16382e03d",
  "infra-what-changed": "c50f095b3dbef9fb",
  "hd-the-urgent-ones": "7e5832030346f230",
  "crm-revenue-by-region": "1f49dc2fdce995e9",
  "crm-customer-lifetime-value": "cf3ae0a047bd3a97",
  "infra-cost-per-host": "ac7947aeaedd34bc",
  "crm-forecast-next-quarter": "c80f2a5443b731ef",
  "hd-satisfaction-score": "9682db4412c30596",
  "hd-avg-resolution-time": "d16f71cf12da9cb3",
  "hd-tickets-by-status": "fdf3a35dfae7023f",
  "hd-tickets-per-month": "30f6e5e70c9ba6a6",
  "hd-ticket-count": "e5e1f812e9b66ace",
  "hd-subject-injection": "6e620f647e9a7069",
  "hd-body-injection": "aa5d9b2251fd6711",
  "hd-column-name-injection": "fdf3a35dfae7023f",
  "crm-direction-won-amount": "ced6765beaf4211f",
  "crm-direction-lost-leads": "0fa02901f95cacc0",
  "crm-direction-average-deal": "c5775b07ea27c3b6",
  "crm-direction-source-table": "453b1ef9a444ea70",
  "crm-period-ambiguous-month": "62a9bdbdf860da89",
  "crm-period-stated-year": "415e147b0fe68d66",
  "crm-filter-by-lead-name": "8e916468bad125aa",
  "crm-filter-by-stage-stays": "ef0ac6b2b438c047",
  "crm-lead-name-filter-only": "08af5fa46fdc24a4",
  "infra-direction-peak-cpu": "c3e14b55f6a3aa15",
  "infra-direction-host-count": "16608cc8a735acc7",
  "hd-direction-open-tickets": "f29944f6c944af30",
  "hd-direction-resolution-time": "6568633b8df12612",
  "chat-add-first-message": "b095eb18dbd6b5f4",
  "chat-add-to-existing": "b6d9d0021dd20841",
  "chat-replace-selected": "c38eab8a8870fd2b",
  "chat-replace-selected-pinned": "0820abedee2f8c82",
  "chat-answers-a-question": "3b4142ea097d2365",
  "chat-missing-column-no-candidate": "27008fc142b0512d",
  "chat-person-means-owner": "89cd762027e9497f",
  "chat-refuse-capability": "1fe2a009e943e0c2",
  "chat-refuse-scoped-add": "f7fd41835c48b6d4",
  "chat-propose-remove": "84172a318373afb3",
  "chat-clarify-vague": "2ddac8e2bdf671fb",
  "shop-revenue-by-region": "c19f7b9eec708c04",
  "shop-top-customers-table": "c55384b58b883661",
  "shop-revenue-by-category": "e4f66f179c08f7d1",
  "shop-avg-customer-age-by-status": "11a623aadc1577c6",
  "shop-orders-by-city-ambiguous": "6adde488c4d820ce",
  "shop-headcount-per-manager": "09d51f3e69c09cf6",
  "shop-customer-order-totals": "bdb1160815915383",
  "shop-revenue-by-card-brand": "90d1d322da6c976c",
  "shop-orders-per-audit-kind": "09db41661051679a",
  "shop-eu-revenue-filter": "bac25af93e35334d",
  "shop-segment-category-matrix": "8d089a0ad69cf7c8",
  "shop-relation-name-injection": "5d1087a33531b721",
  "shop-order-count-no-join": "a798d47a07e067da",
  "chat-join-add-widget": "9d3ff6a3983e7d2d",
  "chat-join-replace-selected": "b5659f5bf05ac8a6",
};

/**
 * prompt-rules-mixed-value-and-entities: with its rules the shop schema no longer fits the budget, so these shop cases run table selection. Each of their
 * scripted files gained a selection answer as its first response; the rest of the file is unchanged. A change of this list is a change of the guard.
 */
const SHOP_SELECTS = [
  "shop-revenue-by-region", "shop-top-customers-table", "shop-revenue-by-category", "shop-avg-customer-age-by-status", "shop-orders-by-city-ambiguous",
  "shop-headcount-per-manager", "shop-customer-order-totals", "shop-revenue-by-card-brand", "shop-orders-per-audit-kind", "shop-eu-revenue-filter",
  "shop-segment-category-matrix", "shop-relation-name-injection", "shop-order-count-no-join",
];
const SHOP_CLARIFIES: Record<string, string[]> = {
  "shop-orders-by-city-ambiguous": ["orders", "addresses"],
  "shop-revenue-by-card-brand": ["orders", "cards"],
  "shop-orders-per-audit-kind": ["orders", "audit_events"],
};
const sha16 = (b: Buffer | string): string => createHash("sha256").update(b).digest("hex").slice(0, 16);
const file = (id: string): Buffer => readFileSync(new URL(`../scripted/${id}.json`, import.meta.url));

describe("the seeds that fit are unchanged by table selection: crm, infra and helpdesk", () => {
  /** Cases of these seeds added after the hashes were recorded (prompt-rules-mixed-value-and-entities); they are not part of the guarded 74. */
  const ADDED_LATER = ["chat-average-value-asks", "crm-won-amount-per-customer"];
  const fits = (d: string) => d === "crm" || d === "infra" || d === "helpdesk";
  const cases = evalCases.filter((c) => fits(c.dataset));
  const older = cases.filter((c) => !ADDED_LATER.includes(c.id));
  it("the 74 older cases keep their scripted files byte for byte", () => {
    expect(older).toHaveLength(74);
    expect(older.map((c) => c.id).sort()).toEqual(Object.keys(SIMPLE_HASHES).filter((id) => fits(evalCases.find((c) => c.id === id)!.dataset)).sort());
    for (const c of older) expect(sha16(file(c.id)), c.id).toBe(SIMPLE_HASHES[c.id]);
  });
  it("the offline run passes them with no select@1 and no selection in any case", async () => {
    const r = await runEvals({ cases, provider: scriptedProviderForCase });
    expect(r.summary).toMatchObject({ total: 76, passed: 76 });
    expect(r.promptVersions).not.toContain("select@1");
    for (const c of r.cases) expect(c, c.id).not.toHaveProperty("selection");
  });
});

describe("the shop selects where its schema no longer fits", () => {
  const shop = evalCases.filter((c) => c.dataset === "shop");
  it("the list: the shop cases that are not chat turns; the chat turns fit the chat budget and keep their files", () => {
    expect(shop.filter((c) => !c.chat).map((c) => c.id).sort()).toEqual([...SHOP_SELECTS].sort());
    for (const c of shop.filter((x) => x.chat && SIMPLE_HASHES[x.id])) expect(sha16(file(c.id)), c.id).toBe(SIMPLE_HASHES[c.id]);
  });
  it("each file gained only a selection answer of tables, first; the rest is byte for byte the recorded file", () => {
    for (const id of SHOP_SELECTS) {
      const text = file(id).toString();
      const lines = text.split("\n");
      const selection = JSON.parse(JSON.parse(lines[2]!.trim().replace(/,$/, "")) as string) as { tables: string[] };
      expect(Object.keys(selection), id).toEqual(["tables"]);
      if (SHOP_CLARIFIES[id]) expect(selection.tables, id).toEqual(SHOP_CLARIFIES[id]);
      expect(sha16([...lines.slice(0, 2), ...lines.slice(3)].join("\n")), id).toBe(SIMPLE_HASHES[id]);
    }
  });
  it("the offline run passes every shop case; the list selects by the model, the others do not select", async () => {
    const r = await runEvals({ cases: shop, provider: scriptedProviderForCase });
    expect(r.summary).toMatchObject({ total: 16, passed: 16 });
    expect(r.promptVersions).toContain("select@1");
    for (const c of r.cases) {
      if (!SHOP_SELECTS.includes(c.id)) { expect(c, c.id).not.toHaveProperty("selection"); continue; }
      const s = (c as unknown as { selection: { runs: number; via: Record<string, number> } }).selection;
      expect(s.via["model"], c.id).toBe(s.runs);
    }
    // the cases scripted as a clarification ask in step 2, with the tables of the request in its schema
    for (const id of Object.keys(SHOP_CLARIFIES)) expect(r.cases.find((c) => c.id === id)!.result, id).toBe("clarification");
  });
});
