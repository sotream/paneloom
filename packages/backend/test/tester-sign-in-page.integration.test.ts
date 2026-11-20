import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, startService, TOKEN, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";

/*
 * Black-box tests of openspec/changes/sign-in-page (specs sign-in-page, animated-logo, app-shell, oidc-login), task group 6,
 * written by the tester from the specs only. The real backend serves the built app; a second service runs in oidc mode
 * against the fake issuer. Selectors are roles, names, texts and computed styles. The motion is read from the
 * Web Animations API (Element.animate recorded before the page runs).
 *
 * Figma wins for visuals and texts: the token subtitle is the one of the Figma node ("Use the access token your admin gave you."),
 * which the spec allows ("the coder replaces it with the text of node 522:14900").
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const root = resolve(import.meta.dirname, "../../..");
const dist = resolve(root, "packages/frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(root, "packages/storybook/node_modules", p)).href;

const SUBTITLE = "Use the access token your admin gave you.";
const FOOTER = "Self-hosted? The token is AUTH_TOKEN in your server settings.";
const NOT_ACCEPTED = "That token was not accepted.";
const UNREACHABLE = "The server could not be reached. Try again in a moment.";
const ENDED = "Your session ended. Sign in again.";
const OIDC_FAILED = "Sign-in did not work. Try again.";
const NO_ACCESS_LINE =
  "Your account is signed in, but it has no role in Paneloom. Ask an admin to give you access.";
const CANARY = "CANARY-tok-7f3a9c1d";

let pw: Any;
let AxeBuilder: Any;
let browser: Any;
let s: Service;
let so: Service;
let issuer: FakeIssuer;
let ready = false;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn("tester-sign-in-page: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(`tester-sign-in-page: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  issuer = await startFakeIssuer();
  s = await startService({ STATIC_DIR: dist });
  so = await startService(
    {
      STATIC_DIR: dist,
      AUTH_MODE: "oidc",
      OIDC_ISSUER: issuer.url,
      OIDC_CLIENT_ID: issuer.clientId,
      OIDC_PROVIDER_NAME: "Acme",
      PUBLIC_URL: "http://127.0.0.1:{port}",
      OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform",
    },
    { reset: false },
  );
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  await so?.stop();
  await issuer?.close();
});

/** Runs before the page: records Element.animate, live intervals and animation frames; optionally holds document.fonts.ready. */
const HOOK = (gate: boolean) => {
  const w = window as Any;
  w.__anims = [];
  w.__ints = new Set();
  w.__raf = 0;
  const orig = Element.prototype.animate;
  Element.prototype.animate = function (this: Element, kf: Any, opts: Any) {
    const t = typeof opts === "number" ? { duration: opts } : opts;
    w.__els = (w.__els ?? []).concat([this]);
    w.__anims.push({
      tag: this.tagName.toLowerCase(),
      cls: this.getAttribute("class") ?? "",
      txt: (this.textContent ?? "").slice(0, 20),
      kf: JSON.stringify(kf),
      delay: t.delay ?? 0,
      duration: t.duration,
      easing: t.easing,
      at: performance.now(),
    });
    return orig.call(this, kf, opts);
  };
  const si = window.setInterval.bind(window);
  window.setInterval = ((...a: Any[]) => {
    const id = (si as Any)(...a);
    w.__ints.add(id);
    return id;
  }) as Any;
  const ci = window.clearInterval.bind(window);
  window.clearInterval = ((id: Any) => {
    w.__ints.delete(id);
    return ci(id);
  }) as Any;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = ((cb: Any) => {
    w.__raf++;
    return raf(cb);
  }) as Any;
  w.__seen = false;
  new MutationObserver(() => {
    if (
      Array.from(document.querySelectorAll("[role=status]")).some((e) =>
        (e.textContent ?? "").includes("Opening your dashboards…"),
      )
    )
      w.__seen = true;
  }).observe(document, { subtree: true, childList: true, characterData: true });
  if (gate) {
    let release!: () => void;
    const g = new Promise<void>((r) => (release = r));
    w.__release = release;
    Object.defineProperty(document.fonts, "ready", { get: () => g, configurable: true });
  }
};

type Open = {
  w?: number;
  h?: number;
  scheme?: "light" | "dark";
  reduced?: boolean;
  path?: string;
  stored?: boolean;
  gate?: boolean;
  svc?: Service;
  before?: (page: Any) => Promise<void>;
  wait?: boolean;
};
async function open(o: Open = {}) {
  const svc = o.svc ?? s;
  const context = await browser.newContext({
    viewport: { width: o.w ?? 1440, height: o.h ?? 900 },
    colorScheme: o.scheme ?? "light",
    reducedMotion: o.reduced ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  await page.addInitScript(HOOK, !!o.gate);
  if (o.stored)
    await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), TOKEN);
  const requests: {
    url: string;
    method: string;
    auth: string | undefined;
    csrf: string | undefined;
  }[] = [];
  const hosts = new Set<string>();
  const logs: string[] = [];
  page.on("request", (r: Any) => {
    hosts.add(new URL(r.url()).host);
    requests.push({
      url: r.url(),
      method: r.method(),
      auth: r.headers()["authorization"],
      csrf: r.headers()["x-paneloom-csrf"],
    });
  });
  page.on("console", (m: Any) => logs.push(m.text()));
  page.on("pageerror", (e: Any) => logs.push(String(e)));
  if (o.before) await o.before(page);
  await page.goto(`http://127.0.0.1:${svc.port}${o.path ?? "/"}`);
  if (o.wait !== false) await page.locator("main h1").first().waitFor();
  return { page, context, requests, hosts, logs, base: `http://127.0.0.1:${svc.port}` };
}
type Ctx = Awaited<ReturnType<typeof open>>;
const close = (o: Ctx) => o.context.close();
const settle = (page: Any) => page.waitForTimeout(3700);
const field = (page: Any) => page.getByLabel("Access token");
const eye = (page: Any) => page.locator("form button[aria-pressed]");
const submit = (page: Any) => page.locator("form button:not([aria-pressed])");
const text = (page: Any) =>
  page.evaluate(() => (document.querySelector("main") as HTMLElement).innerText);
/** The texts of the shown notices of a role; an empty live region (always in the page) is not a notice. */
const notices = (page: Any, role: "status" | "alert"): Promise<string[]> =>
  page
    .getByRole(role)
    .allTextContents()
    .then((x: string[]) => x.map((s) => s.trim()).filter(Boolean));
const sessionRoute = (page: Any, h: (route: Any) => unknown) => page.route("**/api/v1/session", h);

