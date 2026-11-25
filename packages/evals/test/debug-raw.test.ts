import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createScriptedProvider } from "@paneloom/model";
import { DEBUG_RAW_FILE, evalCases, runCli, runEvals, type RawRecord } from "../src/index.js";
import { read } from "./helpers.js";

const stored = (id: string) => (JSON.parse(readFileSync(new URL(`../scripted/${id}.json`, import.meta.url), "utf8")) as { responses: string[] }).responses;
const only = (id: string) => evalCases.filter((c) => c.id === id);
const MARK = "CANARY-RAW-7f3";
const cli = async (args: string[]) => {
  let out = "";
  let err = "";
  const code = await runCli(args, {}, { out: (t) => (out += t), err: (t) => (err += t) });
  return { code, out, err };
};

describe("--debug-raw", () => {
  it("a chat run that failed gives both attempts to onRaw, and the text is not in the report", async () => {
    const records: RawRecord[] = [];
    const bad = `${MARK} {"outcome": "changes", "widgets": [`;
    const report = await runEvals({ cases: only("chat-propose-remove"), provider: createScriptedProvider({ responses: [bad, bad] as never }), onRaw: (r) => records.push(r) });
    expect(report.summary.failed).toBe(1);
    expect(records.map((r) => [r.case, r.run, r.attempt, r.promptId, r.runOutcome, r.attemptOutcome, r.text])).toEqual([
      ["chat-propose-remove", 0, 1, "chat@115", "failed", "parse_error", bad],
      ["chat-propose-remove", 0, 2, "chat-repair@115", "failed", "parse_error", bad],
    ]);
    expect(records[0]!.failing).toEqual(expect.arrayContaining(["invalid_json", "check:status", "check:chat_outcome"]));
    expect(records[0]!.errorCode).toBe("invalid_json");
    expect(JSON.stringify(report)).not.toContain(MARK);
  });

  it("a run that passed after a repair gives both attempts; a run that passed at once gives one record", async () => {
    const good = stored("chat-propose-remove")[0]!;
    const repaired: RawRecord[] = [];
    await runEvals({ cases: only("chat-propose-remove"), provider: createScriptedProvider({ responses: [`${MARK} {`, good] as never }), onRaw: (r) => repaired.push(r) });
    expect(repaired.map((r) => [r.attempt, r.runOutcome, r.attemptOutcome])).toEqual([[1, "passed", "parse_error"], [2, "passed", "valid"]]);
    expect(repaired[1]!.text).toBe(good);
    const plain: RawRecord[] = [];
    await runEvals({ cases: only("chat-propose-remove"), provider: createScriptedProvider({ responses: [good] as never }), onRaw: (r) => plain.push(r) });
    expect(plain.map((r) => [r.run, r.attempt, r.promptId, r.runOutcome, r.attemptOutcome, r.text])).toEqual([[0, 1, expect.stringMatching(/^chat@/), "passed", "valid", good]]);
  });

  it("works for a generate case and counts the runs from 0", async () => {
    const good = stored("crm-total-leads")[0]!;
    const records: RawRecord[] = [];
    // run 0 passes, run 1 answers with a refusal-free but wrong JSON twice
    const provider = createScriptedProvider({ responses: [good, `${MARK} nope`, `${MARK} nope`] as never });
    const report = await runEvals({ cases: only("crm-total-leads"), provider, repeat: 2, onRaw: (r) => records.push(r) });
    expect(report.summary.runs).toBe(2);
    expect(records.map((r) => [r.run, r.attempt, r.promptId])).toEqual([[0, 1, "generate@121"], [1, 1, "generate@121"], [1, 2, "repair@121"]]);
    expect(records[1]!.failing).toContain("not_json");
  });

  it("with table selection the selection answer is its own record (attempt 0, select@3) and each attempt has its own answer", async () => {
    const [sel, good] = stored("ent-shipments-by-carrier") as [string, string];
    const records: RawRecord[] = [];
    const bad = `${MARK} nope`;
    const report = await runEvals({ cases: only("ent-shipments-by-carrier"), provider: createScriptedProvider({ responses: [sel, bad, good] as never }), onRaw: (r) => records.push(r) });
    expect(report.summary.passed).toBe(1);
    expect(records.map((r) => [r.attempt, r.promptId, r.attemptOutcome, r.text])).toEqual([
      [0, "select@3", "tables", sel],
      [1, expect.stringMatching(/^generate@/), "parse_error", bad],
      [2, expect.stringMatching(/^repair@/), "valid", good],
    ]);
  });

  it("a medium-tier run that fails as a whole still writes the selection as attempt 0 with select@3", async () => {
    const [sel] = stored("ent-shipments-by-carrier") as [string];
    const records: RawRecord[] = [];
    const base = createScriptedProvider({ responses: [sel, "{}"] as never });
    let n = 0;
    // the second answer's text can be read once (by the recorder); the flow's own read throws outside its error handling, so the run fails as a whole
    const provider = {
      ...base,
      chat: async (...a: Parameters<typeof base.chat>) => {
        const r = await base.chat(...a);
        if (n++ === 0) return r;
        let reads = 0;
        return { ...r, get text(): string { if (reads++ > 0) throw new Error("boom"); return `${MARK} second`; } };
      },
    };
    const report = await runEvals({ cases: only("ent-shipments-by-carrier"), provider, onRaw: (r) => records.push(r) });
    expect(report.cases[0]!.outcome).toBe("error");
    expect(records.every((r) => r.runOutcome === "error")).toBe(true);
    expect(records.map((r) => [r.attempt, r.promptId, r.errorCode, r.text])).toEqual([[0, "select@3", "run_failed", sel], [1, null, "run_failed", `${MARK} second`]]);
  });

  it("the provider given is called once per call, with or without onRaw", async () => {
    const provider = createScriptedProvider({ responses: stored("chat-propose-remove") as never });
    const report = await runEvals({ cases: only("chat-propose-remove"), provider });
    expect(report.summary.passed).toBe(1);
    expect(provider.calls).toHaveLength(1);
  });

  it("the CLI writes debug-raw.jsonl beside the report only with the flag", async () => {
    const dir = mkdtempSync(join(tmpdir(), "pa-raw-"));
    const r = await cli(["run", "--case", "chat-propose-remove", "--out", dir]);
    expect(r.code).toBe(0);
    expect(existsSync(join(dir, DEBUG_RAW_FILE))).toBe(false);
    const dir2 = mkdtempSync(join(tmpdir(), "pa-raw-"));
    const r2 = await cli(["run", "--case", "chat-propose-remove", "--out", dir2, "--debug-raw"]);
    expect(r2.code).toBe(0);
    expect(readFileSync(join(dir2, DEBUG_RAW_FILE), "utf8")).not.toBe(""); // every run is written, passed ones too
    expect(readFileSync(join(dir, "report.json"), "utf8")).toBe(readFileSync(join(dir2, "report.json"), "utf8"));
    expect((await cli(["run", "--help-me"])).err).toContain("--debug-raw");
  });

  it("is in .gitignore, and compare reads report.json only", async () => {
    expect(read("../../.gitignore").split("\n")).toContain(DEBUG_RAW_FILE);
    const [a, b] = [mkdtempSync(join(tmpdir(), "pa-raw-")), mkdtempSync(join(tmpdir(), "pa-raw-"))];
    for (const d of [a, b]) {
      expect((await cli(["run", "--case", "crm-total-leads", "--out", d, "--debug-raw"])).code).toBe(0);
      writeFileSync(join(d, DEBUG_RAW_FILE), `{"text":"${MARK}"}\n`);
    }
    const c = await cli(["compare", a, b]);
    expect(c.code).toBe(0);
    expect(c.out).not.toContain(MARK);
  });
});
