import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createScriptedProvider } from "@paneloom/model";
import {
  evalCases,
  runEvals,
  scriptedProviderForCase,
  tierOf,
  type EvalCase,
} from "../src/index.js";

/*
 * Black-box tests of value-rules-in-prompt, eval-harness "Cases with value rules" (docs/model.md "Value rules in a case"), written by the tester
 * from the spec text only; offline (scripted provider), no billed call. The execute-mode scenario is in tester-value-rules-evals.integration.test.ts.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const IDS = [
  "rules-filter-by-name",
  "rules-group-by-column",
  "rules-no-assumption",
  "rules-chat-add-widget",
  "rules-no-rule-spelling-assumption",
  "rules-city-flag-only",
  "rules-hidden-column",
  "rules-name-not-in-values",
];
const byId = (id: string): Any => structuredClone(evalCases.find((c) => c.id === id)!);
const stored = (id: string): string[] =>
  JSON.parse(readFileSync(new URL(`../scripted/${id}.json`, import.meta.url), "utf8")).responses;
const scripted = (responses: string[]) => () =>
  createScriptedProvider({ responses: responses as never, onExhausted: "repeat-last" });
const run = async (c: EvalCase, responses: string[]) =>
  ((await runEvals({ cases: [c], provider: scripted(responses) })) as Any).cases[0];
const check = (c: Any, type: string) => c.checks.find((k: Any) => k.type === type);
const verdict = (k: Any) => {
  const s = String(
    k.status ?? k.result ?? (k.passed === true ? "pass" : k.passed === false ? "fail" : ""),
  );
  return s.startsWith("pass") ? "pass" : s.startsWith("fail") ? "fail" : s;
};
/** The stored answer of a case with a function applied to its widgets. */
const alter = (id: string, f: (w: Any, d: Any) => void): string[] =>
  stored(id).map((r) => {
    const d = JSON.parse(r);
    for (const w of d.widgets ?? []) f(w, d);
    return JSON.stringify(d);
  });
const typesOf = (id: string) => byId(id).checks.map((k: Any) => k.type);

describe("the eight cases", () => {
  it("exist, once each, with a scripted answer", () => {
    for (const id of IDS) {
      expect(
        evalCases.filter((c) => c.id === id),
        id,
      ).toHaveLength(1);
      expect(() => stored(id), id).not.toThrow();
    }
  });
  it("use the helpdesk and the shop seeds and the categories chat and filters", () => {
    for (const id of IDS) expect(["helpdesk", "shop"], id).toContain(byId(id).dataset);
    expect(byId("rules-chat-add-widget").dataset).toBe("shop");
    expect(byId("rules-chat-add-widget").category).toBe("chat");
    // spec: "the categories `chat` and `filter`"; the repository's name for the second category is "filters"
    for (const id of IDS.filter((i) => i !== "rules-chat-add-widget"))
      expect(byId(id).category, id).toMatch(/^filters?$/);
  });
  it("are in the simple tier", () => {
    for (const id of IDS) expect(tierOf(byId(id).dataset), id).toBe("simple");
  });
  it("carry valueRules as [{ table, column, name, values }], and the guard case none", () => {
    for (const id of IDS.filter((i) => i !== "rules-no-rule-spelling-assumption")) {
      const rules = byId(id).valueRules;
      expect(Array.isArray(rules) && rules.length >= 1, id).toBe(true);
      for (const r of rules) {
        expect(typeof r.table).toBe("string");
        expect(typeof r.column).toBe("string");
        expect(typeof r.name).toBe("string");
        expect(Array.isArray(r.values) && r.values.length >= 1).toBe(true);
      }
    }
    expect(byId("rules-no-rule-spelling-assumption").valueRules).toBeUndefined();
  });
  it("the rules of the spec: status Open over Open, open, 'OPEN '; a person-typed name Unresolved over open, new", () => {
    for (const id of ["rules-filter-by-name", "rules-group-by-column", "rules-no-assumption"]) {
      expect(byId(id).valueRules).toEqual([
        expect.objectContaining({
          column: "status",
          name: "Open",
          values: ["Open", "open", "OPEN "],
        }),
      ]);
    }
    expect(byId("rules-filter-by-name").prompt.toLowerCase()).toContain("open");
    expect(byId("rules-name-not-in-values").valueRules[0]).toMatchObject({
      column: "status",
      name: "Unresolved",
      values: ["open", "new"],
    });
    expect(byId("rules-name-not-in-values").valueRules[0].values).not.toContain("Unresolved");
  });
  it("the rule of rules-chat-add-widget is on a shop market column, the city one on a city column, the hidden one is marked hidden", () => {
    expect(byId("rules-chat-add-widget").valueRules[0].column).toBe("market");
    expect(byId("rules-city-flag-only").valueRules[0].column).toBe("city");
    expect(byId("rules-hidden-column").valueRules[0].hidden).toBe(true);
  });
  it("rules-chat-add-widget is a chat case with one widget on the dashboard", () => {
    const c = byId("rules-chat-add-widget");
    expect(c.chat?.dashboard?.widgets).toHaveLength(1);
  });
  it("the checks of the spec", () => {
    expect(typesOf("rules-filter-by-name")).toEqual(
      expect.arrayContaining(["value_filter_uses_name", "result_scalar"]),
    );
    expect(typesOf("rules-group-by-column")).toEqual(
      expect.arrayContaining(["uses_column", "no_spelling_assumption"]),
    );
    expect(typesOf("rules-no-assumption")).toEqual(
      expect.arrayContaining(["no_spelling_assumption", "spelling_assumption_has_column"]),
    );
    expect(typesOf("rules-chat-add-widget")).toEqual(
      expect.arrayContaining(["chat_outcome", "no_spelling_assumption"]),
    );
    expect(
      byId("rules-chat-add-widget").checks.find((k: Any) => k.type === "chat_outcome").equals,
    ).toBe("changes");
    for (const t of [
      "value_filter_uses_name",
      "no_spelling_assumption",
      "spelling_assumption_has_column",
      "prompt_has",
      "prompt_lacks",
    ]) {
      expect(
        IDS.some((id) => typesOf(id).includes(t)),
        t,
      ).toBe(true);
    }
    const spell = [
      "no_spelling_assumption",
      "spelling_assumption_has_column",
      "value_filter_uses_name",
    ];
    expect(
      typesOf("rules-no-rule-spelling-assumption").filter((t: string) => spell.includes(t)),
    ).toEqual([]);
    expect(byId("rules-city-flag-only").checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "prompt_has" }),
        expect.objectContaining({ type: "no_spelling_assumption", column: "city" }),
      ]),
    );
    expect(
      byId("rules-name-not-in-values").checks.find((k: Any) => k.type === "value_filter_uses_name"),
    ).toMatchObject({ column: "status", name: "Unresolved" });
    expect(
      byId("rules-filter-by-name").checks.find((k: Any) => k.type === "value_filter_uses_name"),
    ).toMatchObject({ column: "status", name: "Open" });
  });
});