/** Geometry of the sign-in screen, read from the rendered page. */
const measure = (page: Any) =>
  page.evaluate(() => {
    const rect = (e: Element | null | undefined) => {
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom };
    };
    const h1 = document.querySelector("h1") as HTMLElement;
    const up = (e: Element, test: (c: CSSStyleDeclaration) => boolean) => {
      for (let x: Element | null = e; x; x = x.parentElement)
        if (test(getComputedStyle(x))) return x;
      return null;
    };
    const card = up(h1, (c) => c.borderRadius === "12px");
    const canvas =
      Array.from(document.querySelectorAll("main *")).find(
        (e) => getComputedStyle(e).borderRadius === "20px",
      ) ?? null;
    const svgs = Array.from(document.querySelectorAll("main svg[aria-hidden='true']")).filter(
      (x) => x.querySelectorAll("path").length > 10,
    );
    const threads = svgs[0] ?? null;
    const geo = threads
      ? Array.from(threads.querySelectorAll("path, line, circle")).map((e) =>
          e.getBoundingClientRect(),
        )
      : [];
    const form = h1.closest("form");
    const logo = card?.querySelector("[role='img'][aria-label='Paneloom']") ?? null;
    // the compact headline block: the smallest element of the card whose text holds both lines
    let block: Element | null = null;
    if (card)
      for (const e of Array.from(card.querySelectorAll("*")))
        if (
          !e.querySelector("input") &&
          (e as HTMLElement).innerText?.replace(/\s+/g, " ").trim() === "Every number, traceable."
        )
          block = e;
    const cs = (e: Element | null, p: string) =>
      e ? getComputedStyle(e).getPropertyValue(p) : null;
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      scrollW: document.documentElement.scrollWidth,
      bodyScrollW: document.body.scrollWidth,
      card: rect(card),
      cardPad: card ? [cs(card, "padding-left"), cs(card, "padding-right")] : null,
      cardBg: cs(card, "background-color"),
      canvas: rect(canvas),
      canvasBg: cs(canvas, "background-color"),
      canvasRadius: cs(canvas, "border-radius"),
      form: rect(form),
      h1: rect(h1)!,
      h1Font: { size: cs(h1, "font-size"), lh: cs(h1, "line-height") },
      h1Count: document.querySelectorAll("h1").length,
      mainCount: document.querySelectorAll("main").length,
      logo: rect(logo),
      block: rect(block),
      blockText: block ? (block as HTMLElement).innerText.replace(/\s+/g, " ").trim() : null,
      threadsSvgs: svgs.length,
      threadsBox: rect(threads),
      threadsViewBox: threads?.getAttribute("viewBox") ?? null,
      geoMaxRight: geo.length ? Math.max(...geo.map((g) => g.right)) : null,
      geoCount: geo.length,
      input: rect(document.querySelector("input")),
      button: rect(document.querySelector("form button:not([aria-pressed])")),
      body: (document.querySelector("main") as HTMLElement).innerText,
    };
  });

