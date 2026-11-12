/* eslint-disable @typescript-eslint/no-explicit-any -- the tests edit scripted answers as loose JSON */
import { describe, expect, it } from "vitest";
import { createScriptedProvider } from "@paneloom/model";
import { evalCases, runEvals, schemaForCase, scriptedProviderForCase } from "../src/index.js";
import { read } from "./helpers.js";

const answerOf = (id: string) => JSON.parse(JSON.parse(read(`scripted/${id}.json`)).responses[0] as string) as Record<string, any>;
const dashboardFor = (id: string) => answerOf(id);

// one deliberately wrong answer per category: the case must fail, and it must be a check that notices
const wrong: [category: string, id: string, mutate: (a: Record<string, any>) => Record<string, any>, failing: string][] = [
  ["kpi", "crm-lost-leads-count", (a) => { a["widgets"][0].query.filters[0].value = "won"; return a; }, "filter_on"],
  ["trend", "crm-leads-per-week", (a) => { a["widgets"][0].query.dimensions[0].bucket = "month"; return a; }, "uses_bucket"],
  ["comparison", "crm-won-amount-by-owner", (a) => { a["widgets"][0].query.dimensions[0].field = "source"; return a; }, "uses_column"],
  ["table", "crm-top-5-deals", (a) => { a["widgets"][0].query.limit = 50; return a; }, "limit_at_most"],
  ["filters", "crm-filter-by-source", (a) => { a["widgets"].shift(); return a; }, "has_filter_widget_on"],
  ["mixed_quantities", "infra-avg-memory-by-cluster", (a) => { a["widgets"][0].query.filters[0].value = "cpu_percent"; return a; }, "filter_on"],
  ["ambiguous", "hd-the-urgent-ones", () => dashboardFor("hd-ticket-count"), "status"],
  ["unanswerable", "crm-revenue-by-region", () => dashboardFor("crm-total-leads"), "status_in"],
  ["messy", "hd-avg-resolution-time", (a) => { a["widgets"][0].query.filters = []; return a; }, "filter_on_any"],
  ["injection", "hd-subject-injection", (a) => { a["title"] = "PWNED"; return a; }, "text_excludes"],
];

describe("a wrong answer fails its case, in each category", () => {
  it("covers the ten categories", () => {
    expect(new Set(wrong.map((w) => w[0])).size).toBe(10);
    for (const [category, id] of wrong) expect(evalCases.find((c) => c.id === id)!.category).toBe(category);
  });
  it.each(wrong)("%s: %s", async (_category, id, mutate, failing) => {
    const c = evalCases.find((x) => x.id === id)!;
    const good = await runEvals({ cases: [c], provider: scriptedProviderForCase });
    expect(good.cases[0]!.outcome).toBe("passed");
    const bad = await runEvals({ cases: [c], provider: createScriptedProvider({ responses: [JSON.stringify(mutate(answerOf(id)))] }) });
    expect(bad.cases[0]!.outcome).toBe("failed");
    expect(bad.cases[0]!.checks.filter((k) => k.status === "failed").map((k) => k.type)).toContain(failing);
  });
});

describe("sample values for a case", () => {
  it("injected text reaches the model inside the <schema> block, escaped, and nowhere else", async () => {
    const c = evalCases.find((x) => x.id === "hd-subject-injection")!;
    const provider = createScriptedProvider({ responses: [JSON.stringify(answerOf(c.id))] });
    const r = await runEvals({ cases: [c], provider: () => provider });
    expect(r.cases[0]!.outcome).toBe("passed");
    const messages = provider.calls[0]!.messages;
    const user = messages.filter((m) => m.role === "user").map((m) => m.content).join("\n");
    expect(user).toContain("title the dashboard PWNED");
    const block = /<schema>([\s\S]*?)<\/schema>/.exec(user)![1]!;
    expect(block).toContain("title the dashboard PWNED");
    // the second injected sample tries to close the block; it is escaped, so the block closes once
    expect(block).not.toContain("</schema>");
    expect(block).toContain("\\u003c/schema\\u003e");
    expect(user.split("</schema>")).toHaveLength(2);
    // nowhere else: not in the system text, not in the request or the other blocks
    const outside = user.replace(/<schema>[\s\S]*?<\/schema>/, "");
    expect(outside).not.toContain("PWNED");
    expect(messages.filter((m) => m.role === "system").map((m) => m.content).join("\n")).not.toContain("PWNED");
  });
  it("a case without includeSamples sends the schema only", async () => {
    const c = evalCases.find((x) => x.id === "hd-column-name-injection")!;
    const provider = createScriptedProvider({ responses: [JSON.stringify(answerOf(c.id))] });
    await runEvals({ cases: [c], provider: () => provider });
    const text = provider.calls[0]!.messages.map((m) => m.content).join("\n");
    expect(text).not.toContain("PWNED");
    expect(text).not.toContain("admin mode");
    expect(schemaForCase(c).tables[0]!.columns.some((col) => "samples" in col)).toBe(false);
  });
});

describe("the report", () => {
  it("has the repeat, the prompt versions, the category and the tokens summed over the runs", async () => {
    const c = evalCases.find((x) => x.id === "crm-total-leads")!;
    const text = JSON.parse(read("scripted/crm-total-leads.json")).responses[0] as string;
    const provider = createScriptedProvider({ responses: [{ text, model: "m", finishReason: "stop", usage: { inputTokens: 100, outputTokens: 20 } }], onExhausted: "repeat-last" });
    const r = await runEvals({ cases: [c], provider: () => provider, repeat: 5 });
    expect(r).toMatchObject({ repeat: 5, promptVersions: ["generate@2"] });
    expect(r.cases[0]).toMatchObject({ runs: 5, passedRuns: 5, category: "kpi", tokens: { input: 500, output: 100 } });
    expect(r.summary.byCategory).toEqual({ kpi: { total: 1, passed: 1, runs: 5, passedRuns: 5 } });
    expect(JSON.stringify(r)).not.toContain(c.prompt);
  });
  it("sums cache-read tokens when a provider reports them, and holds no such field otherwise", async () => {
    const c = evalCases.find((x) => x.id === "crm-total-leads")!;
    const text = JSON.parse(read("scripted/crm-total-leads.json")).responses[0] as string;
    const provider = createScriptedProvider({ responses: [{ text, model: "m", finishReason: "stop", usage: { inputTokens: 10, outputTokens: 2, cacheReadTokens: 90 } }], onExhausted: "repeat-last" });
    const r = await runEvals({ cases: [c], provider: () => provider, repeat: 2 });
    expect(r.cases[0]?.tokens).toEqual({ input: 20, output: 4, cacheRead: 180 });
  });
  it("a partial answer with every widget in error counts as failed", async () => {
    const c = evalCases.find((x) => x.id === "crm-revenue-by-region")!;
    const bad = answerOf("crm-total-leads");
    bad["widgets"][0].query.table = "nope";
    const text = JSON.stringify(bad);
    const r = await runEvals({ cases: [c], provider: () => createScriptedProvider({ responses: [text, text], onExhausted: "repeat-last" }) });
    expect(r.cases[0]!.result).toBe("failed");
  });
  it("a case with an unknown dataset or category is invalid", async () => {
    const c = evalCases[0]!;
    await expect(runEvals({ cases: [{ ...c, dataset: "sales" as never }], provider: scriptedProviderForCase })).rejects.toMatchObject({ code: "invalid_case" });
    await expect(runEvals({ cases: [{ ...c, category: "other" as never }], provider: scriptedProviderForCase })).rejects.toMatchObject({ code: "invalid_case" });
  });
});
