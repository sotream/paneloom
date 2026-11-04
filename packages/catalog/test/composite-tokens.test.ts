import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { TYPOGRAPHY_SUFFIXES } from "../src/index.js";
import { TokenError, tokensToCss } from "../src/tokens.js";

const pkg = resolve(import.meta.dirname, "..");
const NS = "com.example.styles"; // a neutral extension namespace: the code must not depend on a name

const syntax = (css: string) => ({ "com.figma.codeSyntax": { WEB: `var(${css})` } });
const colors = {
  color: {
    "surface-canvas": { $type: "color", $value: "#f0f0f0", $extensions: syntax("--color-surface-canvas") },
    "accent-fill": { $type: "color", $value: "{color.surface-canvas}", $extensions: syntax("--color-accent-fill") },
  },
};
const text = (extra: Record<string, unknown> = {}, ext?: unknown) => ({
  $type: "typography",
  $value: { fontFamily: "Example Sans", fontSize: "12px", fontWeight: 400, lineHeight: 1.3333, letterSpacing: "0px", ...extra },
  ...(ext === undefined ? {} : { $extensions: ext }),
});
const typography = {
  typography: {
    data: text({}, { [NS]: { fontVariantNumeric: "tabular-nums" } }),
    title: text({ fontFamily: "Plain", fontSize: "14px", fontWeight: 500 }),
  },
};
const effect = {
  effect: {
    "shadow-popover": {
      $type: "shadow",
      $value: { color: "#0000000f", offsetX: "0px", offsetY: "8px", blur: "24px", spread: "0px" },
    },
    "focus-ring": {
      $type: "shadow",
      $value: [
        { color: "{color.surface-canvas}", offsetX: "0px", offsetY: "0px", blur: "0px", spread: "2px" },
        { color: "{color.accent-fill}", offsetX: "0px", offsetY: "0px", blur: "0px", spread: "4px" },
      ],
    },
  },
};
const all = () => structuredClone({ ...colors, ...typography, ...effect });

describe("typography tokens", () => {
  it("become one variable per property, in a fixed order", () => {
    const css = tokensToCss(all());
    const i = (s: string) => css.indexOf(s);
    expect(css).toContain('--typography-data-font-family: "Example Sans";');
    expect(css).toContain("--typography-data-font-size: 12px;");
    expect(css).toContain("--typography-data-font-weight: 400;");
    expect(css).toContain("--typography-data-line-height: 1.3333;");
    expect(css).toContain("--typography-data-letter-spacing: 0px;");
    expect(css).toContain("--typography-data-font-variant-numeric: tabular-nums;");
    expect(css).toContain("--typography-title-font-family: Plain;");
    expect(css).not.toContain("--typography-title-font-variant-numeric");
    const order = TYPOGRAPHY_SUFFIXES.map((s) => i(`--typography-data-${s}:`));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order.every((n) => n > -1)).toBe(true);
  });

  it("quotes a family only when needed and keeps lists and generic names", () => {
    const css = tokensToCss({ t: text({ fontFamily: ["Example Sans", "Plain", "sans-serif", 'Odd"Name'] }) });
    expect(css).toContain('--t-font-family: "Example Sans", Plain, sans-serif, "Odd\\"Name";');
  });

  it("reads the numeric variant from any namespace and rejects a disagreement", () => {
    expect(tokensToCss({ t: text({}, { other: { fontVariantNumeric: "proportional-nums" } }) })).toContain(
      "--t-font-variant-numeric: proportional-nums;",
    );
    expect(() =>
      tokensToCss({ t: text({}, { a: { fontVariantNumeric: "tabular-nums" }, b: { fontVariantNumeric: "proportional-nums" } }) }),
    ).toThrow("t: extensions disagree");
    expect(() => tokensToCss({ t: text({}, { a: { fontVariantNumeric: "tabular-nums; x" } }) })).toThrow("t:");
  });

  it("allows aliases in a field and rejects unknown, missing and composite targets", () => {
    const base = { dim: { size: { $type: "dimension", $value: "13px" } } };
    expect(tokensToCss({ ...base, t: text({ fontSize: "{dim.size}" }) })).toContain("--t-font-size: var(--dim-size);");
    expect(() => tokensToCss({ t: text({ fontSize: "{dim.nope}" }) })).toThrow("dim.nope");
    expect(() => tokensToCss({ a: text(), b: text({ fontSize: "{a}" }) })).toThrow("not a plain token");
  });

  it.each<[string, Record<string, unknown>, string]>([
    ["a missing fontSize", { fontSize: undefined }, "fontSize"],
    ["an unknown property", { fontStyle: "italic" }, "fontStyle"],
  ])("rejects %s, naming the token", (_n, extra, what) => {
    const t = text(extra) as { $value: Record<string, unknown> };
    for (const k of Object.keys(t.$value)) if (t.$value[k] === undefined) delete t.$value[k];
    expect(() => tokensToCss({ typography: { data: t } })).toThrow("typography.data");
    expect(() => tokensToCss({ typography: { data: t } })).toThrow(what);
  });

  it("rejects an alias as the whole value of a typography token", () => {
    expect(() => tokensToCss({ a: text(), b: { $type: "typography", $value: "{a}" } })).toThrow("b");
  });

  it("rejects a value that could close a declaration or a block", () => {
    for (const bad of ["Geist; } body { display: none", "a\nb", "a/*b"]) {
      expect(() => tokensToCss({ t: text({ fontFamily: bad }) })).toThrow(TokenError);
    }
  });
});