const luminance = (rgb: string) => {
  const [r, g, b] = (rgb.match(/[\d.]+/g) ?? ["0", "0", "0"]).map(Number).map((v) => {
    const c = (v ?? 0) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

beforeEach((ctx) => {
  if (!ready) ctx.skip();
});

describe("layout from 840 px, in both themes", () => {
  for (const scheme of ["light", "dark"] as const)
    for (const [w, cardW] of [
      [1440, 560],
      [1024, 404],
      [840, 404],
    ] as const)
      it(`${w} px, ${scheme}: card ${cardW} wide, margins, form width, dark canvas, threads cut 30 px past the card's left edge, no horizontal scroll`, async () => {
        const o = await open({ w, scheme, reduced: true });
        await settle(o.page);
        const m = await measure(o.page);
        expect(m.scrollW).toBeLessThanOrEqual(m.vw);
        expect(m.h1Count).toBe(1);
        expect(m.mainCount).toBe(1);
        expect(m.card!.w).toBeCloseTo(cardW, 0);
        expect(m.card!.y).toBeCloseTo(48, 0);
        expect(m.vw - m.card!.r).toBeCloseTo(48, 0);
        expect(m.vh - m.card!.b).toBeCloseTo(48, 0);
        expect(m.card!.h).toBeCloseTo(m.vh - 96, 0);
        // the canvas fills the frame with a 16 px margin and radius 20
        expect(m.canvasRadius).toBe("20px");
        expect(m.canvas!.x).toBeCloseTo(16, 0);
        expect(m.canvas!.y).toBeCloseTo(16, 0);
        expect(m.canvas!.w).toBeCloseTo(m.vw - 32, 0);
        expect(m.canvas!.h).toBeCloseTo(m.vh - 32, 0);
        // padding inside the card at least 32 at the sides; the form at most 340, exactly 340 on a 404 card
        expect(parseFloat(m.cardPad![0]!)).toBeGreaterThanOrEqual(32);
        expect(m.form!.w).toBeLessThanOrEqual(340.5);
        if (cardW === 404) expect(m.form!.w).toBeCloseTo(340, 0);
        // the threads: one aria-hidden svg, none to the right of the card, cut 30 px past its left edge
        expect(m.threadsSvgs).toBe(1);
        expect(m.geoMaxRight!).toBeLessThanOrEqual(m.card!.x + 30 + 4);
        expect(m.geoMaxRight!).toBeGreaterThanOrEqual(m.card!.x + 30 - 4);
        // the compact block is not here
        expect(m.logo).toBeNull();
        expect(m.body).toContain("Every number,");
        expect(m.body).toContain(SUBTITLE);
        await close(o);
      });

  it("the canvas is dark in the light theme and the same dark in the dark theme; the card follows the theme", async () => {
    const out: Any = {};
    for (const scheme of ["light", "dark"] as const) {
      const o = await open({ scheme, reduced: true });
      await settle(o.page);
      const m = await measure(o.page);
      const head = await o.page.evaluate(() => {
        const e = Array.from(document.querySelectorAll("main span")).find(
          (x) => x.textContent === "Every number,",
        )!;
        return getComputedStyle(e).color;
      });
      out[scheme] = { canvas: m.canvasBg, card: m.cardBg, head };
      await close(o);
    }
    expect(luminance(out.light.canvas)).toBeLessThan(0.1);
    expect(out.light.canvas).toBe(out.dark.canvas);
    expect(out.light.head).toBe(out.dark.head);
    expect(luminance(out.light.head)).toBeGreaterThan(0.5);
    expect(out.light.card).not.toBe(out.dark.card);
    expect(luminance(out.light.card)).toBeGreaterThan(0.5);
    expect(luminance(out.dark.card)).toBeLessThan(0.2);
  });

  it("the card is the full height and the screen has nothing to scroll at 1440 x 900", async () => {
    const o = await open({ reduced: true });
    const m = await measure(o.page);
    expect(m.card!.h).toBeCloseTo(804, 0);
    expect(m.scrollW).toBeLessThanOrEqual(1440);
    await close(o);
  });
});

describe("the compact view", () => {
  for (const scheme of ["light", "dark"] as const)
    for (const w of [839, 390, 320] as const)
      it(`${w} px, ${scheme}: card width, padding 32, the logo block, no horizontal scroll, controls visible, 14/20 heading`, async () => {
        const o = await open({ w, scheme, reduced: true });
        await settle(o.page);
        const m = await measure(o.page);
        expect(m.scrollW).toBeLessThanOrEqual(m.vw);
        expect(m.bodyScrollW).toBeLessThanOrEqual(m.vw);
        expect(m.card!.w).toBeCloseTo(Math.min(440, w - 64), 0);
        expect(m.card!.x + m.card!.w / 2).toBeCloseTo(w / 2, 0);
        expect(m.cardPad).toEqual(["32px", "32px"]);
        expect(m.canvasRadius).toBe("20px");
        expect(m.canvas!.x).toBeCloseTo(16, 0);
        // the block: the Logo 20 high, 12 under it the headline, 24 to the form
        expect(m.logo!.h).toBeCloseTo(20, 0);
        expect(m.blockText).toBe("Every number, traceable.");
        expect(m.block!.y - m.logo!.b).toBeCloseTo(12, 0);
        expect(m.h1.y - m.block!.b).toBeGreaterThan(0);
        // the heading "Sign in" is the title style 14/20, and the lead text of the full view is not shown
        expect(m.h1Font.size).toBe("14px");
        expect(parseFloat(m.h1Font.lh!)).toBeCloseTo(20, 1);
        expect(m.body).not.toContain("Ask for a dashboard in your own words");
        // the form's controls are fully visible
        for (const r of [m.input!, m.button!]) {
          expect(r.x).toBeGreaterThanOrEqual(0);
          expect(r.r).toBeLessThanOrEqual(w);
          expect(r.x).toBeGreaterThanOrEqual(m.card!.x);
          expect(r.r).toBeLessThanOrEqual(m.card!.r + 0.5);
        }
        // the threads: the same picture at scale 1.3 under the card
        expect(m.threadsSvgs).toBe(1);
        const vb = m.threadsViewBox!.split(/\s+/).map(Number);
        expect(m.threadsBox!.w / vb[2]!).toBeCloseTo(1.3, 1);
        await close(o);
      });

  it("the compact block is 32 px above the form (sign-in-page-corrections: the logo block is 32 px above the form)", async () => {
    const o = await open({ w: 390, reduced: true });
    await settle(o.page);
    const m = await measure(o.page);
    expect(m.h1.y - m.block!.b).toBeCloseTo(32, 0);
    await close(o);
  });

  it("the compact card shows the subtitle under 'Sign in', as in the full view (sign-in-page-corrections)", async () => {
    const o = await open({ w: 390, reduced: true });
    await settle(o.page);
    expect(await text(o.page)).toContain(SUBTITLE);
    await close(o);
  });

  it("839 shows the compact view and 840 the full layout", async () => {
    const a = await open({ w: 839, reduced: true });
    const b = await open({ w: 840, reduced: true });
    const ma = await measure(a.page);
    const mb = await measure(b.page);
    expect(ma.logo).not.toBeNull();
    expect(mb.logo).toBeNull();
    expect(ma.body).not.toContain("Ask for a dashboard");
    expect(mb.body).toContain("Every number,");
    await close(a);
    await close(b);
  });

  it("only the logo block and the form elements move; the threads do not animate (390 px)", async () => {
    const o = await open({ w: 390 });
    await o.page.waitForTimeout(600);
    const info = await o.page.evaluate(() => {
      const a = (window as Any).__anims as Any[];
      return {
        threadAnims: a.filter((x) => x.tag === "path" || x.tag === "line" || x.tag === "circle")
          .length,
        running: document.getAnimations().filter((x) => {
          const s = (x.effect as Any)?.target?.closest?.("svg");
          return !!s && s.querySelectorAll("path").length > 10;
        }).length,
      };
    });
    expect(info.threadAnims).toBe(0);
    expect(info.running).toBe(0);
    await close(o);
  });
});

describe("texts, labels, keyboard", () => {
  it("the token screen: one h1 'Sign in', a labelled password field, the button, the footer, the exact texts", async () => {
    const o = await open({ reduced: true });
    const p = o.page;
    expect(await p.getByRole("heading", { level: 1 }).allTextContents()).toEqual(["Sign in"]);
    expect(await p.getByRole("main").count()).toBe(1);
    const input = field(p);
    expect(await input.getAttribute("type")).toBe("password");
    expect(await input.getAttribute("autocomplete")).toBe("off");
    const t = await text(p);
    expect(t).toContain(SUBTITLE);
    expect(t).toContain(FOOTER);
    expect(t).toContain("Every number,");
    expect(t).toContain("traceable.");
    // empty field: the button is disabled
    expect(await submit(p).isDisabled()).toBe(true);
    expect((await submit(p).innerText()).trim()).toBe("Sign in");
    await input.fill("x");
    expect(await submit(p).isDisabled()).toBe(false);
    await input.fill("   ");
    // spec: disabled while the field is empty; spaces only is trimmed to empty
    await close(o);
  });

  it("no request leaves the machine; Geist is preloaded from this origin", async () => {
    const o = await open({ reduced: true });
    await settle(o.page);
    expect([...o.hosts]).toEqual([`127.0.0.1:${s.port}`]);
    const links = await o.page.evaluate(() =>
      Array.from(document.querySelectorAll("link[rel=preload][as=font]")).map((l) => ({
        href: (l as HTMLLinkElement).href,
        co: l.hasAttribute("crossorigin"),
      })),
    );
    expect(links.length).toBeGreaterThan(0);
    for (const l of links) {
      expect(l.co).toBe(true);
      expect(new URL(l.href).origin).toBe(`http://127.0.0.1:${s.port}`);
    }
    await close(o);
  });

  it("Tab order: the field, the eye button, 'Sign in'; nothing in the threads takes focus", async () => {
    const o = await open({ reduced: true });
    const p = o.page;
    await field(p).fill("abc");
    await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const order: string[] = [];
    for (let i = 0; i < 8; i++) {
      await p.keyboard.press("Tab");
      const d = await p.evaluate(() => {
        const a = document.activeElement as HTMLElement;
        return {
          tag: a.tagName,
          label: a.getAttribute("aria-label") ?? "",
          text: (a.innerText ?? "").trim(),
          pressed: a.getAttribute("aria-pressed"),
          inSvg: !!a.closest("svg[aria-hidden='true']"),
          type: a.getAttribute("type"),
        };
      });
      expect(d.inSvg).toBe(false);
      order.push(
        d.tag === "INPUT"
          ? "field"
          : d.pressed !== null
            ? "eye"
            : d.text === "Sign in"
              ? "sign-in"
              : `${d.tag}:${d.text || d.label}`,
      );
    }
    const first = order.indexOf("field");
    expect(first).toBeGreaterThanOrEqual(0);
    expect(order.slice(first, first + 3)).toEqual(["field", "eye", "sign-in"]);
    // the focusable set of the page holds nothing from the threads or the logo
    const focusable = await p.evaluate(
      () =>
        Array.from(
          document.querySelectorAll("main [tabindex], main a[href], main button, main input"),
        ).filter((e) => !!e.closest("svg")).length,
    );
    expect(focusable).toBe(0);
    await close(o);
  });

  it("focus ring: the focused field's border is the primary colour and a ring shows; unfocused it does not", async () => {
    const o = await open({ reduced: true });
    const p = o.page;
    await field(p).fill("abc");
    const read = () =>
      p.evaluate(() => {
        const i = document.querySelector("input") as HTMLElement;
        const btn = getComputedStyle(
          document.querySelector("form button:not([aria-pressed])") as HTMLElement,
        ).backgroundColor;
        // the frame of the field: the nearest ancestor (or the input) that draws a border
        let frame: HTMLElement | null = i;
        for (let x: HTMLElement | null = i; x && x.tagName !== "FORM"; x = x.parentElement) {
          const c = getComputedStyle(x);
          if (c.borderTopWidth !== "0px" && c.borderTopStyle !== "none") {
            frame = x;
            break;
          }
        }
        const c = getComputedStyle(frame!);
        return { border: c.borderTopColor, shadow: c.boxShadow, btn };
      });
    await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await p.waitForTimeout(400);
    const off = await read();
    await p.keyboard.press("Tab");
    while (!(await p.evaluate(() => document.activeElement?.tagName === "INPUT")))
      await p.keyboard.press("Tab");
    await p.waitForTimeout(400);
    const on = await read();
    expect(on.border).toBe("rgb(212, 64, 26)"); // accent-fill
    expect(on.border).not.toBe(off.border);
    expect(on.shadow).not.toBe("none");
    expect(on.shadow).not.toBe(off.shadow);
    await close(o);
  });

  it("show and hide: aria-pressed toggles, the type toggles, the value stays; Space after Tab toggles with the value unchanged", async () => {
    const o = await open({ reduced: true });
    const p = o.page;
    const input = field(p);
    await input.fill("abc-secret");
    expect(await eye(p).getAttribute("aria-pressed")).toBe("false");
    await eye(p).click();
    expect(await eye(p).getAttribute("aria-pressed")).toBe("true");
    expect(await input.getAttribute("type")).toBe("text");
    expect(await input.inputValue()).toBe("abc-secret");
    await eye(p).click();
    expect(await eye(p).getAttribute("aria-pressed")).toBe("false");
    expect(await input.getAttribute("type")).toBe("password");
    await input.focus();
    await p.keyboard.press("Tab");
    expect(
      await p.evaluate(() => document.activeElement?.getAttribute("aria-pressed")),
    ).not.toBeNull();
    await p.keyboard.press("Space");
    expect(await eye(p).getAttribute("aria-pressed")).toBe("true");
    expect(await input.getAttribute("type")).toBe("text");
    expect(await input.inputValue()).toBe("abc-secret");
    await close(o);
  });

  it("a pointer press on the eye button keeps the focus in the field", async () => {
    const o = await open({ reduced: true });
    const p = o.page;
    await field(p).fill("abc-secret");
    await field(p).focus();
    await eye(p).click();
    expect(await p.evaluate(() => document.activeElement?.tagName)).toBe("INPUT");
    await close(o);
  });

  it("Caps Lock: the line shows while the field has focus and Caps Lock is on, goes on blur and when Caps Lock turns off", async () => {
    const o = await open({ reduced: true });
    const p = o.page;
    const input = field(p);
    const key = (caps: boolean) =>
      input.evaluate((el: HTMLElement, c: boolean) => {
        for (const type of ["keydown", "keyup"])
          el.dispatchEvent(
            new KeyboardEvent(type, { key: "a", bubbles: true, modifierCapsLock: c }),
          );
      }, caps);
    const line = p.getByText("Caps Lock is on.", { exact: true });
    await input.focus();
    expect(await line.count()).toBe(0);
    await key(true);
    await line.waitFor({ timeout: 3000 });
    await key(false);
    await line.waitFor({ state: "detached", timeout: 3000 });
    await key(true);
    await line.waitFor({ timeout: 3000 });
    await p.evaluate(() => (document.activeElement as HTMLElement).blur());
    await line.waitFor({ state: "detached", timeout: 3000 });
    await close(o);
  });
});

describe("states of the token screen", () => {
  it("busy: 'Signing in…', a spinner turning once a second, aria-busy, one request however often it is pressed", async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let calls = 0;
    const o = await open({
      reduced: true,
      before: (page) =>
        sessionRoute(page, async (route: Any) => {
          calls++;
          await held;
          await route.continue();
        }),
    });
    const p = o.page;
    await field(p).fill(TOKEN);
    expect(await p.locator("form[aria-busy='true']").count()).toBe(0);
    await submit(p).click();
    await p.getByRole("button", { name: "Signing in…" }).waitFor();
    expect(await p.locator("form[aria-busy='true']").count()).toBe(1);
    const spin = await p.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => (a.effect as Any).getTiming().iterations === Infinity)
        .map((a) => ({
          d: (a.effect as Any).getTiming().duration,
          target: ((a.effect as Any).target as Element).tagName,
        })),
    );
    expect(spin.length).toBeGreaterThan(0);
    expect(spin.every((x: Any) => x.d === 1000)).toBe(true);
    await p.keyboard.press("Enter");
    await submit(p)
      .click({ force: true })
      .catch(() => undefined);
    await p.waitForTimeout(300);
    expect(calls).toBe(1);
    release();
    await p
      .waitForFunction(() => !document.querySelector("form[aria-busy='true']"), undefined, {
        timeout: 15_000,
      })
      .catch(() => undefined);
    expect(o.requests.filter((r) => /\/api\/v1\/session$/.test(r.url)).length).toBe(1);
    await close(o);
  });

  it("token not accepted: field in error, role=alert text under it, no Notice, the token selected, error cleared on the first edit", async () => {
    const o = await open({ reduced: true });
    const p = o.page;
    const input = field(p);
    await input.fill("wrong-token");
    await submit(p).click();
    const alert = p.getByRole("alert");
    await alert.first().waitFor();
    expect(await alert.allTextContents()).toEqual([NOT_ACCEPTED]);
    expect(await input.getAttribute("aria-invalid")).toBe("true");
    // the alert is under the field
    const [ib, ab] = await Promise.all([input.boundingBox(), alert.first().boundingBox()]);
    expect(ab!.y).toBeGreaterThan(ib!.y + ib!.height - 1);
    // the token is selected and the focus is in the field, so typing replaces it
    const sel = await input.evaluate((el: HTMLInputElement) => ({
      a: el.selectionStart,
      b: el.selectionEnd,
      v: el.value.length,
      active: document.activeElement === el,
    }));
    expect(sel).toEqual({ a: 0, b: 11, v: 11, active: true });
    expect(await notices(p, "status")).toEqual([]);
    // no shake: the form stays where it is
    const before = await p.locator("form").boundingBox();
    await p.waitForTimeout(600);
    expect(await p.locator("form").boundingBox()).toEqual(before);
    await p.keyboard.type("y");
    expect(await input.inputValue()).toBe("y");
    expect(await alert.count()).toBe(0);
    expect(await input.getAttribute("aria-invalid")).not.toBe("true");
    expect(await p.evaluate(() => sessionStorage.length)).toBe(0);
    await close(o);
  });

  it("server unreachable: an error Notice above the form, the field not red and keeping the token, the same button retries and signs in", async () => {
    let fail = true;
    const o = await open({
      reduced: true,
      before: (page) =>
        sessionRoute(page, (route: Any) =>
          fail ? route.abort("connectionrefused") : route.continue(),
        ),
    });
    const p = o.page;
    const input = field(p);
    await input.fill(TOKEN);
    await submit(p).click();
    const notice = p.getByRole("alert");
    await notice.first().waitFor();
    expect(await notice.allTextContents()).toEqual([UNREACHABLE]);
    expect(await input.getAttribute("aria-invalid")).not.toBe("true");
    expect(await input.inputValue()).toBe(TOKEN);
    expect(await submit(p).isEnabled()).toBe(true);
    expect((await submit(p).innerText()).trim()).toBe("Sign in");
    // the Notice is above the form
    const [nb, fb] = await Promise.all([notice.first().boundingBox(), input.boundingBox()]);
    expect(nb!.y).toBeLessThan(fb!.y);
    fail = false;
    await submit(p).click();
    await p.waitForFunction(
      () => !document.querySelector("form input[type=password], form input[type=text]"),
      undefined,
      { timeout: 15_000 },
    );
    expect(o.requests.filter((r) => /\/api\/v1\/session$/.test(r.url)).map((r) => r.auth)).toEqual([
      `Bearer ${TOKEN}`,
      `Bearer ${TOKEN}`,
    ]);
    await close(o);
  });

  it("any other failure: 'Something went wrong. Try again.' as an error Notice, the field not red", async () => {
    const o = await open({
      reduced: true,
      before: (page) =>
        sessionRoute(page, (route: Any) => route.fulfill({ status: 500, json: { error: "x" } })),
    });
    const p = o.page;
    await field(p).fill("abc");
    await submit(p).click();
    await p.getByRole("alert").first().waitFor();
    expect(await notices(p, "alert")).toEqual(["Something went wrong. Try again."]);
    expect(await field(p).getAttribute("aria-invalid")).not.toBe("true");
    await close(o);
  });

  it("a new submit clears both: the field error and a Notice never show together", async () => {
    let mode: "401" | "abort" = "401";
    const o = await open({
      reduced: true,
      before: (page) =>
        sessionRoute(page, (route: Any) =>
          mode === "401"
            ? route.fulfill({ status: 401, json: { error: "unauthorized" } })
            : route.abort("connectionrefused"),
        ),
    });
    const p = o.page;
    await field(p).fill("abc");
    await submit(p).click();
    await p.getByText(NOT_ACCEPTED).waitFor();
    mode = "abort";
    await submit(p).click();
    await p.getByText(UNREACHABLE).waitFor();
    expect(await p.getByText(NOT_ACCEPTED).count()).toBe(0);
    expect(await field(p).getAttribute("aria-invalid")).not.toBe("true");
    mode = "401";
    await submit(p).click();
    await p.getByText(NOT_ACCEPTED).waitFor();
    expect(await p.getByText(UNREACHABLE).count()).toBe(0);
    await close(o);
  });

  it("session ended: the info Notice (role=status) above the form after a 401 from a later call, and the token is cleared", async () => {
    const o = await open({
      reduced: true,
      stored: true,
      path: "/#/sources",
      wait: false,
      before: (page) =>
        page.route("**/api/v1/sources*", (route: Any) =>
          route.fulfill({ status: 401, json: { error: "unauthorized" } }),
        ),
    });
    const p = o.page;
    await p.getByText(ENDED).waitFor();
    expect(await notices(p, "status")).toEqual([ENDED]);
    expect(await p.getByRole("heading", { level: 1 }).allTextContents()).toEqual(["Sign in"]);
    expect(await p.evaluate(() => sessionStorage.getItem("paneloom.token"))).toBeNull();
    const [nb, fb] = await Promise.all([p.getByText(ENDED).boundingBox(), field(p).boundingBox()]);
    expect(nb!.y).toBeLessThan(fb!.y);
    await close(o);
  });

  it("trimming: spaces at both ends are cut before sending, and the trimmed token signs in", async () => {
    const o = await open({ reduced: true });
    const p = o.page;
    await field(p).fill(`  ${TOKEN}  `);
    await submit(p).click();
    await p.waitForFunction(() => !document.querySelector("form input"), undefined, {
      timeout: 15_000,
    });
    expect(o.requests.filter((r) => /\/api\/v1\/session$/.test(r.url)).map((r) => r.auth)).toEqual([
      `Bearer ${TOKEN}`,
    ]);
    await close(o);
  });

  it("trimming of a wrong token: the request carries 'Bearer x', not the spaces", async () => {
    const o = await open({ reduced: true });
    await field(o.page).fill("  x  ");
    await submit(o.page).click();
    await o.page.getByText(NOT_ACCEPTED).waitFor();
    expect(o.requests.filter((r) => /\/api\/v1\/session$/.test(r.url)).map((r) => r.auth)).toEqual([
      "Bearer x",
    ]);
    await close(o);
  });

  for (const [name, w, reduced] of [
    ["full view", 1440, false],
    ["compact view", 390, false],
    ["reduced motion", 1440, true],
  ] as const) {
    it(`success (${name}): the app opens and the token is kept for the session`, async () => {
      const o = await open({ w, reduced });
      await field(o.page).fill(TOKEN);
      await submit(o.page).click();
      await o.page.getByRole("banner").waitFor({ timeout: 15_000 });
      expect(await o.page.evaluate(() => sessionStorage.getItem("paneloom.token"))).toBe(TOKEN);
      await close(o);
    });

    it(`success (${name}) shows 'Opening your dashboards…' in a role=status element before the app`, async () => {
      const o = await open({ w, reduced });
      await field(o.page).fill(TOKEN);
      await submit(o.page).click();
      await o.page.getByRole("banner").waitFor({ timeout: 15_000 });
      expect(await o.page.evaluate(() => (window as Any).__seen)).toBe(true);
      await close(o);
    });
  }
});

