import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startFakeOllama, type FakeOllama } from "@paneloom/model/testing";
import { evalCases, runCli } from "../src/index.js";
import { read } from "./helpers.js";

const servers: FakeOllama[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => s.close()));
});
const cli = async (args: string[], env: Record<string, string> = {}) => {
  let out = "";
  let err = "";
  const code = await runCli(args, env, { out: (t) => (out += t), err: (t) => (err += t) });
  return { code, out, err };
};
const tmp = () => mkdtempSync(join(tmpdir(), "pa-eval-"));

describe("paneloom-eval", () => {
  it("a scripted run", async () => {
    const dir = tmp();
    const r = await cli(["run", "--provider", "scripted", "--out", dir]);
    expect(r).toEqual({ code: 0, out: `Pass rate: 100.0% (${evalCases.length}/${evalCases.length})\n`, err: "" });
    const report = JSON.parse(readFileSync(join(dir, "report.json"), "utf8"));
    expect(report.summary.passed).toBe(evalCases.length);
    expect(readFileSync(join(dir, "report.md"), "utf8").startsWith("# Paneloom eval report")).toBe(true);
  });
  it("defaults: provider scripted and --out eval-report in the working directory", async () => {
    const dir = tmp();
    vi.spyOn(process, "cwd").mockReturnValue(dir);
    try {
      const r = await cli(["run"]);
      expect(r.code).toBe(0);
    } finally {
      vi.restoreAllMocks();
    }
    expect(JSON.parse(readFileSync(join(dir, "eval-report/report.json"), "utf8")).provider).toBe("scripted");
    expect(existsSync(join(dir, "eval-report/report.md"))).toBe(true);
  });
  it("the bin paneloom-eval points to dist/cli.js", () => {
    const pkg = JSON.parse(read("package.json")) as { bin: Record<string, string> };
    expect(pkg.bin["paneloom-eval"]).toMatch(/^(\.\/)?dist\/cli\.js$/);
  });
  it("repeatable output", async () => {
    const [a, b] = [tmp(), tmp()];
    await cli(["run", "--out", a]);
    await cli(["run", "--out", b]);
    for (const f of ["report.json", "report.md"]) expect(readFileSync(join(a, f), "utf8")).toBe(readFileSync(join(b, f), "utf8"));
  });
  it("selection", async () => {
    const dir = tmp();
    const r = await cli(["run", "--case", "crm-total-leads", "--case", "infra-max-memory", "--out", dir]);
    expect(r.out).toBe("Pass rate: 100.0% (2/2)\n");
    expect(JSON.parse(readFileSync(join(dir, "report.json"), "utf8")).cases.map((c: { id: string }) => c.id)).toEqual(["crm-total-leads", "infra-max-memory"]);
  });
  it("usage errors", async () => {
    const cases: [string[], Record<string, string>, RegExp?][] = [
      [["frobnicate"], {}], [["run", "--provider", "openai"], {}], [["run", "--case", "nope"], {}], [["run", "--execute"], {}, /PANELOOM_EVAL_DATABASE_URL/],
      [["run", "--bogus"], {}], [["run", "--provider", "ollama"], { OLLAMA_TIMEOUT: "0" }, /paneloom: invalid configuration\n {2}OLLAMA_TIMEOUT: /],
    ];
    for (const [args, env, re] of cases) {
      const r = await cli(args, env);
      expect(r.code, args.join(" ")).toBe(2);
      expect(r.out).toBe("");
      expect(r.err.length).toBeGreaterThan(0);
      if (re) expect(r.err).toMatch(re);
    }
  });
  it("no network with the scripted provider", async () => {
    const f = await startFakeOllama();
    servers.push(f);
    const r = await cli(["run", "--provider", "scripted", "--out", tmp()], { OLLAMA_HOST: f.url, HTTP_PROXY: f.url, http_proxy: f.url });
    expect(r.code).toBe(0);
    expect(f.connections).toBe(0);
    expect(f.requests).toHaveLength(0);
  });
  it("a real provider that is down", async () => {
    const f = await startFakeOllama();
    const url = f.url;
    await f.close();
    const dir = tmp();
    const r = await cli(["run", "--provider", "ollama", "--case", "crm-total-leads", "--out", dir], { OLLAMA_HOST: url });
    expect(r.code).toBe(1);
    const report = JSON.parse(readFileSync(join(dir, "report.json"), "utf8"));
    expect(r.out).toBe("Pass rate: 0.0% (0/1, 1 errored)\n");
    expect(report.cases[0]).toMatchObject({ outcome: "error", result: "failed", error: { code: "provider_unreachable" } });
    expect(report.deterministic).toBe(false);
  });
  it("ollama through the fake server", async () => {
    const answer = JSON.parse(read("scripted/crm-total-leads.json")).responses[0] as string;
    const f = await startFakeOllama({ reply: { content: answer } });
    servers.push(f);
    const r = await cli(["run", "--provider", "ollama", "--case", "crm-total-leads", "--out", tmp()], { OLLAMA_HOST: f.url, OLLAMA_MODEL: "m" });
    expect(r.code).toBe(0);
    expect(f.requests[0]).toMatchObject({ method: "POST", path: "/api/chat" });
    expect(f.requests[0]!.body).toMatchObject({ model: "m", format: "json" });
    void evalCases;
  });
});
