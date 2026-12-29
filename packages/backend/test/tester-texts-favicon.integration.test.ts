import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of the designer's text round and the static P with the favicon, written by the tester from
 * openspec/changes/archive/2026-11-18-designer-text-round, openspec/changes/archive/2026-11-18-static-logo-favicon
 * and the living static-serving and app-shell specs only. The real backend serves the built app.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const root = resolve(import.meta.dirname, "../../..");
const dist = resolve(root, "packages/frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(root, "packages/storybook/node_modules", p)).href;
const sha = (p: string) => createHash("sha256").update(readFileSync(resolve(root, p))).digest("hex");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const style = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

describe("the designer's files", () => {
  it("the three files are hers, byte for byte", () => {
    expect(sha("packages/frontend/public/favicon.svg")).toBe("d4561b7e0b802b8c4c8ef887a121a9a894b31031a7c253d295419fad201e5d05");
    expect(sha("docs/images/paneloom-light.svg")).toBe("738415ca2baa54b22fb168f11ae675772e568cf545f2e6735b6e82f47612ba0d");
    expect(sha("docs/images/paneloom-dark.svg")).toBe("a66aa73ecb577ecb404ef6aaf69cb510a0344c5022eae5df1ea05e9a730cc959");
  });

  const builtUrls = () => {
    const files: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : /\.(html|js|css)$/.test(f) && files.push(join(d, f))));
    walk(dist);
    const out = new Set<string>();
    for (const f of files) for (const m of readFileSync(f, "utf8").matchAll(/https?:\/\/[^\s"'`)<>\\]*/g)) out.add(m[0]);
    return [...out].sort();
  };
  const built = existsSync(resolve(dist, "index.html"));

  it.skipIf(!built)("the build's only URLs are namespace names and React's error-page base; index.html names only /assets/ files and /favicon.svg", () => {
    // W3C namespace constants of React DOM and the base of React's error messages are strings, never requested
    const known = /^(http:\/\/www\.w3\.org\/(2000\/svg|1999\/xlink|1998\/Math\/MathML|XML\/1998\/namespace)|http:\/\/c2pa\.org\/manifest|https:\/\/react\.dev\/errors\/)$/;
    expect(builtUrls().filter((u) => !known.test(u))).toEqual([]);
    const html = readFileSync(resolve(dist, "index.html"), "utf8");
    const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]!);
    expect(refs.length).toBeGreaterThan(0);
    for (const r of refs) expect(r, r).toMatch(/^(\/assets\/[^/]+|\/favicon\.svg)$/);
  });
});

let pw: Any;
let browser: Any;
let s: Service;
let ready = false;
let sourceId = "";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-texts-favicon: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-texts-favicon: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

