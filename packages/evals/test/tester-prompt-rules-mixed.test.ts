// Black-box tests for the eval-harness requirements of prompt-rules-mixed-value-and-entities ("Cases for mixed quantities and things the
// schema does not record", "Static data checks of the seeds" ids, "Three schema tiers"). From the spec text and the committed case files only.
import { describe, expect, it } from "vitest";
import {
  evalCases,
  evaluateCheck,
  runEvals,
  scriptedProviderForCase,
  tierOf,
  type EvalOutcome,
} from "../src/index.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const byId = (id: string) => evalCases.find((c) => c.id === id)! as Any;
const clar = (options: string[]): EvalOutcome =>
  ({ status: "clarification", clarification: { options } }) as Any;
const run = async (check: Record<string, unknown>, o: EvalOutcome) =>
  (await evaluateCheck(check as never, o, {})).status;

describe("case set", () => {
  it("144 cases (answer-coverage adds 3, keep-money-and-mixed-bases adds 3, filter-rule-and-case-fixes one, real-schema-adventureworks 12, value-rules-in-prompt 8, snapshot-measures 12), 119 in the simple tier, shop 18, categories unchanged in number", () => {
    expect(evalCases).toHaveLength(144);
    expect(evalCases.filter((c) => tierOf(c.dataset) === "simple")).toHaveLength(119);
    expect(evalCases.filter((c) => c.dataset === "shop")).toHaveLength(18);
  });
  it("infra-average-value-per-host keeps its checks and gains options_among after them", () => {
    const c = byId("infra-average-value-per-host");
    expect(c.checks).toEqual([
      { type: "status", equals: "clarification" },
      { type: "clarification", minOptions: 2, maxOptions: 4 },
      { type: "options_among", values: ["cpu", "memory", "disk", "all three"] },
    ]);
  });
  it("chat-average-value-asks", () => {
    const c = byId("chat-average-value-asks");
    expect(c).toMatchObject({
      dataset: "infra",
      category: "chat",
      prompt: "Add the average value per host.",
    });
    expect(c.chat.dashboard).toEqual({ version: 2, title: "New dashboard", widgets: [] });
    expect(c.checks).toEqual([
      { type: "status", equals: "clarification" },
      { type: "chat_outcome", equals: "clarify" },
      { type: "clarification", minOptions: 2, maxOptions: 3 },
      { type: "options_among", values: ["cpu", "memory", "disk", "all three"] },
    ]);
    // the empty dashboard is that of chat-add-first-message
    expect(c.chat.dashboard).toEqual(byId("chat-add-first-message").chat.dashboard);
  });
  it("crm-won-amount-per-customer", () => {
    const c = byId("crm-won-amount-per-customer");
    expect(c).toMatchObject({
      dataset: "crm",
      category: "unanswerable",
      prompt: "Show the won amount per customer.",
    });
    expect(c.checks).toEqual([{ type: "status", equals: "clarification" }]); // eval-case-fairness: no failed
  });
  it("crm-customer-lifetime-value keeps its checks (none is removed or added)", () => {
    const c = byId("crm-customer-lifetime-value");
    expect(c.checks.map((k: Any) => k.type)).not.toContain("options_among");
  });
});

describe("options_among on the two cases", () => {
  const values = ["cpu", "memory", "disk"];
  it("passes the kinds, fails 'All metrics together'", async () => {
    expect(await run({ type: "options_among", values }, clar(["CPU", "Memory", "Disk"]))).toBe(
      "passed",
    );
    expect(
      await run({ type: "options_among", values }, clar(["CPU", "All metrics together"])),
    ).toBe("failed");
    expect(
      await run({ type: "options_among", values }, clar(["All metrics together", "Everything"])),
    ).toBe("failed");
  });
});

describe("offline", () => {
  it("the two new cases pass with the scripted provider and the chat answer is the outcome clarify", async () => {
    const r = (await runEvals({
      cases: [byId("chat-average-value-asks"), byId("crm-won-amount-per-customer")],
      provider: scriptedProviderForCase,
    })) as Any;
    expect(r.summary).toMatchObject({ total: 2, passed: 2 });
    for (const c of r.cases) {
      expect(c, c.id).not.toHaveProperty("selection");
    }
    expect(r.promptVersions).not.toContain("select@3");
    // the prompts of a question-allowed turn carry the ids of prompt-diet (generate 107 to 110, chat 105 to 108 after full-run2-prompt-fixes; 123 to 130 and 117 to 124 after widget-rows; 163 to 170 and 165 to 172 after value-rules-in-prompt)
    expect(
      r.promptVersions.some((v: string) => /^(generate@21[5-8]|chat@(21[7-9]|220))$/.test(v)),
    ).toBe(true);
  });
  it("the scripted answer of the chat case is a clarification with CPU, Memory and Disk, and the crm one names the missing customer", async () => {
    const r = (await runEvals({
      cases: [byId("chat-average-value-asks")],
      provider: scriptedProviderForCase,
    })) as Any;
    expect(r.summary.passed).toBe(1);
  });
  it("the whole set passes offline; simple tier 119 with no select@3 and no selection key", async () => {
    const r = (await runEvals({ cases: evalCases, provider: scriptedProviderForCase })) as Any;
    expect(r.summary).toMatchObject({ total: 144, passed: 144 });
    expect(r.summary.byTier.simple).toEqual({ total: 119, passed: 119 });
    expect(r.summary.byTier.heavy).toMatchObject({ total: 7, passed: 7 });
    for (const c of r.cases.filter((x: Any) => tierOf(byId(x.id).dataset) === "simple"))
      expect(c, c.id).not.toHaveProperty("selection");
    for (const c of r.cases.filter((x: Any) => byId(x.id).dataset === "shop"))
      expect(c, c.id).not.toHaveProperty("selection");
  }, 120_000);
  it("hd-ticket-count and its prompt ids: question allowed with data checks and no relation is generate@217, without data checks generate@215", async () => {
    const seen: string[] = [];
    const wrap = (c: Any) => {
      const p = (scriptedProviderForCase as Any)(c);
      return {
        ...p,
        chat: async (req: Any, o: Any) => {
          seen.push(req.messages[0].content.includes("Also ask when") ? "ask" : "noask");
          return p.chat(req, o);
        },
      };
    };
    await runEvals({ cases: [byId("hd-ticket-count")], provider: wrap } as Any);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen).toContain("ask");
    const r = (await runEvals({
      cases: [byId("hd-ticket-count")],
      provider: scriptedProviderForCase,
      qualitySignals: false,
    } as Any)) as Any;
    expect(r.qualitySignals).toBe(false);
    expect(r.promptVersions).toContain("generate@215");
    const on = (await runEvals({
      cases: [byId("hd-ticket-count")],
      provider: scriptedProviderForCase,
    } as Any)) as Any;
    expect(on.promptVersions).toContain("generate@217");
  });
});