describe("shadow tokens", () => {
  it("become one box-shadow value, layers in order, aliases as references", () => {
    const css = tokensToCss(all());
    expect(css).toContain("--effect-shadow-popover: 0px 8px 24px 0px #0000000f;");
    expect(css).toContain(
      "--effect-focus-ring: 0px 0px 0px 2px var(--color-surface-canvas), 0px 0px 0px 4px var(--color-accent-fill);",
    );
  });

  it("defaults spread to 0px, supports inset and aliases a whole shadow", () => {
    const css = tokensToCss({
      a: { $type: "shadow", $value: { color: "#000", offsetX: "1px", offsetY: "2px", blur: "3px", inset: true } },
      b: { $type: "shadow", $value: "{a}" },
    });
    expect(css).toContain("--a: inset 1px 2px 3px 0px #000;");
    expect(css).toContain("--b: var(--a);");
  });

  it("rejects bad layers, empty lists and a whole-value alias to a plain token", () => {
    const layer = { color: "#000", offsetX: "0px", offsetY: "0px", blur: "0px" };
    expect(() => tokensToCss({ s: { $type: "shadow", $value: [] } })).toThrow("s");
    expect(() => tokensToCss({ s: { $type: "shadow", $value: { ...layer, blue: 1 } } })).toThrow("blue");
    expect(() => tokensToCss({ s: { $type: "shadow", $value: { color: "#000" } } })).toThrow("offsetX");
    expect(() => tokensToCss({ s: { $type: "shadow", $value: { ...layer, inset: "yes" } } })).toThrow("inset");
    expect(() => tokensToCss({ c: { $value: "#fff" }, s: { $type: "shadow", $value: "{c}" } })).toThrow("not a shadow token");
    expect(() => tokensToCss({ s: { $type: "shadow", $value: "0 0 1px red" } })).toThrow("s");
  });

  it("rejects a shadow colour that aliases a composite token", () => {
    const bad = { ...all(), effect: { x: { $type: "shadow", $value: { color: "{typography.data}", offsetX: "0px", offsetY: "0px", blur: "0px" } } } };
    expect(() => tokensToCss(bad)).toThrow("typography.data");
  });
});

describe("other composite values", () => {
  it("are rejected with the token name and the type", () => {
    expect(() => tokensToCss({ b: { $type: "border", $value: { width: "1px" } } })).toThrow("border");
    expect(() => tokensToCss({ b: { $value: { width: "1px" } } })).toThrow("(none)");
    expect(() => tokensToCss({ b: { $type: "color", $value: ["#000"] } })).toThrow("b");
  });

  it("do not change simple tokens", () => {
    expect(tokensToCss({ a: { $type: "number", $value: 12 } })).toBe(":root {\n  --a: 12;\n}\n");
  });
});

describe("code syntax", () => {
  it("passes when it matches the CSS name", () => {
    expect(() => tokensToCss(colors)).not.toThrow();
  });

  it("names the token, the file value and the CSS name on a difference", () => {
    const drift = structuredClone(colors);
    drift.color["surface-canvas"].$extensions = syntax("--color-canvas");
    const run = () => tokensToCss(drift);
    expect(run).toThrow("color.surface-canvas");
    expect(run).toThrow("var(--color-canvas)");
    expect(run).toThrow("--color-surface-canvas");
  });

  it("is checked in the dark theme too, and other namespaces are ignored", () => {
    const dark = { color: { "surface-canvas": { $value: "#101010", $extensions: syntax("--color-wrong") } } };
    expect(() => tokensToCss(colors, dark)).toThrow("dark: color.surface-canvas");
    expect(() => tokensToCss({ a: { $value: "1", $extensions: { "x.y": { WEB: "anything" } } } })).not.toThrow();
  });
});

