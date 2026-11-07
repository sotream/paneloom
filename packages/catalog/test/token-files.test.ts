import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { TOKEN_FILE_PATTERN, groupTokenFiles } from "../src/token-files.js";
import { TokenError, mergeTokenTrees, tokensToCss } from "../src/tokens.js";

const pkg = resolve(import.meta.dirname, "..");
const leaf = (value: string, type = "color") => ({ $value: value, $type: type });

// The shape the designer described: one file per collection and mode, aliases kept, dashes in names.
const designerFiles: Record<string, unknown> = {
  "color.light.json": {
    color: {
      neutral: { "0": leaf("#ffffff"), "900": leaf("#111111") },
      accent: leaf("#2255cc"),
      "surface-canvas": leaf("{color.neutral.0}"),
    },
  },
  "color.dark.json": {
    color: {
      neutral: { "0": leaf("#0b0b0b"), "900": leaf("#eeeeee") },
      "surface-canvas": leaf("{color.neutral.900}"),
    },
  },
  "data.light.json": { data: { "series-1": leaf("{color.accent}") } },
  "data.dark.json": { data: { "series-1": leaf("#88aaff") } },
  "dimension.json": { dimension: { "space-4": leaf("16px", "dimension") } },
};

function makeDir(files: Record<string, unknown>, raw: Record<string, string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), "tokdir-"));
  for (const [name, tree] of Object.entries(files)) writeFileSync(join(dir, name), JSON.stringify(tree));
  for (const [name, text] of Object.entries(raw)) writeFileSync(join(dir, name), text);
  return dir;
}

function readTokenDirectory(dir: string) {
  const files = readdirSync(dir)
    .filter((n) => n.endsWith(".json"))
    .map((name) => ({ name, tree: JSON.parse(readFileSync(join(dir, name), "utf8")) as unknown }));
  return groupTokenFiles(files);
}

function runCli(args: string[]) {
  const dir = mkdtempSync(join(tmpdir(), "tokout-"));
  const output = join(dir, "out", "tokens.css");
  const r = spawnSync("node", ["dist/tokens-cli.js", ...args.map((a) => (a === "OUT" ? output : a))], {
    cwd: pkg,
    encoding: "utf8",
  });
  return { r, output };
}

beforeAll(() => {
  execFileSync("pnpm", ["exec", "tsc", "-p", "tsconfig.build.json"], { cwd: pkg });
});

describe("mergeTokenTrees", () => {
  it("merges groups deeply in the order given", () => {
    const merged = mergeTokenTrees([
      { name: "a.json", tree: { color: { x: leaf("#111") } } },
      { name: "b.json", tree: { color: { y: leaf("#222") }, dim: { z: leaf("1px", "dimension") } } },
    ]);
    expect(Object.keys(merged)).toEqual(["color", "dim"]);
    expect(Object.keys(merged["color"] as object)).toEqual(["x", "y"]);
  });

  it("rejects a token defined twice, naming the path and both files", () => {
    const run = () =>
      mergeTokenTrees([
        { name: "color.light.json", tree: { color: { surface: leaf("#fff") } } },
        { name: "extra.json", tree: { color: { surface: leaf("#000") } } },
      ]);
    expect(run).toThrow(TokenError);
    expect(run).toThrow("color.surface");
    expect(run).toThrow("color.light.json");
    expect(run).toThrow("extra.json");
  });

  it("rejects a group and a token at the same path", () => {
    expect(() =>
      mergeTokenTrees([
        { name: "a.json", tree: { c: { x: leaf("#111") } } },
        { name: "b.json", tree: { c: leaf("#222") } },
      ]),
    ).toThrow("c");
  });

  it("rejects a source that is not an object", () => {
    expect(() => mergeTokenTrees([{ name: "a.json", tree: [] }])).toThrow("a.json");
  });

  it("does not change its inputs", () => {
    const a = { color: { x: leaf("#111") } };
    const copy = structuredClone(a);
    mergeTokenTrees([{ name: "a.json", tree: a }, { name: "b.json", tree: { color: { y: leaf("#222") } } }]);
    expect(a).toEqual(copy);
  });
});

describe("TOKEN_FILE_PATTERN", () => {
  it.each(["color.json", "color.light.json", "color.dark.json", "data-viz.dark.json", "dimension.json"])("accepts %s", (n) => {
    expect(TOKEN_FILE_PATTERN.test(n)).toBe(true);
  });
  it.each(["color.drak.json", "Color.json", "color_light.json", "color.light.dark.json", "color.json.bak", ".json"])("rejects %s", (n) => {
    expect(TOKEN_FILE_PATTERN.test(n)).toBe(false);
  });
});

