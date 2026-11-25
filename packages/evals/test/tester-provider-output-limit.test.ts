// Black-box tests for the change provider-output-limit (eval-harness delta), from the specs only.
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ModelError, createScriptedProvider } from "@paneloom/model";
import { evalCases, runCli, runEvals, toJson, toMarkdown, DEBUG_RAW_FILE } from "../src/index.js";

const SB = "secret-body-planted-4d2";
const SG = "secret-gen-planted-8e1";
const KEY = "k-canary-limit-1234567890";
const only = (id: string) => evalCases.filter((c) => c.id === id);
const err = (status: number, providerCode?: string, code = "provider_http_error") =>
  new ModelError(
    code as never,
    "scripted http",
    (providerCode ? { status, providerCode } : { status }) as never,
  );
const scripted = (responses: unknown[]) =>
  createScriptedProvider({ responses: responses as never, onExhausted: "repeat-last" as const });
const tmp = () => mkdtempSync(join(tmpdir(), "pa-pol-"));
const cli = async (args: string[], env: Record<string, string> = {}) => {
  let out = "";
  const code = await runCli(args, env, { out: (t) => (out += t), err: () => undefined });
  return { code, out };
};
const sum = (cases: { errorCodes?: Record<string, number> }[]) => {
  const t: Record<string, number> = {};
  for (const c of cases)
    for (const [k, v] of Object.entries(c.errorCodes ?? {})) t[k] = (t[k] ?? 0) + v;
  return t;
};

