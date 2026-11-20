import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "../src/index.js";
import { fakeApi, never, renderApp, SRC } from "./helpers.js";

const pkg = resolve(import.meta.dirname, "..");
const root = resolve(pkg, "../..");
const read = (f: string) => readFileSync(f, "utf8");
const sha = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");

const LIGHT = join(root, "docs/images/paneloom-p-animated-light.svg");
const DARK = join(root, "docs/images/paneloom-p-animated-dark.svg");
const ASSET = join(pkg, "src/assets/paneloom-p-animated.svg");
const SHEET = join(pkg, "src/ui/paneloom-p.css");
const HER_LIGHT = "a5021cbecc0119f53b511aa18816b16062ac1e3a578b77ab3feea259d6817fb8";
const HER_DARK = "20b43f2ea3d75e56e29057353bba3c6ce0f860a592beba300f06c3cc9ca89ead";
const HER_PAGE = "de4836f5746c4414473acdf982f8d978c7ef88702b6553296817558ee1370043";
const KEYFRAMES = ["pl-arm", "pl-bar", "pl-leg", "pl-stem", "pl-bowl-top", "pl-bowl-bottom", "pl-base"];

const markers = (css: string) => /\/\* designer: start \*\/\n([\s\S]*)\n\/\* designer: end \*\//.exec(css)![1]!;
const walk = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name === "dist" ? [] : e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));

