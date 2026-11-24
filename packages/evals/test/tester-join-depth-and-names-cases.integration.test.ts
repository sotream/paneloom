// Execute-mode scenario of join-depth-and-names ("Manager by id alone fails"): uses_join employees and uses_column name fail. Run through `pnpm --filter @paneloom/evals test:integration`.
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { evalCases, loadSeed, runEvals, scriptedProviderFromResponses, type Dataset, type EvalCase } from "../src/index.js";
import { writerUrl } from "./env.js";

type Obj = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
beforeAll(async () => { await loadSeed(writerUrl(), "shop" as Dataset); });

describe("Manager by id alone fails", () => {
  const wrong = (JSON.parse(readFileSync(new URL("../scripted/shop-headcount-per-manager.wrong.json", import.meta.url), "utf8")) as Obj[]).find((x) => x.what === "by manager id, no name")!;
  it("uses_join employees and uses_column name fail, and the case fails", async () => {
    const c = evalCases.find((x) => x.id === "shop-headcount-per-manager") as EvalCase;
    const rep = (await runEvals({ cases: [c], provider: () => scriptedProviderFromResponses(wrong.responses as never), mode: "execute", databaseUrl: writerUrl() } as never)) as unknown as { cases: Obj[] };
    const r = rep.cases[0]!;
    expect(r.outcome, JSON.stringify(r)).toBe("failed");
    const st = (t: string, extra?: (k: Obj) => boolean) => r.checks.filter((k: Obj) => k.type === t && (!extra || extra(k))).map((k: Obj) => k.status);
    expect(st("uses_join")).toContain("failed");
    expect(st("uses_column")).toContain("failed");
  });
  it("the committed answer of the case still passes", async () => {
    const c = evalCases.find((x) => x.id === "shop-headcount-per-manager") as EvalCase;
    const good = (JSON.parse(readFileSync(new URL("../scripted/shop-headcount-per-manager.json", import.meta.url), "utf8")) as { responses: string[] }).responses;
    const rep = (await runEvals({ cases: [c], provider: () => scriptedProviderFromResponses(good as never), mode: "execute", databaseUrl: writerUrl() } as never)) as unknown as { cases: Obj[] };
    expect(rep.cases[0]!.outcome).toBe("passed");
  });
});
