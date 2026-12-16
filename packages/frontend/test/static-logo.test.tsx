import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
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
  [join(pkg, "public/favicon.svg")]: "d4561b7e0b802b8c4c8ef887a121a9a894b31031a7c253d295419fad201e5d05",
  [join(root, "docs/images/paneloom-light.svg")]: "738415ca2baa54b22fb168f11ae675772e568cf545f2e6735b6e82f47612ba0d",
  [join(root, "docs/images/paneloom-dark.svg")]: "a66aa73ecb577ecb404ef6aaf69cb510a0344c5022eae5df1ea05e9a730cc959",
};

describe("the static logo files", () => {
  it.each(Object.entries(HERS))("%s is hers", (f, hash) => expect(sha(file(f))).toBe(hash));
  it("holds nothing that loads or runs", () => {
    for (const f of Object.keys(HERS)) expect(file(f).toString(), f).not.toMatch(/<script|\son[a-z]+=|href|url\(|<filter|foreignObject|@import/);
  });
  it("the favicon is the orange mark alone, with no theme rule", () => {
    const text = file(join(pkg, "public/favicon.svg")).toString();
    expect(text).not.toMatch(/<style|prefers-color-scheme|\.ink/);
    expect([...text.matchAll(/fill="([^"]+)"/g)].map((m) => m[1]).filter((f) => f !== "none")).toEqual(["#FA6006"]);
  });
  it("the old logo files are gone", () => {
    expect(existsSync(join(pkg, "src/assets/logo/paneloom-p.svg"))).toBe(false);
    for (const f of ["paneloom-p-light", "paneloom-p-dark", "paneloom-p-animated-light", "paneloom-p-animated-dark"]) expect(existsSync(join(root, `docs/images/${f}.svg`)), f).toBe(false);
  });
});

describe("the logo wrappers", () => {
  it("the top bar and the compact sign-in card set icon-muted", () => {
    expect(readFileSync(join(pkg, "src/ui/ui.css"), "utf8")).toMatch(/\.brand-logo \{[^}]*color: var\(--color-icon-muted\)/);
    expect(readFileSync(join(pkg, "src/screens/sign-in/sign-in.css"), "utf8")).toMatch(/\.signin-block \.signin-logo-img \{[^}]*color: var\(--color-icon-muted\)/);
    expect(readFileSync(join(pkg, "src/screens/sign-in/sign-in.css"), "utf8")).toMatch(/\.signin-logo \{[^}]*color: var\(--color-icon-muted\)/);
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
    expect([...logo.querySelectorAll("[fill]")].map((e) => e.getAttribute("fill"))).toContain("#FA6006");
    expect(document.querySelector("#paneloom-p")).toBeNull();
  });
});
