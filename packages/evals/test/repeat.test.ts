import { mkdtempSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createScriptedProvider } from "@paneloom/model";
import { evalCases, runEvals, toMarkdown } from "../src/index.js";
import { runCli } from "../src/run-cli.js";

const KEY = "k-canary-eval-1234567890";
const one = evalCases.filter((c) => c.id === "crm-total-leads");
const stored = (id: string) => (JSON.parse(readFileSync(new URL(`../scripted/${id}.json`, import.meta.url), "utf8")) as { responses: string[] }).responses;
const cli = async (args: string[], env: Record<string, string> = {}) => {
  let out = "";
  let err = "";
  const code = await runCli(args, env, { out: (t) => (out += t), err: (t) => (err += t) });
  return { code, out, err };
};
let server: Server | undefined;
afterEach(async () => {
  await new Promise<void>((r) => (server ? server.close(() => r()) : r()));
  server = undefined;
});

describe("--repeat in the runner", () => {
  it("runs each case n times and counts the passes and the issue codes of the failures", async () => {
    const answers = stored("crm-total-leads");
    const provider = createScriptedProvider({ responses: [...answers, ...answers] as never, onExhausted: "error" });
    const report = await runEvals({ cases: one, provider, repeat: 3 });
    const c = report.cases[0]!;
    expect(c.runs).toBe(3);
    expect(c.passedRuns).toBe(2);
    expect(c.outcome).toBe("error"); // the script runs out in the third run: a provider failure, not a model miss
    expect(c).toMatchObject({ erroredRuns: 1, errorCodes: { provider_bad_response: 1 }, issueCodes: {} });
    expect(report.summary).toMatchObject({ total: 1, runs: 3, passedRuns: 2, erroredRuns: 1 });
    expect(report.summary.passRate).toBeCloseTo(0.6667, 3);
    const md = toMarkdown(report);
    expect(md).toContain("Runs passed");
    expect(md).toContain("2/3");
    expect(md).toContain("## Error codes in errored runs");
    expect(md).toContain("Pass rate: 66.7% (2/3 runs, 1 errored)");
  });

  it("counts the issue codes of a real model miss in its own table", async () => {
    const bad = stored("crm-total-leads")[0]!.replace('"table":"leads"', '"table":"nope"');
    const provider = createScriptedProvider({ responses: [bad, bad, bad] as never, onExhausted: "error" });
    const report = await runEvals({ cases: one, provider });
    const c = report.cases[0]!;
    expect(c.outcome).toBe("failed");
    expect(c.issueCodes).toMatchObject({ no_valid_widgets: 1 });
    const md = toMarkdown(report);
    expect(md).toContain("## Issue codes in failed runs");
    expect(md).toContain("| no_valid_widgets | 1 |");
    expect(md).not.toContain("## Error codes in errored runs");
  });

  it("keeps the report of a single run as it was", async () => {
    const report = await runEvals({ cases: one, provider: createScriptedProvider({ responses: stored("crm-total-leads") as never, onExhausted: "error" }) });
    expect(report.cases[0]).toMatchObject({ runs: 1, passedRuns: 1, issueCodes: {} });
    expect(toMarkdown(report)).not.toContain("Runs passed");
  });

  it("rejects a bad repeat value", async () => {
    for (const repeat of [0, 21, 1.5]) await expect(runEvals({ cases: one, provider: createScriptedProvider({ responses: [] as never }), repeat })).rejects.toMatchObject({ code: "invalid_options" });
  });
});

describe("the command", () => {
  it("--repeat takes 1 to 20 and nothing else", async () => {
    for (const v of ["0", "21", "x", "1.5", "-1"]) {
      const r = await cli(["run", "--repeat", v]);
      expect(r.code, v).toBe(2);
      expect(r.err).toContain("--repeat");
    }
    const ok = await cli(["run", "--repeat", "2", "--out", mkdtempSync(join(tmpdir(), "pa-eval-"))]);
    expect(ok.code).toBe(1); // the scripted answers hold for one run; the second run of each case fails
    expect(ok.out).toMatch(/^Pass rate: \d+\.\d% \(\d+\/\d+ runs, \d+ errored\)\n$/);
  });

  it("--provider openai-compatible reports a bad configuration by variable name, without the key", async () => {
    const r = await cli(["run", "--provider", "openai-compatible"], { OPENAI_COMPAT_API_KEY: KEY });
    expect(r.code).toBe(2);
    expect(r.err).toContain("OPENAI_COMPAT_BASE_URL");
    expect(r.err).not.toContain(KEY);
  });

  it("--provider anthropic reports a bad configuration by variable name, without the key, and needs no network to do so", async () => {
    const r = await cli(["run", "--provider", "anthropic"], { ANTHROPIC_API_KEY: KEY, MODEL_ALLOW_REMOTE: "true" });
    expect(r.code).toBe(2);
    expect(r.err).toContain("ANTHROPIC_MODEL");
    expect(r.err).not.toContain(KEY);
    const bad = await cli(["run", "--provider", "anthropic"], { ANTHROPIC_MODEL: "claude-test", ANTHROPIC_API_KEY: KEY, ANTHROPIC_EFFORT: "max" });
    expect(bad.code).toBe(2);
    expect(bad.err).toContain("ANTHROPIC_EFFORT");
    expect(bad.err).not.toContain(KEY);
  });

  it("--provider openai-compatible runs against a server and keeps the key out of the reports", async () => {
    const answers = stored("crm-total-leads");
    let n = 0;
    server = createServer((req, res) => {
      req.resume();
      req.on("end", () => {
        const content = answers[n++ % answers.length]!;
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ model: "fake-model", choices: [{ message: { content }, finish_reason: "stop" }] }));
      });
    });
    await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
    const out = mkdtempSync(join(tmpdir(), "pa-eval-"));
    const r = await cli(["run", "--provider", "openai-compatible", "--case", "crm-total-leads", "--repeat", "2", "--out", out], {
      OPENAI_COMPAT_BASE_URL: url, OPENAI_COMPAT_MODEL: "m", OPENAI_COMPAT_API_KEY: KEY,
    });
    expect(r.err).toBe("");
    expect(r.code).toBe(0);
    expect(r.out).toBe("Pass rate: 100.0% (2/2 runs)\n");
    for (const f of ["report.json", "report.md"]) expect(readFileSync(join(out, f), "utf8")).not.toContain(KEY);
    expect(JSON.parse(readFileSync(join(out, "report.json"), "utf8"))).toMatchObject({ provider: "openai-compatible", model: "fake-model" });
  });
});
