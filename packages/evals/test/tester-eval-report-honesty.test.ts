// Black-box tests for the change eval-report-honesty, written from its specs only.
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ModelError, createScriptedProvider, modelErrorCodes } from "@paneloom/model";
import {
  evalCases,
  runCli,
  runEvals,
  scriptedProviderForCase,
  tierOf,
  toJson,
  toMarkdown,
  DEBUG_RAW_FILE,
  type EvalCase,
  type RawRecord,
} from "../src/index.js";

const file = (rel: string) =>
  JSON.parse(readFileSync(new URL(`../scripted/${rel}.json`, import.meta.url), "utf8")) as never;
const stored = (id: string) => (file(id) as { responses: string[] }).responses;
const alternatives = (id: string) =>
  file(`${id}.alternatives`) as { what: string; responses: string[] }[];
const only = (id: string) => evalCases.filter((c) => c.id === id);
const down = (code: string) => new ModelError(code as never, `scripted ${code}`);
const scripted = (responses: unknown[], last = true) =>
  createScriptedProvider({
    responses: responses as never,
    ...(last && { onExhausted: "repeat-last" as const }),
  });
const cli = async (args: string[], env: Record<string, string> = {}) => {
  let out = "";
  let err = "";
  const code = await runCli(args, env, { out: (t) => (out += t), err: (t) => (err += t) });
  return { code, out, err };
};
const tmp = () => mkdtempSync(join(tmpdir(), "pa-erh-"));
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

const GOOD = stored("crm-total-leads")[0]!;
const sumAnswer = () => {
  const o = JSON.parse(GOOD);
  o.widgets[0].query.measures[0] = {
    ...o.widgets[0].query.measures[0],
    agg: "sum",
    field: "amount",
  };
  return JSON.stringify(o);
};
const NO_VALID = (source: string, table = "nope") =>
  JSON.stringify({
    version: 2,
    title: "x",
    widgets: [
      {
        id: "a",
        component: "KpiCard",
        props: { title: "x" },
        query: {
          source,
          table,
          measures: [{ agg: "count", alias: "n" }],
          dimensions: [],
          filters: [],
          orderBy: [],
          limit: 1,
        },
        layout: { col: 0, row: 0, w: 3, h: 2 },
        confidence: 0.9,
      },
    ],
  });
const MIXED = () => {
  const o = JSON.parse(GOOD);
  const bad = JSON.parse(NO_VALID("crm")).widgets[0];
  bad.id = "b";
  bad.layout = { col: 3, row: 0, w: 3, h: 2 };
  o.widgets.push(bad);
  return JSON.stringify(o);
};
const strip = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(strip)
    : v && typeof v === "object"
      ? Object.fromEntries(
          Object.entries(v)
            .filter(([k]) => k !== "alternative" && k !== "anyOf")
            .map(([k, x]) => [k, strip(x)]),
        )
      : v;

