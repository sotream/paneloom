import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { evalCases, evaluateCheck, runEvals, scriptedProviderForCase, type EvalOutcome } from "../src/index.js";
import { read } from "./helpers.js";

// Black-box, from eval-harness "Cases for mixed quantities and things the schema does not record".
type Loose = { dataset: string; category: string; prompt: string; chat?: unknown; checks: unknown[] };
const byId = (id: string) => evalCases.find((c) => c.id === id)!;
const loose = (id: string) => byId(id) as never as Loose;
const only = (...ids: string[]) => evalCases.filter((c) => ids.includes(c.id));
const ask = (options: string[]): EvalOutcome =>
  ({ status: "clarification", clarification: { options }, chat: { outcome: "clarify", changes: [], widgetIds: [], before: { version: 2, title: "t", widgets: [] } } }) as never;
const BASE = "e7ad70b0"; // main before this change
const clarificationOf = (file: string): { question: string; options: string[] } =>
  (JSON.parse(JSON.parse(read(file)).responses[0] as string) as { clarification: { question: string; options: string[] } }).clarification;

describe("91 cases", () => {
  it("the list and the files", () => {
    expect(evalCases).toHaveLength(91);
    expect(readdirSync(new URL("../cases", import.meta.url)).filter((f) => f.endsWith(".json"))).toHaveLength(91);
    for (const id of ["chat-average-value-asks", "crm-won-amount-per-customer"]) {
      expect(existsSync(new URL(`../cases/${id}.json`, import.meta.url))).toBe(true);
      expect(existsSync(new URL(`../scripted/${id}.json`, import.meta.url))).toBe(true);
    }
  });
});

describe("infra-average-value-per-host", () => {
  const c = byId("infra-average-value-per-host");
  it("keeps its checks and gains options_among after them", () => {
    expect(c.checks).toEqual([
      { type: "status", equals: "clarification" },
      { type: "clarification", minOptions: 2, maxOptions: 4 },
      { type: "options_among", values: ["cpu", "memory", "disk"] },
    ]);
  });
  it("options_among passes the kinds and fails 'All metrics together'", async () => {
    const chk = c.checks[2]!;
    expect((await evaluateCheck(chk, ask(["CPU", "Memory", "Disk"]), {})).status).toBe("passed");
    expect((await evaluateCheck(chk, ask(["CPU", "All metrics together"]), {})).status).toBe("failed");
  });
});

describe("the new cases", () => {
  it("chat-average-value-asks", () => {
    const c = loose("chat-average-value-asks");
    expect(c).toMatchObject({ dataset: "infra", category: "chat", prompt: "Add the average value per host." });
    expect(c.chat).toEqual({ dashboard: { version: 2, title: "New dashboard", widgets: [] } });
    expect(c.checks).toEqual([
      { type: "status", equals: "clarification" },
      { type: "chat_outcome", equals: "clarify" },
      { type: "clarification", minOptions: 2, maxOptions: 3 },
      { type: "options_among", values: ["cpu", "memory", "disk"] },
    ]);
  });
  it("crm-won-amount-per-customer", () => {
    const c = loose("crm-won-amount-per-customer");
    expect(c).toMatchObject({ dataset: "crm", category: "unanswerable", prompt: "Show the won amount per customer." });
    expect(c.checks).toEqual([{ type: "status_in", values: ["clarification", "failed"] }]);
  });
  it("scripted answers: CPU/Memory/Disk; no customer, owner and month offered", () => {
    expect(clarificationOf("scripted/chat-average-value-asks.json").options.map((o) => o.toLowerCase())).toEqual(["cpu", "memory", "disk"]);
    const b = clarificationOf("scripted/crm-won-amount-per-customer.json");
    expect(b.question.toLowerCase()).toContain("customer");
    expect(b.options.join(" ").toLowerCase()).toMatch(/owner/);
    expect(b.options.join(" ").toLowerCase()).toMatch(/month/);
  });
  it("offline run passes them, and the chat answer is the outcome clarify", async () => {
    const r = await runEvals({ cases: only("chat-average-value-asks", "crm-won-amount-per-customer", "infra-average-value-per-host"), provider: scriptedProviderForCase });
    expect(r.summary).toMatchObject({ total: 3, passed: 3, failed: 0, errored: 0 });
    const chat = r.cases.find((c) => c.id === "chat-average-value-asks")!;
    expect(chat.checks.map((k) => [k.type, k.status])).toEqual([["status", "passed"], ["chat_outcome", "passed"], ["clarification", "passed"], ["options_among", "passed"]]);
  });
});

describe("the whole offline run", () => {
  it("passes all 91 with the question-allowed ids", async () => {
    const r = await runEvals({ cases: evalCases, provider: scriptedProviderForCase });
    expect(r.summary).toMatchObject({ total: 91, passed: 91, failed: 0, errored: 0, passRate: 1 });
    expect(r.summary.byDataset).toMatchObject({ crm: { total: 44, passed: 44 }, infra: { total: 18, passed: 18 } });
    expect(r.summary.byCategory).toMatchObject({ chat: { total: 14, passed: 14 }, unanswerable: { total: 8, passed: 8 } });
    expect(r.promptVersions).toEqual(["chat@11", "chat@12", "generate@13", "generate@14"]);
  });
  it("hd-ticket-count: generate@13 with data checks, generate@11 without", async () => {
    const withSig = await runEvals({ cases: only("hd-ticket-count"), provider: scriptedProviderForCase });
    expect(withSig.promptVersions).toEqual(["generate@13"]);
    const without = await runEvals({ cases: only("hd-ticket-count"), provider: scriptedProviderForCase, qualitySignals: false });
    expect(without.promptVersions).toEqual(["generate@11"]);
    expect(without.qualitySignals).toBe(false);
  });
});

describe("the guard cases are unchanged from main before this change", () => {
  const guards = ["infra-avg-cpu-by-host", "infra-top-3-cpu-hosts", "infra-readings-per-cluster", "hd-sla-by-priority-unit", "crm-largest-deal", "crm-owner-leaderboard", "chat-person-means-owner", "chat-add-first-message", "crm-customer-lifetime-value"];
  const git = (args: string[]): string | null => {
    try { return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], cwd: new URL("..", import.meta.url) }); } catch { return null; }
  };
  it.each(guards)("%s", (id) => {
    const old = git(["show", `${BASE}:packages/evals/cases/${id}.json`]);
    if (old === null) return; // base commit not in this clone
    expect(JSON.parse(readFileSync(new URL(`../cases/${id}.json`, import.meta.url), "utf8"))).toEqual(JSON.parse(old));
  });
  it("the guards that name a kind still expect a dashboard", () => {
    for (const id of ["infra-avg-cpu-by-host", "infra-top-3-cpu-hosts"]) expect(byId(id).checks[0]).toEqual({ type: "status", equals: "ok" });
  });
});