describe("css name collisions", () => {
  it("name both tokens and the variable", () => {
    const run = () => tokensToCss({ typography: { data: text(), "data-font-size": { $type: "dimension", $value: "1px" } } });
    expect(run).toThrow("typography.data");
    expect(run).toThrow("typography.data-font-size");
    expect(run).toThrow("--typography-data-font-size");
  });
});

describe("dark theme with composites", () => {
  it("writes only the changed shadow", () => {
    const dark = { effect: { "shadow-popover": { $type: "shadow", $value: { color: "#000000cc", offsetX: "0px", offsetY: "8px", blur: "24px", spread: "0px" } } } };
    const css = tokensToCss(all(), dark);
    const attr = css.slice(css.indexOf(':root[data-theme="dark"]'), css.indexOf("@media"));
    expect(attr).toContain("--effect-shadow-popover: 0px 8px 24px 0px #000000cc;");
    expect(attr).not.toContain("--effect-focus-ring");
  });

  it("writes only the changed typography property and rejects a property the base lacks", () => {
    const dark = { typography: { title: text({ fontFamily: "Plain", fontSize: "15px", fontWeight: 500 }) } };
    const css = tokensToCss(all(), dark);
    const attr = css.slice(css.indexOf(':root[data-theme="dark"]'), css.indexOf("@media"));
    expect(attr).toContain("--typography-title-font-size: 15px;");
    expect(attr).not.toContain("font-family");
    expect(() => tokensToCss(all(), { typography: { title: text({ fontFamily: "Plain", fontSize: "14px", fontWeight: 500 }, { [NS]: { fontVariantNumeric: "tabular-nums" } }) } })).toThrow(
      "font-variant-numeric",
    );
  });

  it("rejects a dark token whose kind differs from the base", () => {
    expect(() => tokensToCss(all(), { typography: { title: { $value: "12px" } } })).toThrow("kind");
  });
});

describe("the directory command with the full file set", () => {
  beforeAll(() => {
    execFileSync("pnpm", ["exec", "tsc", "-p", "tsconfig.build.json"], { cwd: pkg });
  });

  it("converts color, typography and effect files together", () => {
    const dir = mkdtempSync(join(tmpdir(), "comp-"));
    const files = {
      "color.light.json": colors,
      "color.dark.json": { color: { "surface-canvas": { $type: "color", $value: "#101010", $extensions: syntax("--color-surface-canvas") } } },
      "typography.json": typography,
      "effect.json": effect,
    };
    for (const [n, t] of Object.entries(files)) writeFileSync(join(dir, n), JSON.stringify(t));
    const output = join(dir, "out", "tokens.css");
    const r = spawnSync("node", ["dist/tokens-cli.js", dir, output], { cwd: pkg, encoding: "utf8" });
    expect(r.status).toBe(0);
    const css = readFileSync(output, "utf8");
    expect(css).toContain("--typography-data-font-size: 12px;");
    expect(css).toContain("--effect-focus-ring:");
    expect(css).toContain("--color-surface-canvas: #101010;");
  });

  it("fails and writes nothing on a drifted code syntax", () => {
    const dir = mkdtempSync(join(tmpdir(), "comp-"));
    const bad = structuredClone(colors);
    bad.color["surface-canvas"].$extensions = syntax("--color-canvas");
    writeFileSync(join(dir, "color.json"), JSON.stringify(bad));
    const output = join(dir, "out", "tokens.css");
    const r = spawnSync("node", ["dist/tokens-cli.js", dir, output], { cwd: pkg, encoding: "utf8" });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("color.surface-canvas");
    expect(existsSync(output)).toBe(false);
  });
});

describe("documentation", () => {
  it("lists the typography suffixes and the shadow order, and no longer calls them unsupported", () => {
    const doc = readFileSync(resolve(pkg, "../../docs/catalog.md"), "utf8");
    for (const s of TYPOGRAPHY_SUFFIXES) expect(doc).toContain(`-${s}`);
    expect(doc).toContain("offsetX offsetY blur spread color");
    expect(doc).not.toContain("not supported yet");
    expect(doc).toContain("com.figma.codeSyntax");
  });
});