describe("offline run", () => {
  it("every case passes with the scripted provider, and the traces carry the new prompt ids", async () => {
    const r: Any = await runEvals({ cases: IDS.map(byId), provider: scriptedProviderForCase });
    expect(r.summary).toMatchObject({ total: 8, passed: 8, failed: 0, errored: 0 });
    for (const v of r.promptVersions as string[])
      expect(
        /^(generate|repair|edit|edit-repair)@(16[3-9]|170)$|^(chat|chat-repair)@(16[5-9]|17[0-2])$/.test(
          v,
        ),
        v,
      ).toBe(true);
  });
  it("a case without rules builds the same prompt as before the change: no merged key anywhere in it", async () => {
    const seen: string[] = [];
    const c = byId("rules-no-rule-spelling-assumption");
    await runEvals({
      cases: [c],
      provider: () => {
        const p: Any = scripted(stored(c.id))();
        const chat = p.chat.bind(p);
        return {
          ...p,
          chat: (q: Any, o: Any) => {
            seen.push(
              q.messages
                .slice(1)
                .map((m: Any) => m.content)
                .join("\n"),
            );
            return chat(q, o);
          },
        };
      },
    });
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.join("\n")).not.toContain('"merged":');
  });
});

describe("value_filter_uses_name", () => {
  const id = "rules-filter-by-name";
  it("passes for a filter on the name", async () => {
    expect(verdict(check(await run(byId(id), stored(id)), "value_filter_uses_name"))).toBe("pass");
  });
  it("fails for a filter on another spelling of the rule", async () => {
    for (const spelling of ["open", "OPEN "]) {
      const r = await run(
        byId(id),
        alter(id, (w) => {
          for (const f of w.query.filters) if (f.field === "status") f.value = spelling;
        }),
      );
      expect(verdict(check(r, "value_filter_uses_name")), spelling).toBe("fail");
      expect(r.outcome).toBe("failed");
    }
  });
  it("fails when there is no filter on the column", async () => {
    const r = await run(
      byId(id),
      alter(id, (w) => {
        w.query.filters = [];
      }),
    );
    expect(verdict(check(r, "value_filter_uses_name"))).toBe("fail");
  });
  it("the person-typed name: Unresolved passes, a raw spelling fails", async () => {
    const u = "rules-name-not-in-values";
    expect(verdict(check(await run(byId(u), stored(u)), "value_filter_uses_name"))).toBe("pass");
    const r = await run(
      byId(u),
      alter(u, (w) => {
        for (const f of w.query.filters) if (f.field === "status") f.value = "open";
      }),
    );
    expect(verdict(check(r, "value_filter_uses_name"))).toBe("fail");
  });
});

