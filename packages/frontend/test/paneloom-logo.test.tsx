import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp } from "./helpers.js";

// The animated P is the README's only (owner decision 27 Nov; `animated-logo` "Where it must not be").
const pkg = resolve(import.meta.dirname, "..");
const root = resolve(pkg, "../..");
const read = (f: string) => readFileSync(f, "utf8");
const sha = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");

const LIGHT = join(root, "docs/images/paneloom-p-animated-light.svg");
const DARK = join(root, "docs/images/paneloom-p-animated-dark.svg");
const HER_LIGHT = "a5021cbecc0119f53b511aa18816b16062ac1e3a578b77ab3feea259d6817fb8";
const HER_DARK = "20b43f2ea3d75e56e29057353bba3c6ce0f860a592beba300f06c3cc9ca89ead";
const walk = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name === "dist" ? [] : e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));

describe("the logo assets", () => {
  it("the README files are hers, byte for byte", () => {
    expect(sha(readFileSync(LIGHT))).toBe(HER_LIGHT);
    expect(sha(readFileSync(DARK))).toBe(HER_DARK);
  });

  it("nothing that loads or runs, and the only URL is the namespace", () => {
    for (const f of [LIGHT, DARK]) {
      const text = read(f);
      for (const bad of [/<script/i, / on[a-z]+=/i, /href/i, /url\(/i, /<filter/i, /foreignObject/i, /@import/i]) expect(text, `${f} ${bad}`).not.toMatch(bad);
      expect([...text.matchAll(/https?:\/\/[^\s"'<)]+/g)].map((m) => m[0])).toEqual(["http://www.w3.org/2000/svg"]);
    }
  });

  it("the in-page file and its stylesheet are gone", () => {
    expect(existsSync(join(pkg, "src/assets/paneloom-p-animated.svg"))).toBe(false);
    expect(existsSync(join(pkg, "src/ui/paneloom-p.css"))).toBe(false);
  });
});

describe("the source", () => {
  it("does not mention the animated P", () => {
    const hits = walk(join(pkg, "src")).filter((f) => /paneloom-p-animated|PaneloomLogo|paneloom-p\b/.test(read(f)));
    expect(hits).toEqual([]);
  });
});

describe("the README", () => {
  const readme = read(join(root, "README.md"));
  it("has the one <picture> under the heading, with her two files at width 114", () => {
    expect(readme.match(/<picture>\n\s*<source[^>]*paneloom-p-animated/g)).toHaveLength(1);
    expect(readme).toMatch(/^# Paneloom\n\n<picture>\n {2}<source media="\(prefers-color-scheme: dark\)" srcset="docs\/images\/paneloom-p-animated-dark\.svg">\n {2}<img src="docs\/images\/paneloom-p-animated-light\.svg" alt="Paneloom" width="114">\n<\/picture>\n\n\[!\[/);
    expect(readme.match(/paneloom-p-animated/g)).toHaveLength(2);
    for (const f of [LIGHT, DARK]) {
      expect(existsSync(f)).toBe(true);
      expect(read(f)).toMatch(/<svg[^>]* width="114" height="129"/);
    }
  });
});

describe("the app", () => {
  it("the empty Sources page draws the illustration and no #paneloom-p", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/sources", { body: { sources: [] } });
    renderApp(api, { hash: "#/sources" });
    await screen.findByRole("heading", { level: 2, name: "Add your data" });
    expect(document.querySelectorAll("#paneloom-p")).toHaveLength(0);
    expect(document.querySelector(".pl-empty > .pl-illustration svg")).not.toBeNull();
  });
});
