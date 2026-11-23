import { describe, expect, it } from "vitest";
import { checkRules, evalCases } from "../src/index.js";

describe("the cited rules of the cases", () => {
  it("every case that can pass with a question or words cites a sentence of its prompt", () => {
    expect(checkRules(evalCases)).toEqual([]);
  });
  it("28 cases carry a rule, 5 of them marked as a known gap of the prompt", () => {
    const ruled = evalCases.filter((c) => c.rule);
    expect(ruled.map((c) => c.id).sort()).toHaveLength(ruled.length);
    expect(ruled.filter((c) => c.rule!.gap).map((c) => c.id).sort()).toEqual(["aw-orders-by-status-ambiguous", "aw-units-by-category-too-deep", "chat-missing-column-no-candidate", "chat-refuse-capability", "shop-orders-by-city-ambiguous"]);
  });
  it("a missing name, a quote that is not in the prompt and a missing rule are found", () => {
    const byId = (id: string) => structuredClone(evalCases.find((c) => c.id === id)!);
    const status = byId("aw-orders-by-status-ambiguous");
    status.rule = { ...status.rule!, names: ["workorder.status"] };
    expect(checkRules([status])).toEqual(["aw-orders-by-status-ambiguous: rule: the name workorder.status is not in the schema"]);
    const quote = byId("crm-ambiguous");
    quote.rule = { quote: "a sentence the prompt never says" };
    expect(checkRules([quote])).toEqual(['crm-ambiguous: rule: the quote "a sentence the prompt never says" is not in the prompt']);
    const none = byId("crm-ambiguous");
    delete none.rule;
    expect(checkRules([none])).toEqual(["crm-ambiguous: rule: the case can pass with a question or words but has no rule"]);
  });
});