describe("The report names the provider code of an errored run", () => {
  it("3 runs 400 json_validate_failed and 2 runs 429 rate_limit_exceeded", async () => {
    const r = await runEvals({
      cases: only("crm-total-leads"),
      provider: scripted([
        ...Array(3).fill(err(400, "json_validate_failed")),
        ...Array(2).fill(err(429, "rate_limit_exceeded")),
      ]),
      repeat: 5,
    });
    const want = {
      "provider_http_error 400 json_validate_failed": 3,
      "provider_http_error 429 rate_limit_exceeded": 2,
    };
    expect(sum(r.cases)).toEqual(want);
    const md = toMarkdown(r);
    expect(md).toContain("| provider_http_error 400 json_validate_failed | 3 |");
    expect(md).toContain("| provider_http_error 429 rate_limit_exceeded | 2 |");
    expect(md).toMatch(/- `crm-total-leads`: error provider_http_error 400 json_validate_failed: /);
    const j = JSON.parse(toJson(r));
    expect(sum(j.cases)).toEqual(want);
    expect(j.summary.failed).toBe(0);
  });

  it("report.json error carries status and providerCode", async () => {
    const r = await runEvals({
      cases: only("crm-total-leads"),
      provider: scripted([err(400, "json_validate_failed")]),
    });
    const c = r.cases[0]!;
    expect(c.outcome).toBe("error");
    expect(c.error).toMatchObject({
      code: "provider_http_error",
      status: 400,
      providerCode: "json_validate_failed",
    });
    expect(JSON.parse(toJson(r)).cases[0].error.providerCode).toBe("json_validate_failed");
  });

  it("a status without a provider code keeps the status-only key", async () => {
    const r = await runEvals({ cases: only("crm-total-leads"), provider: scripted([err(429)]) });
    const c = r.cases[0]!;
    expect(c.errorCodes).toEqual({ "provider_http_error 429": 1 });
    expect(c.error).not.toHaveProperty("providerCode");
  });

  it("no status at all: plain code", async () => {
    const r = await runEvals({
      cases: only("crm-total-leads"),
      provider: scripted([new ModelError("provider_http_error", "x")]),
    });
    expect(r.cases[0]!.errorCodes).toEqual({ provider_http_error: 1 });
  });

  it("other codes keep the plain code, no status and no providerCode", async () => {
    const r = await runEvals({
      cases: only("crm-total-leads"),
      provider: scripted([new ModelError("provider_timeout", "slow")]),
    });
    const c = r.cases[0]!;
    expect(c.errorCodes).toEqual({ provider_timeout: 1 });
    expect(c.error).not.toHaveProperty("status");
    expect(c.error).not.toHaveProperty("providerCode");
  });

  it("a report without errored runs is the scripted one, no provider code text", async () => {
    const dir = tmp();
    expect((await cli(["run", "--out", dir])).code).toBe(0);
    expect(readFileSync(join(dir, "report.md"), "utf8")).not.toMatch(
      /provider_http_error|providerCode/,
    );
    expect(readFileSync(join(dir, "report.json"), "utf8")).not.toMatch(/providerCode/);
    expect((await cli(["compare", dir, dir])).code).toBe(0);
  });

  it("the command line against a fake OpenAI-compatible server answering 400 json_validate_failed: planted text appears nowhere", async () => {
    const s = createServer((q, res) => {
      q.resume();
      q.on("end", () => {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            error: {
              message: SB,
              type: "invalid_request_error",
              code: "json_validate_failed",
              failed_generation: SG,
            },
          }),
        );
      });
    });
    await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${(s.address() as AddressInfo).port}/v1`;
    try {
      const dir = tmp();
      const r = await cli(
        [
          "run",
          "--provider",
          "openai-compatible",
          "--case",
          "crm-total-leads",
          "--repeat",
          "2",
          "--out",
          dir,
          "--debug-raw",
        ],
        { OPENAI_COMPAT_BASE_URL: url, OPENAI_COMPAT_MODEL: "m", OPENAI_COMPAT_API_KEY: KEY },
      );
      expect(r.code).toBe(1);
      const md = readFileSync(join(dir, "report.md"), "utf8");
      expect(md).toContain("| provider_http_error 400 json_validate_failed | 2 |");
      expect(md).toContain("error provider_http_error 400 json_validate_failed:");
      const rep = JSON.parse(readFileSync(join(dir, "report.json"), "utf8"));
      expect(rep.cases[0].error).toMatchObject({
        code: "provider_http_error",
        status: 400,
        providerCode: "json_validate_failed",
      });
      expect(rep.cases[0].errorCodes).toEqual({
        "provider_http_error 400 json_validate_failed": 2,
      });
      for (const f of readdirSync(dir)) {
        const t = readFileSync(join(dir, f), "utf8") + r.out;
        for (const x of [SB, SG, KEY]) expect(t, f).not.toContain(x);
      }
      expect(readdirSync(dir)).toContain(DEBUG_RAW_FILE);
    } finally {
      await new Promise<void>((r) => s.close(() => r()));
    }
  });

  it("OPENAI_COMPAT_MAX_TOKENS reaches every call of an eval run", async () => {
    const seen: unknown[] = [];
    const s = createServer((q, res) => {
      const ch: Buffer[] = [];
      q.on("data", (c: Buffer) => ch.push(c));
      q.on("end", () => {
        seen.push(
          (JSON.parse(Buffer.concat(ch).toString("utf8")) as { max_tokens?: unknown }).max_tokens,
        );
        res.writeHead(429, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: { code: "rate_limit_exceeded" } }));
      });
    });
    await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${(s.address() as AddressInfo).port}/v1`;
    try {
      const dir = tmp();
      await cli(
        ["run", "--provider", "openai-compatible", "--case", "crm-total-leads", "--out", dir],
        {
          OPENAI_COMPAT_BASE_URL: url,
          OPENAI_COMPAT_MODEL: "m",
          OPENAI_COMPAT_API_KEY: KEY,
          OPENAI_COMPAT_MAX_TOKENS: "8192",
        },
      );
      expect(seen.length).toBeGreaterThan(0);
      expect(new Set(seen)).toEqual(new Set([8192]));
      expect(readFileSync(join(dir, "report.md"), "utf8")).toContain(
        "provider_http_error 429 rate_limit_exceeded",
      );
    } finally {
      await new Promise<void>((r) => s.close(() => r()));
    }
  });
});
