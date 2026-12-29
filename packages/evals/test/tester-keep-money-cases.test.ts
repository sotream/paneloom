// Black-box tests of keep-money-and-mixed-bases (#1259) for the eval side: the three cases of task 2.1, written from the model-prompt scenarios
// (sales with returns, VAT flag, first response time).
import { describe, expect, it } from "vitest";
import { evalCases, runEvals, scriptedProviderForCase } from "../src/index.js";

const byId = (id: string) => evalCases.find((c) => c.id === id)!;
const IDS = ["billing-total-keeps-returns", "billing-total-vat-mix", "hd-first-response-by-channel"];

describe("the three cases", () => {
  it("check what the scenarios say", () => {
    expect(byId(IDS[0]!).checks).toContainEqual({ type: "no_filter_on", field: "amount" });
    expect(byId(IDS[1]!).checks).toContainEqual({ type: "status", equals: "clarification" });
    expect(byId(IDS[2]!).checks).toContainEqual({ type: "no_filter_on", field: "first_response_minutes" });
  });
  it("pass with their scripted answers", async () => {
    const r = await runEvals({ cases: IDS.map(byId), provider: scriptedProviderForCase });
    expect(r.summary).toMatchObject({ total: 3, passed: 3, failed: 0, errored: 0 });
  });
  it("no_filter_on fails when the query filters the field", async () => {
    const c = byId(IDS[2]!);
    const r = await runEvals({
      cases: [{ ...c, checks: [{ type: "no_filter_on", field: "first_response_minutes" }] }],
      provider: () => {
        const p = scriptedProviderForCase(c);
        const chat = p.chat.bind(p);
        return {
          ...p,
          chat: async (q, o) => {
            const a = await chat(q, o);
            return { ...a, text: a.text.replace('"filters":[]', '"filters":[{"field":"first_response_minutes","op":"gte","value":0}]') };
          },
        };
      },
    });
    expect(r.summary).toMatchObject({ total: 1, passed: 0 });
  });
});
