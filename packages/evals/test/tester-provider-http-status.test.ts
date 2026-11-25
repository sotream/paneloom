// Black-box tests for the change provider-http-status (eval-harness delta), from the specs only.
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ModelError, createScriptedProvider } from "@paneloom/model";
import { evalCases, runCli, runEvals, toJson, toMarkdown, DEBUG_RAW_FILE } from "../src/index.js";

const SECRET = "secret-body-marker-9f3a";
const only = (id: string) => evalCases.filter((c) => c.id === id);
const http = (status?: number) =>
  new ModelError(
    "provider_http_error",
    "scripted http",
    status === undefined ? undefined : { status },
  );
const scripted = (responses: unknown[]) =>
  createScriptedProvider({ responses: responses as never, onExhausted: "repeat-last" as const });
const tmp = () => mkdtempSync(join(tmpdir(), "pa-phs-"));
const cli = async (args: string[], env: Record<string, string> = {}) => {
  let out = "";
  const code = await runCli(args, env, { out: (t) => (out += t), err: () => undefined });
  return { code, out };
};
const sumCodes = (cases: { errorCodes?: Record<string, number> }[]) => {
  const t: Record<string, number> = {};
  for (const c of cases)
    for (const [k, v] of Object.entries(c.errorCodes ?? {})) t[k] = (t[k] ?? 0) + v;
  return t;
};

describe("The report names the HTTP status of an errored run", () => {
  it("a quota: 2 cases, --repeat 5, nine 429 and one 401", async () => {
    const cases = evalCases.filter((c) => /^crm-/.test(c.id) && !/chat/.test(c.id)).slice(0, 2);
    expect(cases).toHaveLength(2);
    const r = await runEvals({
      cases,
      provider: scripted([...Array(9).fill(http(429)), http(401)]),
      repeat: 5,
    });
    expect(sumCodes(r.cases)).toEqual({
      "provider_http_error 429": 9,
      "provider_http_error 401": 1,
    });
    const md = toMarkdown(r);
    expect(md).toContain("| provider_http_error 429 | 9 |");
    expect(md).toContain("| provider_http_error 401 | 1 |");
    const json = JSON.parse(toJson(r));
    expect(sumCodes(json.cases)).toEqual({
      "provider_http_error 429": 9,
      "provider_http_error 401": 1,
    });
  });

  it("a failure line and report.json carry the status", async () => {
    const r = await runEvals({ cases: only("crm-total-leads"), provider: scripted([http(429)]) });
    const c = r.cases[0]!;
    expect(c).toMatchObject({
      outcome: "error",
      error: { code: "provider_http_error", status: 429 },
      errorCodes: { "provider_http_error 429": 1 },
    });
    expect(toMarkdown(r)).toContain("- `crm-total-leads`: error provider_http_error 429: ");
    expect(JSON.parse(toJson(r)).cases[0].error).toMatchObject({
      code: "provider_http_error",
      status: 429,
    });
  });

  it("other codes keep the plain code and have no status", async () => {
    const r = await runEvals({
      cases: only("crm-total-leads"),
      provider: scripted([new ModelError("provider_timeout", "slow")]),
    });
    const c = r.cases[0]!;
    expect(c.errorCodes).toEqual({ provider_timeout: 1 });
    expect(c.error).not.toHaveProperty("status");
    expect(toMarkdown(r)).toMatch(/^\| provider_timeout \| 1 \|$/m);
  });

  it("no status: the key is the plain code and the run is still an error run", async () => {
    const r = await runEvals({ cases: only("crm-total-leads"), provider: scripted([http()]) });
    const c = r.cases[0]!;
    expect(c.outcome).toBe("error");
    expect(c.errorCodes).toEqual({ provider_http_error: 1 });
    expect(c.error).not.toHaveProperty("status");
    expect(toMarkdown(r)).toMatch(/^\| provider_http_error \| 1 \|$/m);
  });

  it("an older report without a status still compares", async () => {
    const a = tmp();
    const b = tmp();
    expect((await cli(["run", "--out", a])).code).toBe(0);
    expect((await cli(["run", "--out", b])).code).toBe(0);
    const rep = JSON.parse(readFileSync(join(a, "report.json"), "utf8"));
    expect(rep.cases.every((c: { error?: unknown }) => c.error === undefined)).toBe(true);
    expect((await cli(["compare", a, b])).code).toBe(0);
  });

  it("no errored provider_http_error: the report is the scripted one, no status text anywhere", async () => {
    const dir = tmp();
    expect((await cli(["run", "--out", dir])).code).toBe(0);
    const md = readFileSync(join(dir, "report.md"), "utf8");
    expect(md).not.toMatch(/provider_http_error/);
    expect(readFileSync(join(dir, "report.json"), "utf8")).not.toMatch(/"status": ?\d{3}/);
  });

  it("the command line against a fake server answering 429: key, report and debug-raw hold the status and no secret", async () => {
    const s = createServer((_q, res) => {
      res.writeHead(429, { "content-type": "application/json", "x-secret": SECRET });
      res.end(JSON.stringify({ error: SECRET }));
    });
    await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
    try {
      const dir = tmp();
      const r = await cli(
        [
          "run",
          "--provider",
          "ollama",
          "--case",
          "crm-total-leads",
          "--repeat",
          "2",
          "--out",
          dir,
          "--debug-raw",
        ],
        { OLLAMA_HOST: url, OLLAMA_MODEL: "m" },
      );
      expect(r.code).toBe(1);
      const md = readFileSync(join(dir, "report.md"), "utf8");
      expect(md).toContain("| provider_http_error 429 | 2 |");
      expect(md).toContain("error provider_http_error 429:");
      const rep = JSON.parse(readFileSync(join(dir, "report.json"), "utf8"));
      expect(rep.cases[0].error).toMatchObject({ code: "provider_http_error", status: 429 });
      expect(rep.cases[0].errorCodes).toEqual({ "provider_http_error 429": 2 });
      for (const f of readdirSync(dir))
        expect(readFileSync(join(dir, f), "utf8") + r.out, f).not.toContain(SECRET);
      expect(readdirSync(dir)).toContain(DEBUG_RAW_FILE);
    } finally {
      await new Promise<void>((r) => s.close(() => r()));
    }
  });
});
