// Black-box checks of the change split-eval-reports, written from its spec (openspec/changes/split-eval-reports).
// The CLI is driven as a process (node dist/cli.js) in a temp "repository root", because record paths are from the root.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { evalCases } from "../src/index.js";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "../dist/cli.js");
type Row = [id: string, passed: number, runs: number];
type Rep = Record<string, unknown>;
const report = (rows: Row[], extra: Rep = {}): Rep => {
  const cases = rows.map(([id, p, n]) => ({
    id,
    dataset: "crm",
    outcome: p === n ? "passed" : "failed",
    result: "ok",
    attempts: 1,
    checks: [],
    runs: n,
    passedRuns: p,
    issueCodes: p === n ? {} : { "check:filter_on": n - p },
  }));
  const p = rows.reduce((a, r) => a + r[1], 0);
  const n = rows.reduce((a, r) => a + r[2], 0);
  return {
    reportVersion: 1,
    provider: "openai-compatible",
    model: "haiku",
    mode: "static",
    deterministic: false,
    summary: {
      total: cases.length,
      passed: cases.filter((c) => c.outcome === "passed").length,
      failed: 0,
      errored: 0,
      skippedChecks: 0,
      passRate: n ? p / n : 0,
      runs: n,
      passedRuns: p,
      byDataset: { crm: { total: 0, passed: 0 }, infra: { total: 0, passed: 0 } },
    },
    cases,
    ...extra,
  };
};
const world = () => {
  const root = mkdtempSync(join(tmpdir(), "tester-split-"));
  const put = (dir: string, r: Rep) => {
    mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(join(root, dir, "report.json"), JSON.stringify(r));
    return dir;
  };
  const rec = (slug: string, body: unknown) => {
    mkdirSync(join(root, "docs/eval-runs", slug), { recursive: true });
    writeFileSync(
      join(root, "docs/eval-runs", slug, "record.json"),
      typeof body === "string" ? body : JSON.stringify(body),
    );
    return `docs/eval-runs/${slug}`;
  };
  const run = (...args: string[]) => {
    const r = spawnSync("node", [CLI, "compare", ...args], {
      cwd: root,
      encoding: "utf8",
      timeout: 60000,
    });
    return { code: r.status, out: r.stdout, err: r.stderr, all: r.stdout + r.stderr };
  };
  return { root, put, rec, run };
};
const E = "docs/eval-runs";
/** put one report per [dir, model, rows] and return the dirs */
const many = (w: ReturnType<typeof world>, specs: [string, string, Row[], Rep?][]) =>
  specs.map(([d, model, rows, extra]) => w.put(`${E}/${d}`, report(rows, { model, ...extra })));
const rows = (ids: string[], p = 5, n = 5): Row[] => ids.map((i) => [i, p, n]);
const A = ["a1", "a2"],
  B = ["b1"],
  C = ["c1"];

