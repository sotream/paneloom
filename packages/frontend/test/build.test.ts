import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const pkg = resolve(import.meta.dirname, "..");
const dist = join(pkg, "dist");

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

// XML namespace constants and React's error-decoder text are strings in the bundle, never requested
// (the CSP would refuse a request anyway; c2pa is the namespace of the designer's static P); see docs/ui.md. The one link a person may follow is the guide on views in the admin hint of the chat panel.
const STRINGS = /^https?:\/\/(www\.w3\.org\/|react\.dev\/errors\/|c2pa\.org\/manifest$|github\.com\/sotream\/paneloom\/blob\/main\/docs\/)/;

describe("built output", () => {
  it("is self-contained", () => {
    execFileSync("pnpm", ["exec", "vite", "build"], { cwd: pkg, stdio: "pipe", env: { ...process.env, NODE_ENV: "production" } });
    const files = walk(dist);
    const html = readFileSync(join(dist, "index.html"), "utf8");
    expect(html).toContain('<div id="root">');
    const refs = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map((m) => m[1] ?? "");
    expect(refs.length).toBeGreaterThan(0);
    for (const r of refs) expect(r).toMatch(/^\/(assets\/[^/]+|favicon\.svg)$/);
    for (const f of files.filter((f) => /\.(html|css|js)$/.test(f))) {
      const text = readFileSync(f, "utf8");
      for (const m of text.matchAll(/(?:https?:)?\/\/[A-Za-z0-9][^\s"'`)\\]*/g)) {
        const url = m[0];
        if (!/^https?:/.test(url)) {
          // protocol-relative URLs; `//` in comments and regexes is not one
          expect(text.slice(Math.max(0, (m.index ?? 0) - 1), m.index), `${f}: ${url}`).not.toMatch(/["'(=]/);
          continue;
        }
        expect(url, f).toMatch(STRINGS);
      }
    }
  });

  // reads dist/ from the build above (same file, run in order)
  it("keeps the logo CSP-safe and its motion intact", () => {
    const names = readdirSync(join(dist, "assets"));
    const js = names.filter((n) => n.endsWith(".js")).map((n) => readFileSync(join(dist, "assets", n), "utf8"));
    const css = names.filter((n) => n.endsWith(".css")).map((n) => readFileSync(join(dist, "assets", n), "utf8")).join("\n");
    const html = readFileSync(join(dist, "index.html"), "utf8");
    // no inline style anywhere the logo could have put one
    expect(html).not.toMatch(/<style|\sstyle=/);
    for (const text of js) expect(text.match(/<style/g) ?? []).toEqual([]);
    const logo = js.flatMap((t) => t.match(/<svg id="paneloom-p"[\s\S]*?<\/svg>/g) ?? []);
    expect(logo).toHaveLength(1);
    expect(logo[0]).not.toMatch(/style=|<style/);
    expect(js.join("").match(/id="paneloom-p"/g)).toHaveLength(1);
    // the seven keyframes survive; the four that move have a translate, a rotate and a scale in every frame that has a transform
    for (const k of ["pl-arm", "pl-bar", "pl-leg", "pl-stem", "pl-bowl-top", "pl-bowl-bottom", "pl-base"]) expect(css, k).toContain(`@keyframes ${k}{`);
    for (const k of ["pl-arm", "pl-bar", "pl-leg", "pl-stem"]) {
      const body = new RegExp(`@keyframes ${k}\\{(.*?)\\}\\}`).exec(css)![1]!;
      const transforms = [...body.matchAll(/transform:([^;}]+)/g)].map((m) => m[1]!);
      expect(transforms.length, k).toBeGreaterThanOrEqual(6);
      for (const t of transforms) expect(t.replace(/\([^)]*\)/g, "()").replace(/(translate|scale)[XY]?\(/g, "$1("), `${k}: ${t}`).toBe("translate()rotate()translate()scale()translate()");
    }
    expect(css).toMatch(/@media \(prefers-reduced-motion:reduce\)\{#paneloom-p \*\{animation:none!important\}#paneloom-p #pl-baseline\{opacity:0\}\}/);
  });
});
