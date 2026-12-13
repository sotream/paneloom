import { describe, expect, it } from "vitest";
import { evalCases, evaluateCheck, runEvals, scriptedProviderForCase, schemaForCase, type EvalOutcome } from "../src/index.js";
import { EXAMPLE_DASHBOARD, clone } from "./helpers.js";

// value-rules-in-prompt, eval-harness: the three checks, the prompt checks, and the rules on the prompt's schema.
const widget = (patch: Record<string, unknown>): EvalOutcome => {
  const d = clone(EXAMPLE_DASHBOARD);
  Object.assign(d.widgets[0]!, patch);
  return { status: "ok", dashboard: d, widgets: d.widgets.map(() => ({ status: "ok" as const })) };
};
const run = async (check: Record<string, unknown>, o: EvalOutcome) => (await evaluateCheck(check as never, o, {})).status;
const withFilter = (value: unknown, op = "eq") => widget({ query: { ...EXAMPLE_DASHBOARD.widgets[0]!.query, filters: [{ field: "stage", op, value }] } });

describe("value_filter_uses_name", () => {
  const check = { type: "value_filter_uses_name", column: "stage", name: "Won" };
  it("passes for the name, fails for another spelling, a list with one, and no filter at all", async () => {
    expect(await run(check, withFilter("Won"))).toBe("passed");
    expect(await run(check, withFilter("won"))).toBe("failed");
    expect(await run(check, withFilter(["Won", "WON"], "in"))).toBe("failed");
    expect(await run(check, withFilter(["Won"], "in"))).toBe("passed");
    expect(await run(check, widget({}))).toBe("failed");
  });
});

describe("no_spelling_assumption and spelling_assumption_has_column", () => {
  const no = { type: "no_spelling_assumption", column: "stage" };
  const has = { type: "spelling_assumption_has_column" };
  const bad = "Stage spellings are counted apart.";
  it("an assumption about the spellings of the column fails, unless its entry names the column", async () => {
    expect(await run(no, widget({ assumptions: [bad] }))).toBe("failed");
    expect(await run(no, widget({ assumptions: ["Counts leads.", bad], spellings: [{ assumption: 1, column: "stage" }] }))).toBe("passed");
    expect(await run(no, widget({ assumptions: ["Counts leads."] }))).toBe("passed");
    expect(await run(no, widget({ assumptions: ["Spelling variants are merged."] }))).toBe("passed"); // names no column of the rule: not about it
    expect(await run(no, widget({ assumptions: ["Stage spelling variants are merged."] }))).toBe("failed");
    expect(await run(no, widget({ assumptions: ["City spelling variants are merged."], spellings: [{ assumption: 0, column: "city" }] }))).toBe("passed"); // an entry for another column
    expect(await run(no, widget({ assumptions: ["Spelling variants are merged."], spellings: [{ assumption: 0, column: "stage" }] }))).toBe("passed");
  });
  it("row and priority sentences are not about spellings; a sentence naming the rule's value is", async () => {
    const status = { type: "no_spelling_assumption", column: "status", name: "Open" };
    expect(await run(status, widget({ assumptions: ["Each row is one ticket as stored."] }))).toBe("passed");
    expect(await run(status, widget({ assumptions: ["Priority is shown as stored."] }))).toBe("passed");
    expect(await run(status, widget({ assumptions: ["Counts tickets, including every spelling counted as Open."] }))).toBe("failed");
    expect(await run(status, widget({ assumptions: ["Status values are used as stored."] }))).toBe("failed"); // taken as stored
    expect(await run({ type: "spelling_assumption_has_column" }, widget({ assumptions: ["Priority is shown as stored."] }))).toBe("failed");
  });
  it("every assumption about spellings needs an entry", async () => {
    expect(await run(has, widget({ assumptions: [bad] }))).toBe("failed");
    expect(await run(has, widget({ assumptions: [bad], spellings: [{ assumption: 0, column: "stage" }] }))).toBe("passed");
    expect(await run(has, widget({ assumptions: ["Counts leads."] }))).toBe("passed");
  });
});

describe("prompt_has and prompt_lacks", () => {
  const o = { ...widget({}), prompts: ["system\nuser \"merged\":true", "second Berlin"] };
  it("read the first prompt and every prompt", async () => {
    expect(await run({ type: "prompt_has", contains: '"merged":true' }, o)).toBe("passed");
    expect(await run({ type: "prompt_has", contains: "Berlin" }, o)).toBe("failed");
    expect(await run({ type: "prompt_lacks", needles: ["Berlin"] }, o)).toBe("failed");
    expect(await run({ type: "prompt_lacks", needles: ["Kyiv"] }, o)).toBe("passed");
  });
});

describe("the rules on the schema of a case", () => {
  const byId = (id: string) => evalCases.find((c) => c.id === id)!;
  const cols = (id: string, table: string) => schemaForCase(byId(id)).tables.find((t) => t.name === table)!.columns;
  it("the name where the column carries values, true for a city, nothing for a hidden column, nothing for a case without rules", () => {
    expect(cols("rules-filter-by-name", "tickets").find((c) => c.name === "status")!.merged).toEqual(["Open"]);
    expect(cols("rules-city-flag-only", "addresses").find((c) => c.name === "city")!.merged).toBe(true);
    expect(cols("rules-hidden-column", "tickets").find((c) => c.name === "requester")!.redacted).toBe(true);
    expect(JSON.stringify(schemaForCase(byId("hd-tickets-by-status")))).not.toContain("merged");
  });
  it("the first prompt of each rule case, and no spelling in any message", async () => {
    const sent = new Map<string, string[]>();
    await runEvals({
      cases: evalCases.filter((c) => c.id.startsWith("rules-")),
      provider: (c) => {
        const p = scriptedProviderForCase(c);
        return { ...p, chat: (q, o) => { sent.set(c.id, [...(sent.get(c.id) ?? []), q.messages.map((m) => m.content).join("\n")]); return p.chat(q, o); } };
      },
    });
    const all = (id: string) => sent.get(id)!.join("\n");
    expect(all("rules-filter-by-name")).toContain('"values":["Closed","OPEN ","Open","closed","open","pending"],"merged":["Open"]');
    expect(all("rules-name-not-in-values")).toContain('"merged":["Unresolved"]');
    expect(all("rules-city-flag-only")).toContain('"merged":true');
    for (const [id, words] of [["rules-city-flag-only", ["Berlin", "berlin "]], ["rules-hidden-column", ["Customer contact", "user1@example.test", "requester"]]] as const) for (const w of words) expect(all(id), `${id} ${w}`).not.toContain(w);
    expect(all("rules-no-rule-spelling-assumption")).not.toMatch(/"merged":(\[|true)/);
  });
});