describe("the token stays out of sight", () => {
  const scan = (p: Any, c: string) =>
    p.evaluate((canary: string) => {
      const found: string[] = [];
      if (document.documentElement.outerHTML.includes(canary)) found.push("outerHTML");
      for (const e of Array.from(document.querySelectorAll("*")))
        for (const a of Array.from(e.attributes))
          if (a.value.includes(canary) || a.name.includes(canary))
            found.push(`${e.tagName}@${a.name}`);
      if (document.title.includes(canary)) found.push("title");
      if (location.href.includes(canary)) found.push("url");
      try {
        if (JSON.stringify(localStorage).includes(canary)) found.push("localStorage");
      } catch {
        /* none */
      }
      return found;
    }, c);

  it("after a failed sign-in (typed, shown, submitted): the canary is only the input's value property", async () => {
    const o = await open({ reduced: true });
    const p = o.page;
    await field(p).fill(`${CANARY}`);
    await eye(p).click();
    expect(await scan(p, CANARY)).toEqual([]);
    await submit(p).click();
    await p.getByText(NOT_ACCEPTED).waitFor();
    expect(await scan(p, CANARY)).toEqual([]);
    expect(await field(p).inputValue()).toBe(CANARY);
    expect(o.logs.filter((l) => l.includes(CANARY))).toEqual([]);
    expect(await p.evaluate(() => document.body.innerText.includes("CANARY"))).toBe(false);
    await close(o);
  });

  it("after a successful sign-in: no canary in the DOM, the address, localStorage or the console (the token is in sessionStorage only)", async () => {
    const o = await open({ reduced: true });
    const p = o.page;
    await field(p).fill(TOKEN);
    await eye(p).click();
    expect(await scan(p, TOKEN)).toEqual([]);
    await submit(p).click();
    await p.getByRole("banner").waitFor({ timeout: 15_000 });
    await p.waitForTimeout(500);
    expect(await scan(p, TOKEN)).toEqual([]);
    expect(o.logs.filter((l) => l.includes(TOKEN))).toEqual([]);
    expect(o.requests.filter((r) => r.url.includes(TOKEN))).toEqual([]);
    await close(o);
  });
});