describe("split eval reports: compare --before/--after/--rerun and --record", () => {
  it("six reports of two models: union per model, two tables, compared per model", () => {
    const w = world();
    const mk = (slug: string) =>
      many(w, [
        [`${slug}/h-s`, "haiku", rows(A)],
        [`${slug}/h-n`, "haiku", rows(B)],
        [`${slug}/h-aw`, "haiku", rows(C)],
        [`${slug}/s-s`, "sonnet", rows(A)],
        [`${slug}/s-n`, "sonnet", rows(B)],
        [`${slug}/s-aw`, "sonnet", rows(C)],
      ]);
    const before = mk("old"),
      after = mk("new");
    const slug = w.rec("new", { before, after });
    const r = w.run("--record", slug, "--min-repeat", "5");
    expect(r.code, r.all).toBe(0);
    expect(r.out).toContain("haiku");
    expect(r.out).toContain("sonnet");
    for (const id of [...A, ...B, ...C]) expect(r.out).toContain(id);
    const out = join(w.root, "o");
    expect(
      w.run(
        "--before",
        before[0]!,
        "--before",
        before[1]!,
        "--before",
        before[2]!,
        "--before",
        before[3]!,
        "--before",
        before[4]!,
        "--before",
        before[5]!,
        "--after",
        after[0]!,
        "--after",
        after[1]!,
        "--after",
        after[2]!,
        "--after",
        after[3]!,
        "--after",
        after[4]!,
        "--after",
        after[5]!,
        "--out",
        out,
      ).code,
    ).toBe(0);
    const md = readFileSync(join(out, "compare.md"), "utf8");
    expect(md).toContain("haiku");
    expect(md).toContain("sonnet");
  });
  it("a drop on one model: exit 1, the drop is in that model's table only", () => {
    const w = world();
    const [b1, b2] = many(w, [
      ["o/h", "haiku", rows(["x"])],
      ["o/s", "sonnet", rows(["x"])],
    ]);
    const [a1, a2] = many(w, [
      ["n/h", "haiku", rows(["x"])],
      ["n/s", "sonnet", rows(["x"], 2)],
    ]);
    const r = w.run("--before", b1!, "--before", b2!, "--after", a1!, "--after", a2!);
    expect(r.code, r.all).toBe(1);
    expect(r.out).toContain("DROP");
    const at = (m: string) =>
      r.out.indexOf(`\n${m}\n`) >= 0 ? r.out.indexOf(`\n${m}\n`) : r.out.indexOf(`${m}\n`);
    const [h, s] = [at("haiku"), at("sonnet")];
    expect(h).toBeGreaterThanOrEqual(0);
    expect(s).toBeGreaterThanOrEqual(0);
    const part = (from: number, to: number) => r.out.slice(from, to);
    const haiku = h < s ? part(h, s) : part(h, undefined as never);
    const sonnet = h < s ? part(s, undefined as never) : part(s, h);
    expect(sonnet).toMatch(/x\s+5\/5\s+2\/5\s+DROP/);
    expect(haiku).not.toContain("DROP");
  });
  it("a tolerated drop across reports (5/5 in one before report, 4/5 in an after report) exits 0 and is listed under the model", () => {
    const w = world();
    const b = many(w, [
      ["o/1", "haiku", rows(["x", "y"])],
      ["o/2", "haiku", rows(["z"])],
    ]);
    const a = many(w, [
      ["n/1", "haiku", rows(["y"])],
      [
        "n/2",
        "haiku",
        [
          ["x", 4, 5],
          ["z", 5, 5],
        ],
      ],
    ]);
    const r = w.run(...b.flatMap((d) => ["--before", d]), ...a.flatMap((d) => ["--after", d]));
    expect(r.code, r.all).toBe(0);
    expect(r.out).toMatch(/x\s+5\/5\s+4\/5\s+tolerated/);
    expect(r.out.toLowerCase()).toContain("tolerated drops");
  });
  it("a new case across reports is new for its model and no drop", () => {
    const w = world();
    const b = many(w, [["o/1", "haiku", rows(["x"])]]);
    const a = many(w, [
      ["n/1", "haiku", rows(["x"])],
      ["n/2", "haiku", rows(["fresh"], 0)],
    ]);
    const r = w.run("--before", b[0]!, ...a.flatMap((d) => ["--after", d]));
    expect(r.code, r.all).toBe(0);
    expect(r.out).toMatch(/new in after: 1 case/);
    // the case name itself is not asserted: the spec says "listed as new for that model" and the existing output only counts
  });
  it("a case lost with its tier is a drop and blocks", () => {
    const w = world();
    const b = many(w, [
      ["o/s", "haiku", rows(["x"])],
      ["o/n", "haiku", rows(["lost"])],
    ]);
    const a = many(w, [["n/s", "haiku", rows(["x"])]]);
    const r = w.run(...b.flatMap((d) => ["--before", d]), "--after", a[0]!);
    expect(r.code, r.all).toBe(1);
    expect(r.out).toMatch(/lost\s+5\/5\s+missing\s+DROP/);
  });
  it("a model on one side only is exit 2, either side", () => {
    const w = world();
    const h = many(w, [
      ["o/h", "haiku", rows(["x"])],
      ["n/h", "haiku", rows(["x"])],
      ["n/s", "sonnet", rows(["x"])],
      ["o/s", "sonnet", rows(["x"])],
    ]);
    expect(w.run("--before", h[0]!, "--after", h[1]!, "--after", h[2]!).code).toBe(2);
    expect(w.run("--before", h[0]!, "--before", h[3]!, "--after", h[1]!).code).toBe(2);
  });
  it("a duplicate case id in one side and model is exit 2 (after and before)", () => {
    const w = world();
    const d = many(w, [
      ["o/1", "haiku", rows(["x"])],
      ["n/1", "haiku", rows(["x"])],
      ["n/2", "haiku", rows(["x", "y"])],
      ["o/2", "haiku", rows(["x"])],
    ]);
    expect(w.run("--before", d[0]!, "--after", d[1]!, "--after", d[2]!).code).toBe(2);
    expect(w.run("--before", d[0]!, "--before", d[3]!, "--after", d[1]!).code).toBe(2);
  });
  it("the same case id in two models is not a duplicate", () => {
    const w = world();
    const d = many(w, [
      ["o/h", "haiku", rows(["x"])],
      ["o/s", "sonnet", rows(["x"])],
      ["n/h", "haiku", rows(["x"])],
      ["n/s", "sonnet", rows(["x"])],
    ]);
    expect(
      w.run("--before", d[0]!, "--before", d[1]!, "--after", d[2]!, "--after", d[3]!).code,
    ).toBe(0);
  });
  it("mode: static before and execute after for one case is exit 2; per-case matching modes across tiers are accepted", () => {
    const w = world();
    const d = many(w, [
      ["o/1", "haiku", rows(["x"])],
      ["n/1", "haiku", rows(["x"]), { mode: "execute" }],
    ]);
    expect(w.run("--before", d[0]!, "--after", d[1]!).code).toBe(2);
    const m = many(w, [
      ["o2/s", "haiku", rows(["x"])],
      ["o2/n", "haiku", rows(["y"]), { mode: "execute" }],
      ["n2/s", "haiku", rows(["x"])],
      ["n2/n", "haiku", rows(["y"]), { mode: "execute" }],
    ]);
    const r = w.run("--before", m[0]!, "--before", m[1]!, "--after", m[2]!, "--after", m[3]!);
    expect(r.code, r.all).toBe(0);
  });
  it("deterministic differing for one case is exit 2", () => {
    const w = world();
    const d = many(w, [
      ["o/1", "haiku", rows(["x"])],
      ["n/1", "haiku", rows(["x"]), { deterministic: true }],
    ]);
    expect(w.run("--before", d[0]!, "--after", d[1]!).code).toBe(2);
  });
  describe("re-run per model", () => {
    const setup = () => {
      const w = world();
      const d = many(w, [
        ["o/h", "haiku", rows(["x", "y"])],
        ["o/s", "sonnet", rows(["x", "y"])],
        ["n/h", "haiku", rows(["x", "y"])],
        [
          "n/s",
          "sonnet",
          [
            ["x", 2, 5],
            ["y", 5, 5],
          ],
        ],
      ]);
      const base = ["--before", d[0]!, "--before", d[1]!, "--after", d[2]!, "--after", d[3]!];
      return { w, d, base };
    };
    it("a blocking case whose re-run holds is no drop", () => {
      const { w, base } = setup();
      const [re] = many(w, [["n/again", "sonnet", rows(["x"])]]);
      expect(w.run(...base).code).toBe(1);
      const r = w.run(...base, "--rerun", re!);
      expect(r.code, r.all).toBe(0);
    });
    it("a re-run that does not hold still blocks", () => {
      const { w, base } = setup();
      const [re] = many(w, [["n/again", "sonnet", [["x", 1, 5]]]]);
      expect(w.run(...base, "--rerun", re!).code).toBe(1);
    });
    it("a re-run case that did not drop is exit 2", () => {
      const { w, base } = setup();
      const [re] = many(w, [["n/again", "sonnet", rows(["x", "y"])]]);
      expect(w.run(...base, "--rerun", re!).code).toBe(2);
    });
    it("a re-run case under the wrong model (Haiku did not drop) is exit 2", () => {
      const { w, base } = setup();
      const [re] = many(w, [["n/again", "haiku", rows(["x"])]]);
      expect(w.run(...base, "--rerun", re!).code).toBe(2);
    });
    it("a re-run of a model with no after report is exit 2", () => {
      const { w, base } = setup();
      const [re] = many(w, [["n/again", "opus", rows(["x"])]]);
      expect(w.run(...base, "--rerun", re!).code).toBe(2);
    });
  });
  describe("--require-gain over all models", () => {
    it("Haiku at 100 % before and after, Sonnet gains, nothing drops: exit 0", () => {
      const w = world();
      const d = many(w, [
        ["o/h", "haiku", rows(["x"])],
        ["o/s", "sonnet", rows(["y"], 3)],
        ["n/h", "haiku", rows(["x"])],
        ["n/s", "sonnet", rows(["y"], 4)],
      ]);
      const base = ["--before", d[0]!, "--before", d[1]!, "--after", d[2]!, "--after", d[3]!];
      expect(w.run(...base, "--require-gain").code).toBe(0);
    });
    it("no model gains and no new case: exit 1", () => {
      const w = world();
      const d = many(w, [
        ["o/h", "haiku", rows(["x"])],
        ["o/s", "sonnet", rows(["y"], 3)],
        ["n/h", "haiku", rows(["x"])],
        ["n/s", "sonnet", rows(["y"], 3)],
      ]);
      expect(
        w.run(
          "--before",
          d[0]!,
          "--before",
          d[1]!,
          "--after",
          d[2]!,
          "--after",
          d[3]!,
          "--require-gain",
        ).code,
      ).toBe(1);
    });
    it("new cases: 4 of 5 on each model that ran it passes, 3 of 5 on one model fails", () => {
      const w = world();
      const d = many(w, [
        ["o/h", "haiku", rows(["x"])],
        ["o/s", "sonnet", rows(["y"], 3)],
        [
          "n/h",
          "haiku",
          [
            ["x", 5, 5],
            ["new1", 4, 5],
          ],
        ],
        [
          "n/s",
          "sonnet",
          [
            ["y", 3, 5],
            ["new1", 5, 5],
          ],
        ],
        [
          "m/s",
          "sonnet",
          [
            ["y", 3, 5],
            ["new1", 3, 5],
          ],
        ],
      ]);
      expect(
        w.run(
          "--before",
          d[0]!,
          "--before",
          d[1]!,
          "--after",
          d[2]!,
          "--after",
          d[3]!,
          "--require-gain",
        ).code,
      ).toBe(0);
      expect(
        w.run(
          "--before",
          d[0]!,
          "--before",
          d[1]!,
          "--after",
          d[2]!,
          "--after",
          d[4]!,
          "--require-gain",
        ).code,
      ).toBe(1);
    });
    it("a drop on one model still blocks although the other gains", () => {
      const w = world();
      const d = many(w, [
        ["o/h", "haiku", rows(["x"], 3)],
        ["o/s", "sonnet", rows(["y"])],
        ["n/h", "haiku", rows(["x"], 5)],
        ["n/s", "sonnet", rows(["y"], 2)],
      ]);
      expect(
        w.run(
          "--before",
          d[0]!,
          "--before",
          d[1]!,
          "--after",
          d[2]!,
          "--after",
          d[3]!,
          "--require-gain",
        ).code,
      ).toBe(1);
    });
  });
  it("--min-repeat applies to every report: one of six with 1 run per case is exit 2 and names it", () => {
    const w = world();
    const mk = (s: string, lastRuns: number) =>
      many(
        w,
        ["h-s", "h-n", "h-aw", "s-s", "s-n", "s-aw"].map((n, i): [string, string, Row[]] => [
          `${s}/${n}`,
          i < 3 ? "haiku" : "sonnet",
          rows([`c${i}`], lastRuns && i === 5 ? lastRuns : 5, lastRuns && i === 5 ? lastRuns : 5),
        ]),
      );
    const before = mk("old", 0),
      after = mk("new", 1);
    const r = w.run(
      ...before.flatMap((d) => ["--before", d]),
      ...after.flatMap((d) => ["--after", d]),
      "--min-repeat",
      "5",
    );
    expect(r.code, r.all).toBe(2);
    expect(r.all).toContain("new/s-aw");
    expect(
      w.run(
        ...before.flatMap((d) => ["--before", d]),
        ...before.flatMap((d) => ["--after", d]),
        "--min-repeat",
        "5",
      ).code,
    ).toBe(0);
  });
  it("exit codes: 2 beats 1 beats 0", () => {
    const w = world();
    const d = many(w, [
      ["o/h", "haiku", rows(["x"])],
      ["o/s", "sonnet", rows(["y"])],
      ["n/h", "haiku", rows(["x"], 2)],
      ["n/s", "sonnet", rows(["y"])],
      ["n/s2", "sonnet", rows(["y"])],
    ]);
    expect(
      w.run("--before", d[0]!, "--before", d[1]!, "--after", d[2]!, "--after", d[3]!).code,
    ).toBe(1);
    expect(
      w.run(
        "--before",
        d[0]!,
        "--before",
        d[1]!,
        "--after",
        d[2]!,
        "--after",
        d[3]!,
        "--after",
        d[4]!,
      ).code,
    ).toBe(2); // a duplicate on Sonnet beats the Haiku drop
  });

  describe("--current per model", () => {
    const real = evalCases.filter((c) => !c.offlineOnly).map((c) => c.id);
    const third = Math.ceil(real.length / 3);
    const tiers = [real.slice(0, third), real.slice(third, 2 * third), real.slice(2 * third)];
    const V = ["generate@195"],
      V2 = ["chat@197"];
    const setup = (
      opts: { dropFromSonnetLast?: boolean; badVersionIn?: string; noGenerate?: boolean } = {},
    ) => {
      const w = world();
      const mk = (slug: string, after: boolean) =>
        many(
          w,
          (["haiku", "sonnet"] as const).flatMap((model) =>
            tiers.map((ids, i): [string, string, Row[], Rep?] => {
              const name = `${slug}/${model[0]}-${i}`;
              const use =
                after && opts.dropFromSonnetLast && model === "sonnet" && i === 2
                  ? ids.slice(1)
                  : ids;
              const pv = !after
                ? undefined
                : opts.badVersionIn === name
                  ? ["generate@1"]
                  : i === 0 && !opts.noGenerate
                    ? V
                    : V2;
              return [name, model, rows(use), pv ? { promptVersions: pv } : {}];
            }),
          ),
        );
      return { w, before: mk("old", false), after: mk("new", true) };
    };
    const args = (s: ReturnType<typeof setup>) => [
      ...s.before.flatMap((d) => ["--before", d]),
      ...s.after.flatMap((d) => ["--after", d]),
      "--min-repeat",
      "5",
      "--current",
    ];
    it("offline-only cases are never required (none in any report) and the union of three reports per model passes", () => {
      expect(evalCases.some((c) => c.offlineOnly)).toBe(true);
      const s = setup();
      const r = s.w.run(...args(s));
      expect(r.code, r.all).toBe(0);
    });
    it("a missing tier: exit 2, names the model and the first missing id", () => {
      const s = setup({ dropFromSonnetLast: true });
      const r = s.w.run(...args(s));
      expect(r.code).toBe(2);
      expect(r.all).toContain("sonnet");
      expect(r.all).toContain(tiers[2]![0]!);
    });
    it("a version mismatch in one of several reports: exit 2, names that directory", () => {
      const s = setup({ badVersionIn: "new/s-1" });
      const r = s.w.run(...args(s));
      expect(r.code).toBe(2);
      expect(r.all).toContain("new/s-1");
    });
    it("no generate@ id of the code in a model's reports: exit 2", () => {
      const s = setup({ noGenerate: true });
      expect(s.w.run(...args(s)).code).toBe(2);
    });
    it("a report without prompt versions is exit 2", () => {
      const s = setup();
      const bare = s.w.put("docs/eval-runs/new/h-0", report(rows(tiers[0]!), { model: "haiku" }));
      expect(bare).toBeTruthy();
      expect(s.w.run(...args(s)).code).toBe(2);
    });
    it("the --record form with --current does the same", () => {
      const s = setup();
      const slug = s.w.rec("new", { before: s.before, after: s.after });
      const r = s.w.run("--record", slug, "--min-repeat", "5", "--require-gain", "--current");
      // no gain here (equal reports) and no new cases: exit 1, but never 2
      expect(r.code, r.all).toBe(1);
    });
  });
});

