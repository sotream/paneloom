// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error the script is plain JS with no types
import { TOKENS, convert, generated, names } from "../scripts/illustrations.mjs";

const dir = new URL("../src/illustrations/", import.meta.url);
const files = (names as string[]).map((n) => [n, readFileSync(new URL(`${n}.svg`, dir), "utf8")] as const);
const sizes: Record<string, [number, number]> = { "paneloom-07": [720, 320], "paneloom-08": [240, 160] };

describe("the illustration files", () => {
  it("are eight files with the sizes of the spec", () => {
    expect(readdirSync(dir).sort()).toEqual(files.map(([n]) => `${n}.svg`));
    for (const [n, svg] of files) {
      const [w, h] = sizes[n] ?? [440, 240];
      expect(svg, n).toContain(`viewBox="0 0 ${w} ${h}"`);
    }
  });

  it("have ids prefixed with their file name, unique across files", () => {
    const all: string[] = [];
    for (const [n, svg] of files) {
      const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!);
      for (const id of ids) expect(id.startsWith(`${n}-`), id).toBe(true);
      all.push(...ids);
    }
    expect(new Set(all).size).toBe(all.length);
  });

  it("have colours only as the token of their data-token, none, or a gradient of the same file", () => {
    for (const [n, svg] of files) {
      expect(svg.replace(/url\(#[^)]*\)/g, ""), n).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
      for (const c of svg.matchAll(/\s(?:fill|stroke|stop-color|flood-color|lighting-color|color)="([^"]*)"/g)) expect(c[1]!, n).toMatch(/^(none|transparent|currentColor|url\(#[^)]*\)|var\(--color-[a-z-]+\))$/);
      for (const m of svg.matchAll(/<[a-zA-Z][^>]*>/g)) {
        const tag = m[0];
        const token = /\sdata-token="([^"]+)"/.exec(tag)?.[1];
        if (token !== undefined) expect(TOKENS, tag).toContain(token);
        for (const c of tag.matchAll(/\s(fill|stroke|stop-color)="([^"]*)"/g)) {
          const v = c[2]!;
          if (v === "none" || v === "currentColor" || v === "transparent") continue;
          if (v.startsWith("url(#")) {
            expect(svg, `${n} ${v}`).toContain(`id="${v.slice(5, -1)}"`);
            continue;
          }
          expect(v, tag).toBe(`var(--color-${token})`);
        }
      }
    }
  });

  it("load and run nothing", () => {
    for (const [n, svg] of files) {
      for (const re of [/<script/, /\son[a-z]+=/, /href/, /<image/, /foreignObject/, /<style/, /\sstyle=/, /@import/, /url\((?!#)/, /<title/, /<desc/, /<metadata/, /\srole=/, /aria-label/]) expect(svg, `${n} ${re}`).not.toMatch(re);
      expect(svg.match(/https?:\/\/[^"'\s)]+/g) ?? [], n).toEqual(["http://www.w3.org/2000/svg"]);
      expect(svg.slice(0, svg.indexOf(">")), n).toContain('aria-hidden="true" focusable="false"');
    }
  });

  it("the generated module is what `generate` writes", () => {
    expect(readFileSync(new URL("../src/illustrations.generated.tsx", import.meta.url), "utf8")).toBe(generated());
  });
});

describe("the import step", () => {
  const ok = '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="x" viewBox="0 0 1 1"><title>x</title><linearGradient id="g"><stop stop-color="#FFFFFF" data-token="surface-popover"/></linearGradient><rect fill="url(#g)" stroke="#000" stroke-opacity="0.3" data-token="border-control"/></svg>';
  it("swaps colours, prefixes ids, strips the title and the root role", () => {
    const out = convert("paneloom-09", ok) as string;
    expect(out).toContain('stop-color="var(--color-surface-popover)"');
    expect(out).toContain('stroke="var(--color-border-control)" stroke-opacity="0.3"');
    expect(out).toContain('id="paneloom-09-g"');
    expect(out).toContain('fill="url(#paneloom-09-g)"');
    expect(out).not.toMatch(/<title|role=|aria-label/);
    expect(out).toContain('aria-hidden="true" focusable="false"');
  });
  it.each([
    ["a style attribute", ok.replace("<rect", '<rect style="x:y"')],
    ["a style element", ok.replace("<title>", "<style>")],
    ["a script", ok.replace("<title>", "<script>")],
    ["an event attribute", ok.replace("<rect", "<rect onload=\"x\"")],
    ["an image", ok.replace("<rect", "<image")],
    ["an external href", ok.replace("<rect", '<use href="https://x.test/a.svg"')],
    ["an unknown token", ok.replace('data-token="border-control"', 'data-token="accent-fill"')],
    ["a colour without a token", ok.replace(' data-token="border-control"', "")],
  ])("fails on %s", (_, svg) => {
    expect(() => convert("paneloom-09", svg)).toThrow();
  });
});