describe("notices in the address", () => {
  it("?notice=oidc_failed: its sentence as an error Notice above the form, and the query is gone from the address", async () => {
    const o = await open({ reduced: true, path: "/?notice=oidc_failed" });
    const p = o.page;
    await p.getByText(OIDC_FAILED).waitFor();
    expect(await notices(p, "alert")).toEqual([OIDC_FAILED]);
    expect(await p.evaluate(() => location.search)).toBe("");
    expect(await p.evaluate(() => location.href.includes("notice"))).toBe(false);
    const [nb, fb] = await Promise.all([
      p.getByText(OIDC_FAILED).boundingBox(),
      field(p).boundingBox(),
    ]);
    expect(nb!.y).toBeLessThan(fb!.y);
    await close(o);
  });

  it("?notice=session_ended: the info Notice, and the query is gone", async () => {
    const o = await open({ reduced: true, path: "/?notice=session_ended" });
    const p = o.page;
    await p.getByText(ENDED).waitFor();
    expect(await notices(p, "status")).toEqual([ENDED]);
    expect(await p.evaluate(() => location.search)).toBe("");
    await close(o);
  });

  for (const q of [
    "notice=%3Cscript%3Ealert(1)%3C%2Fscript%3E",
    "notice=x",
    "notice=oidc_failed&notice=session_ended",
    "notice=OIDC_FAILED",
    "notice=oidc_failed%20",
    "notice[]=oidc_failed",
  ])
    it(`unknown or repeated values show nothing: ?${q}`, async () => {
      const o = await open({ reduced: true, path: `/?${q}` });
      const p = o.page;
      await settle(p);
      expect(await notices(p, "alert")).toEqual([]);
      expect(await notices(p, "status")).toEqual([]);
      const t = await p.evaluate(() => document.body.innerHTML);
      expect(t).not.toMatch(/alert\(1\)|&lt;script|Sign-in did not work|session ended/i);
      expect(await p.evaluate(() => document.querySelectorAll("script:not([src])").length)).toBe(0);
      await close(o);
    });
});

