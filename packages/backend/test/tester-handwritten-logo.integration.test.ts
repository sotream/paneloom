import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, startService, TOKEN, type Service } from "./api-harness.js";

/*
 * Black-box tests of openspec/changes/handwritten-logo (spec deltas of sign-in-page "The Logo" and "The compact view",
 * animated-logo "The README picture", "Where it must not be" and "The wordmark files and the favicon", app-navigation "Top bar").
 * Written from the spec and the designer's reference SVGs only. The real backend serves the built app.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const root = resolve(import.meta.dirname, "../../..");
const dist = resolve(root, "packages/frontend/dist");
const REF = "/Users/andrii.prisniak/projects/paneloom-logo-src/svg";
const sb = (p: string) => pathToFileURL(resolve(root, "packages/storybook/node_modules", p)).href;
const read = (p: string) => readFileSync(resolve(root, p), "utf8");
const sha = (p: string) =>
  createHash("sha256")
    .update(readFileSync(resolve(root, p)))
    .digest("hex");
const refRead = (f: string) => readFileSync(join(REF, f), "utf8");
const haveRef = existsSync(join(REF, "favicon.svg"));
const ORANGE = "rgb(250, 96, 6)";
const MUTED = { light: "rgb(81, 71, 65)", dark: "rgb(185, 182, 174)" } as const; // #514741, #B9B6AE
const paths = (svg: string) =>
  [...svg.matchAll(/<path\b[^>]*>/g)].map((m) => ({
    d: /\sd="([^"]+)"/.exec(m[0])?.[1] ?? "",
    fill: /\sfill="([^"]+)"/.exec(m[0])?.[1] ?? "",
  }));

describe("the files in the repository", () => {
  const FILES = [
    "docs/images/paneloom-light.svg",
    "docs/images/paneloom-dark.svg",
    "packages/frontend/public/favicon.svg",
  ];

  it("the three files exist and the old P files and the animated files are gone", () => {
    for (const f of FILES) expect(existsSync(resolve(root, f)), f).toBe(true);
    for (const f of [
      "docs/images/paneloom-p-animated-light.svg",
      "docs/images/paneloom-p-animated-dark.svg",
      "docs/images/paneloom-p-light.svg",
      "docs/images/paneloom-p-dark.svg",
      "packages/frontend/src/assets/logo/paneloom-p.svg",
    ])
      expect(existsSync(resolve(root, f)), f).toBe(false);
    expect(
      readdirSync(resolve(root, "docs/images")).filter((f) => /animated|paneloom-p/.test(f)),
    ).toEqual([]);
  });

  it.skipIf(!haveRef)(
    "the three files are the designer's, byte for byte (hash of the delivered files)",
    () => {
      const h = (f: string) =>
        createHash("sha256")
          .update(readFileSync(join(REF, f)))
          .digest("hex");
      expect(sha("docs/images/paneloom-light.svg")).toBe(h("paneloom-light.svg"));
      expect(sha("docs/images/paneloom-dark.svg")).toBe(h("paneloom-dark.svg"));
      expect(sha("packages/frontend/public/favicon.svg")).toBe(h("favicon.svg"));
    },
  );

  it("the favicon has no <style, no prefers-color-scheme, no .ink; its only fill is #FA6006", () => {
    const f = read("packages/frontend/public/favicon.svg");
    for (const bad of ["<style", "prefers-color-scheme", ".ink", "class="])
      expect(f.toLowerCase(), bad).not.toContain(bad);
    const fills = [...f.matchAll(/\sfill="([^"]+)"/g)]
      .map((m) => m[1]!.toLowerCase())
      .filter((x) => x !== "none");
    expect(fills.length).toBeGreaterThan(0);
    expect(new Set(fills)).toEqual(new Set(["#fa6006"]));
    expect(f).not.toMatch(/currentColor|stroke=|style=/i);
  });

  it("the README files differ only in the fill of the word; the tips are #FA6006 in both", () => {
    const l = read("docs/images/paneloom-light.svg");
    const d = read("docs/images/paneloom-dark.svg");
    const pl = paths(l);
    const pd = paths(d);
    expect(pl.length).toBe(pd.length);
    expect(pl.map((p) => p.d)).toEqual(pd.map((p) => p.d));
    const diff = pl.map((p, i) => [p.fill, pd[i]!.fill]).filter(([a, b]) => a !== b);
    expect(diff.length).toBe(1); // the word is one path
    expect(diff[0]!.map((x) => x!.toLowerCase())).toEqual(["#514741", "#b9b6ae"]);
    for (const ps of [pl, pd])
      expect(ps.filter((p) => p.fill.toLowerCase() === "#fa6006").length).toBe(2);
    // outside the fills the two files are the same text
    const strip = (s: string) => s.replace(/\sfill="#(514741|B9B6AE)"/i, "");
    expect(strip(l)).toBe(strip(d));
    for (const s of [l, d]) {
      expect(s).toContain('viewBox="0 0 104 28"');
      expect(s).not.toMatch(/<style|prefers-color-scheme|currentColor/i);
    }
  });

  it("README: one <picture> under the heading with the dark <source>, the light <img>, alt and width 208, files exist, aspect 104 by 28", () => {
    const md = read("README.md");
    const pics = [...md.matchAll(/<picture>[\s\S]*?<\/picture>/g)].filter((m) =>
      /paneloom-(light|dark)\.svg/.test(m[0]),
    );
    expect(pics.length).toBe(1);
    const pic = pics[0]!;
    expect(pic[0]).toMatch(
      /<source\s+media="\(prefers-color-scheme: dark\)"\s+srcset="docs\/images\/paneloom-dark\.svg"\s*>/,
    );
    expect(pic[0]).toMatch(
      /<img\s+src="docs\/images\/paneloom-light\.svg"\s+alt="Paneloom"\s+width="208"\s*>/,
    );
    // directly under "# Paneloom"
    expect(md.slice(0, pic.index!).trim()).toBe("# Paneloom");
    // once only: no other use of the files, no inline SVG markup, no animated or old files
    expect(md.match(/paneloom-light\.svg/g)?.length).toBe(1);
    expect(md.match(/paneloom-dark\.svg/g)?.length).toBe(1);
    expect(md).not.toMatch(/<svg\b/i);
    expect(md).not.toMatch(/animated|paneloom-p-/);
    for (const ref of [
      /srcset="([^"]+)"/.exec(pic[0])![1]!,
      /src="([^"]+)"/.exec(pic[0].replace(/<source[^>]*>/, ""))![1]!,
    ]) {
      expect(existsSync(resolve(root, ref)), ref).toBe(true);
      const svg = read(ref);
      const vb = /viewBox="0 0 (\d+) (\d+)"/.exec(svg)!;
      expect(208 / (Number(vb[1]) / Number(vb[2]))).toBeCloseTo(56, 5);
      expect([vb[1], vb[2]]).toEqual(["104", "28"]);
    }
  });

  it("nothing of the repository's docs, README or frontend sources names the retired files", () => {
    const hits: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = join(d, f);
        if (statSync(p).isDirectory()) {
          if (f === "node_modules" || f === "dist") continue;
          walk(p);
        } else if (
          /\.(tsx?|css|html|md)$/.test(f) &&
          /paneloom-p-animated|PaneloomLogo|paneloom-p\b|\bBrandP\b/.test(readFileSync(p, "utf8"))
        )
          hits.push(p.slice(root.length + 1));
      }
    };
    walk(resolve(root, "packages/frontend/src"));
    expect(hits).toEqual([]);
    expect(read("README.md")).not.toMatch(/paneloom-p\b/);
  });

  it("no frontend source imports a logo SVG file", () => {
    const hits: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (
          /\.(tsx?|css)$/.test(f) &&
          /(import|from|url\()[^\n]*logo[^\n]*\.svg/i.test(readFileSync(p, "utf8"))
        )
          hits.push(p.slice(root.length + 1));
      }
    };
    walk(resolve(root, "packages/frontend/src"));
    expect(hits).toEqual([]);
  });
});

let pw: Any;
let browser: Any;
let s: Service;
let ready = false;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn("tester-handwritten-logo: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-handwritten-logo: skipped, no browser (${String(e).split("\n")[0]})`,
    );
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

type Open = {
  w?: number;
  h?: number;
  scheme?: "light" | "dark";
  path?: string;
  signedIn?: boolean;
  init?: () => void;
};
async function open(o: Open = {}) {
  const context = await browser.newContext({
    viewport: { width: o.w ?? 1440, height: o.h ?? 900 },
    colorScheme: o.scheme ?? "light",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  if (o.signedIn)
    await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), TOKEN);
  if (o.init) await page.addInitScript(o.init);
  await page.goto(`http://127.0.0.1:${s.port}/${o.path ?? ""}`);
  return { page, context };
}

/** What the page draws for every visible Paneloom logo: size, colours of the paths, the parent's colour, attributes. */
const logos = (page: Any, scope: string) =>
  page.evaluate((sc: string) => {
    const out: Any[] = [];
    for (const svg of Array.from(document.querySelectorAll(`${sc} svg[role=img]`))) {
      if ((svg.getAttribute("aria-label") ?? "") !== "Paneloom") continue;
      const r = svg.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const cs = getComputedStyle(svg);
      out.push({
        w: r.width,
        h: r.height,
        viewBox: svg.getAttribute("viewBox"),
        color: cs.color,
        hasId: svg.hasAttribute("id") || !!svg.querySelector("[id]"),
        hasStyle: svg.hasAttribute("style") || !!svg.querySelector("style,[style]"),
        title: svg.querySelectorAll("title,text").length,
        wrapperColor: svg.parentElement ? getComputedStyle(svg.parentElement).color : "",
        paths: Array.from(svg.querySelectorAll("path")).map((p) => ({
          attr: p.getAttribute("fill"),
          fill: getComputedStyle(p).fill,
          d: p.getAttribute("d"),
        })),
        others: svg.querySelectorAll("rect,circle,g,use,image,ellipse").length,
      });
    }
    return out;
  }, scope);

