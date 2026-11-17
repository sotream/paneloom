import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DataError, createPostgresAdapter, defaultLimits } from "@paneloom/data";
import { createScriptedProvider } from "@paneloom/model";
import { evalCases, loadSeed, runCli, runEvals, scriptedProviderForCase } from "../src/index.js";
import { read } from "./helpers.js";
import { writerUrl } from "./env.js";

describe("the cost guard and the seeds", () => {
  it("no widget query of the eval cases is refused by the default limits", async () => {
    const adapter = createPostgresAdapter();
    const guard = { maxCost: 1_000_000, maxRows: 5_000_000, explainTimeoutMs: 3000 };
    let ran = 0;
    for (const ds of [...new Set(evalCases.map((c) => c.dataset))]) {
      await loadSeed(writerUrl(), ds);
      const conn = await adapter.connect({ url: writerUrl(), schema: `eval_${ds}` });
      const schema = await adapter.introspect(conn);
      for (const c of evalCases.filter((x) => x.dataset === ds)) {
        const file = JSON.parse(read(`scripted/${c.id}.json`)) as { responses: string[] };
        for (const text of file.responses) {
          let widgets: { component: string; query: unknown }[] = [];
          try {
            widgets = (JSON.parse(text) as { widgets?: { component: string; query: unknown }[] }).widgets ?? [];
          } catch {
            // not a dashboard answer
          }
          for (const w of widgets) {
            let compiled;
            try {
              compiled = adapter.compile(w.query, schema, { distinct: w.component === "Filter" });
            } catch {
              continue; // a query the compiler refuses never runs
            }
            await adapter.execute(conn, compiled, { ...defaultLimits, guard }).then(() => void ran++, (e: unknown) => {
              expect(e instanceof DataError ? `${c.id}: ${e.code}` : String(e)).toMatch(/^[^:]+: (?!too_expensive)/);
            });
          }
        }
      }
      await conn.close();
    }
    expect(ran).toBeGreaterThan(20);
  });
});

describe("execute mode", () => {
  it("every case passes against the real seeds", async () => {
    const r = await runEvals({ cases: evalCases, provider: scriptedProviderForCase, mode: "execute", databaseUrl: writerUrl() });
    expect(r.cases.filter((c) => c.outcome !== "passed").map((c) => [c.id, c.checks.filter((k) => k.status === "failed")])).toEqual([]);
    expect(r.summary).toMatchObject({ total: evalCases.length, passed: evalCases.length, skippedChecks: 0 });
    expect(r.mode).toBe("execute");
  });
  it("a wrong expected value fails", async () => {
    const c = structuredClone(evalCases.find((x) => x.id === "crm-total-leads")!);
    c.checks = c.checks.map((k) => (k.type === "result_scalar" ? { ...k, value: 201 } : k));
    const r = await runEvals({ cases: [c], provider: scriptedProviderForCase, mode: "execute", databaseUrl: writerUrl() });
    expect(r.cases[0]!.outcome).toBe("failed");
    expect(r.cases[0]!.checks.find((k) => k.type === "result_scalar")!.status).toBe("failed");
  });
  it("a wrong query is caught by the values", async () => {
    const c = evalCases.find((x) => x.id === "crm-funnel-by-stage")!;
    const answer = JSON.parse(JSON.parse(read("scripted/crm-funnel-by-stage.json")).responses[0]);
    answer.widgets[0].query.dimensions[0] = { field: "source", alias: "stage" };
    const r = await runEvals({ cases: [c], provider: createScriptedProvider({ responses: [JSON.stringify(answer)] }), mode: "execute", databaseUrl: writerUrl() });
    expect(r.cases[0]!.checks.find((k) => k.type === "result_values")!.status).toBe("failed");
  });
  it("the command line", async () => {
    const dir = mkdtempSync(join(tmpdir(), "pa-eval-"));
    let out = "";
    const code = await runCli(["run", "--execute", "--out", dir], { PANELOOM_EVAL_DATABASE_URL: writerUrl() }, { out: (t) => (out += t), err: () => undefined });
    expect(code).toBe(0);
    expect(out).toBe(`Pass rate: 100.0% (${evalCases.length}/${evalCases.length})\n`);
    expect(JSON.parse(readFileSync(join(dir, "report.json"), "utf8")).summary.skippedChecks).toBe(0);
  });
});
