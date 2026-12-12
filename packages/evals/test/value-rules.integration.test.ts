import { describe, expect, it } from "vitest";
import { evalCases, runEvals, scriptedProviderForCase } from "../src/index.js";
import { writerUrl } from "./env.js";

// value-rules-in-prompt, eval-harness "Execute-mode truth": the rules are on the compiler's schema, so the CASE is applied.
describe("the rule cases in execute mode", () => {
  it("every rule case passes on its seed, and rules-filter-by-name counts all three spellings", async () => {
    const cases = evalCases.filter((c) => c.id.startsWith("rules-"));
    const r = await runEvals({ cases, provider: scriptedProviderForCase, mode: "execute", databaseUrl: writerUrl() });
    expect(r.summary).toMatchObject({ total: 8, passed: 8 });
    const filter = r.cases.find((c) => c.id === "rules-filter-by-name")!;
    expect(filter.checks.find((k) => k.type === "result_scalar")?.status).toBe("passed");
    expect(r.cases.find((c) => c.id === "rules-name-not-in-values")!.checks.find((k) => k.type === "result_scalar")?.status).toBe("passed");
  });
  it("without the rules on the schema the same answer counts nothing", async () => {
    const plain = structuredClone(evalCases.find((c) => c.id === "rules-filter-by-name")!);
    delete plain.valueRules;
    const r = await runEvals({ cases: [plain], provider: scriptedProviderForCase, mode: "execute", databaseUrl: writerUrl() });
    expect(r.cases[0]!.checks.find((k) => k.type === "result_scalar")?.status).toBe("failed");
  });
});
