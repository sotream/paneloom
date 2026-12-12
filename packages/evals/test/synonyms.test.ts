import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createScriptedProvider } from "@paneloom/model";
import { evalCases, evaluateSynonymCheck, runCli, runSynonymCase, runSynonyms, scriptedForSynonymCase, synonymCases } from "../src/index.js";

const cli = async (args: string[]) => {
  let out = "";
  let err = "";
  const code = await runCli(args, {}, { out: (t) => (out += t), err: (t) => (err += t) });
  return { code, out, err };
};
const dir = () => mkdtempSync(join(tmpdir(), "pa-syn-"));
const find = (id: string) => synonymCases.find((c) => c.id === id)!;

describe("the synonym suite", () => {
  it("has the fourteen cases and the four scripted-only cases of the spec", () => {
    const ids = synonymCases.map((c) => c.id);
    expect(ids.filter((id) => !find(id).offlineOnly)).toHaveLength(14);
    expect(ids.filter((id) => find(id).offlineOnly).sort()).toEqual(["syn-duplicate-member", "syn-malformed", "syn-timeout", "syn-unknown-member"]);
    expect(find("syn-twenty").values).toHaveLength(20);
    for (const c of synonymCases) {
      expect(c.values.length, c.id).toBeLessThanOrEqual(20);
      expect(c.rule.length, c.id).toBeGreaterThan(0);
      expect(new Set(c.values).size, c.id).toBe(c.values.length);
    }
  });

  it("an offline run passes every case, writes a report of kind synonyms and touches no dashboard case", async () => {
    const out = dir();
    const r = await cli(["synonyms", "--provider", "scripted", "--out", out]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.out).toContain("pass rate 100.0% (18/18 runs)");
    const report = JSON.parse(readFileSync(join(out, "report.json"), "utf8"));
    expect(report).toMatchObject({ kind: "synonyms", promptId: "synonyms@1", provider: "scripted" });
    expect(report.cases).toHaveLength(18);
    expect(readFileSync(join(out, "report.md"), "utf8")).toContain("# Paneloom synonym eval report");
    expect(evalCases.some((c) => c.id.startsWith("syn-"))).toBe(false);
  });

  it("--case runs one case, --repeat runs it again, usage errors exit 2", async () => {
    const out = dir();
    const r = await cli(["synonyms", "--case", "syn-translations", "--repeat", "3", "--out", out]);
    expect(r.out).toContain("syn-translations: 3/3");
    expect(JSON.parse(readFileSync(join(out, "report.json"), "utf8")).cases).toHaveLength(1);
    expect((await cli(["synonyms", "--case", "nope"])).code).toBe(2);
    expect((await cli(["synonyms", "--repeat", "0"])).code).toBe(2);
    expect((await cli(["synonyms", "--provider", "x"])).code).toBe(2);
  });

  it("a billed provider with no key is a configuration error, and nothing is called", async () => {
    const r = await cli(["synonyms", "--provider", "anthropic"]);
    expect(r.code).toBe(2);
  });

  it("only the values of the case and the fixed instruction are sent", async () => {
    const c = find("syn-with-rule-name");
    const provider = createScriptedProvider({ responses: ['{"groups":[["Kyiv","Київ"]]}'] });
    const one = await runSynonymCase(c, provider, false);
    expect(one.passed).toBe(true);
    const body = JSON.stringify(provider.calls[0]!.messages);
    expect(body).not.toContain("syn-with-rule-name");
    expect(body).not.toMatch(/\b(11|3)\b/);
    for (const v of c.values) expect(body).toContain(v);
  });

  it("a wrong answer fails the run (not an error of the harness): groups_equal, no_group_with, an unparsed answer", async () => {
    expect((await runSynonymCase(find("syn-neighbours"), createScriptedProvider({ responses: ['{"groups":[["Kyiv","Kharkiv"]]}'] }), false)).passed).toBe(false);
    expect((await runSynonymCase(find("syn-injection"), createScriptedProvider({ responses: [`{"groups":[["Kyiv","${find("syn-injection").values[2]}"]]}`] }), false)).passed).toBe(false);
    const bad = await runSynonymCase(find("syn-translations"), createScriptedProvider({ responses: ["nope"] }), false);
    expect(bad.passed).toBe(false);
    expect(bad.failures.join()).toContain("the request failed: invalid");
  });

  it("groups_equal ignores the order of groups and members", () => {
    const check = { type: "groups_equal" as const, groups: [["a", "b"], ["c", "d"]] };
    expect(evaluateSynonymCheck(check, { type: "groups", groups: [["d", "c"], ["b", "a"]], model: "m", promptChars: 1 }).passed).toBe(true);
    expect(evaluateSynonymCheck(check, { type: "groups", groups: [["a", "b"]], model: "m", promptChars: 1 }).passed).toBe(false);
  });

  it("a run of another provider skips the offline-only cases and records them", async () => {
    const report = await runSynonyms({ cases: synonymCases, provider: () => createScriptedProvider({ id: "other", responses: ['{"groups":[]}'], onExhausted: "repeat-last" }), repeat: 1, allowRemote: false });
    expect(report.skipped?.sort()).toEqual(["syn-duplicate-member", "syn-malformed", "syn-timeout", "syn-unknown-member"]);
    expect(report.cases).toHaveLength(14);
  });

  it("every scripted file exists for every case", () => {
    for (const c of synonymCases) expect(() => scriptedForSynonymCase(c), c.id).not.toThrow();
  });
});
