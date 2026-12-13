// Black-box integration test of value-rules-in-prompt, eval-harness scenario "Execute-mode truth" (the helpdesk seed with the spellings added; the
// compiler's CASE is applied). Run through `pnpm --filter @paneloom/evals test:integration`. No billed call: the scripted provider only.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createScriptedProvider } from "@paneloom/model";
import { evalCases, runEvals, type EvalCase } from "../src/index.js";
import { writerUrl } from "./env.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const byId = (id: string): EvalCase => structuredClone(evalCases.find((c) => c.id === id)!);
const stored = (id: string): string[] =>
  JSON.parse(readFileSync(new URL(`../scripted/${id}.json`, import.meta.url), "utf8")).responses;
const run = async (c: EvalCase, responses: string[]) => {
  const rep = (await runEvals({
    cases: [c],
    provider: () =>
      createScriptedProvider({ responses: responses as never, onExhausted: "repeat-last" }),
    mode: "execute",
    databaseUrl: writerUrl(),
  } as never)) as Any;
  return rep.cases[0] as Any;
};
const verdict = (k: Any) => String(k.status ?? "");

describe("execute mode with value rules", () => {
  it("rules-filter-by-name returns the count of all three spellings, because the compiler's CASE is applied", async () => {
    const r = await run(byId("rules-filter-by-name"), stored("rules-filter-by-name"));
    expect(r.outcome, JSON.stringify(r).slice(0, 600)).toBe("passed");
    const k = r.checks.find((x: Any) => x.type === "result_scalar");
    expect(verdict(k)).toBe("passed");
  });
  it("the same answer filtered by a raw spelling does not hold: value_filter_uses_name fails", async () => {
    const answers = stored("rules-filter-by-name").map((x) => {
      const d = JSON.parse(x);
      for (const w of d.widgets)
        for (const f of w.query.filters) if (f.field === "status") f.value = "open";
      return JSON.stringify(d);
    });
    const r = await run(byId("rules-filter-by-name"), answers);
    expect(r.outcome).toBe("failed");
    expect(verdict(r.checks.find((x: Any) => x.type === "value_filter_uses_name"))).toBe("failed");
  });
  it("rules-name-not-in-values: the filter on the person-typed name counts the rows of its spellings", async () => {
    const r = await run(byId("rules-name-not-in-values"), stored("rules-name-not-in-values"));
    expect(r.outcome, JSON.stringify(r).slice(0, 600)).toBe("passed");
    expect(verdict(r.checks.find((x: Any) => x.type === "result_scalar"))).toBe("passed");
  });
  it("rules-group-by-column returns four groups (the three spellings are one)", async () => {
    const r = await run(byId("rules-group-by-column"), stored("rules-group-by-column"));
    expect(r.outcome, JSON.stringify(r).slice(0, 600)).toBe("passed");
  });
});