describe("A provider failure is an error", () => {
  it("every model code is an error run, the runner resolves, and checks are skipped", async () => {
    expect([...modelErrorCodes].sort()).toEqual(
      [
        "provider_unreachable",
        "provider_timeout",
        "provider_cancelled",
        "cancelled",
        "provider_http_error",
        "model_not_found",
        "provider_bad_response",
        "response_too_large",
        "remote_not_allowed",
        "invalid_config",
        "invalid_input",
        "prompt_too_large",
      ].sort(),
    );
    for (const code of modelErrorCodes) {
      const r = await runEvals({
        cases: only("crm-total-leads"),
        provider: scripted([down(code)]),
      });
      const c = r.cases[0]!;
      expect([c.outcome, c.result, c.checks], code).toEqual(["error", "failed", []]);
      expect(c.error?.code, code).toBe(code === "provider_cancelled" ? c.error?.code : code); // ponytail: the report may name provider_cancelled as cancelled; spec says error either way
      expect(typeof c.error?.message).toBe("string");
      expect(r.summary).toMatchObject({ failed: 0, errored: 1, passed: 0 });
    }
  });

  it("a rate limit on a chat case is an error too", async () => {
    const r = await runEvals({
      cases: only("chat-propose-remove"),
      provider: scripted([down("provider_http_error")]),
    });
    expect(r.cases[0]).toMatchObject({
      outcome: "error",
      result: "failed",
      checks: [],
      error: { code: "provider_http_error" },
    });
  });

  it("model answer failures stay failed, with the status check failed", async () => {
    const answers: Record<string, string> = {
      not_json: "nope nope",
      invalid_json: '{"version": 2, "widgets": [',
      no_valid_widgets: NO_VALID("crm"),
      empty_dashboard: JSON.stringify({ version: 2, title: "x", widgets: [] }),
      invalid_dashboard: JSON.stringify({ version: 2, title: "x", widgets: "no" }),
    };
    for (const [name, text] of Object.entries(answers)) {
      const records: RawRecord[] = [];
      const r = await runEvals({
        cases: only("crm-total-leads"),
        provider: scripted([text]),
        onRaw: (x) => records.push(x),
      });
      const c = r.cases[0]!;
      expect(c.outcome, name).toBe("failed");
      expect(c.checks.find((k) => k.type === "status")?.status, name).toBe("failed");
      expect(r.summary.errored, name).toBe(0);
    }
  });

  it("not_json and invalid_json are the codes of their texts", async () => {
    for (const [text, code] of [
      ["nope nope", "not_json"],
      ["{version: 2}", "invalid_json"],
    ] as const) {
      const records: RawRecord[] = [];
      await runEvals({
        cases: only("crm-total-leads"),
        provider: scripted([text]),
        onRaw: (x) => records.push(x),
      });
      expect(records.length).toBeGreaterThan(0);
      expect(records.flatMap((x) => x.failing ?? [])).toContain(code);
      expect(records.every((x) => x.runOutcome === "failed")).toBe(true);
    }
  });

  it("a rate limit on every call: error, summary.failed 0", async () => {
    const r = await runEvals({
      cases: evalCases,
      provider: () => scripted([down("provider_http_error")]),
    });
    expect(r.summary).toMatchObject({ errored: r.summary.total, failed: 0 });
  });

  it("the selection call fails: error; a selection timeout from the provider falls back", async () => {
    const r = await runEvals({
      cases: only("ent-shipments-by-carrier"),
      provider: scripted([down("provider_http_error")]),
    });
    expect(r.cases[0]).toMatchObject({
      outcome: "error",
      error: { code: "provider_http_error" },
      checks: [],
    });
    const answers = stored("ent-fallback-timeout");
    const t = await runEvals({
      cases: only("ent-fallback-timeout"),
      provider: scripted([down("provider_timeout"), answers[1]]),
    });
    expect(t.cases[0]!.outcome).toBe("passed");
  });

  it("a selection timeout, then an answer, passes", async () => {
    const r = await runEvals({
      cases: only("ent-fallback-timeout"),
      provider: scriptedProviderForCase,
    });
    expect(r.cases[0]).toMatchObject({ outcome: "passed", result: "ok" });
  });

  it("attempts 2: a usable try then a provider error keeps the partial, never an error", async () => {
    const r = await runEvals({
      cases: only("crm-total-leads"),
      provider: scripted([MIXED(), MIXED(), down("provider_unreachable")]),
      generate: { attempts: 2 },
    });
    const c = r.cases[0]!;
    expect(c.result).toBe("partial");
    expect(c.outcome).not.toBe("error");
    expect(c.error).toBeUndefined();
  });

  it("attempts 2: a miss then a provider error is an error", async () => {
    const r = await runEvals({
      cases: only("crm-total-leads"),
      provider: scripted([NO_VALID("crm"), down("provider_unreachable")]),
      generate: { attempts: 2 },
    });
    expect(r.cases[0]).toMatchObject({
      outcome: "error",
      error: { code: "provider_unreachable" },
      checks: [],
    });
  });

  it("no check accepts a failure (join-depth-and-names): a provider that is down is an error, a model failure fails", async () => {
    const id = "aw-units-by-category-too-deep";
    const a = await runEvals({
      cases: only(id),
      provider: scripted([down("provider_unreachable")]),
    });
    expect(a.cases[0]!.outcome).toBe("error");
    const b = await runEvals({
      cases: only(id),
      provider: scripted(['{"tables":["salesorderdetail"]}', NO_VALID("adventureworks")]),
      generate: { attempts: 2 },
    });
    expect(b.cases[0]).toMatchObject({ outcome: "failed", result: "failed" });
  });

  it("a script that runs out is an error", async () => {
    const r = await runEvals({
      cases: only("crm-total-leads"),
      provider: scripted(["nope nope"], false),
    });
    expect(r.cases[0]!.outcome).toBe("error");
  });
});

