// Black-box integration tests of group-by-identifier, eval-harness "Cases accept the id beside the name", on the shop seed in execute mode.
// Run through `pnpm --filter @paneloom/evals test:integration`. The AdventureWorks cases run in tester-group-by-identifier.aw.test.ts.
import { beforeAll, describe, expect, it } from "vitest";
import { createScriptedProvider } from "@paneloom/model";
import { checkExpectedSql, checkKnownAnswers, loadSeed, runEvals, type EvalCase } from "../src/index.js";
import { writerUrl } from "./env.js";
import { alternativesOf, byId, CASES, hasIdDimension, scriptedOf, withoutId, withWrongId, type Obj } from "./tester-group-by-identifier-shared.js";

const shop = CASES.filter((c) => c.dataset === "shop");
const run = async (c: EvalCase, responses: string[]) => {
  const rep = (await runEvals({ cases: [c], provider: () => createScriptedProvider({ responses: responses as never, onExhausted: "repeat-last" }), mode: "execute", databaseUrl: writerUrl() } as never)) as unknown as { cases: Obj[] };
  return rep.cases[0]!;
};
const status = (r: Obj) => r.status ?? r.outcome ?? r.result;

beforeAll(async () => { await loadSeed(writerUrl(), "shop"); });

describe("the guards", () => {
  it("checkKnownAnswers and checkExpectedSql report nothing for the shop cases", async () => {
    const cases = shop.map((c) => byId(c.id));
    expect(await checkKnownAnswers({ cases, databaseUrl: writerUrl() })).toEqual([]);
    expect(await checkExpectedSql({ cases, databaseUrl: writerUrl() })).toEqual([]);
  });
});

describe.each(shop)("$id in execute mode", ({ id, idField }) => {
  it("passes its scripted answer", async () => { const r = await run(byId(id), scriptedOf(id)); expect(status(r), JSON.stringify(r)).toBe("passed"); });
  const idAlts = alternativesOf(id).filter((a) => hasIdDimension(a.responses, idField));
  it("has an id known answer", () => expect(idAlts.length).toBeGreaterThanOrEqual(1));
  it.each(idAlts.map((a) => [a.what, a.responses] as const))("the id reading passes, the name alone passes, a wrong id fails: %s", async (_w, rs) => {
    const ok = await run(byId(id), [...rs]);
    expect(status(ok), JSON.stringify(ok)).toBe("passed");
    // an answer with one more dimension than id and name (id, name, city) has no name-only reading: its id-less form holds no reading
    const extra = JSON.parse(rs[rs.length - 1]!).widgets.some((w: Obj) => w.query.dimensions.length > 2);
    if (!extra) {
      const nameOnly = await run(byId(id), withoutId([...rs], idField));
      expect(status(nameOnly), JSON.stringify(nameOnly)).toBe("passed");
    }
    const bad = await run(byId(id), withWrongId([...rs], idField));
    expect(status(bad), JSON.stringify(bad)).toBe("failed");
  });
});