describe("the logo assets", () => {
  it("the README files are hers, byte for byte", () => {
    expect(sha(readFileSync(LIGHT))).toBe(HER_LIGHT);
    expect(sha(readFileSync(DARK))).toBe(HER_DARK);
  });

  it("the in-page file is hers with two edits: rebuilding it from the asset and the stylesheet gives her hash", () => {
    const asset = read(ASSET);
    expect(asset).not.toContain("<style");
    expect(asset).not.toContain("style=");
    const title = "<title>Paneloom</title>\n";
    expect(asset).toContain(title);
    const rebuilt = asset.replace('class="logo-p"', 'style="overflow:visible"').replace(title, `${title}<style>\n${markers(read(SHEET))}\n</style>\n`);
    expect(sha(rebuilt)).toBe(HER_PAGE);
  });

  it("nothing that loads or runs, and the only URL is the namespace", () => {
    for (const f of [LIGHT, DARK, ASSET]) {
      const text = read(f);
      for (const bad of [/<script/i, / on[a-z]+=/i, /href/i, /url\(/i, /<filter/i, /foreignObject/i, /@import/i]) expect(text, `${f} ${bad}`).not.toMatch(bad);
      expect([...text.matchAll(/https?:\/\/[^\s"'<)]+/g)].map((m) => m[0])).toEqual(["http://www.w3.org/2000/svg"]);
    }
  });
});

describe("the logo stylesheet", () => {
  const css = read(SHEET);
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
  it("holds her CSS unchanged between the markers", () => {
    const hers = /<style>\n([\s\S]*?)\n<\/style>/.exec(rebuiltPage())![1];
    expect(markers(css)).toBe(hers);
  });
  it("plays once: no infinite, no iteration count, every animation of hers ends in both with her duration", () => {
    expect(bare).not.toMatch(/infinite|animation-iteration-count/);
    const anims = [...markers(css).matchAll(/[;{}]animation:([^;}]+)/g)].map((m) => m[1]!).filter((a) => !a.startsWith("none"));
    expect(anims.length).toBe(7);
    for (const a of anims) expect(a).toMatch(/var\(--p2m-duration\) linear both$/);
  });
  it("has no colour literal and no custom property but --p2m-* (besides the theme's text-default it reads)", () => {
    expect(bare).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
    expect([...bare.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]!).filter((v) => !v.startsWith("--p2m-"))).toEqual([]);
  });
  it("after the end marker: the one class and the colour of the box", () => {
    const after = bare.slice(bare.indexOf("}}", bare.lastIndexOf("@media")) + 2).replace(/\s+/g, " ").trim();
    expect(after).toBe(".logo-p { overflow: visible; display: block; pointer-events: none; user-select: none; } .logo-p-box { color: var(--color-text-default); }");
  });
  it("shows no flashing: only the bowls fade in once and the hairline fades in and out once, over 1700ms", () => {
    const withOpacity = [...markers(css).matchAll(/@keyframes ([a-z-]+)\{((?:[^{}]|\{[^}]*\})*)\}/g)].filter((m) => /opacity/.test(m[2]!)).map((m) => m[1]);
    expect(withOpacity).toEqual(["pl-bowl-top", "pl-bowl-bottom", "pl-base"]);
    expect(markers(css)).toContain("--p2m-duration:1700ms");
  });
  it("keeps her reduced-motion rule", () => {
    expect(markers(css)).toContain("@media (prefers-reduced-motion: reduce){#paneloom-p *{animation:none!important}#paneloom-p #pl-baseline{opacity:0}}");
  });
  it("is the only sheet that defines her keyframes or sets a transition or animation on the logo", () => {
    for (const f of walk(join(root, "packages")).filter((f) => f.endsWith(".css") && f !== SHEET)) {
      const text = read(f);
      for (const k of KEYFRAMES) expect(text, `${f} ${k}`).not.toMatch(new RegExp(`@keyframes\\s+${k}(?![\\w-])`));
      expect(text, f).not.toMatch(/(?:logo-p|paneloom-p)[^{]*\{[^}]*(?:transition|animation)/);
    }
  });
  it("is imported once, in main.tsx", () => {
    const hits = walk(join(pkg, "src")).filter((f) => /paneloom-p\.css/.test(read(f)));
    expect(hits).toEqual([join(pkg, "src/main.tsx")]);
  });
});

function rebuiltPage() {
  return read(ASSET).replace('class="logo-p"', 'style="overflow:visible"').replace("<title>Paneloom</title>\n", `<title>Paneloom</title>\n<style>\n${markers(read(SHEET))}\n</style>\n`);
}

describe("no ancestor of the logo clips it", () => {
  it("no rule for .screen, main, .route-view, #root, body or the box sets an overflow other than visible", () => {
    const css = read(join(pkg, "src/ui/ui.css")).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      const sel = m[1]!.trim();
      if (/(^|[\s,>])(\.screen|main|\.route-view|#root|body|html|\.logo-p-box)$/.test(sel.split(",").pop()!.trim()) || /^(\.screen|main|\.route-view|#root|body|html|\.logo-p-box)(,|$)/.test(sel)) {
        expect(m[2], sel).not.toMatch(/overflow[a-z-]*\s*:\s*(?!visible)/);
      }
    }
  });
});

describe("the source", () => {
  const files = walk(join(pkg, "src")).filter((f) => /\.(tsx?|css)$/.test(f));
  it("imports the asset and uses dangerouslySetInnerHTML in one file only, PaneloomLogo is used by Sources.tsx only", () => {
    const has = (re: RegExp) => files.filter((f) => re.test(read(f))).map((f) => f.slice(pkg.length + 1));
    expect(has(/paneloom-p-animated\.svg/)).toEqual(["src/ui/index.tsx"]);
    expect(has(/dangerouslySetInnerHTML/)).toEqual(["src/ui/index.tsx"]);
    expect(has(/<PaneloomLogo\b/)).toEqual(["src/screens/Sources.tsx"]);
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

const S = "/api/v1/sources";
const logos = () => document.querySelectorAll("#paneloom-p");
function setup(sources: unknown[] = []) {
  const a = fakeApi();
  a.on("GET", S, { body: { sources } });
  a.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
  return a;
}
const ME = (role: string) => ({ body: { ok: true, version: "1", actor: { kind: "user", role, label: "Ada" }, csrf: "csrf-1" } });

describe("the first-run screen", () => {
  it("none while loading and on a failed load, one when the empty state appears (after Try again too), and the name and heading", async () => {
    const loading = fakeApi();
    loading.on("GET", S, never);
    const r = renderApp(loading, { hash: "#/sources" });
    expect(screen.getByRole("status").textContent).toBe("Loading sources...");
    expect(logos()).toHaveLength(0);
    r.unmount();

    const a = fakeApi();
    let fail = true;
    a.on("GET", S, () => (fail ? { status: 500 } : { body: { sources: [] } }));
    const { user } = renderApp(a, { hash: "#/sources" });
    await screen.findByRole("alert");
    expect(logos()).toHaveLength(0);
    fail = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { level: 2, name: "Add your data" });
    expect(logos()).toHaveLength(1);
    // the animated P of the empty state and the design-system Logo of the top bar
    expect(screen.getAllByRole("img", { name: "Paneloom" })).toHaveLength(2);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Sources");
  });

  it("comes after the h1 and before the sentence, with the actions unchanged", async () => {
    renderApp(setup(), { hash: "#/sources" });
    const text = await screen.findByRole("heading", { level: 2, name: "Add your data" });
    const h1 = screen.getByRole("heading", { level: 1 });
    const logo = document.querySelector("#paneloom-p")!;
    expect(h1.compareDocumentPosition(logo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(logo.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("button", { name: "Connect database" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Upload CSV file" })).toBeTruthy();
  });

  it("is not on a screen with sources, nor on any other route, nor in the top bar", async () => {
    const withSources = setup([SRC]);
    withSources.on("GET", "/api/v1/settings", { status: 500 });
    for (const hash of ["#/sources", "#/dashboards", "#/dashboards/new", "#/sources/s1", "#/settings/general", "#/nope"]) {
      const { unmount } = renderApp(withSources, { hash });
      await screen.findByRole("heading", { level: 1 });
      await waitFor(() => expect(document.querySelector(".topbar > header")).not.toBeNull());
      expect(logos(), hash).toHaveLength(0);
      unmount();
    }
    const out = fakeApi();
    out.on("GET", "/api/v1/session", { status: 401, body: { error: "unauthorized" } });
    const { unmount } = renderApp(out, { signedIn: false, hash: "#/sources" });
    await screen.findByLabelText("Access token");
    expect(logos()).toHaveLength(0);
    unmount();

    // the top bar of the empty state: never the animated logo (the static P is in static-logo.test.tsx)
    renderApp(setup(), { hash: "#/sources" });
    await screen.findByRole("heading", { level: 2, name: "Add your data" });
    const bar = document.querySelector(".topbar > header")!;
    expect(bar.querySelector("#paneloom-p, img")).toBeNull();
    // the bar's only image is the design-system Logo, named Paneloom
    expect(within(bar as HTMLElement).getAllByRole("img", { name: "Paneloom" })).toHaveLength(1);
  });

  it("stays the same node through a dialog, a theme change and a re-render, and is a new node after leaving and coming back", async () => {
    const a = setup();
    const { user, store, rerender } = renderApp(a, { hash: "#/sources" });
    await screen.findByRole("heading", { level: 2, name: "Add your data" });
    const first = document.querySelector("#paneloom-p")!;

    await user.click(screen.getByRole("button", { name: "Upload CSV file" }));
    await screen.findByRole("dialog", { name: "Upload CSV" });
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.querySelector("#paneloom-p")).toBe(first);

    await user.click(screen.getByRole("button", { name: /Switch to (dark|light) theme/ }));
    expect(document.querySelector("#paneloom-p")).toBe(first);

    rerender(<App fetch={a.fetch} storage={store} />);
    expect(document.querySelector("#paneloom-p")).toBe(first);
    expect(logos()).toHaveLength(1);

    await user.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Dashboards" }));
    await screen.findByRole("heading", { level: 1, name: "Dashboards" });
    await waitFor(() => expect(logos()).toHaveLength(0));
    await user.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Sources" }));
    // (the empty Dashboards page has the same heading, so wait for the logo, not the heading)
    await waitFor(() => expect(logos()).toHaveLength(1));
    expect(document.querySelector("#paneloom-p")).not.toBe(first);
  });

  it("is not shown to a viewer or an editor: they get the database tile instead", async () => {
    for (const role of ["viewer", "editor"]) {
      const a = setup();
      a.on("GET", "/api/v1/session", ME(role));
      const { unmount } = renderApp(a, { hash: "#/sources" });
      await screen.findByText("Ask an admin to connect a database or upload a CSV file.");
      expect(logos(), role).toHaveLength(0);
      expect(document.querySelector(".pl-empty__tile"), role).not.toBeNull();
      unmount();
    }
  });

  it("is inserted after the last source is deleted", async () => {
    const a = setup([SRC]);
    a.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    a.on("DELETE", `${S}/s1`, { status: 204 });
    const { user } = renderApp(a, { hash: "#/sources" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM" }));
    expect(logos()).toHaveLength(0);
    await user.click(screen.getByRole("menuitem", { name: "Delete source" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete “CRM”?" });
    await user.click(await within(dialog).findByRole("button", { name: "Delete source" }));
    await screen.findByRole("heading", { level: 2, name: "Add your data" });
    expect(logos()).toHaveLength(1);
  });

  it("is text of the asset, with a name, no focus, no ancestor link or button, no inline style, and a reserved size", async () => {
    const { user } = renderApp(setup(), { hash: "#/sources" });
    await screen.findByRole("heading", { level: 2, name: "Add your data" });
    const svg = document.querySelector<SVGSVGElement>("#paneloom-p")!;
    const norm = (s: string) => s.replace(/>\s+</g, "><").trim();
    const asset = document.createElement("div");
    asset.innerHTML = read(ASSET);
    expect(norm(svg.outerHTML)).toBe(norm(asset.firstElementChild!.outerHTML));
    expect(svg.getAttribute("role")).toBe("img");
    expect(svg.getAttribute("aria-label")).toBe("Paneloom");
    expect(svg.hasAttribute("tabindex")).toBe(false);
    expect(svg.closest("a, button")).toBeNull();
    const box = svg.parentElement!;
    expect(box.className).toBe("logo-p-box");
    expect(svg.getAttribute("class")).toBe("logo-p");
    expect(box.querySelectorAll("[style], style, script")).toHaveLength(0);
    expect(svg.hasAttribute("style")).toBe(false);
    const [w, h] = [Number(svg.getAttribute("width")), Number(svg.getAttribute("height"))];
    const [, , vw, vh] = svg.getAttribute("viewBox")!.split(" ").map(Number);
    expect([w, h]).toEqual([95, 111]);
    expect(Math.abs(w / h / (vw! / vh!) - 1)).toBeLessThan(0.01);
    for (let i = 0; i < 12; i++) {
      await user.tab();
      expect(svg.contains(document.activeElement)).toBe(false);
    }
    // the seven parts are all there
    for (const id of ["pl-baseline", "pl-bowl-top", "pl-bowl-bottom", "pl-arm", "pl-stem", "pl-bar", "pl-leg"]) expect(svg.querySelector(`#${id}`), id).not.toBeNull();
  });
});