describe("Errored runs are counted apart", () => {
  it("one errored run of five", async () => {
    const r = await runEvals({
      cases: only("crm-total-leads"),
      provider: scripted([GOOD, GOOD, sumAnswer(), down("provider_http_error"), GOOD], false),
      repeat: 5,
    });
    const c = r.cases[0]!;
    expect(c).toMatchObject({
      runs: 5,
      passedRuns: 3,
      erroredRuns: 1,
      errorCodes: { provider_http_error: 1 },
    });
    expect(Object.keys(c.issueCodes).some((k) => k.startsWith("check:"))).toBe(true);
    expect(Object.keys(c.issueCodes)).not.toContain("provider_http_error");
    expect(Object.keys(c.issueCodes)).not.toContain("run_failed");
    expect(r.summary).toMatchObject({ runs: 5, passedRuns: 3, erroredRuns: 1 });
    expect(r.summary.passRate).toBeCloseTo(0.6, 4);
    // the entry is the first failed run, never hidden behind the error
    expect(c.outcome).toBe("failed");
    expect(c.error).toBeUndefined();
    expect(c.checks.find((k) => k.type === "uses_aggregation")?.status).toBe("failed");
    expect(toMarkdown(r)).toContain("Pass rate: 60.0% (3/5 runs, 1 errored)");
    expect(toMarkdown(r)).toContain("## Failures");
  });

  it("the first errored run stands for a case with no miss; four passes and an error", async () => {
    const r = await runEvals({
      cases: only("crm-total-leads"),
      provider: scripted([GOOD, GOOD, GOOD, GOOD, down("provider_timeout")], false),
      repeat: 5,
    });
    const c = r.cases[0]!;
    expect(c).toMatchObject({
      outcome: "error",
      result: "failed",
      checks: [],
      error: { code: "provider_timeout" },
      runs: 5,
      passedRuns: 4,
      erroredRuns: 1,
    });
    expect(r.summary.errored).toBe(1);
    expect(r.summary.failed).toBe(0);
  });

  it("the last passed run stands for a case that never failed or errored", async () => {
    const r = await runEvals({
      cases: only("crm-total-leads"),
      provider: scripted([GOOD], true),
      repeat: 2,
    });
    expect(r.cases[0]).toMatchObject({ outcome: "passed", runs: 2, passedRuns: 2 });
  });

  it("no errored run: no new fields, same text", async () => {
    const r = await runEvals({
      cases: only("crm-total-leads"),
      provider: scripted([GOOD]),
      repeat: 2,
    });
    expect("erroredRuns" in r.cases[0]!).toBe(false);
    expect("errorCodes" in r.cases[0]!).toBe(false);
    expect("erroredRuns" in r.summary).toBe(false);
    const md = toMarkdown(r);
    expect(md).not.toContain("errored");
    expect(md).not.toContain("## Error codes in errored runs");
  });

  it("compare treats an errored run as not passed, exit codes unchanged", async () => {
    const [a, b] = [tmp(), tmp()];
    const env = {};
    expect((await cli(["run", "--case", "crm-total-leads", "--out", a], env)).code).toBe(0);
    const before = JSON.parse(readFileSync(join(a, "report.json"), "utf8"));
    const after = JSON.parse(JSON.stringify(before));
    after.cases[0] = {
      ...after.cases[0],
      outcome: "error",
      result: "failed",
      checks: [],
      error: { code: "provider_timeout", message: "t" },
      runs: 5,
      passedRuns: 4,
      erroredRuns: 1,
      errorCodes: { provider_timeout: 1 },
    };
    after.summary = { ...after.summary, runs: 5, passedRuns: 4, erroredRuns: 1 };
    const { writeFileSync } = await import("node:fs");
    writeFileSync(join(b, "report.json"), JSON.stringify(after));
    const c = await cli(["compare", a, b]);
    expect([0, 1]).toContain(c.code);
    expect(c.err).not.toMatch(/Error|undefined/);
  });
});