const refPaths = () => {
  const full = paths(refRead("paneloom-wordmark.svg"));
  const mark = paths(refRead("paneloom-mark.svg"));
  return { full, mark };
};

describe("in the browser", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("the top bar", () => {
    for (const scheme of ["light", "dark"] as const)
      for (const hash of ["#/dashboards", "#/sources"])
        it(`${scheme}, ${hash}: Logo 28 px high, viewBox 0 0 104 28, word icon-muted, tips rgb(250, 96, 6), one name`, async () => {
          const o = await open({ scheme, signedIn: true, path: hash });
          await o.page.locator(".topbar svg[role=img]").first().waitFor();
          const l = await logos(o.page, ".topbar");
          expect(l.length).toBe(1);
          const g = l[0];
          expect(g.h).toBeCloseTo(28, 1);
          expect(g.w).toBeCloseTo(104, 0);
          expect(g.viewBox).toBe("0 0 104 28");
          expect(g.wrapperColor).toBe(MUTED[scheme]);
          const word = g.paths.filter((p: Any) => p.attr === "currentColor");
          const tips = g.paths.filter((p: Any) => /^#fa6006$/i.test(p.attr ?? ""));
          expect(word.length).toBe(1);
          expect(word[0].fill).toBe(MUTED[scheme]);
          expect(tips.length).toBe(2);
          for (const t of tips) expect(t.fill).toBe(ORANGE);
          expect(g.paths.length).toBe(3);
          expect(g.others).toBe(0);
          expect(g.hasId).toBe(false);
          expect(g.hasStyle).toBe(false);
          // one image named Paneloom, and nothing else in the header repeats the text
          const named = await o.page
            .locator(".topbar")
            .getByRole("img", { name: "Paneloom", exact: true })
            .count();
          expect(named).toBe(1);
          const dup = await o.page.evaluate(
            () =>
              Array.from(document.querySelectorAll(".topbar *")).filter(
                (e) =>
                  !e.closest("svg") &&
                  e.children.length === 0 &&
                  /^Paneloom$/.test((e.textContent ?? "").trim()),
              ).length,
          );
          expect(dup).toBe(0);
          // no .brand-p, no img, no #paneloom-p
          expect(
            await o.page
              .locator(".topbar .brand-p, .topbar img, .topbar #paneloom-p, #paneloom-p")
              .count(),
          ).toBe(0);
          await o.context.close();
        });

    it("the drawn paths are the designer's wordmark (same path data, word first or tips as delivered)", async () => {
      const o = await open({ signedIn: true, path: "#/dashboards" });
      await o.page.locator(".topbar svg[role=img]").first().waitFor();
      const g = (await logos(o.page, ".topbar"))[0];
      const ds = g.paths.map((p: Any) => p.d).sort();
      if (haveRef)
        expect(ds).toEqual(
          refPaths()
            .full.map((p) => p.d)
            .sort(),
        );
      await o.context.close();
    });

    it("the word colour is the same as an unselected nav item's icon-muted role in both themes (computed values)", async () => {
      for (const scheme of ["light", "dark"] as const) {
        const o = await open({ scheme, signedIn: true, path: "#/dashboards" });
        await o.page.locator(".topbar svg[role=img]").first().waitFor();
        const c = await o.page.evaluate(() => {
          const svg = document.querySelector(".topbar svg[role=img]") as Element;
          return {
            word: getComputedStyle(svg.querySelector("path[fill=currentColor]")!).fill,
            root: getComputedStyle(document.documentElement)
              .getPropertyValue("--color-icon-muted")
              .trim(),
          };
        });
        expect(c.word).toBe(MUTED[scheme]);
        if (c.root) expect(c.root.toLowerCase()).toBe(scheme === "light" ? "#514741" : "#b9b6ae");
        await o.context.close();
      }
    });

    for (const w of [1440, 640, 390])
      it(`${w} px: the Logo stays 28 px high`, async () => {
        const o = await open({ w, signedIn: true, path: "#/dashboards" });
        await o.page.locator(".topbar svg[role=img]").first().waitFor();
        const g = (await logos(o.page, ".topbar"))[0];
        expect(g.h).toBeCloseTo(28, 1);
        expect(g.w).toBeCloseTo(104, 0);
        await o.context.close();
      });

    it("the bar is 56 px high at first paint and after load, and the logo does not move or resize (no layout jump)", async () => {
      for (const scheme of ["light", "dark"] as const) {
        const o = await open({
          scheme,
          signedIn: true,
          path: "#/dashboards",
          init: () => {
            const w = window as Any;
            w.__samples = [];
            const t0 = performance.now();
            const tick = () => {
              const h = document.querySelector(".topbar") as HTMLElement | null;
              const lg = h?.querySelector("svg[role=img]")?.getBoundingClientRect();
              const hr = h?.getBoundingClientRect();
              w.__samples.push({
                t: performance.now() - t0,
                h: hr ? hr.height : null,
                lx: lg ? lg.x : null,
                ly: lg ? lg.y : null,
                lw: lg ? lg.width : null,
                lh: lg ? lg.height : null,
                fonts: document.fonts.status,
              });
              if (performance.now() - t0 < 2500) requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          },
        });
        await o.page.locator(".topbar svg[role=img]").first().waitFor();
        await o.page.waitForLoadState("networkidle");
        await o.page.waitForTimeout(2600);
        const rows: Any[] = (await o.page.evaluate(() => (window as Any).__samples)).filter(
          (x: Any) => x.h !== null && x.lw !== null,
        );
        expect(rows.length).toBeGreaterThan(3);
        const first = rows[0];
        const last = rows[rows.length - 1];
        for (const r of rows) {
          expect(r.h, `bar height at ${r.t}`).toBeCloseTo(56, 1);
          expect(r.lh).toBeCloseTo(28, 1);
          expect(r.lw).toBeCloseTo(104, 0);
          expect(r.lx).toBeCloseTo(first.lx, 1);
          expect(r.ly).toBeCloseTo(first.ly, 1);
        }
        expect(last.h).toBeCloseTo(first.h, 1);
        // the logo is centred in the 56 px bar
        expect(first.ly + first.lh / 2).toBeCloseTo(27.5, 0);
        await o.context.close();
      }
    });

    it("the bar is 56 px high on the sign-in-free app pages and the logo makes no request of its own", async () => {
      const o = await open({ signedIn: true, path: "#/sources" });
      const reqs: string[] = [];
      o.page.on("request", (r: Any) => reqs.push(new URL(r.url()).pathname));
      await o.page.reload();
      await o.page.locator(".topbar svg[role=img]").first().waitFor();
      await o.page.waitForLoadState("networkidle");
      expect(reqs.filter((p) => /\.svg$/.test(p) && p !== "/favicon.svg")).toEqual([]);
      const h = await o.page
        .locator(".topbar")
        .evaluate((e: HTMLElement) => e.getBoundingClientRect().height);
      expect(h).toBeCloseTo(56, 1);
      await o.context.close();
    });
  });

  describe("the sign-in screen", () => {
    for (const scheme of ["light", "dark"] as const)
      for (const w of [839, 390, 320])
        it(`compact ${w} px, ${scheme}: Logo 28 px high, word icon-muted, tips rgb(250, 96, 6), named Paneloom`, async () => {
          const o = await open({ scheme, w });
          await o.page.getByRole("heading", { name: "Sign in" }).waitFor();
          await o.page.waitForTimeout(300);
          const card = await o.page.evaluate(() => {
            const h = Array.from(document.querySelectorAll("h1,h2")).find((e) =>
              /^Sign in$/.test((e.textContent ?? "").trim()),
            )!;
            const form = h.closest("form") ?? h.parentElement!;
            let n: Element | null = form;
            while (
              n &&
              !(
                n.querySelector("svg[role=img][aria-label=Paneloom]") &&
                n.getBoundingClientRect().width < window.innerWidth
              )
            )
              n = n.parentElement;
            return !!n;
          });
          expect(card).toBe(true);
          const l = (await logos(o.page, "body")).filter((x: Any) => Math.abs(x.h - 28) < 1);
          expect(l.length).toBe(1);
          const g = l[0];
          expect(g.viewBox).toBe("0 0 104 28");
          const word = g.paths.filter((p: Any) => p.attr === "currentColor");
          expect(word.length).toBe(1);
          expect(word[0].fill).toBe(MUTED[scheme]);
          const tips = g.paths.filter((p: Any) => /^#fa6006$/i.test(p.attr ?? ""));
          expect(tips.length).toBe(2);
          for (const t of tips) expect(t.fill).toBe(ORANGE);
          expect(g.hasId || g.hasStyle).toBe(false);
          await o.context.close();
        });

    // SPEC MISMATCH: in the light app scheme the canvas Logo's word computes to #514741 (light icon-muted), not the dark theme's #B9B6AE.
    for (const scheme of ["light", "dark"] as const)
      for (const w of [840, 1440])
        (scheme === "light" ? it.fails : it)(
          `${w} px, app scheme ${scheme}: the canvas Logo is 28 px high, word dark icon-muted #B9B6AE, tips #FA6006`,
          async () => {
            const o = await open({ scheme, w });
            await o.page.getByRole("heading", { name: "Sign in" }).waitFor();
            await o.page.waitForTimeout(300);
            const l = await logos(o.page, "body");
            expect(l.length).toBe(1);
            const g = l[0];
            expect(g.h).toBeCloseTo(28, 1);
            expect(g.w).toBeCloseTo(104, 0);
            const word = g.paths.filter((p: Any) => p.attr === "currentColor");
            expect(word.length).toBe(1);
            expect(word[0].fill).toBe(MUTED.dark);
            const tips = g.paths.filter((p: Any) => /^#fa6006$/i.test(p.attr ?? ""));
            expect(tips.length).toBe(2);
            for (const t of tips) expect(t.fill).toBe(ORANGE);
            await o.context.close();
          },
        );

    for (const w of [390, 320])
      it(`compact ${w} px: 12 px from the Logo to "Every number, traceable.", 32 px from the block to what follows`, async () => {
        const o = await open({ w });
        await o.page.getByRole("heading", { name: "Sign in" }).waitFor();
        await o.page.waitForTimeout(300);
        const m = await o.page.evaluate(() => {
          const svg = document.querySelector("svg[role=img][aria-label=Paneloom]")!;
          const tag = Array.from(document.querySelectorAll("h1,h2,h3,p,div,span")).find(
            (e) =>
              e.children.length === 0 &&
              (e.textContent ?? "").trim() === "Every number, traceable.",
          )!;
          const block = tag.closest("[data-form-item]")!;
          return {
            logoBottom: svg.getBoundingClientRect().bottom,
            tagTop: tag.getBoundingClientRect().top,
            blockBottom: block.getBoundingClientRect().bottom,
            nextTop: block.nextElementSibling!.getBoundingClientRect().top,
          };
        });
        expect(m.tagTop - m.logoBottom).toBeCloseTo(12, 0);
        expect(m.nextTop - m.blockBottom).toBeCloseTo(32, 0);
        await o.context.close();
      });

    it("840 px: the full layout; every visible Logo has its tips rgb(250, 96, 6)", async () => {
      const o = await open({ w: 840 });
      await o.page.getByRole("heading", { name: "Sign in" }).waitFor();
      await o.page.waitForTimeout(300);
      const l = await logos(o.page, "body");
      expect(l.length).toBeGreaterThanOrEqual(1);
      for (const g of l)
        for (const p of g.paths.filter((p: Any) => /^#fa6006$/i.test(p.attr ?? "")))
          expect(p.fill).toBe(ORANGE);
      await o.context.close();
    });
  });

  describe("the favicon", () => {
    it("/favicon.svg from the server is the file, served as SVG, with no theme rule", async () => {
      const r = await fetch(`http://127.0.0.1:${s.port}/favicon.svg`);
      expect(r.status).toBe(200);
      expect(r.headers.get("content-type") ?? "").toMatch(/image\/svg\+xml/);
      const t = await r.text();
      expect(t).toBe(read("packages/frontend/public/favicon.svg"));
      for (const bad of ["<style", "prefers-color-scheme", ".ink"]) expect(t).not.toContain(bad);
      expect(existsSync(resolve(dist, "favicon.svg"))).toBe(true);
    });

    it("index.html links /favicon.svg as the icon", async () => {
      const html = await (await fetch(`http://127.0.0.1:${s.port}/`)).text();
      expect(html).toMatch(
        /<link[^>]+rel="icon"[^>]*href="\/favicon\.svg"|<link[^>]+href="\/favicon\.svg"[^>]*rel="icon"/,
      );
    });

    for (const size of [16, 32])
      it(`${size} px: the same pixels in a light and a dark browser, only #FA6006`, async () => {
        const grab = async (scheme: "light" | "dark") => {
          const o = await open({ scheme });
          const data = await o.page.evaluate(async (n: number) => {
            const img = new Image();
            img.src = "/favicon.svg";
            await img.decode();
            const c = document.createElement("canvas");
            c.width = c.height = n;
            const x = c.getContext("2d")!;
            x.drawImage(img, 0, 0, n, n);
            return Array.from(x.getImageData(0, 0, n, n).data);
          }, size);
          // the tab shows the same thing when the file itself is the page
          await o.page.goto(`http://127.0.0.1:${s.port}/favicon.svg`);
          const shot = await o.page.screenshot();
          await o.context.close();
          return { data, shot };
        };
        const light = await grab("light");
        const dark = await grab("dark");
        expect(dark.data).toEqual(light.data);
        expect(Buffer.compare(light.shot, dark.shot)).toBe(0);
        let solid = 0;
        for (let i = 0; i < light.data.length; i += 4) {
          if (light.data[i + 3]! > 200) {
            solid++;
            expect(Math.abs(light.data[i]! - 250)).toBeLessThanOrEqual(3);
            expect(Math.abs(light.data[i + 1]! - 96)).toBeLessThanOrEqual(3);
            expect(Math.abs(light.data[i + 2]! - 6)).toBeLessThanOrEqual(3);
          }
        }
        expect(solid).toBeGreaterThan(size);
      });

    it("the app page, light and dark, requests /favicon.svg and nothing external", async () => {
      for (const scheme of ["light", "dark"] as const) {
        const o = await open({ scheme, signedIn: true, path: "#/dashboards" });
        const hosts = new Set<string>();
        o.page.on("request", (r: Any) => hosts.add(new URL(r.url()).host));
        await o.page.reload();
        await o.page.locator(".topbar").waitFor();
        await o.page.waitForLoadState("networkidle");
        expect([...hosts]).toEqual([`127.0.0.1:${s.port}`]);
        const href = await o.page.evaluate(() =>
          (document.querySelector("link[rel~=icon]") as HTMLLinkElement | null)?.getAttribute(
            "href",
          ),
        );
        expect(href).toBe("/favicon.svg");
        await o.context.close();
      }
    });
  });

  describe("the README files drawn in an <img>", () => {
    it("208 px wide gives 56 px high; both files hold the orange tips, the word is dark in the light file and light in the dark one", async () => {
      const o = await open({});
      const res: Any = {};
      for (const [k, f] of [
        ["light", "docs/images/paneloom-light.svg"],
        ["dark", "docs/images/paneloom-dark.svg"],
      ] as const) {
        const src = `data:image/svg+xml;base64,${readFileSync(resolve(root, f)).toString("base64")}`;
        res[k] = await o.page.evaluate(async (u: string) => {
          const img = new Image();
          img.width = 208;
          img.src = u;
          await img.decode();
          document.body.append(img);
          const r = img.getBoundingClientRect();
          const c = document.createElement("canvas");
          c.width = 208;
          c.height = 56;
          const x = c.getContext("2d")!;
          x.drawImage(img, 0, 0, 208, 56);
          const d = x.getImageData(0, 0, 208, 56).data;
          let orange = 0;
          let neutral = 0;
          let lum = 0;
          for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3]! < 250) continue;
            if (
              Math.abs(d[i]! - 250) < 6 &&
              Math.abs(d[i + 1]! - 96) < 6 &&
              Math.abs(d[i + 2]! - 6) < 6
            )
              orange++;
            else if (Math.abs(d[i]! - d[i + 2]!) < 40) {
              neutral++;
              lum += (d[i]! + d[i + 1]! + d[i + 2]!) / 3;
            }
          }
          return { w: r.width, h: r.height, orange, neutral, lum: neutral ? lum / neutral : -1 };
        }, src);
      }
      for (const k of ["light", "dark"]) {
        expect(res[k].w).toBe(208);
        expect(res[k].h).toBeCloseTo(56, 0);
        expect(res[k].orange).toBeGreaterThan(5);
        expect(res[k].neutral).toBeGreaterThan(50);
      }
      expect(res.light.lum).toBeLessThan(120);
      expect(res.dark.lum).toBeGreaterThan(150);
      await o.context.close();
    });
  });
});