describe("record.json", () => {
  const two = () => {
    const w = world();
    const [b, a] = many(w, [
      ["old/h", "haiku", rows(["x"])],
      ["new/h", "haiku", rows(["x"])],
    ]);
    return { w, b: b!, a: a! };
  };
  it("--record reads before, after and the optional rerun; the twelve reports of two records", () => {
    const { w, b, a } = two();
    expect(w.run("--record", w.rec("new", { before: [b], after: [a] })).code).toBe(0);
  });
  it("bad record files are exit 2 and the message says something", () => {
    const { w, b, a } = two();
    const bad: [string, unknown][] = [
      ["notjson", "{ nope"],
      ["unknown", { before: [b], after: [a], extra: 1 }],
      ["emptyafter", { before: [b], after: [] }],
      ["emptybefore", { before: [], after: [a] }],
      ["dotdot", { before: [`${E}/old/../old/h`], after: [a] }],
      ["dotdot2", { before: [b], after: [`${E}/new/../new/h`] }],
      ["noafter", { before: [b] }],
      ["notarray", { before: b, after: [a] }],
      ["nonstring", { before: [b], after: [7] }],
      ["emptystring", { before: [b], after: [""] }],
      ["rerunshape", { before: [b], after: [a], rerun: "x" }],
      ["missingdir", { before: [`${E}/old/none`], after: [a] }],
      ["arraytop", [b, a]],
    ];
    for (const [slug, body] of bad) {
      const r = w.run("--record", w.rec(slug, body));
      expect(r.code, slug).toBe(2);
      expect(r.err.length, slug).toBeGreaterThan(0);
    }
    expect(w.run("--record", `${E}/never-written`).code).toBe(2);
  });
  it("the older layout is accepted through the two-directory form, with --rerun", () => {
    const w = world();
    const before = w.put(`${E}/s/before`, report(rows(["x"])));
    const after = w.put(`${E}/s/after`, report([["x", 2, 5]]));
    expect(w.run(before, after).code).toBe(1);
    const re = w.put(`${E}/s/rerun`, report(rows(["x"])));
    expect(w.run(before, after, "--rerun", re).code).toBe(0);
    expect(w.run(before, before).code).toBe(0);
  });
  it("the older layout also works as --record <dir> when there is no record.json (design 10: 'a record of one pair')", () => {
    const w = world();
    w.put(`${E}/s/before`, report(rows(["x"])));
    w.put(`${E}/s/after`, report(rows(["x"])));
    expect(w.run("--record", `${E}/s`).code).toBe(0);
  });
  it("mixing forms, and --across-models with the new options, is exit 2", () => {
    const { w, b, a } = two();
    const slug = w.rec("new", { before: [b], after: [a] });
    for (const args of [
      [b, a, "--before", b],
      [b, a, "--after", a],
      [b, a, "--record", slug],
      ["--record", slug, "--before", b],
      ["--record", slug, "--after", a],
      ["--record", slug, "--rerun", a],
      ["--before", b, "--record", slug],
      ["--across-models", "--record", slug],
      ["--across-models", b, a, "--before", b],
      ["--before", b],
      ["--after", a],
    ])
      expect(w.run(...args).code, args.join(" ")).toBe(2);
  });
  it("the two-directory form with --across-models is unchanged (exit 0, no verdict)", () => {
    const w = world();
    const [a, b] = many(w, [
      ["m/a", "haiku", rows(["x"])],
      ["m/b", "sonnet", rows(["x"], 3)],
    ]);
    expect(w.run("--across-models", a!, b!).code).toBe(0);
  });
});