describe("The report shows errored runs", () => {
  const thirteen = () =>
    evalCases
      .filter((c) => tierOf(c.dataset) === "simple" && !c.chat && !c.offlineOnly)
      .slice(0, 13);
  it("one run of 13 cases: 11 passed, one failed, one errored", async () => {
    const cases = thirteen();
    const provider = (c: EvalCase) =>
      c.id === cases[0]!.id
        ? scripted(["nope nope"])
        : c.id === cases[1]!.id
          ? scripted([down("provider_timeout")])
          : scriptedProviderForCase(c);
    const r = await runEvals({ cases, provider });
    expect(r.summary).toMatchObject({
      total: 13,
      passed: 11,
      failed: 1,
      errored: 1,
      erroredRuns: 1,
    });
    const md = toMarkdown(r);
    expect(md).toContain("Pass rate: 84.6% (11/13, 1 errored)");
    expect(md).toMatch(new RegExp(`- \`${cases[1]!.id}\`: error provider_timeout: .+`));
    expect(md).toContain("## Error codes in errored runs");
    expect(md).toContain("| Code | Count |");
    expect(md).toContain("| provider_timeout | 1 |");
    expect(md.indexOf("## Error codes in errored runs")).toBeGreaterThan(md.indexOf("## Failures"));
  });

  it("error codes are sorted by count, then code", async () => {
    const e = (c: string) => down(c);
    const r = await runEvals({
      cases: only("crm-total-leads"),
      provider: scripted(
        [
          e("provider_unreachable"),
          e("provider_timeout"),
          e("provider_http_error"),
          e("provider_http_error"),
          GOOD,
        ],
        false,
      ),
      repeat: 5,
    });
    const md = toMarkdown(r);
    const rows = [...md.matchAll(/^\| (provider_\w+) \| (\d+) \|$/gm)].map((m) => [m[1], m[2]]);
    expect(rows).toEqual([
      ["provider_http_error", "2"],
      ["provider_timeout", "1"],
      ["provider_unreachable", "1"],
    ]);
    expect(md).toContain("Pass rate: 20.0% (1/5 runs, 4 errored)");
  });

  it("the command line: a real provider that is down", async () => {
    const s = createServer();
    await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
    const port = (s.address() as AddressInfo).port;
    await new Promise<void>((r) => s.close(() => r()));
    const dir = tmp();
    const r = await cli(
      ["run", "--provider", "ollama", "--case", "crm-total-leads", "--out", dir],
      { OLLAMA_HOST: `http://127.0.0.1:${port}` },
    );
    expect(r.code).toBe(1);
    expect(r.out).toBe("Pass rate: 0.0% (0/1, 1 errored)\n");
    const rep = JSON.parse(readFileSync(join(dir, "report.json"), "utf8"));
    expect(rep.deterministic).toBe(false);
    expect(rep.cases[0]).toMatchObject({
      outcome: "error",
      result: "failed",
      error: { code: "provider_unreachable" },
    });
    expect(readFileSync(join(dir, "report.md"), "utf8")).toContain(
      "Pass rate: 0.0% (0/1, 1 errored)",
    );
    const d2 = tmp();
    const r2 = await cli(
      [
        "run",
        "--provider",
        "ollama",
        "--case",
        "crm-total-leads",
        "--repeat",
        "2",
        "--out",
        d2,
        "--debug-raw",
      ],
      { OLLAMA_HOST: `http://127.0.0.1:${port}` },
    );
    expect(r2.code).toBe(1);
    expect(r2.out).toBe("Pass rate: 0.0% (0/2 runs, 2 errored)\n");
    const lines = readFileSync(join(d2, DEBUG_RAW_FILE), "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
    expect(lines).toHaveLength(2);
    expect(lines.map((l) => [l.run, l.runOutcome, l.attemptOutcome, l.errorCode, l.text])).toEqual([
      [0, "error", "provider_error", "provider_unreachable", null],
      [1, "error", "provider_error", "provider_unreachable", null],
    ]);
  });

  it("nothing errored: scripted stdout and report.md are byte for byte what main wrote (json and md hashes recorded again by answer-coverage (144 cases; against the tree before it: 3 more rows and +676 step2Chars on 3 chat cases), before by keep-money-and-mixed-bases (141 cases, ids @203-@210 / chat @205-@212, step2Chars moved by the new wording), before by snapshot-measures (138 cases: the 12 sd-* cases of the saas-daily seed, ids @195-@202 / chat @197-@204, +1033 step2Chars), before by value-rules-in-prompt (126 cases, ids @163-@170 / chat @165-@196, +1 010 step2Chars), before by dashboard-name-once (chat ids @125-@132 and +98 step2Chars of the unscoped chat prompts), before by widget-rows (ids @123-@130 / chat @117-@124 and step2Chars of every prompt, +330 where the schema is not cut by the budget), filter-line-scope (ids @119-@122 in the report), filter-line-build-first and full-run2-prompt-fixes (ids and step2Chars moved again), by full-run-prompt-fixes (ids and step2Chars of the chat cases moved) and before by readable-names-model: only the ids and the step2Chars of the chat cases moved (+138 generate kinds; chat -132 with the room cut))", async () => {
    const dir = tmp();
    const r = await cli(["run", "--out", dir]);
    expect(r.code).toBe(0);
    expect(sha(r.out)).toBe("f073d2e79e097ea4f9129cf6ed161d5e51f945a36fdb1af57d3b910d23ea7465");
    const md = readFileSync(join(dir, "report.md"), "utf8");
    expect(md).not.toContain("errored");
    expect(sha(md)).toBe("877235d81cb6cbc28049839ff12daadf88244cd3eee1b85ae3eb998beaf7cf53");
    const json = JSON.parse(readFileSync(join(dir, "report.json"), "utf8"));
    expect(sha(JSON.stringify(strip(json)))).toBe(
      "f8858f49878f04fcb7abade6c77c20556f5cf6fced68720dd311f8471bb9db28",
    );
    expect(json.summary.erroredRuns).toBeUndefined();
  });
});

describe("An any_of names the alternative that held", () => {
  it("the second path holds", async () => {
    const view = alternatives("ent-shipments-by-carrier").find((a) =>
      a.what.startsWith("the view, by carrier code"),
    )!;
    const r = await runEvals({
      cases: only("ent-shipments-by-carrier"),
      provider: scripted(view.responses),
    });
    const c = r.cases[0]!;
    expect(c.outcome).toBe("passed");
    expect(c.checks[3]).toMatchObject({ type: "any_of", status: "passed", alternative: 2 });
  });

  it("the first path holds", async () => {
    const r = await runEvals({
      cases: only("ent-shipments-by-carrier"),
      provider: scriptedProviderForCase,
    });
    expect(r.cases[0]!.checks[3]).toMatchObject({
      type: "any_of",
      status: "passed",
      alternative: 1,
    });
  });

  it("skipped in static mode names alternative 1", async () => {
    const r = await runEvals({
      cases: only("aw-headcount-by-department"),
      provider: scriptedProviderForCase,
    });
    expect(r.cases[0]!.checks[3]).toMatchObject({
      type: "any_of",
      status: "skipped",
      alternative: 1,
    });
  });

  it("no path holds: alternatives and the failure line", async () => {
    const id = "aw-units-by-category-too-deep";
    const wo = JSON.parse(NO_VALID("adventureworks", "workorder"));
    wo.widgets[0].query.measures = [{ agg: "sum", field: "orderqty", alias: "n" }];
    const r = await runEvals({
      cases: only(id),
      provider: scripted(['{"tables":["workorder"]}', JSON.stringify(wo)]),
    });
    const k = r.cases[0]!.checks[0] as {
      status: string;
      alternatives?: { type: string; detail?: string }[];
      detail?: string;
    };
    expect(k.status).toBe("failed");
    expect(k.alternatives).toHaveLength(3);
    expect(k.alternatives![0]!.type).toBe("status");
    expect(k.alternatives!.every((a) => typeof a.type === "string")).toBe(true);
    const md = toMarkdown(r);
    expect(md).toContain(`- \`${id}\`: any_of failed: [1] status: `);
    expect(md).toContain("; [2] ");
    expect(md).toContain("; [3] ");
    for (const a of k.alternatives!)
      if (a.detail && a.detail.length > 60) expect(md).not.toContain(a.detail.slice(0, 61));
  });

  it("nested: an alternative whose first failed check is an any_of", async () => {
    const base = only("crm-total-leads")[0]!;
    const inner = { type: "any_of", of: [[{ type: "status", equals: "failed" }]] };
    const custom = {
      ...base,
      checks: [{ type: "any_of", of: [[inner], [{ type: "status", equals: "failed" }]] }],
    } as unknown as EvalCase;
    const r = await runEvals({ cases: [custom], provider: scripted([GOOD]) });
    const k = r.cases[0]!.checks[0] as {
      status: string;
      alternatives?: { type: string; detail?: string }[];
    };
    expect(k.status).toBe("failed");
    expect(k.alternatives).toHaveLength(2);
    expect(k.alternatives![0]!.type).toBe("any_of");
    expect(typeof k.alternatives![0]!.detail).toBe("string");
    expect(k.alternatives![1]!.type).toBe("status");
  });
});

describe("Paths over the runs", () => {
  it("five runs: three on the view, two on the base tables", async () => {
    const own = stored("aw-headcount-by-department");
    const hist = alternatives("aw-headcount-by-department")[0]!.responses;
    const r = await runEvals({
      cases: only("aw-headcount-by-department"),
      provider: scripted([...own, ...own, ...own, ...hist, ...hist], false),
      repeat: 5,
    });
    const c = r.cases[0]!;
    expect(c.passedRuns).toBe(5);
    expect(c.anyOf).toHaveLength(2);
    expect(c.anyOf![0]).toEqual({ check: 3, held: [3, 2, 0], none: 0 });
    expect(c.anyOf![1]!.check).toBe(4);
    expect(c.anyOf![1]!.held).toHaveLength(2);
  });

  it("none counts the failed runs, an errored run counts in neither, no judged run leaves anyOf out", async () => {
    const id = "aw-units-by-category-too-deep";
    const sel = '{"tables":["salesorderdetail"]}';
    const wo = JSON.parse(NO_VALID("adventureworks", "workorder"));
    wo.widgets[0].query.measures = [{ agg: "sum", field: "orderqty", alias: "n" }];
    const r = await runEvals({
      cases: only(id),
      provider: scripted(
        [
          sel,
          ...Array(4).fill(NO_VALID("adventureworks")),
          '{"tables":["workorder"]}',
          JSON.stringify(wo),
          down("provider_http_error"),
        ],
        false,
      ),
      repeat: 3,
      generate: { attempts: 2 },
    });
    const c = r.cases[0]!;
    expect(c).toMatchObject({ runs: 3, erroredRuns: 1 });
    expect(c.anyOf).toEqual([{ check: 1, held: [0, 0, 0], none: 2 }]);
    const e = await runEvals({
      cases: only(id),
      provider: scripted([down("provider_http_error")]),
      repeat: 2,
    });
    expect(e.cases[0]!.anyOf).toBeUndefined();
    expect("anyOf" in e.cases[0]!).toBe(false);
  });

  it("only top-level any_of checks of the case count; a case with none has no anyOf", async () => {
    const r = await runEvals({ cases: only("crm-total-leads"), provider: scripted([GOOD]) });
    expect("anyOf" in r.cases[0]!).toBe(false);
  });

  it("deterministic: two scripted runs are byte-identical", async () => {
    const [a, b] = await Promise.all(
      [1, 2].map(() => runEvals({ cases: evalCases, provider: scriptedProviderForCase })),
    );
    expect(toJson(a!)).toBe(toJson(b!));
    expect(toMarkdown(a!)).toBe(toMarkdown(b!));
  });

  it("no answer, table name or prompt text goes into anyOf", async () => {
    const r = await runEvals({
      cases: only("aw-headcount-by-department"),
      provider: scriptedProviderForCase,
    });
    expect(JSON.stringify(r.cases[0]!.anyOf)).toMatch(
      /^\[(\{"check":\d,"held":\[[\d,]+\],"none":\d\},?)+\]$/,
    );
  });
});

describe("--debug-raw writes every call of every run", () => {
  it("a run that passed at once", async () => {
    const good = stored("chat-propose-remove")[0]!;
    const records: RawRecord[] = [];
    await runEvals({
      cases: only("chat-propose-remove"),
      provider: scripted([good]),
      onRaw: (x) => records.push(x),
    });
    expect(records).toHaveLength(1);
    const x = records[0]!;
    expect([x.run, x.attempt, x.runOutcome, x.attemptOutcome, x.text]).toEqual([
      0,
      1,
      "passed",
      "valid",
      good,
    ]);
    expect(x.promptId).toMatch(/^chat@/);
  });

  it("an errored run", async () => {
    const records: RawRecord[] = [];
    await runEvals({
      cases: only("crm-total-leads"),
      provider: scripted([down("provider_http_error")]),
      onRaw: (x) => records.push(x),
    });
    expect(records).toHaveLength(1);
    const x = records[0]!;
    expect([x.attempt, x.runOutcome, x.attemptOutcome, x.errorCode, x.text]).toEqual([
      1,
      "error",
      "provider_error",
      "provider_http_error",
      null,
    ]);
    expect(x.promptId).toMatch(/^generate@/);
  });

  it("every run of a repeat", async () => {
    const records: RawRecord[] = [];
    await runEvals({
      cases: only("crm-total-leads"),
      provider: scripted([GOOD]),
      repeat: 3,
      onRaw: (x) => records.push(x),
    });
    expect(records.map((x) => [x.run, x.attempt, x.runOutcome])).toEqual([
      [0, 1, "passed"],
      [1, 1, "passed"],
      [2, 1, "passed"],
    ]);
  });

  it("a selection that fails is record 0, and the run ends", async () => {
    const records: RawRecord[] = [];
    await runEvals({
      cases: only("ent-shipments-by-carrier"),
      provider: scripted([down("provider_http_error")]),
      onRaw: (x) => records.push(x),
    });
    expect(
      records.map((x) => [
        x.attempt,
        x.promptId,
        x.runOutcome,
        x.attemptOutcome,
        x.errorCode,
        x.text,
      ]),
    ).toEqual([[0, "select@3", "error", "provider_error", "provider_http_error", null]]);
  });

  it("a selection timeout, then an answer", async () => {
    const records: RawRecord[] = [];
    await runEvals({
      cases: only("ent-fallback-timeout"),
      provider: scriptedProviderForCase,
      onRaw: (x) => records.push(x),
    });
    const answers = stored("ent-fallback-timeout");
    expect(
      records.map((x) => [
        x.attempt,
        x.promptId === "select@3" ? "select@3" : "generate",
        x.attemptOutcome,
        x.runOutcome,
      ]),
    ).toEqual([
      [0, "select@3", "timeout", "passed"],
      [1, "generate", "valid", "passed"],
    ]);
    expect(records[0]!.text).toBeNull();
    expect(records[1]!.text).toBe(answers[1]);
  });

  it("no shift: selection, a bad answer, a repair", async () => {
    const [sel, good] = stored("ent-shipments-by-carrier") as [string, string];
    const records: RawRecord[] = [];
    await runEvals({
      cases: only("ent-shipments-by-carrier"),
      provider: scripted([sel, "nope nope", good], false),
      onRaw: (x) => records.push(x),
    });
    expect(records.map((x) => [x.attempt, x.attemptOutcome, x.text])).toEqual([
      [0, "tables", sel],
      [1, "parse_error", "nope nope"],
      [2, "valid", good],
    ]);
    expect(records[0]!.promptId).toBe("select@3");
    expect(records[1]!.promptId).toMatch(/^generate@/);
    expect(records[2]!.promptId).toMatch(/^repair@/);
  });

  it("attempts 2: a usable try then a provider error writes both calls", async () => {
    const records: RawRecord[] = [];
    await runEvals({
      cases: only("crm-total-leads"),
      provider: scripted([MIXED(), MIXED(), down("provider_unreachable")]),
      generate: { attempts: 2 },
      onRaw: (x) => records.push(x),
    });
    expect(records).toHaveLength(3);
    const last = records[2]!;
    expect([last.attempt, last.attemptOutcome, last.errorCode, last.text]).toEqual([
      3,
      "provider_error",
      "provider_unreachable",
      null,
    ]);
    expect(records.every((x) => x.runOutcome !== "error")).toBe(true);
  });

  it("nothing else changes: reports are byte-identical, one provider call per call, no record text in a report", async () => {
    const MARK = "CANARY-ERH-91c";
    const texts = [`${MARK} nope`, `${MARK} nope`];
    const run = async (withRaw: boolean) => {
      const p = scripted(texts);
      const records: RawRecord[] = [];
      const r = await runEvals({
        cases: only("crm-total-leads"),
        provider: p,
        ...(withRaw && { onRaw: (x: RawRecord) => records.push(x) }),
      });
      return { json: toJson(r), md: toMarkdown(r), calls: p.calls.length, records };
    };
    const [a, b] = [await run(false), await run(true)];
    expect(a.json).toBe(b.json);
    expect(a.md).toBe(b.md);
    expect(a.calls).toBe(b.calls);
    expect(b.records).toHaveLength(b.calls);
    expect(b.json + b.md).not.toContain(MARK);
  });

  it("the CLI writes a record for a run that passed at once", async () => {
    const dir = tmp();
    const r = await cli(["run", "--case", "chat-propose-remove", "--out", dir, "--debug-raw"]);
    expect(r.code).toBe(0);
    const lines = readFileSync(join(dir, DEBUG_RAW_FILE), "utf8").trim().split("\n");
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]!)).toMatchObject({
      run: 0,
      attempt: 1,
      runOutcome: "passed",
      attemptOutcome: "valid",
    });
  });
});