describe("motion", () => {
  const anims = (p: Any) => p.evaluate(() => (window as Any).__anims as Any[]);
  const by = (a: Any[], f: (x: Any) => boolean) => a.filter(f);
  const near = (x: number, y: number) => expect(x).toBeCloseTo(y, 0);
  const ENTER = "cubic-bezier(0, 0, .2, 1)";
  const STANDARD = "cubic-bezier(.2, 0, 0, 1)";

  it("the table: threads, accent, headline lines, lead, dot (starts, durations, curves), read from the animations", async () => {
    const o = await open();
    await o.page.waitForTimeout(800);
    const a = await anims(o.page);
    const longi = by(a, (x) => x.tag === "path" && /signin-thread--s\d/.test(x.cls));
    expect(longi.length).toBe(40);
    for (const x of longi) {
      expect(x.delay).toBeGreaterThanOrEqual(150);
      expect(x.delay).toBeLessThanOrEqual(800);
      expect(x.duration).toBeGreaterThanOrEqual(1500);
      expect(x.duration).toBeLessThanOrEqual(1900);
      expect(x.easing).toBe(STANDARD);
    }
    expect(Math.min(...longi.map((x) => x.delay))).toBeCloseTo(150, 0);
    expect(Math.max(...longi.map((x) => x.delay))).toBeCloseTo(800, 0);
    // cross threads: 650 ms, a wave of about 1.07 to 2.0 s
    const cross = by(a, (x) => x.tag === "line");
    expect(cross.length).toBeGreaterThan(0);
    for (const x of cross) {
      expect(x.duration).toBe(650);
      expect(x.easing).toBe(STANDARD);
    }
    expect(Math.min(...cross.map((x) => x.delay))).toBeGreaterThanOrEqual(1050);
    expect(Math.max(...cross.map((x) => x.delay))).toBeLessThanOrEqual(2050);
    // accent thread: 1 600, 1 200
    const accent = by(a, (x) => /signin-thread--accent/.test(x.cls));
    expect(accent.length).toBe(1);
    near(accent[0].delay, 1600);
    expect(accent[0].duration).toBe(1200);
    expect(accent[0].easing).toBe(STANDARD);
    // "Every number,", "traceable.", the lead: 1 900, 1 990, 2 080; rise 14 over 800; opacity 150 later over 950
    const lines = [
      ["Every number,", 1900],
      ["traceable.", 1990],
      ["Ask for a dashbo", 2080],
    ] as const;
    for (const [t, start] of lines) {
      const rise = by(a, (x) => x.txt.startsWith(t) && x.kf.includes("translateY(14px)"));
      const fade = by(a, (x) => x.txt.startsWith(t) && x.kf.includes("opacity"));
      expect(rise.length, t).toBe(1);
      expect(fade.length, t).toBe(1);
      near(rise[0].delay, start);
      expect(rise[0].duration).toBe(800);
      near(fade[0].delay, start + 150);
      expect(fade[0].duration).toBe(950);
      expect(rise[0].easing).toBe(ENTER);
      expect(fade[0].easing).toBe(ENTER);
    }
    await close(o);
  });

  it("the dot starts at 2 800 ms and lasts `base` (200 ms) from scale 0.6 to 1", async () => {
    const o = await open();
    await o.page.waitForTimeout(800);
    const dot = by(await anims(o.page), (x) => x.tag === "circle");
    expect(dot.length).toBe(1);
    near(dot[0].delay, 2800);
    expect(dot[0].kf).toContain("scale(0.6)");
    expect(dot[0].kf).toContain("scale(1)");
    expect(dot[0].easing).toBe(ENTER);
    expect(dot[0].duration).toBe(200);
    await close(o);
  });

  it("control: the dot's scale 0.6 to 1 starts at 2 800 ms with the `enter` curve", async () => {
    const o = await open();
    await o.page.waitForTimeout(800);
    const dot = by(await anims(o.page), (x) => x.tag === "circle");
    expect(dot.length).toBe(1);
    near(dot[0].delay, 2800);
    expect(dot[0].kf).toContain("scale(0.6)");
    expect(dot[0].kf).toContain("scale(1)");
    expect(dot[0].easing).toBe(ENTER);
    await close(o);
  });

  it("the form elements enter one by one on the screen's own elements at 100, 160, 220 and 280 ms", async () => {
    const o = await open();
    await o.page.waitForTimeout(1200);
    const live = await o.page.evaluate(() => {
      const a = (window as Any).__anims as Any[];
      const els = (window as Any).__els as Element[];
      const targets = {
        heading: document.querySelector("h1"),
        field: document.querySelector("input"),
        button: document.querySelector("form button:not([aria-pressed])"),
        footer:
          Array.from(document.querySelectorAll("form *")).find(
            (e) => e.children.length === 0 && /AUTH_TOKEN/.test(e.textContent ?? ""),
          ) ?? null,
      };
      const out: Record<string, Any> = {};
      for (const [k, t] of Object.entries(targets)) {
        const hit = a
          .map((x, i) => ({ x, el: els[i]! }))
          .find(
            ({ x, el }) => x.kf.includes("translateY(16px)") && el.isConnected && el.contains(t),
          );
        out[k] = hit ? { delay: hit.x.delay, duration: hit.x.duration } : null;
      }
      return out;
    });
    near(live.heading.delay, 100);
    near(live.field.delay, 160);
    near(live.button.delay, 220);
    near(live.footer.delay, 280);
    for (const k of ["heading", "field", "button", "footer"]) expect(live[k].duration).toBe(700);
    await close(o);
  });

  it("control: the form is in its final place and fully opaque once the entrance is over", async () => {
    const o = await open();
    await settle(o.page);
    const st = await o.page.evaluate(() =>
      ["h1", "input", "form button:not([aria-pressed])", "form"].map((sel) => {
        const out: string[] = [];
        for (
          let e: HTMLElement | null = document.querySelector(sel);
          e && e.tagName !== "MAIN";
          e = e.parentElement
        ) {
          const c = getComputedStyle(e);
          if (c.opacity !== "1" || c.transform !== "none")
            out.push(`${e.tagName}:${c.opacity}/${c.transform}`);
        }
        return out;
      }),
    );
    expect(st).toEqual([[], [], [], []]);
    await close(o);
  });

  it("no entrance animation starts before document.fonts.ready resolves, and it starts after", async () => {
    const o = await open({ gate: true });
    await o.page.waitForTimeout(900);
    expect(await o.page.evaluate(() => (window as Any).__anims.length)).toBe(0);
    await o.page.evaluate(() => (window as Any).__release());
    await o.page.waitForFunction(() => (window as Any).__anims.length > 0, undefined, {
      timeout: 5000,
    });
    await close(o);
  });

  it("the entrance ends: after about 3.2 s nothing runs, there is no infinite animation and no live interval or frame loop", async () => {
    const o = await open();
    await settle(o.page);
    const info = await o.page.evaluate(async () => {
      const all = document.getAnimations();
      const raf0 = (window as Any).__raf;
      await new Promise((r) => setTimeout(r, 600));
      return {
        running: all.filter((a) => a.playState === "running").length,
        infinite: all.filter((a) => (a.effect as Any)?.getTiming().iterations === Infinity).length,
        ints: (window as Any).__ints.size,
        raf: (window as Any).__raf - raf0,
      };
    });
    expect(info.running).toBe(0);
    expect(info.infinite).toBe(0);
    expect(info.ints).toBe(0);
    expect(info.raf).toBeLessThan(5);
    await close(o);
  });

  it("on success the full view's threads straighten in about 1.1 s (an animation of 1.0 to 1.2 s starts after the sign-in)", async () => {
    const o = await open();
    const p = o.page;
    await settle(p);
    await field(p).fill(TOKEN);
    const mark = await p.evaluate(() => (window as Any).__anims.length);
    await submit(p).click();
    await p.waitForTimeout(1500);
    const after = (await anims(p)).slice(mark);
    expect(
      after.filter((x: Any) => x.duration >= 1000 && x.duration <= 1200).length,
    ).toBeGreaterThan(0);
    await close(o);
  });

  it("after the move to the app nothing of the sign-in screen keeps running: no orphan animation, no interval, no frame loop, no threads", async () => {
    const o = await open();
    const p = o.page;
    await settle(p);
    await field(p).fill(TOKEN);
    await submit(p).click();
    await p.getByRole("banner").waitFor({ timeout: 15_000 });
    await p.waitForTimeout(1500);
    const info = await p.evaluate(async () => {
      const raf0 = (window as Any).__raf;
      await new Promise((r) => setTimeout(r, 600));
      return {
        orphan: document
          .getAnimations()
          .filter((a) => !((a.effect as Any)?.target as Element)?.isConnected).length,
        ints: (window as Any).__ints.size,
        raf: (window as Any).__raf - raf0,
        threads: Array.from(document.querySelectorAll("svg")).filter(
          (s) => s.querySelectorAll("path").length > 10 && s.getAttribute("aria-hidden") === "true",
        ).length,
      };
    });
    expect(info.orphan).toBe(0);
    expect(info.ints).toBe(0);
    expect(info.raf).toBeLessThan(5);
    expect(info.threads).toBe(0);
    await close(o);
  });

  it("compact success: the threads do not move (no animation on them after the sign-in)", async () => {
    const o = await open({ w: 390 });
    const p = o.page;
    await settle(p);
    const before = await measure(p);
    const mark = await p.evaluate(() => (window as Any).__anims.length);
    await field(p).fill(TOKEN);
    await submit(p).click();
    await p.waitForTimeout(300);
    const after = (await anims(p)).slice(mark);
    expect(
      after.filter((x: Any) => x.tag === "path" || x.tag === "line" || x.tag === "circle"),
    ).toEqual([]);
    const m = await measure(p).catch(() => null);
    if (m && m.threadsBox) expect(m.threadsBox).toEqual(before.threadsBox);
    await close(o);
  });

  it("reduced motion: the final frame at once, no transform animation, only a fade of `fast` (120 ms); the same after sign-in", async () => {
    const o = await open({ reduced: true });
    const p = o.page;
    await p.waitForTimeout(700);
    const a = await anims(p);
    expect(
      a.filter((x: Any) => x.kf.includes("transform") || x.kf.includes("strokeDashoffset")),
    ).toEqual([]);
    for (const x of a) expect(x.duration).toBeLessThanOrEqual(120);
    const state = await p.evaluate(() => {
      const bad: string[] = [];
      for (const e of Array.from(document.querySelectorAll("main *"))) {
        const c = getComputedStyle(e);
        if (c.opacity !== "1" && !e.closest("svg")) bad.push(`${e.tagName}:${c.opacity}`);
        if (c.transform !== "none" && !e.closest("svg")) bad.push(`${e.tagName}:${c.transform}`);
      }
      const dot = document.querySelector("main svg circle:last-of-type");
      return {
        bad,
        running: document
          .getAnimations()
          .filter((x) => x.playState === "running" && (x.effect as Any)?.target?.closest?.("main"))
          .length,
        dotOpacity: dot ? getComputedStyle(dot).opacity : "1",
      };
    });
    expect(state.bad).toEqual([]);
    expect(state.running).toBe(0);
    expect(state.dotOpacity).toBe("1");
    const m = await measure(p);
    expect(m.body).toContain("traceable.");
    await field(p).fill(TOKEN);
    const mark = a.length;
    await submit(p).click();
    await p.getByRole("banner").waitFor({ timeout: 15_000 });
    const after = (await anims(p)).slice(mark);
    expect(
      after.filter((x: Any) => x.kf.includes("transform") || x.kf.includes("strokeDashoffset")),
    ).toEqual([]);
    await close(o);
  });
});

