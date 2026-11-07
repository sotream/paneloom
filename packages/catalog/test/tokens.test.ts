import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { groupTokenFiles } from "../src/token-files.js";
import { TokenError, tokensToCss } from "../src/tokens.js";

const pkg = resolve(import.meta.dirname, "..");

describe("tokensToCss", () => {
  it("names, values and one :root block for the committed export, with a dark theme", () => {
    const dir = join(pkg, "tokens/export");
    const files = readdirSync(dir)
      .filter((n) => n.endsWith(".json"))
      .map((name) => ({ name, tree: JSON.parse(readFileSync(join(dir, name), "utf8")) as unknown }));
    const { base, dark } = groupTokenFiles(files);
    const css = tokensToCss(base, dark);
    expect(css.match(/^:root \{/gm)).toHaveLength(1);
    expect(css).toContain(':root[data-theme="dark"]');
    for (const l of ["--color-surface-canvas:", "--data-series-1:", "--space-2: 8px;", "--typography-body-font-family:"]) expect(css).toContain(l);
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

describe("dark theme", () => {
  const base = {
    color: {
      neutral: { "0": { $value: "#ffffff", $type: "color" }, "900": { $value: "#111111", $type: "color" } },
      surface: { canvas: { $value: "{color.neutral.0}", $type: "color" } },
      text: { primary: { $value: "{color.neutral.900}", $type: "color" } },
    },
    layout: { gutter: { $value: "16px", $type: "dimension" } },
  };

  it("writes only the differences, under the attribute and the media query", () => {
    const dark = {
      color: {
        neutral: { "0": { $value: "#0b0b0b", $type: "color" }, "900": { $value: "#111111", $type: "color" } },
        surface: { canvas: { $value: "{color.neutral.900}", $type: "color" } },
      },
      layout: { gutter: { $value: "16px", $type: "dimension" } },
    };
    const css = tokensToCss(base, dark);
    const attr = css.slice(css.indexOf(':root[data-theme="dark"]'), css.indexOf("@media"));
    expect(attr).toContain("--color-neutral-0: #0b0b0b;");
    expect(attr).toContain("--color-surface-canvas: var(--color-neutral-900);");
    expect(attr).not.toContain("--color-neutral-900:");
    expect(attr).not.toContain("--layout-gutter");
    const media = css.slice(css.indexOf("@media"));
    expect(media).toContain('@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) {');
    expect(media).toContain("    --color-neutral-0: #0b0b0b;");
    expect(media).not.toContain("--layout-gutter");
    expect(css.startsWith(tokensToCss(base))).toBe(true);
  });

  it("is identical to the base alone without a dark tree or without differences", () => {
    const plain = tokensToCss(base);
    expect(tokensToCss(base, undefined)).toBe(plain);
    expect(tokensToCss(base, {})).toBe(plain);
    expect(tokensToCss(base, base)).toBe(plain);
    const layout = { layout: { columns: { $value: 12, $type: "number" }, "row-unit": { $value: "72px", $type: "dimension" }, gutter: { $value: "16px", $type: "dimension" }, "widget-padding": { $value: "20px", $type: "dimension" } } };
    expect(tokensToCss(layout)).toBe(
      ":root {\n  --layout-columns: 12;\n  --layout-row-unit: 72px;\n  --layout-gutter: 16px;\n  --layout-widget-padding: 20px;\n}\n",
    );
  });

  it("rejects a dark token the base does not have", () => {
    expect(() => tokensToCss(base, { color: { accent: { x: { $value: "#f00" } } } })).toThrow(TokenError);
    expect(() => tokensToCss(base, { color: { accent: { x: { $value: "#f00" } } } })).toThrow("color.accent.x");
  });

  it("rejects an alias in the dark tree that points nowhere", () => {
    const bad = { color: { surface: { canvas: { $value: "{color.nope}" } } } };
    expect(() => tokensToCss(base, bad)).toThrow("color.nope");
  });

  it("applies the name rules to the dark tree and rejects a non-object", () => {
    expect(() => tokensToCss(base, { "Color/Surface": { a: { $value: "1" } } })).toThrow("Color/Surface");
    expect(() => tokensToCss(base, [])).toThrow(TokenError);
  });

  it("is deterministic", () => {
    const dark = { color: { neutral: { "0": { $value: "#000" } } } };
    expect(tokensToCss(base, dark)).toBe(tokensToCss(base, dark));
  });
});

describe("generator cli with a dark file", () => {
  function run(dark: unknown, explicit: boolean) {
    const dir = mkdtempSync(join(tmpdir(), "tokens-"));
    const input = join(dir, "t.json");
    const output = join(dir, "out", "tokens.css");
    writeFileSync(input, JSON.stringify({ a: { b: { $value: "#fff", $type: "color" } } }));
    const darkPath = join(dir, explicit ? "other.json" : "tokens.dark.json");
    writeFileSync(darkPath, JSON.stringify(dark));
    execFileSync("pnpm", ["exec", "tsc", "-p", "tsconfig.build.json"], { cwd: pkg });
    const args = ["dist/tokens-cli.js", input, output, ...(explicit ? [darkPath] : [])];
    const r = spawnSync("node", args, { cwd: pkg, encoding: "utf8" });
    return { r, output };
  }

  it.each([false, true])("writes the dark blocks (explicit path: %s)", (explicit) => {
    const { r, output } = run({ a: { b: { $value: "#000", $type: "color" } } }, explicit);
    expect(r.status).toBe(0);
    expect(readFileSync(output, "utf8")).toContain('[data-theme="dark"]');
  });

  it("exits non-zero, names the token and writes nothing for an invented dark token", () => {
    const { r, output } = run({ a: { z: { $value: "#000" } } }, false);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("a.z");
    expect(existsSync(output)).toBe(false);
  });
});
