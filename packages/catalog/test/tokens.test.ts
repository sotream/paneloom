import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TokenError, tokensToCss } from "../src/tokens.js";

const pkg = resolve(import.meta.dirname, "..");

describe("tokensToCss", () => {
  it("names, values and one :root block for the committed file", () => {
    const css = tokensToCss(JSON.parse(readFileSync(join(pkg, "tokens/tokens.json"), "utf8")));
    expect(css.match(/:root \{/g)).toHaveLength(1);
    for (const l of [
      "--layout-columns: 12;",
      "--layout-row-unit: 72px;",
      "--layout-gutter: 16px;",
      "--layout-widget-padding: 20px;",
    ]) {
      expect(css).toContain(l);
    }
  });

  it("resolves aliases and keeps file order", () => {
    const css = tokensToCss({
      color: {
        surface: { canvas: { $value: "{color.neutral.0}", $type: "color" } },
        neutral: { "0": { $value: "#ffffff", $type: "color" } },
      },
    });
    expect(css).toContain("--color-surface-canvas: var(--color-neutral-0);");
    expect(css).toContain("--color-neutral-0: #ffffff;");
    expect(css.indexOf("surface")).toBeLessThan(css.indexOf("neutral-0: #"));
  });

  it("resolves an alias to an alias as a var() chain", () => {
    const css = tokensToCss({ a: { b: { $value: "{c.d}" } }, c: { d: { $value: "{e.f}" } }, e: { f: { $value: "4px" } } });
    for (const l of ["--a-b: var(--c-d);", "--c-d: var(--e-f);", "--e-f: 4px;"]) expect(css).toContain(l);
  });

  it("joins deep and hyphenated names with dashes and keeps file order", () => {
    const css = tokensToCss({
      "font-size": { body: { "line-height": { $value: "1.5", $type: "number" } } },
      z1: { $value: "1px" },
      alpha: { one: { $value: "2px" } },
    });
    expect(css).toContain("--font-size-body-line-height: 1.5;");
    expect(css).toContain("--z1: 1px;");
    expect(css.indexOf("--z1")).toBeLessThan(css.indexOf("--alpha-one"));
  });

  it("is deterministic", () => {
    const t = { a: { b: { $value: "1px", $type: "dimension" } } };
    expect(tokensToCss(t)).toBe(tokensToCss(t));
  });

  it.each<[string, unknown, string]>([
    ["missing $value", { a: { b: { $type: "color" } } }, "a.b"],
    ["unknown alias", { a: { $value: "{x.y}", $type: "color" } }, "a"],
    ["bad group name", { "Color/Surface": { a: { $value: "1", $type: "number" } } }, "Color/Surface"],
    ...["Color", "color_surface", "color--x", "-color", "co lor"].map(
      (g): [string, unknown, string] => [`group name ${JSON.stringify(g)}`, { [g]: { x: { $value: "1px" } } }, g],
    ),
  ])("rejects %s", (_n, tokens, path) => {
    expect(() => tokensToCss(tokens)).toThrow(TokenError);
    expect(() => tokensToCss(tokens)).toThrow(path);
  });
});

describe("generator cli", () => {
  it("exits non-zero, names the token and writes nothing on invalid input", () => {
    const dir = mkdtempSync(join(tmpdir(), "tokens-"));
    const input = join(dir, "t.json");
    const output = join(dir, "out", "tokens.css");
    writeFileSync(input, JSON.stringify({ a: { b: { $type: "color" } } }));
    execFileSync("pnpm", ["exec", "tsc", "-p", "tsconfig.build.json"], { cwd: pkg });
    const r = spawnSync("node", ["dist/tokens-cli.js", input, output], { cwd: pkg, encoding: "utf8" });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("a.b");
    expect(existsSync(output)).toBe(false);
  });
});

describe("build:tokens on a fresh checkout", () => {
  it("compiles first, so it works without a prior build", () => {
    const scripts = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8")).scripts;
    expect(scripts["build:tokens"]).toContain("tsc -p tsconfig.build.json");
    expect(scripts["build:tokens"]).toContain("tokens-cli.js");
  });

  it("removes a stale output when the input is invalid", () => {
    const dir = mkdtempSync(join(tmpdir(), "tokens-"));
    const input = join(dir, "t.json");
    const output = join(dir, "tokens.css");
    writeFileSync(output, "stale");
    writeFileSync(input, JSON.stringify({ a: { b: { $type: "color" } } }));
    execFileSync("pnpm", ["exec", "tsc", "-p", "tsconfig.build.json"], { cwd: pkg });
    expect(spawnSync("node", ["dist/tokens-cli.js", input, output], { cwd: pkg }).status).not.toBe(0);
    expect(existsSync(output)).toBe(false);
  });

  it("accepts a leaf without $type", () => {
    expect(tokensToCss({ a: { $value: "1px" } })).toContain("--a: 1px;");
  });
});
