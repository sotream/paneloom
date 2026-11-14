import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { allowlistProblems, compare, report, storyIds, type AllowEntry, type Violation } from "../a11y/report.ts";

const pkgDir = resolve(import.meta.dirname, "..");
const root = resolve(pkgDir, "../..");
const read = (p: string) => readFileSync(p, "utf8");

const v = (story: string, theme: "light" | "dark", rule: string): Violation => ({ story, theme, rule, impact: "serious", help: "h", helpUrl: "https://example.test/h", targets: [".a", ".b", ".c", ".d"] });
const e = (story: string, theme: "light" | "dark", rule: string, reason = "why"): AllowEntry => ({ story, theme, rule, reason });

describe("the accessibility check", () => {
  it("opens the stories, not the docs pages, in a stable order", () => {
    expect(storyIds({ entries: { b: { id: "b--x", type: "story" }, d: { id: "b--docs", type: "docs" }, a: { id: "a--x", type: "story" } } })).toEqual(["a--x", "b--x"]);
  });
  it("a violation without an entry is unexpected, an entry without a violation is stale", () => {
    const r = compare([v("a--x", "dark", "color-contrast"), v("a--y", "light", "label")], [e("a--x", "dark", "color-contrast"), e("a--z", "dark", "color-contrast")]);
    expect(r.unexpected.map((x) => x.story)).toEqual(["a--y"]);
    expect(r.stale.map((x) => x.story)).toEqual(["a--z"]);
  });
  it("matches on story, theme and rule: the other theme is a new violation", () => {
    expect(compare([v("a--x", "light", "color-contrast")], [e("a--x", "dark", "color-contrast")]).unexpected).toHaveLength(1);
  });
  it("the report names story, theme, rule, impact, selectors and the help URL", () => {
    const text = report([v("a--x", "dark", "color-contrast")], [e("a--z", "light", "label")], ["repeated entry"], ["https://cdn.test/x.js"]);
    expect(text).toContain("a--x [dark] color-contrast (serious): h");
    expect(text).toContain("and 1 more");
    expect(text).toContain("https://example.test/h");
    expect(text).toContain("stale allowlist entry, no violation any more: a--z [light] label");
    expect(text).toContain("request to another origin: https://cdn.test/x.js");
  });
  it("an entry needs a story, a rule, a reason and a known theme, and is not repeated", () => {
    expect(allowlistProblems([e("a--x", "dark", "r"), e("a--x", "dark", "r")])).toHaveLength(1);
    expect(allowlistProblems([e("", "dark", "r"), e("a", "dark", "r", " "), { story: "a", theme: "sepia" as "dark", rule: "r", reason: "x" }])).toHaveLength(3);
  });
  it("the allowlist file is well formed and every reason points to the open points", () => {
    const list = JSON.parse(read(join(pkgDir, "a11y/allowlist.json"))) as AllowEntry[];
    expect(allowlistProblems(list)).toEqual([]);
    for (const x of list) expect(x.reason).toContain("Open points for the designer");
    const doc = read(join(root, "docs/design-system.md"));
    expect(doc).toContain("## Open points for the designer");
  });
  it("the dependencies are pinned to exact versions and playwright-core matches the CI image", () => {
    const pkg = JSON.parse(read(join(pkgDir, "package.json"))) as { devDependencies: Record<string, string>; scripts: Record<string, string> };
    for (const name of ["axe-core", "@axe-core/playwright", "playwright-core"]) expect(pkg.devDependencies[name]).toMatch(/^\d+\.\d+\.\d+$/);
    const ci = read(join(root, ".github/workflows/ci.yaml"));
    const image = /container: (mcr\.microsoft\.com\/playwright:v([\d.]+)-noble@sha256:[0-9a-f]{64})/.exec(ci);
    expect(image).not.toBeNull();
    expect(image![2]).toBe(pkg.devDependencies["playwright-core"]);
    expect(pkg.scripts["a11y"]).toContain("a11y/run.ts");
  });
  it("the runner has no network call of its own and no telemetry", () => {
    const run = read(join(pkgDir, "a11y/run.ts"));
    expect(run).not.toMatch(/https?:\/\/(?!x"|127\.0\.0\.1|example)/);
    expect(run).toContain("offOrigin");
  });
});
