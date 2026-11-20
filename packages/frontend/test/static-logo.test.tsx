import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp } from "./helpers.js";

const pkg = resolve(import.meta.dirname, "..");
const root = resolve(pkg, "../..");
const file = (f: string) => readFileSync(f);
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

// the designer's files, committed byte for byte (her c2pa attribute and metadata stay)
const HERS: Record<string, string> = {
  [join(pkg, "src/assets/logo/paneloom-p.svg")]: "246a39a0fbf3f5a1d7a90f4efb386add607264dc6336bfa40a6e598c4f2cfb56",
  [join(pkg, "public/favicon.svg")]: "44d2d9cafb4f7c36ded176ba9a6601e4388a9f09457bd362897935d00e08c83a",
  [join(root, "docs/images/paneloom-p-light.svg")]: "475045f4a1c47eb6e515d3d72b35551bfcc9f2c2801da57ac158db2cf4cbbb87",
  [join(root, "docs/images/paneloom-p-dark.svg")]: "7bfa5be4cbe77bda6fb4a65731481e9da396526210b8e9f750a846523ad7100b",
};

describe("the static logo files", () => {
  it.each(Object.entries(HERS))("%s is hers", (f, hash) => expect(sha(file(f))).toBe(hash));
  it("holds nothing that loads or runs", () => {
    for (const f of Object.keys(HERS)) expect(file(f).toString(), f).not.toMatch(/<script|\son[a-z]+=|href|url\(|<filter|foreignObject|@import/);
  });
  it("the favicon's only style is its light/dark ink rule", () => {
    expect(file(join(pkg, "public/favicon.svg")).toString()).toContain("<style>.ink{fill:#17181A}@media (prefers-color-scheme: dark){.ink{fill:#ECEAE4}}</style>");
  });
});

describe("the Logo in the top bar", () => {
  it("is the design-system Logo: one image named Paneloom, no text beside it, no .brand-p", async () => {
    const a = fakeApi();
    a.on("GET", "/api/v1/sources", { body: { sources: [] } });
    a.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    renderApp(a, { hash: "#/sources" });
    await screen.findByRole("heading", { level: 2, name: "Add your data" });
    const bar = document.querySelector(".topbar > header")!;
    const logo = bar.querySelector(".brand-logo")!;
    expect(bar.querySelector(".brand-p, .brand")).toBeNull();
    expect(logo.querySelectorAll("svg")).toHaveLength(1);
    expect(logo.querySelector("svg")!.getAttribute("role")).toBe("img");
    expect(logo.querySelector("svg")!.getAttribute("aria-label")).toBe("Paneloom");
    expect(logo.textContent).toBe("");
    expect([...logo.querySelectorAll("[fill]")].map((e) => e.getAttribute("fill"))).toContain("#D4401A");
    expect(document.querySelectorAll("#paneloom-p")).toHaveLength(1); // the animated one of the empty state
  });
});
