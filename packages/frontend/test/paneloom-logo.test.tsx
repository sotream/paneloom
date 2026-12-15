import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp } from "./helpers.js";

// The animated P is the README's only (owner decision 27 Nov; `animated-logo` "Where it must not be").
const pkg = resolve(import.meta.dirname, "..");
const root = resolve(pkg, "../..");
const read = (f: string) => readFileSync(f, "utf8");

const LIGHT = join(root, "docs/images/paneloom-light.svg");
const DARK = join(root, "docs/images/paneloom-dark.svg");
const walk = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name === "dist" ? [] : e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));

describe("the retired animation", () => {
  it("the animated files are gone", () => {
    for (const f of ["paneloom-p-animated-light", "paneloom-p-animated-dark"]) expect(existsSync(join(root, `docs/images/${f}.svg`)), f).toBe(false);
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
  it("has the one <picture> under the heading, with the static wordmark at width 208", () => {
    expect(readme.match(/<picture>\n\s*<source[^>]*paneloom-dark/g)).toHaveLength(1);
    expect(readme).toMatch(/^# Paneloom\n\n<picture>\n {2}<source media="\(prefers-color-scheme: dark\)" srcset="docs\/images\/paneloom-dark\.svg">\n {2}<img src="docs\/images\/paneloom-light\.svg" alt="Paneloom" width="208">\n<\/picture>\n\n\[!\[/);
    expect(readme).not.toMatch(/paneloom-p/);
    for (const f of [LIGHT, DARK]) {
      expect(existsSync(f)).toBe(true);
      expect(read(f)).toMatch(/<svg[^>]* width="104" height="28" viewBox="0 0 104 28"/);
    }
  });

  it("the two files differ only in the fill of the word; the tips are #FA6006 in both", () => {
    const light = read(LIGHT);
    const dark = read(DARK);
    expect(light.replace("#514741", "#B9B6AE")).toBe(dark);
    expect(light.match(/#FA6006/g)).toHaveLength(2);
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