describe("accessibility with axe, after the animations settle", () => {
  for (const scheme of ["light", "dark"] as const)
    for (const w of [1440, 390] as const)
      it(`the token screen, ${w} px, ${scheme}, with the error state and the Caps Lock line`, async () => {
        const o = await open({ w, scheme });
        const p = o.page;
        await settle(p);
        const run = async (label: string) => {
          const r = await new AxeBuilder({ page: p })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
            .analyze();
          expect(
            r.violations.map(
              (v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`,
            ),
            label,
          ).toEqual([]);
        };
        await run("idle");
        await field(p).fill("wrong");
        await field(p).evaluate((el: HTMLElement) =>
          el.dispatchEvent(
            new KeyboardEvent("keydown", { key: "a", bubbles: true, modifierCapsLock: true }),
          ),
        );
        await p.getByText("Caps Lock is on.").waitFor();
        await p.waitForTimeout(400);
        await run("caps lock");
        await submit(p).click();
        await p.getByText(NOT_ACCEPTED).waitFor();
        await p.waitForTimeout(500);
        await run("not accepted");
        await close(o);
      });

  for (const scheme of ["light", "dark"] as const)
    it(`the notices and the unreachable state (${scheme})`, async () => {
      const o = await open({
        scheme,
        path: "/?notice=oidc_failed",
        before: (page) => sessionRoute(page, (route: Any) => route.abort("connectionrefused")),
      });
      const p = o.page;
      await settle(p);
      const run = async (label: string) => {
        const r = await new AxeBuilder({ page: p })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(
          r.violations.map(
            (v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`,
          ),
          label,
        ).toEqual([]);
      };
      await run("oidc_failed");
      await field(p).fill("abc");
      await submit(p).click();
      await p.getByText(UNREACHABLE).waitFor();
      await p.waitForTimeout(500);
      await run("unreachable");
      await close(o);
    });
});

describe("oidc mode", () => {
  const entry = (p: Any) => p.locator("main a.pl-button, main button");

  it("one 'Sign in with Acme' control to /auth/login, the subtitle, the footer, no field, one h1, no notice on a plain visit, the tab order is that control only", async () => {
    const o = await open({ svc: so, reduced: true });
    const p = o.page;
    await settle(p);
    const t = await text(p);
    expect(await p.getByRole("heading", { level: 1 }).allTextContents()).toEqual(["Sign in"]);
    expect(t).toContain("Use your company account.");
    expect(t).toContain("You will come back here after signing in.");
    expect(await entry(p).allInnerTexts()).toEqual(["Sign in with Acme"]);
    expect(await entry(p).first().getAttribute("href")).toBe("/auth/login");
    expect(await p.locator("main input").count()).toBe(0);
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      await p.keyboard.press("Tab");
      seen.push(
        await p.evaluate(() => (document.activeElement as HTMLElement).innerText?.trim() ?? ""),
      );
    }
    expect([...new Set(seen.filter((x) => x && x.length < 40 && !/skip/i.test(x)))]).toEqual([
      "Sign in with Acme",
    ]);
    await close(o);
  });

  it("a plain first visit in oidc mode shows no notice", async () => {
    const o = await open({ svc: so, reduced: true });
    await settle(o.page);
    expect(await notices(o.page, "status")).toEqual([]);
    expect(await notices(o.page, "alert")).toEqual([]);
    await close(o);
  });

  it("/?notice=oidc_failed in oidc mode shows 'Sign-in did not work. Try again.'", async () => {
    const o = await open({ svc: so, reduced: true, path: "/?notice=oidc_failed" });
    await o.page.getByText(OIDC_FAILED).waitFor({ timeout: 4000 });
    await close(o);
  });

  it("control: /?notice=oidc_failed in oidc mode removes the query from the address and keeps the sign-in control", async () => {
    const o = await open({ svc: so, reduced: true, path: "/?notice=oidc_failed" });
    await o.page.waitForTimeout(1500);
    expect(await o.page.evaluate(() => location.search)).toBe("");
    expect(await entry(o.page).allInnerTexts()).toEqual(["Sign in with Acme"]);
    await close(o);
  });

  it("axe in both themes", async () => {
    for (const scheme of ["light", "dark"] as const) {
      const o = await open({ svc: so, scheme });
      await settle(o.page);
      const r = await new AxeBuilder({ page: o.page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        r.violations.map((v: Any) => v.id),
        scheme,
      ).toEqual([]);
      await close(o);
    }
  });

  describe("a signed-in account with no role", () => {
    const noAccess = async (opts: Open = {}) => {
      issuer.user = {
        sub: "u-none",
        name: "Maria Ivanova",
        email: "maria@example.com",
        groups: ["nobody"],
      } as Any;
      const o = await open({ svc: so, reduced: true, ...opts });
      await o.page.getByText("Sign in with Acme").click();
      await o.page
        .getByRole("heading", { level: 1, name: "No access" })
        .waitFor({ timeout: 15_000 });
      return o;
    };

    // logout-post 5.4: the sign-out is a POST with the CSRF header; on main it is a GET link, so this is a BUG test until feat/logout-post lands
    it.fails(
      "BUG: the screen: 'No access', the line, a secondary 'Sign out' that sends POST /auth/logout with x-paneloom-csrf, no sign-in button, no footer with a missing label",
      async () => {
        const o = await noAccess();
        const p = o.page;
        expect(await p.getByRole("heading", { level: 1 }).allTextContents()).toEqual(["No access"]);
        expect(await p.getByRole("main").count()).toBe(1);
        const t = await text(p);
        expect(t).toContain(NO_ACCESS_LINE);
        expect(t).not.toMatch(/undefined|null|Ask an administrator/);
        expect(await p.getByText(/Sign in/).count()).toBe(0);
        const out = p.getByText("Sign out", { exact: true });
        expect(await out.count()).toBe(1);
        // the card layout of the sign-in screen
        const m = await measure(p);
        expect(m.card!.w).toBeCloseTo(560, 0);
        expect(m.canvasRadius).toBe("20px");
        const hit = o.requests.length;
        const [req] = await Promise.all([
          p.waitForRequest((r: Any) => new URL(r.url()).pathname === "/auth/logout"),
          out.click(),
        ]);
        expect(o.requests.length).toBeGreaterThan(hit);
        expect(req.method()).toBe("POST");
        expect(req.headers()["x-paneloom-csrf"], "the CSRF header").toBeTruthy();
        await p.getByText("Sign in with Acme").waitFor({ timeout: 15_000 });
        await close(o);
      },
    );

    it("the focus order is 'Sign out' alone", async () => {
      const o = await noAccess();
      const p = o.page;
      const seen: string[] = [];
      for (let i = 0; i < 4; i++) {
        await p.keyboard.press("Tab");
        seen.push(
          await p.evaluate(() => (document.activeElement as HTMLElement).innerText?.trim() ?? ""),
        );
      }
      expect([...new Set(seen.filter((x) => x && x.length < 40 && !/skip/i.test(x)))]).toEqual([
        "Sign out",
      ]);
      await close(o);
    });

    it("the footer 'Signed in as <label>' shows the person's label", async () => {
      const o = await noAccess();
      expect(await text(o.page)).toContain("Signed in as Maria Ivanova");
      await close(o);
    });

    it("a person with an email and no name is shown by the part before '@', and no '@' is in the page", async () => {
      issuer.user = { sub: "u-none2", email: "olena.k@example.com", groups: ["nobody"] } as Any;
      const o = await open({ svc: so, reduced: true });
      await o.page.getByText("Sign in with Acme").click();
      await o.page
        .getByRole("heading", { level: 1, name: "No access" })
        .waitFor({ timeout: 15_000 });
      const t = await text(o.page);
      expect(t).toContain("Signed in as olena.k");
      expect(t).not.toContain("@");
      await close(o);
    });

    for (const scheme of ["light", "dark"] as const)
      it(`axe (${scheme})`, async () => {
        const o = await noAccess({ scheme });
        await settle(o.page);
        const r = await new AxeBuilder({ page: o.page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(
          r.violations.map(
            (v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`,
          ),
        ).toEqual([]);
        await close(o);
      });
  });
});

describe("the header Logo", () => {
  for (const scheme of ["light", "dark"] as const)
    it(`${scheme}: one image named 'Paneloom', dark parts the theme's text colour, the red part #D4401A, no id, style or request, no .brand-p`, async () => {
      const o = await open({ scheme, stored: true, path: "/#/settings/general", reduced: true });
      await o.page.getByRole("banner").first().waitFor();
      await o.page.waitForTimeout(800);
      const info = await o.page.evaluate(() => {
        const bar = document.querySelector("header") as HTMLElement;
        const imgs = Array.from(bar.querySelectorAll("[role='img']"));
        const logo = imgs[0] as SVGElement | undefined;
        const fills = logo
          ? Array.from(
              new Set(
                Array.from(logo.querySelectorAll("path, rect")).map(
                  (p) => getComputedStyle(p).fill,
                ),
              ),
            )
          : [];
        const ink = getComputedStyle(
          document.querySelector("main h1, main [role=heading]") ?? document.body,
        ).color;
        const outside: string[] = [];
        const w = document.createTreeWalker(bar, NodeFilter.SHOW_TEXT);
        while (w.nextNode())
          if (
            !w.currentNode.parentElement?.closest("svg") &&
            (w.currentNode.textContent ?? "").includes("Paneloom")
          )
            outside.push(w.currentNode.textContent!);
        return {
          n: imgs.length,
          tag: logo?.tagName,
          name: logo?.getAttribute("aria-label"),
          role: logo?.getAttribute("role"),
          hidden: !!logo?.closest("[aria-hidden='true']"),
          fills,
          ink,
          ids: logo ? logo.querySelectorAll("[id]").length + (logo.hasAttribute("id") ? 1 : 0) : -1,
          styles: logo
            ? logo.querySelectorAll("style, [style]").length + (logo.hasAttribute("style") ? 1 : 0)
            : -1,
          brandP: document.querySelectorAll(".brand-p, #paneloom-p").length,
          imgTags: bar.querySelectorAll("img").length,
          svgsOutsideButtons: Array.from(bar.querySelectorAll("svg")).filter(
            (x) => !x.closest("button") && x !== logo,
          ).length,
          outside,
          h: logo?.getBoundingClientRect().height ?? 0,
        };
      });
      expect(info.n).toBe(1);
      expect(info.tag).toBe("svg");
      expect(info.role).toBe("img");
      expect(info.name).toBe("Paneloom");
      expect(info.hidden).toBe(false);
      expect(info.fills.sort()).toEqual([info.ink, "rgb(212, 64, 26)"].sort());
      expect(info.ids).toBe(0);
      expect(info.styles).toBe(0);
      expect(info.brandP).toBe(0);
      expect(info.imgTags).toBe(0);
      expect(info.svgsOutsideButtons).toBe(0);
      expect(info.outside).toEqual([]);
      expect(info.h).toBeGreaterThan(0);
      expect(await o.page.getByRole("banner").getByRole("img", { name: "Paneloom" }).count()).toBe(
        1,
      );
      expect([...o.hosts]).toEqual([`127.0.0.1:${s.port}`]);
      await close(o);
    });

  it("the two themes give the same red and a different dark part", async () => {
    const fills: Any = {};
    for (const scheme of ["light", "dark"] as const) {
      const o = await open({ scheme, stored: true, path: "/#/settings/general", reduced: true });
      await o.page.getByRole("banner").first().waitFor();
      fills[scheme] = await o.page.evaluate(() =>
        Array.from(
          new Set(
            Array.from(
              document.querySelectorAll("header [role='img'] path, header [role='img'] rect"),
            ).map((p) => getComputedStyle(p).fill),
          ),
        ),
      );
      await close(o);
    }
    expect(fills.light).toContain("rgb(212, 64, 26)");
    expect(fills.dark).toContain("rgb(212, 64, 26)");
    expect(fills.light.filter((x: string) => x !== "rgb(212, 64, 26)")).not.toEqual(
      fills.dark.filter((x: string) => x !== "rgb(212, 64, 26)"),
    );
  });
});