type Req = { method: string; url: string; body: Any };
async function open(hash: string, opts: { scheme?: "light" | "dark"; tokens?: (b: Any) => void } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: opts.scheme ?? "light" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (opts.tokens)
    await page.route(/\/api\/v1\/tokens(\?.*)?$/, async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      const res = await route.fetch();
      const body = await res.json();
      opts.tokens!(body);
      await route.fulfill({ response: res, json: body });
    });
  const requests: Req[] = [];
  const paths: string[] = [];
  page.on("request", (r: Any) => {
    const u = new URL(r.url());
    if (u.port === String(s.port)) paths.push(u.pathname);
    if (u.pathname.startsWith("/api/v1/") && r.method() !== "GET") {
      let body: Any;
      try {
        body = JSON.parse(r.postData() ?? "null");
      } catch {
        body = r.postData();
      }
      requests.push({ method: r.method(), url: r.url(), body });
    }
  });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context, requests, paths };
}
const close = (o: Any) => o.context.close();
const descOf = (loc: Any) => loc.evaluate((el: HTMLElement) => (el.getAttribute("aria-describedby") ?? "").split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ").replace(/\s+/g, " ").trim());
const footerOrder = (dialog: Any) => dialog.getByRole("button").allTextContents().then((x: string[]) => x.map((t) => t.trim()).filter(Boolean));
const focused = (page: Any) => page.evaluate(() => (document.activeElement?.textContent ?? "").trim());
let n = 0;
const tokens = () => s.api("GET", "/api/v1/tokens").then((r) => r.body.items ?? r.body.tokens ?? r.body);

describe("in the browser", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("the delete dashboard dialog", () => {
    const check = async (page: Any, title: string) => {
      const d = page.getByRole("alertdialog", { name: `Delete “${title}”?` });
      await d.waitFor();
      expect(await descOf(d)).toBe("The dashboard and its version history will be deleted. This can’t be undone.");
      expect(await d.locator("strong").count()).toBe(0);
      const buttons = await footerOrder(d);
      expect(buttons.slice(-2)).toEqual(["Cancel", "Delete dashboard"]);
      expect(await focused(page)).toBe("Cancel");
      await d.getByRole("button", { name: "Cancel" }).click();
    };

    it("on the list and on the dashboard page, with curly quotes around a title holding a straight quote", async () => {
      const title = `5" screens ${++n}`;
      const id = (await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title } })).body.id;
      const o = await open("#/dashboards");
      await o.page.getByRole("button", { name: `Actions for ${title}` }).click();
      await o.page.getByRole("menuitem", { name: "Delete dashboard" }).click();
      await check(o.page, title);
      await o.page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${id}`);
      await o.page.getByRole("heading", { name: title, level: 1 }).waitFor();
      await o.page.getByRole("button", { name: /^(Dashboard actions|More actions|Actions)/ }).first().click();
      await o.page.getByRole("menuitem", { name: "Delete dashboard" }).click();
      await check(o.page, title);
      await close(o);
    });
  });

  describe("Settings -> Access tokens", () => {
    // api-tokens "Create token is the action of the Access tokens tab": the form is a dialog opened from the tab bar
    const form = (page: Any) => page.getByRole("dialog", { name: "Create access token" });
    // the design-system Select is a listbox button named by its label and its value
    const expires = (page: Any) => form(page).getByRole("button", { name: /^Expires/ });
    const openForm = async (page: Any) => {
      await page.getByRole("button", { name: "Create token" }).first().click();
      await form(page).waitFor();
    };
    const optionsOf = async (sel: Any) => {
      await sel.click();
      const page = sel.page();
      await page.getByRole("option").first().waitFor();
      const t = (await page.getByRole("option").allTextContents()).map((x: string) => x.trim());
      await page.keyboard.press("Escape");
      return t;
    };
    const selected = (sel: Any) => sel.locator(".pl-searchable__text").textContent().then((t: string) => t.trim());
    const create = async (page: Any, name: string, choice?: string) => {
      await openForm(page);
      await form(page).getByRole("textbox", { name: "Token name" }).fill(name);
      if (choice) {
        await expires(page).click();
        await page.getByRole("option", { name: choice }).click();
      }
      await form(page).getByRole("button", { name: "Create token" }).click();
      const d = page.getByRole("dialog", { name: "Access token created" });
      await d.waitFor();
      return d;
    };

    it("the options in order, 90 days by default; the default sends 90; the created dialog's text and meta line; the value only in the row", async () => {
      const o = await open("#/settings/access-tokens");
      await openForm(o.page);
      expect(await optionsOf(expires(o.page))).toEqual(["30 days", "90 days", "1 year", "No expiration"]);
      expect(await selected(expires(o.page))).toBe("90 days");
      const name = `ninety-${++n}`;
      await form(o.page).getByRole("button", { name: "Cancel" }).click();
      const d = await create(o.page, name);
      const post = o.requests.find((r) => r.method === "POST" && r.url.endsWith("/api/v1/tokens"))!;
      expect(post.body.expiresInDays).toBe(90);
      const row = (await tokens()).find((t: Any) => t.name === name);
      const text = ((await d.textContent()) ?? "").replace(/\s+/g, " ");
      expect(text).toContain("Copy it now and keep it somewhere safe. You won’t see it again: if you lose it, revoke it and create a new one.");
      expect(text).toMatch(new RegExp(`Role: ${post.body.role} · expires ${style(row.expiresAt)}(?!\\d)`));
      const value = await d.locator("code, .pl-token-value, [class*=token-value]").first().textContent().then((t: string) => t.trim());
      expect(value).toMatch(/^pnl_/);
      const html = await o.page.evaluate(() => document.body.innerHTML);
      expect(html.split(value).length - 1).toBe(1);
      expect(await d.getByRole("button", { name: "Copy" }).evaluate((el: HTMLElement) => el === document.activeElement)).toBe(true);
      await d.getByRole("button", { name: "Done" }).click();
      await d.waitFor({ state: "detached" });
      // the closing dialog may keep its row for its exit animation; then the value is gone
      await expect.poll(() => o.page.evaluate(() => document.body.innerHTML), { timeout: 3000 }).not.toContain(value);
      await openForm(o.page);
      expect(await selected(expires(o.page))).toBe("90 days");
      await close(o);
    });

    it("30 days and 1 year send 30 and 365; No expiration sends none, reads never expires, and the select is back on 90 days", async () => {
      const o = await open("#/settings/access-tokens");
      await o.page.getByRole("button", { name: "Create token" }).first().waitFor();
      for (const [label, days] of [["30 days", 30], ["1 year", 365]] as const) {
        const d = await create(o.page, `t-${days}-${++n}`, label);
        await d.getByRole("button", { name: "Done" }).click();
        expect(o.requests.filter((r) => r.method === "POST").at(-1)!.body.expiresInDays).toBe(days);
      }
      const d = await create(o.page, `never-${++n}`, "No expiration");
      const last = o.requests.filter((r) => r.method === "POST").at(-1)!.body;
      expect("expiresInDays" in last).toBe(false);
      expect(((await d.textContent()) ?? "").replace(/\s+/g, " ")).toMatch(/Role: \w+ · never expires/);
      await d.getByRole("button", { name: "Done" }).click();
      await openForm(o.page);
      expect(await selected(expires(o.page))).toBe("90 days");
      await close(o);
    });

    it("the list: <date>, Never, Expired <date>, and Revoked wins over Expired", async () => {
      // no expiry needs neverExpires: true under security-hardening; before it that key is 400 and omitting gives no expiry
      const mk = async (name: string, expiresInDays?: number) => {
        if (expiresInDays) return (await s.api("POST", "/api/v1/tokens", { name, role: "editor", expiresInDays })).body;
        const r = await s.api("POST", "/api/v1/tokens", { name, role: "editor", neverExpires: true });
        return (r.status === 400 ? await s.api("POST", "/api/v1/tokens", { name, role: "editor" }) : r).body;
      };
      const soon = await mk(`soon-${++n}`, 12);
      const never = await mk(`never-list-${n}`);
      const past = await mk(`past-${n}`, 30);
      const gone = await mk(`gone-${n}`, 30);
      expect((await s.api("DELETE", `/api/v1/tokens/${gone.id}`)).status).toBe(204);
      const pastIso = "2026-03-05T10:00:00.000Z";
      const o = await open("#/settings/access-tokens", {
        tokens: (b) => {
          const list: Any[] = b.items ?? b.tokens ?? b;
          for (const t of list) if (t.id === past.id || t.id === gone.id) t.expiresAt = pastIso;
        },
      });
      const rowOf = (name: string) => o.page.getByRole("row").filter({ hasText: name }).first();
      await rowOf(soon.name ?? `soon-${n}`).waitFor();
      const text = async (name: string) => ((await rowOf(name).textContent()) ?? "").replace(/\s+/g, " ");
      const all = await tokens();
      const soonRow = all.find((t: Any) => t.id === soon.id);
      const t1 = await text(`soon-${n}`);
      expect(t1).toContain("editor");
      expect(t1).toMatch(new RegExp(`(^|\\D)${style(soonRow.expiresAt)}(?!\\d)`));
      expect(t1).not.toMatch(/expires in/i);
      expect(await text(`never-list-${n}`)).toContain("Never"); // api-tokens: the Expires cell reads "Never" for no expiry
      const t3 = await text(`past-${n}`);
      expect(t3).toMatch(new RegExp(`Expired ${style(pastIso)}(?!\\d)`));
      expect(t3).not.toMatch(/expires in/i);
      const t4 = await text(`gone-${n}`);
      expect(t4).toContain("Revoked");
      expect(t4).not.toContain("Expired");
      expect(never).toBeTruthy();
      await close(o);
    });

    it("Created, Last used and Revoked dates in the tab are in the tab's date style (18 Nov 2026)", async () => {
      const t = await s.api("POST", "/api/v1/tokens", { name: `dated-${++n}`, role: "viewer", expiresInDays: 30 }).then((r) => r.body);
      await s.api("DELETE", `/api/v1/tokens/${t.id}`);
      const row = (await tokens()).find((x: Any) => x.id === t.id);
      const o = await open("#/settings/access-tokens");
      try {
        const li = o.page.getByRole("row").filter({ hasText: `dated-${n}` }).first();
        await li.waitFor();
        const text = ((await li.textContent()) ?? "").replace(/\s+/g, " ");
        expect(text).not.toMatch(/\d{1,2}\/\d{1,2}\/\d{4}/);
        expect(text).toContain(`Revoked ${style(row.revokedAt)}`);
        expect(text).toContain(style(row.createdAt));
      } finally {
        await close(o);
      }
    });

    it("Revoke: the alert dialog's title, body with the name in strong, Cancel then Revoke token, focus on Cancel", async () => {
      const name = `nightly-${++n}`;
      await s.api("POST", "/api/v1/tokens", { name, role: "viewer", expiresInDays: 30 });
      const o = await open("#/settings/access-tokens");
      await o.page.getByRole("button", { name: `Revoke ${name}` }).click();
      const d = o.page.getByRole("alertdialog", { name: `Revoke “${name}”?` });
      await d.waitFor();
      expect(await descOf(d)).toBe(`Apps and scripts using ${name} will lose access immediately. This can’t be undone.`);
      expect(await d.locator("strong").allTextContents()).toEqual([name]);
      expect((await footerOrder(d)).slice(-2)).toEqual(["Cancel", "Revoke token"]);
      expect(await focused(o.page)).toBe("Cancel");
      await d.getByRole("button", { name: "Revoke token" }).click();
      await d.waitFor({ state: "detached" });
      expect(o.requests.some((r) => r.method === "DELETE" && r.url.includes("/api/v1/tokens/"))).toBe(true);
      await close(o);
    });
  });

  describe("the static P and the favicon", () => {
    // sign-in-page "The Logo" and animated-logo "Where it must not be": the top bar has the design-system Logo (one image
    // named "Paneloom"), not the P of paneloom-p.svg and not a text; paneloom-p.svg stays in the repository for its hash
    it("the top bar: one Logo (an svg image named Paneloom) before the links, no img, no #paneloom-p, no .brand-p, no second text, no id or style, no request", async () => {
      const o = await open("#/settings/general");
      const info = await o.page.getByRole("banner").first().evaluate((bar: HTMLElement) => {
        const svgs = Array.from(bar.querySelectorAll("svg")).filter((x) => !x.closest("button, .pl-button"));
        const svg = svgs[0] as SVGElement | undefined;
        const outside: string[] = [];
        const w = document.createTreeWalker(bar, NodeFilter.SHOW_TEXT);
        while (w.nextNode()) if (!w.currentNode.parentElement?.closest("svg") && (w.currentNode.textContent ?? "").includes("Paneloom")) outside.push(w.currentNode.textContent ?? "");
        const firstLink = bar.querySelector("nav a, a[href^='#/dashboards'], a[href^='#/sources']");
        return {
          barSvgs: svgs.length,
          role: svg?.getAttribute("role"),
          name: svg?.getAttribute("aria-label"),
          hidden: !!svg?.closest("[aria-hidden=true]"),
          imgs: bar.querySelectorAll("img").length,
          logoId: document.querySelectorAll("#paneloom-p, .brand-p").length,
          ids: svg ? svg.querySelectorAll("[id]").length + (svg.hasAttribute("id") ? 1 : 0) : -1,
          styles: svg ? svg.querySelectorAll("style, [style]").length + (svg.hasAttribute("style") ? 1 : 0) : -1,
          outside,
          beforeLinks: !!svg && !!firstLink && !!(svg.compareDocumentPosition(firstLink) & Node.DOCUMENT_POSITION_FOLLOWING),
        };
      });
      expect(info.barSvgs).toBe(1);
      expect(info.role).toBe("img");
      expect(info.name).toBe("Paneloom");
      expect(info.hidden).toBe(false);
      expect(info.imgs).toBe(0);
      expect(info.logoId).toBe(0);
      expect(info.ids).toBe(0);
      expect(info.styles).toBe(0);
      expect(info.outside).toEqual([]);
      expect(info.beforeLinks).toBe(true);
      expect(await o.page.getByRole("banner").first().getByRole("img", { name: "Paneloom" }).count()).toBe(1);
      // no request for a logo file: it is inlined
      expect(o.paths.filter((p) => /paneloom-p|logo/.test(p))).toEqual([]);
      for (const p of o.paths) expect(p, p).toMatch(/^(\/|\/index\.html|\/assets\/.+|\/favicon\.svg|\/auth\/config|\/api\/v1\/.+)$/);
      await close(o);
    });

    it("GET and HEAD /favicon.svg: 200, image/svg+xml, her bytes, no credential, no CSP and no sandbox", async () => {
      for (const method of ["GET", "HEAD"]) {
        const r = await fetch(`http://127.0.0.1:${s.port}/favicon.svg`, { method });
        expect(r.status).toBe(200);
        expect(r.headers.get("content-type")).toMatch(/^image\/svg\+xml/);
        expect(r.headers.get("content-security-policy")).toBeNull();
        expect(r.headers.get("sandbox")).toBeNull();
        // unhashed public files: a day, not immutable (decided with #289)
        expect(r.headers.get("cache-control")).toBe("public, max-age=86400");
        if (method === "GET") expect(Buffer.from(await r.arrayBuffer()).equals(readFileSync(resolve(dist, "favicon.svg")))).toBe(true);
      }
      expect(sha("packages/frontend/dist/favicon.svg")).toBe("d4561b7e0b802b8c4c8ef887a121a9a894b31031a7c253d295419fad201e5d05");
      const html = await (await fetch(`http://127.0.0.1:${s.port}/`)).text();
      expect(html).toMatch(/<link[^>]+rel="icon"[^>]+href="\/favicon\.svg"|<link[^>]+href="\/favicon\.svg"[^>]+rel="icon"/);
    });

    it("the favicon drawn in an img is the same in both schemes: #FA6006", async () => {
      const inks: Record<string, string[]> = {};
      for (const scheme of ["light", "dark"] as const) {
        const context = await browser.newContext({ colorScheme: scheme, viewport: { width: 200, height: 200 } });
        const page = await context.newPage();
        await page.goto(`http://127.0.0.1:${s.port}/`);
        inks[scheme] = await page.evaluate(async (src: string) => {
          const img = new Image(128, 128);
          img.src = src;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = c.height = 128;
          const g = c.getContext("2d")!;
          g.drawImage(img, 0, 0, 128, 128);
          const px = g.getImageData(0, 0, 128, 128).data;
          const seen = new Map<string, number>();
          for (let i = 0; i < px.length; i += 4) {
            if (px[i + 3]! < 255) continue;
            const hex = "#" + [px[i]!, px[i + 1]!, px[i + 2]!].map((v) => v.toString(16).padStart(2, "0").toUpperCase()).join("");
            seen.set(hex, (seen.get(hex) ?? 0) + 1);
          }
          return [...seen.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map((e) => e[0]);
        }, `http://127.0.0.1:${s.port}/favicon.svg`);
        await context.close();
      }
      expect(inks.light, JSON.stringify(inks)).toContain("#FA6006");
      expect(inks.dark, JSON.stringify(inks)).toContain("#FA6006");
      expect(inks.light).toEqual(inks.dark);
    });
  });
});