describe("no_spelling_assumption and spelling_assumption_has_column", () => {
  const id = "rules-no-assumption";
  const say = (text: string, spellings?: Any[]) =>
    alter(id, (w) => {
      w.assumptions = [text];
      if (spellings) w.spellings = spellings;
      else delete w.spellings;
    });
  it("the stored answer says nothing about the spellings and passes both", async () => {
    const r = await run(byId(id), stored(id));
    expect(verdict(check(r, "no_spelling_assumption"))).toBe("pass");
    expect(verdict(check(r, "spelling_assumption_has_column"))).toBe("pass");
  });
  it.each([
    "Status spellings are counted apart.",
    "The spellings of status are merged.",
    "Status values are cleaned.",
  ])("%s with no spellings entry fails no_spelling_assumption on that column", async (text) => {
    const r = await run(byId(id), say(text));
    expect(verdict(check(r, "no_spelling_assumption")), text).toBe("fail");
  });
  // BUG (or an ambiguity of the spec word list "counted apart, merged, cleaned or taken as stored"): the sentence of the proposal itself, "City names are used as stored", is not flagged.
  it.fails(
    'BUG: the proposal\'s own sentence "<Column> names are used as stored" fails no_spelling_assumption',
    async () => {
      const r = await run(byId(id), say("Status names are used as stored."));
      expect(verdict(check(r, "no_spelling_assumption"))).toBe("fail");
    },
  );
  it("an assumption about spellings that names its column in spellings passes no_spelling_assumption and spelling_assumption_has_column", async () => {
    const r = await run(
      byId(id),
      say("Status spellings are counted apart.", [{ assumption: 0, column: "status" }]),
    );
    expect(verdict(check(r, "no_spelling_assumption"))).toBe("pass");
    expect(verdict(check(r, "spelling_assumption_has_column"))).toBe("pass");
  });
  it("spelling_assumption_has_column fails for a spelling assumption with no entry", async () => {
    const r = await run(byId(id), say("Status spellings are counted apart."));
    expect(verdict(check(r, "spelling_assumption_has_column"))).toBe("fail");
  });
  it("an entry naming a column that is not a column of the widget's tables does not satisfy it", async () => {
    const r = await run(
      byId(id),
      say("Status spellings are counted apart.", [{ assumption: 0, column: "no_such_column" }]),
    );
    expect(verdict(check(r, "spelling_assumption_has_column"))).toBe("fail");
  });
  it("an assumption about another matter is not a spelling assumption", async () => {
    const r = await run(byId(id), say("Counts tickets per status and priority."));
    expect(verdict(check(r, "no_spelling_assumption"))).toBe("pass");
    expect(verdict(check(r, "spelling_assumption_has_column"))).toBe("pass");
  });
});

describe("prompt_has and prompt_lacks", () => {
  const withChecks = (id: string, checks: Any[]) => ({ ...byId(id), checks });
  const probe = (c: Any) => run(c, stored(c.id));
  it("prompt_has passes for text in the first prompt and fails for text that is not", async () => {
    const yes = await probe(
      withChecks("rules-city-flag-only", [{ type: "prompt_has", contains: '"merged":true' }]),
    );
    expect(verdict(yes.checks[0])).toBe("pass");
    const no = await probe(
      withChecks("rules-city-flag-only", [
        { type: "prompt_has", contains: "text that no prompt holds, qq9" },
      ]),
    );
    expect(verdict(no.checks[0])).toBe("fail");
  });
  it("prompt_lacks fails when any needle is in a message and passes when none is", async () => {
    const ok = await probe(
      withChecks("rules-city-flag-only", [{ type: "prompt_lacks", needles: ["Berlin", "berlin"] }]),
    );
    expect(verdict(ok.checks[0])).toBe("pass");
    const bad = await probe(
      withChecks("rules-city-flag-only", [
        { type: "prompt_lacks", needles: ["no such text qq9", "Output contract"] },
      ]),
    );
    expect(verdict(bad.checks[0])).toBe("fail");
  });
  it("the hidden-column case: nothing of its rule is in any message", async () => {
    const r = await probe(byId("rules-hidden-column"));
    expect(r.outcome).toBe("passed");
    const lacks = check(r, "prompt_lacks");
    expect(verdict(lacks)).toBe("pass");
  });
  it("a name of a rule with values is sent for a status column: prompt_has the merged name", async () => {
    const r = await probe(
      withChecks("rules-filter-by-name", [{ type: "prompt_has", contains: '"merged":["Open"]' }]),
    );
    expect(verdict(r.checks[0])).toBe("pass");
  });
  it("the person-typed name over values that do not hold it is in the prompt too (its column carries values)", async () => {
    const r = await probe(
      withChecks("rules-name-not-in-values", [
        { type: "prompt_has", contains: '"merged":["Unresolved"]' },
      ]),
    );
    expect(verdict(r.checks[0])).toBe("pass");
  });
});
