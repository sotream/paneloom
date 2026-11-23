// Black-box tests of group-by-identifier on AdventureWorks, execute mode. Runs through `pnpm --filter @paneloom/evals test:aw`.
import { describe, expect, it } from "vitest";
import { createScriptedProvider } from "@paneloom/model";
import { checkExpectedSql, checkKnownAnswers, runEvals, type EvalCase } from "../src/index.js";
import { alternativesOf, byId, CASES, hasIdDimension, scriptedOf, withoutId, withWrongId, wrongOf, type Obj } from "./tester-group-by-identifier-shared.js";

const url = process.env["PANELOOM_EVAL_DATABASE_URL"] ?? "";
const aw = CASES.filter((c) => c.dataset === "adventureworks");
const run = async (c: EvalCase, responses: string[]) => {
  const rep = (await runEvals({ cases: [c], provider: () => createScriptedProvider({ responses: responses as never, onExhausted: "repeat-last" }), mode: "execute", databaseUrl: url } as never)) as unknown as { cases: Obj[] };
  return rep.cases[0]!;
};
const status = (r: Obj) => r.status ?? r.outcome ?? r.result;

it("checkKnownAnswers and checkExpectedSql report nothing for the eight-case AW set", async () => {
  const cases = aw.map((c) => byId(c.id));
  expect(await checkKnownAnswers({ cases, databaseUrl: url })).toEqual([]);
  expect(await checkExpectedSql({ cases, databaseUrl: url })).toEqual([]);
});

describe.each(aw)("$id in execute mode", ({ id, idField }) => {
  it("passes its scripted answer", async () => { const r = await run(byId(id), scriptedOf(id)); expect(status(r), JSON.stringify(r)).toBe("passed"); });
  const idAlts = alternativesOf(id).filter((a) => hasIdDimension(a.responses, idField));
  it.each(idAlts.map((a) => [a.what, a.responses] as const))("the id reading passes, the name alone passes, a wrong id fails: %s", async (_w, rs) => {
    expect(status(await run(byId(id), [...rs]))).toBe("passed");
    if (!JSON.parse(rs[rs.length - 1]!).widgets.some((w: Obj) => w.query.dimensions.length > 2)) expect(status(await run(byId(id), withoutId([...rs], idField)))).toBe("passed");
    expect(status(await run(byId(id), withWrongId([...rs], idField)))).toBe("failed");
  });
});

describe("a ranking with the id", () => {
  it("every wrong answer of aw-top-vendors-by-spend fails", async () => {
    for (const w of wrongOf("aw-top-vendors-by-spend")) expect(status(await run(byId("aw-top-vendors-by-spend"), w.responses)), w.what).toBe("failed");
  });
});