describe("groupTokenFiles", () => {
  it("groups the designer's file set into a base and a dark tree", () => {
    const { base, dark } = readTokenDirectory(makeDir(designerFiles, { "README.md": "# not tokens" }));
    const css = tokensToCss(base, dark);
    expect(css).toContain("--color-surface-canvas: var(--color-neutral-0);");
    expect(css).toContain("--data-series-1: var(--color-accent);");
    expect(css).toContain("--space-4: 16px;");
    const darkBlock = css.slice(css.indexOf(':root[data-theme="dark"]'), css.indexOf("@media"));
    expect(darkBlock).toContain("--color-neutral-0: #0b0b0b;");
    expect(darkBlock).toContain("--color-surface-canvas: var(--color-neutral-900);");
    expect(darkBlock).toContain("--data-series-1: #88aaff;");
    expect(darkBlock).not.toContain("--dimension-space-4");
    expect(darkBlock).not.toContain("--color-accent");
  });

  it("returns no dark tree when there are no dark files", () => {
    const { dark } = readTokenDirectory(makeDir({ "dimension.json": designerFiles["dimension.json"] }));
    expect(dark).toBeUndefined();
  });

  it("names a misspelt file and an empty directory", () => {
    expect(() => readTokenDirectory(makeDir({ ...designerFiles, "color.drak.json": {} }))).toThrow("color.drak.json");
    expect(() => readTokenDirectory(makeDir({}))).toThrow("no token files");
  });

  it("is independent of the order the files were created in", () => {
    const names = Object.keys(designerFiles);
    const make = (order: string[]) => makeDir(Object.fromEntries(order.map((n) => [n, designerFiles[n]])));
    const a = readTokenDirectory(make(names));
    const b = readTokenDirectory(make([...names].reverse()));
    expect(tokensToCss(a.base, a.dark)).toBe(tokensToCss(b.base, b.dark));
  });
});

describe("generator cli, directory mode", () => {
  it("writes the merged css for the designer's file set", () => {
    const { r, output } = runCli([makeDir(designerFiles), "OUT"]);
    expect(r.status).toBe(0);
    const css = readFileSync(output, "utf8");
    expect(css).toContain("--data-series-1: var(--color-accent);");
    expect(css).toContain('[data-theme="dark"]');
  });

  it("exits non-zero, names both files and writes nothing for a duplicate token", () => {
    const dir = makeDir({ ...designerFiles, "extra.json": { color: { accent: leaf("#000") } } });
    const { r, output } = runCli([dir, "OUT"]);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("color.accent");
    expect(r.stderr).toContain("color.light.json");
    expect(r.stderr).toContain("extra.json");
    expect(existsSync(output)).toBe(false);
  });

  it("exits non-zero and names a file that is not valid JSON", () => {
    const { r, output } = runCli([makeDir(designerFiles, { "broken.json": "{ nope" }), "OUT"]);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("broken.json");
    expect(existsSync(output)).toBe(false);
  });

  it("exits non-zero and names a misspelt mode", () => {
    const { r, output } = runCli([makeDir({ ...designerFiles, "color.drak.json": {} }), "OUT"]);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("color.drak.json");
    expect(existsSync(output)).toBe(false);
  });

  it("reads the committed export directory, with the layout tokens and both themes", () => {
    const { r, output } = runCli(["tokens/export", "OUT"]);
    expect(r.status).toBe(0);
    const css = readFileSync(output, "utf8");
    for (const l of ["--layout-columns: 12;", "--layout-row-unit: 72px;", "--layout-gutter: 16px;", "--layout-widget-padding: 20px;", ':root[data-theme="dark"]']) expect(css).toContain(l);
    const scripts = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8")).scripts;
    expect(scripts["build:tokens"]).toContain("tokens-cli.js");
    mkdirSync(join(pkg, "dist"), { recursive: true });
  });
});

describe("documentation", () => {
  it("names the file patterns and the alias form", () => {
    const doc = readFileSync(resolve(pkg, "../../docs/catalog.md"), "utf8");
    for (const n of ["name.json", "name.light.json", "name.dark.json"]) {
      expect(doc).toContain(`\`${n}\``);
      expect(TOKEN_FILE_PATTERN.test(n.replace("name", "color"))).toBe(true);
    }
    expect(doc).toContain("{color.surface-canvas}");
    expect(doc).toContain("--color-surface-canvas");
  });
});

describe("composite values", () => {
  it("are rejected with the token name until their mapping is specified", () => {
    const typography = { type: { body: { $value: { fontFamily: "Inter", fontSize: "14px" }, $type: "typography" } } };
    expect(() => tokensToCss(typography)).toThrow(TokenError);
    expect(() => tokensToCss(typography)).toThrow("type.body");
  });
});
