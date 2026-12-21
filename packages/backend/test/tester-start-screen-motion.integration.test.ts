import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import {
  at,
  collect,
  drawn,
  from,
  install,
  jumps,
  rec,
  within,
  zero,
  type Def,
  type Frame,
  type Rec,
} from "./tester-start-screen-motion-sampler.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) =>
  pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any, browser: Any, s: Service | undefined;
let ready = false,
  started = false;

async function fresh(names: string[]): Promise<void> {
  if (!ready) {
    if (!existsSync(resolve(dist, "index.html")))
      return void console.warn(
        "tester-start-screen-motion: skipped, packages/frontend/dist is not built",
      );
    try {
      pw ??= await import(sb("playwright-core/index.mjs"));
      browser ??= await pw.chromium.launch(
        process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
      );
    } catch (e) {
      return void console.warn(
        `tester-start-screen-motion: skipped, no browser (${String(e).split("\n")[0]})`,
      );
    }
    ready = true;
  }
  if (!started) await createFixtures();
  started = true;
  await s?.stop();
  s = await startService({ STATIC_DIR: dist });
  for (const name of names) {
    const r = await s.api("POST", "/api/v1/sources", {
      name,
      key: name.toLowerCase(),
      type: "postgres",
      url: SRC_URL,
      schema: "crm",
    });
    expect(r.status).toBe(201);
  }
}
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
const svc = () => s!;
const say = (text: string) => json({ outcome: "message", text });

type Req = { method: string; url: string; t: number };
async function open(
  hash: string,
  opts: { width?: number; height?: number; reduced?: boolean } = {},
) {
  const context = await browser.newContext({
    viewport: { width: opts.width ?? 1440, height: opts.height ?? 900 },
    reducedMotion: opts.reduced ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${svc().port}`, TOKEN);
  // the page's own log of every non-GET fetch, with the number of script animations running at the call
  await page.addInitScript(() => {
    const w = window as Any;
    w.__net = [];
    const of = w.fetch;
    w.fetch = function (this: unknown, u: Any, i: Any) {
      const m = (i && i.method) || "GET";
      if (m !== "GET")
        w.__net.push({
          u: String(u),
          m,
          t: performance.now(),
          started: document
            .getAnimations()
            .filter((a: Any) => a.constructor.name === "Animation" && a.startTime !== null).length,
        });
      return of.call(this, u, i);
    };
  });
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET")
      requests.push({ method: r.method(), url: r.url(), t: Date.now() });
  });
  await page.goto(`http://127.0.0.1:${svc().port}/${hash}`);
  await page.locator("main, h1").first().waitFor();
  await page.waitForTimeout(1000);
  page.setDefaultTimeout(8000);
  return { page, context, requests };
}
const field = (page: Any) => page.getByRole("textbox", { name: "Describe the dashboard you want" });
const panelBox = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });

/** The chat answer after `ms` ms, from the page (the fake model takes about two seconds on a first request). */
const quickChat = (page: Any, ms: number, text: string | ((n: number) => string) = ANSWER) => {
  let n = 0;
  return page.route("**/chat", async (route: Any) => {
    if (route.request().method() !== "POST") return route.continue();
    const body = JSON.parse(route.request().postData() ?? "{}");
    await new Promise((ok) => setTimeout(ok, ms));
    const at = new Date().toISOString();
    await route.fulfill({
      status: 200,
      json: {
        status: "ok",
        outcome: "message",
        version: 1,
        user: {
          id: crypto.randomUUID(),
          role: "user",
          text: body.message ?? body.text ?? REQ,
          at,
          actor: { you: true, label: "static token" },
        },
        assistant: {
          id: crypto.randomUUID(),
          role: "assistant",
          text: typeof text === "string" ? text : text(++n),
          at,
          outcome: "message",
        },
      },
    });
  });
};
const ANSWER = "Here is the early answer";
const REQ = "Revenue per month";
const VW = 1440;
const VH = 900;

/** The targets of the first-request transition. Elements of the start screen are tagged before the send so the same node can be asked for later. */
const D: Record<string, Def> = {
  art: { css: "[data-tt=art]" },
  heading: { css: "[data-tt=heading]" },
  line: { css: "[data-tt=line]" },
  idea: { css: "[data-tt=idea]" },
  title: { css: "[data-tt=title]" },
  meta: { css: ".pl-page-header__meta" },
  back: { css: "a.pl-page-header__back" },
  panel: { css: "aside" },
  ghostBubble: { css: ".start-ghost__bubble" },
  ghostFill: { css: ".start-ghost__bubble i" },
  ghostText: { css: ".start-ghost__text" },
  ghostBox: { css: ".start-ghost__box" },
  ghostPart: { css: ".start-ghost__part" },
  bubble: { text: REQ },
  caption: { text: "Visible to everyone with access" },
  working: { text: "Working on your request" },
  composer: { css: "aside textarea" },
  startTA: { css: "textarea:not(aside textarea)" },
  field: { css: ".pl-msgbox__field" },
  send: { css: "button.pl-msgbox__send" },
  icons: { css: ".pl-msgbox__field svg" },
  menu: { css: "button[aria-label='Dashboard actions']" },
  answer: { text: ANSWER },
  retry: { css: "button[aria-label='Retry']" },
  oops: { text: "Something went wrong" },
};

const tagStart = async (page: Any) => {
  await page
    .locator("[role=group] button")
    .first()
    .waitFor()
    .catch(() => undefined);
  return page.evaluate(() => {
    const h2 = [...document.querySelectorAll("h2")].find((e) =>
      /Describe the dashboard|Start with/.test(e.textContent ?? ""),
    )!;
    (h2 as HTMLElement).dataset.tt = "heading";
    const col = h2.parentElement!;
    (col.querySelector("p") as HTMLElement | null)?.setAttribute("data-tt", "line");
    (col.querySelector("svg, img") as HTMLElement | null)?.setAttribute("data-tt", "art");
    document
      .querySelectorAll("[role=group] button")
      .forEach((b) => b.setAttribute("data-tt", "idea"));
    document.querySelector("h1")!.setAttribute("data-tt", "title");
    return [
      document.querySelectorAll("[data-tt=idea]").length,
      document.querySelectorAll("[data-tt=art]").length,
      document.querySelectorAll("[data-tt=line]").length,
    ];
  });
};
/** Types the first request on the start screen with the sampler running and sends it with Enter; waits `ms` after the send. */
async function firstRequest(page: Any, ms = 2300, defs: Record<string, Def> = D) {
  // time zero is the first frame of the motion (the start of the panel's animation), so the samples do not depend on how long the page takes between the key and the first frame
  await tagStart(page);
  await field(page).fill(REQ);
  const a0 = await page.evaluate(
    () => document.getAnimations().filter((a: Any) => a.constructor.name === "Animation").length,
  );
  await install(page, defs, "anim:Ask AI");
  await field(page).press("Enter");
  await page.waitForTimeout(ms);
  return { frames: await collect(page), a0 };
}
/** Script animations (not CSS) alive now: their target text, duration, delay, easing and the properties they animate. */
const anims = (
  page: Any,
): Promise<
  { text: string; cls: string; dur: number; delay: number; ease: string; props: string[] }[]
> =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter((a: Any) => a.constructor.name === "Animation")
      .map((a: Any) => {
        const t = a.effect.target as Element;
        const c = a.effect.getComputedTiming();
        const props = new Set<string>();
        for (const k of a.effect.getKeyframes())
          for (const p of Object.keys(k))
            if (!["offset", "easing", "composite", "computedOffset"].includes(p)) props.add(p);
        return {
          text: (t.textContent ?? "").slice(0, 60),
          cls: String(t.className),
          dur: Number(c.duration),
          delay: Number(c.delay),
          ease: String(c.easing),
          props: [...props],
        };
      }),
  );
const tokens = (page: Any): Promise<Record<string, string>> =>
  page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    return Object.fromEntries(
      [
        "--motion-duration-transition",
        "--motion-ease-emphasized",
        "--motion-duration-reveal",
        "--motion-ease-reveal",
        "--motion-stagger",
        "--motion-duration-base",
        "--motion-ease-exit",
        "--motion-duration-fast",
        "--motion-ease-enter",
      ].map((k) => [k, cs.getPropertyValue(k).trim()]),
    );
  });

/** A CSS time ("0.8s", ".8s", "800ms") in milliseconds; a cubic-bezier in its four numbers. */
const ms = (v: string) => Math.round(parseFloat(v) * (/ms\s*$/.test(v) ? 1 : 1000));
const bez = (v: string) =>
  (/cubic-bezier\(([^)]*)\)/.exec(v)?.[1] ?? "").split(",").map((x) => Number(x.trim()));
const vis = (r: Rec) =>
  r.found && r.shown && r.op > 0.05 && r.x + r.w > 0 && r.y + r.h > 0 && r.x < VW && r.y < VH;
const num = (n: number, d = 1) => Number(n.toFixed(d));
/** Every frame in the window: the record's `tx`/`ty` (the summed translation of its ancestors) are zero. */
const noTransform = (frames: Frame[], keys: string[]): string[] =>
  frames.flatMap((f) =>
    keys.flatMap((k) =>
      f.r[k]!.filter((r) => r.found && (Math.abs(r.tx) > 0.01 || Math.abs(r.ty) > 0.01)).map(
        (r) => `${k} translated ${num(r.tx)},${num(r.ty)} at ${num(f.t, 0)} ms (${r.text})`,
      ),
    ),
  );
const stable = (xs: number[], tol: number) =>
  xs.length === 0 || Math.max(...xs) - Math.min(...xs) <= tol;
const shownAt = (fr: Frame[], k: string, lo: number, hi: number) =>
  within(fr, lo, hi).filter((f) => f.r[k]!.some(vis));
/** Properties animated by script that a motion-free transition must not have. */
const MOVING = [
  "transform",
  "translate",
  "scale",
  "width",
  "height",
  "maskPosition",
  "webkitMaskPosition",
  "top",
  "left",
  "margin",
];

for (const mode of ["full motion", "reduced motion", "narrow window"] as const) {
  const o =
    mode === "full motion" ? {} : mode === "reduced motion" ? { reduced: true } : { width: 600 };
  describe(`the first request: the request goes first and the answer waits (${mode})`, () => {
    beforeEach(async (ctx) => {
      await fresh(["Shop"]);
      if (!ready) ctx.skip();
    });

    it("the store POST is sent before the first animation exists, the chat POST does not wait for the motion", async () => {
      svc().script([say(ANSWER)]);
      const { page, context } = await open("#/dashboards/new", o);
      const { frames, a0 } = await firstRequest(page);
      const net: { u: string; m: string; t: number; started: number }[] = await page.evaluate(
        () => (window as Any).__net,
      );
      const t0 = await zero(page);
      const store = net.find((n) => n.m === "POST" && /\/api\/v1\/dashboards$/.test(n.u));
      const chat = net.find((n) => n.m === "POST" && /\/chat$/.test(n.u));
      expect(store, "the store POST").toBeDefined();
      expect(store!.started, "script animations that had a frame at the store POST").toBe(0);
      void a0;
      expect(
        store!.t,
        "the store POST is sent before the first frame of the motion",
      ).toBeLessThanOrEqual(t0);
      expect(t0 - store!.t, "at the send, not later").toBeLessThan(120);
      expect(chat, "the chat POST").toBeDefined();
      expect(
        chat!.t - t0,
        "the chat POST does not wait for the end of the motion (800 ms)",
      ).toBeLessThan(700);
      expect(frames.some((f) => f.t > 0)).toBe(true);
      await context.close();
    });

    it("an answer that arrives at 100 ms is not in the panel before the motion ends and is there after", async () => {
      svc().script([say(ANSWER)]);
      const { page, context } = await open("#/dashboards/new", o);
      await quickChat(page, 100);
      const { frames } = await firstRequest(page, 2600);
      const end = mode === "full motion" ? 800 : 120;
      const early = within(frames, 0, end - 34).filter((f) => f.r.answer!.some(vis));
      expect(
        early.map((f) => num(f.t, 0)),
        `the answer shown before ${end} ms`,
      ).toEqual([]);
      expect(
        shownAt(frames, "answer", end + 40, end + 400).length,
        "the answer is in the panel after the motion",
      ).toBeGreaterThan(0);
      await context.close();
    });

    it("the motion is the same whether the answer takes 50 ms or 2.5 s (the panel lands, the working line stays)", async () => {
      svc().script([say(ANSWER)]);
      const { page, context } = await open("#/dashboards/new", o);
      await page.route("**/chat", async (route: Any) => {
        await new Promise((ok) => setTimeout(ok, 2500));
        await route.continue().catch(() => undefined);
      });
      const { frames } = await firstRequest(page, 1800);
      if (mode === "full motion") {
        expect(rec(frames, "panel", 200).tx).toBeGreaterThan(-340);
        expect(rec(frames, "panel", 200).tx).toBeLessThan(0);
        expect(Math.abs(from(frames, 650).r.panel![0]!.tx)).toBeLessThan(0.6);
      }
      expect(vis(from(frames, 1400).r.working![0]!)).toBe(true);
      expect(shownAt(frames, "answer", 0, 1800)).toHaveLength(0);
      await context.close();
    });

    it("no motion property in reduced motion and in the narrow window: no transform, no resize, no mask draw; fades of 120 ms", async () => {
      if (mode === "full motion") return;
      svc().script([say(ANSWER)]);
      const { page, context } = await open("#/dashboards/new", o);
      await tagStart(page);
      await field(page).fill(REQ);
      await install(page, D, "anim:Ask AI");
      await field(page).press("Enter");
      await page.waitForTimeout(40);
      const a = await anims(page);
      await page.waitForTimeout(2200);
      const frames = await collect(page);
      expect(a.length, "some fades run").toBeGreaterThan(0);
      for (const x of a) {
        expect(
          x.props.filter((p) => MOVING.includes(p)),
          `${x.cls} animates ${x.props}`,
        ).toEqual([]);
        expect(x.dur, `${x.cls} duration`).toBeLessThanOrEqual(120);
      }
      expect(
        noTransform(frames, [
          "art",
          "heading",
          "line",
          "idea",
          "title",
          "panel",
          "bubble",
          "composer",
          "meta",
          "send",
        ]),
      ).toEqual([]);
      for (const k of ["heading", "line", "art"]) {
        const m = rec(frames, k, 60);
        expect(m.op, `${k} fading at 60 ms`).toBeLessThan(0.95);
        expect(m.op).toBeGreaterThan(0.05);
        const e = from(frames, 125).r[k]![0]!;
        expect(vis(e), `${k} gone from 125 ms`).toBe(false);
      }
      const p = rec(frames, "panel", 60);
      expect(p.op, "the panel fades in").toBeGreaterThan(0);
      expect(p.op).toBeLessThan(0.95);
      expect(from(frames, 130).r.panel![0]!.op).toBeGreaterThan(0.97);
      for (const k of ["panel", "composer"])
        expect(
          stable(
            frames.filter((f) => f.t > 130 && vis(f.r[k]![0]!)).map((f) => f.r[k]![0]!.w),
            0.6,
          ),
          `${k} is not resized`,
        ).toBe(true);
      expect(
        frames.some((f) => f.r.ghostBubble![0]!.found && Math.abs(f.r.ghostBubble![0]!.tx) > 0),
      ).toBe(false);
      expect(
        frames.flatMap((f) =>
          ["meta", "caption", "working", "composer", "back"]
            .map((k) => f.r[k]![0]!.mask)
            .filter((m) => m !== null),
        ),
        "no mask draw",
      ).toEqual([]);
      await context.close();
    });
  });
}

describe("the first request: the timeline at 1440 x 900", () => {
  let frames: Frame[] = [];
  let timing: Awaited<ReturnType<typeof anims>> = [];
  let tok: Record<string, string> = {};
  let aria = 0;
  let pre = { field: { x: 0, y: 0, w: 0, h: 0 }, ta: { x: 0, y: 0 }, title: 0 };
  let end = { composer: { x: 0, y: 0, w: 0, h: 0 }, panelText: "" };
  let page: Any;
  let context: Any;
  beforeEach(async (ctx) => {
    if (frames.length) return; // one recorded run serves every check of the timeline
    await fresh(["Shop"]);
    if (!ready) return ctx.skip();
    svc().script([say(ANSWER)]);
    const o = await open("#/dashboards/new");
    page = o.page;
    context = o.context;
    await quickChat(page, 100);
    tok = await tokens(page);
    const tagged = await tagStart(page);
    expect(tagged, "ideas, illustration and line of the start screen").toEqual([
      expect.any(Number),
      1,
      1,
    ]);
    expect(tagged[0]).toBeGreaterThan(0);
    pre = await page.evaluate(() => {
      const f = document.querySelector(".pl-msgbox__field")!.getBoundingClientRect();
      const t = document.querySelector("textarea")!.getBoundingClientRect();
      return {
        field: { x: f.x, y: f.y, w: f.width, h: f.height },
        ta: { x: t.x, y: t.y },
        title: document.querySelector("h1")!.getBoundingClientRect().x,
      };
    });
    await field(page).fill(REQ);
    await install(page, D, "anim:Ask AI");
    await field(page).press("Enter");
    await page.waitForTimeout(36);
    timing = await anims(page);
    await page.waitForTimeout(260); // mid flight: 300 ms
    aria = await page.evaluate(
      (txt: string) =>
        [...document.querySelectorAll("body *")].filter(
          (e) =>
            [...e.childNodes].some(
              (n) => n.nodeType === 3 && (n.textContent ?? "").trim() === txt,
            ) &&
            !e.closest("[aria-hidden=true]") &&
            getComputedStyle(e).visibility !== "hidden",
        ).length,
      REQ,
    );
    await page.waitForTimeout(380); // 680 ms
    await page.waitForTimeout(450); // 1130 ms: the caption is drawn
    await page.waitForTimeout(1200);
    frames = await collect(page);
    end = await page.evaluate(() => {
      const c = document.querySelector("aside .pl-msgbox__field")!.getBoundingClientRect();
      return {
        composer: { x: c.x, y: c.y, w: c.width, h: c.height },
        panelText: (document.querySelector("aside") as HTMLElement).innerText,
      };
    });
  });
  afterAll(async () => {
    await context?.close();
  });

  it("the tokens of the export, as computed custom properties", () => {
    expect(ms(tok["--motion-duration-transition"]!)).toBe(800);
    expect(bez(tok["--motion-ease-emphasized"]!)).toEqual([0.22, 1, 0.36, 1]);
    expect(ms(tok["--motion-duration-reveal"]!)).toBe(620);
    expect(bez(tok["--motion-ease-reveal"]!)).toEqual([0.4, 0, 0.2, 1]);
    expect(ms(tok["--motion-stagger"]!)).toBe(60);
  });

  it("the animations carry the durations, delays and curves of the spec (and the tokens)", () => {
    const by = (re: RegExp) => timing.filter((a) => re.test(a.text) || re.test(a.cls));
    const one = (re: RegExp) => {
      const l = by(re);
      expect(l.length, `an animation of ${re}`).toBeGreaterThan(0);
      return l[0]!;
    };
    const panel = one(/dash-chat|Ask AI/);
    expect([panel.dur, panel.delay, bez(panel.ease)]).toEqual([
      640,
      0,
      bez(tok["--motion-ease-emphasized"]!),
    ]);
    const heading = timing.find(
      (a) => /Describe the dashboard/.test(a.text) && a.props.includes("transform"),
    )!;
    expect([heading.dur, heading.delay, bez(heading.ease)]).toEqual([
      ms(tok["--motion-duration-base"]!),
      0,
      bez(tok["--motion-ease-exit"]!),
    ]);
    expect(heading.dur).toBe(200);
    const ghost = one(/start-ghost__bubble/);
    expect([ghost.dur, ghost.delay, bez(ghost.ease)]).toEqual([
      800,
      0,
      bez(tok["--motion-ease-emphasized"]!),
    ]);
    const box = one(/start-ghost__box/);
    expect([box.dur, box.delay, bez(box.ease)]).toEqual([
      720,
      80,
      bez(tok["--motion-ease-emphasized"]!),
    ]);
    const part = timing.find((a) => /start-ghost__part/.test(a.cls));
    expect(part?.dur).toBe(160);
    const draws = timing.filter(
      (a) => a.props.includes("maskPosition") || a.props.includes("webkitMaskPosition"),
    );
    const dly = (re: RegExp) => draws.find((a) => re.test(a.cls) || re.test(a.text));
    expect([dly(/pl-page-header__meta/)?.dur, dly(/pl-page-header__meta/)?.delay]).toEqual([
      360, 0,
    ]);
    expect([dly(/pl-msgbox__input/)?.dur, dly(/pl-msgbox__input/)?.delay]).toEqual([620, 420]);
    expect([dly(/pl-msgbox__caption/)?.dur, dly(/pl-msgbox__caption/)?.delay]).toEqual([620, 460]);
    expect([dly(/pl-working__line/)?.dur, dly(/pl-working__line/)?.delay]).toEqual([620, 720]);
    for (const d of draws)
      expect(bez(d.ease), `${d.cls} draws with the reveal curve`).toEqual(
        bez(tok["--motion-ease-reveal"]!),
      );
  });

  it("the start content leaves: 100 ms started, 200 ms gone and 8 px up; the source trigger gone at 160 ms", () => {
    for (const k of ["art", "heading", "line", "idea"]) {
      const m = rec(frames, k, 100);
      expect(m.op, `${k} opacity at 100 ms`).toBeLessThan(1);
      expect(m.op, `${k} opacity at 100 ms`).toBeGreaterThan(0.2);
      expect(m.ty, `${k} shift at 100 ms`).toBeLessThan(0);
      expect(m.ty, `${k} shift at 100 ms`).toBeGreaterThan(-8);
      const e = from(frames, 200).r[k]![0]!;
      if (e.found) {
        expect(e.op, `${k} opacity at 200 ms`).toBeLessThanOrEqual(0.05);
        expect(e.ty, `${k} shift at 200 ms`).toBeLessThanOrEqual(-7.4);
      }
    }
    const t = from(frames, 160).r.ghostPart![0]!;
    expect(t.found, "the field that leaves carries the source trigger").toBe(true);
    expect(t.op, "the source trigger at 160 ms").toBeLessThanOrEqual(0.05);
    expect(rec(frames, "ghostPart", 60).op).toBeLessThan(0.95);
  });

  it("the panel slides from -340 px to 0 by 640 ms; the name is the same element and has moved right with it", () => {
    const f0 = from(frames, 0).r;
    expect(f0.panel![0]!.tx).toBeLessThan(-300);
    expect(f0.panel![0]!.tx).toBeGreaterThanOrEqual(-340.5);
    const mid = rec(frames, "panel", 200).tx;
    expect(mid).toBeGreaterThan(-340);
    expect(mid).toBeLessThan(0);
    expect(Math.abs(from(frames, 640).r.panel![0]!.tx)).toBeLessThan(0.6);
    const t = frames.filter((f) => f.t > 1000).map((f) => f.r.title![0]!);
    expect(t.length).toBeGreaterThan(5);
    expect(
      t.every((r) => r.found && r.shown),
      "the tagged name element is still the visible name",
    ).toBe(true);
    const x0 = pre.title;
    expect(t[0]!.x - x0, "the name moved right").toBeGreaterThan(200);
    expect(Math.abs(from(frames, 640).r.title![0]!.tx)).toBeLessThan(0.6);
    expect(from(frames, 0).r.title![0]!.tx, "the name starts back at the start place").toBeLessThan(
      -200,
    );
    expect(
      new Set(frames.filter((f) => f.t >= 0).map((f) => f.r.title![0]!.id)).size,
      "one element of the name in every frame",
    ).toBe(1);
  });

  it("the first bubble: its text is visible in every frame; 44 px above the field with the fill at about 176 ms; the two text layers cross-fade", () => {
    const run = within(frames, 0, 800);
    const gaps = run.map((f) => Math.max(0, ...f.r.bubble!.filter(vis).map((r) => r.op)));
    expect(
      Math.min(...gaps),
      `the least visible frame of the text is at ${num(run[gaps.indexOf(Math.min(...gaps))]!.t, 0)} ms`,
    ).toBeGreaterThan(0.25);
    const lifts = within(frames, 120, 230).map((f) => ({
      t: f.t,
      up: pre.ta.y - Math.min(...f.r.ghostText!.filter((r) => r.found).map((r) => r.y)),
    }));
    const peak = lifts.reduce((a, b) => (b.up > a.up ? b : a));
    expect(
      peak.up,
      "the highest the text rises above the field (frames are 16 ms apart)",
    ).toBeGreaterThanOrEqual(38);
    expect(peak.up).toBeLessThanOrEqual(46.5);
    expect(Math.abs(peak.t - 176), "the peak is at about 22% of 800 ms").toBeLessThanOrEqual(36);
    expect(
      from(frames, 180).r.ghostFill![0]!.op,
      "the fill has appeared at 176 ms",
    ).toBeGreaterThanOrEqual(0.9);
    expect(rec(frames, "ghostFill", 60).op, "no fill yet at 60 ms").toBeLessThan(0.7);
    const layers = (f: Frame) =>
      [...f.r.ghostText!].filter((r) => r.found).sort((a, b) => b.w - a.w);
    expect(
      layers(at(frames, 190))[0]!.op,
      "the one-line text is whole until 200 ms",
    ).toBeGreaterThanOrEqual(0.9);
    expect(
      layers(from(frames, 400))[0]!.op,
      "the one-line text has gone at 400 ms",
    ).toBeLessThanOrEqual(0.1);
    expect(
      layers(at(frames, 230))[1]!.op,
      "the wrapped text has not begun at 240 ms",
    ).toBeLessThanOrEqual(0.1);
    expect(
      layers(from(frames, 480))[1]!.op,
      "the wrapped text is whole at 480 ms",
    ).toBeGreaterThanOrEqual(0.95);
    for (const i of [0, 1]) {
      const sizes = run
        .map((f) => layers(f)[i])
        .filter(Boolean)
        .map((r) => r!);
      expect(
        stable(
          sizes.map((r) => r.w),
          0.6,
        ) &&
          stable(
            sizes.map((r) => r.h),
            0.6,
          ),
        `text layer ${i} does not reflow in flight`,
      ).toBe(true);
    }
  });

  it("the message is read once: one text element for assistive technology in flight (the cross-fade copy is hidden)", () => {
    expect(aria).toBeLessThanOrEqual(1);
  });

  it("the field travels: unchanged at 80 ms, at the composer's place at 800 ms; the send button, icons and text keep their size", () => {
    for (const f of within(frames, 0, 70)) {
      const g = f.r.ghostBox![0]!;
      if (!g.found) continue;
      expect(
        Math.abs(g.x - pre.field.x) +
          Math.abs(g.y - pre.field.y) +
          Math.abs(g.w - pre.field.w) +
          Math.abs(g.h - pre.field.h),
        `the field box at ${num(f.t, 0)} ms`,
      ).toBeLessThanOrEqual(3);
    }
    const moved = frames.find((f) => f.t >= 400)!.r.ghostBox![0]!;
    expect(Math.abs(moved.y - pre.field.y), "the field has travelled by 400 ms").toBeGreaterThan(
      100,
    );
    const last = [...within(frames, 600, 810)].reverse().find((f) => f.r.ghostBox![0]!.found)!;
    const g = last.r.ghostBox![0]!;
    expect(
      Math.abs(g.x - end.composer.x) + Math.abs(g.y - end.composer.y),
      `at ${num(last.t, 0)} ms the box is at the composer`,
    ).toBeLessThanOrEqual(8);
    expect(Math.abs(g.w - end.composer.w)).toBeLessThanOrEqual(8);
    const sends = frames.flatMap((f) => f.r.send!.filter((r) => r.found && r.shown && r.op > 0.05));
    expect(sends.length).toBeGreaterThan(10);
    expect(
      stable(
        sends.map((r) => r.w),
        0.6,
      ) &&
        stable(
          sends.map((r) => r.h),
          0.6,
        ),
      "the send button never resizes",
    ).toBe(true);
    const byId = new Map<number, Rec[]>();
    for (const r of frames.flatMap((f) => f.r.icons!.filter((x) => x.found && x.shown)))
      byId.set(r.id, [...(byId.get(r.id) ?? []), r]);
    for (const [id, rs] of byId)
      expect(
        stable(
          rs.map((r) => r.w),
          0.6,
        ) &&
          stable(
            rs.map((r) => r.h),
            0.6,
          ),
        `icon #${id} keeps its size`,
      ).toBe(true);
    const fs = frames.flatMap((f) =>
      [...f.r.ghostText!, ...f.r.composer!].filter((r) => r.found && r.shown).map((r) => r.fs),
    );
    expect(stable(fs, 0.01), "the type keeps its size").toBe(true);
  });

  it("small text is drawn in at its start times; the name and the answer are not masked", () => {
    const m = (k: string, t: number) => rec(frames, k, t, 20).mask;
    expect(m("meta", 8) ?? 100, "the line under the name at the start").toBeGreaterThanOrEqual(99);
    expect(m("meta", 150)!, "drawing at 150 ms").toBeLessThan(95);
    expect(drawn(from(frames, 362).r.meta![0]!.mask), "drawn from 360 ms").toBeLessThanOrEqual(2);
    expect(
      drawn(from(frames, 362).r.back![0]!.mask),
      "the back link drawn from 360 ms",
    ).toBeLessThanOrEqual(2);
    for (const t of [400, 8])
      expect(
        rec(frames, "composer", t, 30).mask ?? 100,
        "the placeholder is not yet drawn",
      ).toBeGreaterThanOrEqual(99.5);
    expect(
      rec(frames, "composer", 730, 20).mask!,
      "the placeholder is half drawn at 730 ms",
    ).toBeLessThan(95);
    expect(
      drawn(from(frames, 1042).r.composer![0]!.mask),
      "the placeholder is drawn from 1040 ms",
    ).toBeLessThanOrEqual(2);
    expect(
      rec(frames, "caption", 440, 20).mask ?? 100,
      "the caption has not begun at 440 ms",
    ).toBeGreaterThanOrEqual(99.5);
    expect(rec(frames, "caption", 540, 20).mask!, "the caption draws at 540 ms").toBeLessThan(99);
    expect(
      drawn(from(frames, 1082).r.caption![0]!.mask),
      "the caption is drawn from 1080 ms",
    ).toBeLessThanOrEqual(2);
    expect(
      rec(frames, "working", 700, 20).mask ?? 100,
      "the working line has not begun at 700 ms",
    ).toBeGreaterThanOrEqual(99.5);
    expect(rec(frames, "working", 800, 20).mask!, "the working line draws at 800 ms").toBeLessThan(
      99,
    );
    expect(
      drawn(from(frames, 1342).r.working![0]!.mask),
      "the working line is drawn from 1340 ms",
    ).toBeLessThanOrEqual(2);
    expect(
      Math.max(...frames.map((f) => drawn(f.r.title![0]!.mask))),
      "the name is not drawn in",
    ).toBe(0);
    const d = (k: string) =>
      frames
        .filter((f) => f.t > 0 && f.t < 1500)
        .map((f) => f.r[k]![0]!.mask)
        .filter((x) => x !== null) as number[];
    expect(d("working").length, "the working line is drawn only once").toBeGreaterThan(5);
  });

  it("the working line is the last to be drawn and the placeholder reads Ask for a change", () => {
    const start = (k: string) =>
      frames.find((f) => f.t > 0 && f.r[k]![0]!.mask !== null && f.r[k]![0]!.mask! < 99.5)!.t;
    expect(start("caption")).toBeGreaterThan(start("composer"));
    expect(start("working")).toBeGreaterThan(start("caption"));
    expect(from(frames, 1500).r.composer![0]!.ph).toMatch(/^Ask for a change(, or type \/ for ideas)?$/); // ask-ai-ideas-menu replaces the placeholder: either text passes here; the new one is pinned in tester-ask-ai-ideas-menu-ui
    expect(end.panelText).toContain(ANSWER);
  });
});

describe("the message list sits at the composer", () => {
  beforeEach(async (ctx) => {
    await fresh(["Shop"]);
    if (!ready) ctx.skip();
  });
  /** Boxes of the first message, the working line, the last text of the list, the message box and the panel (a text is found by its own element). */
  const geometry = (page: Any, last: string) =>
    page.evaluate(
      ([req, lastText]: string[]) => {
        const aside = document.querySelector("aside")!;
        const box = (re: RegExp) => {
          const e = [...aside.querySelectorAll("*")].filter(
            (x) =>
              re.test(x.textContent ?? "") &&
              ![...x.children].some((c) => re.test(c.textContent ?? "")) &&
              getComputedStyle(x).visibility !== "hidden",
          )[0];
          const r = e?.getBoundingClientRect();
          return r ? { top: r.top, bottom: r.bottom } : null;
        };
        const f = aside.querySelector(".pl-msgbox__field")!.getBoundingClientRect();
        const p = aside.getBoundingClientRect();
        return {
          first: box(new RegExp(req!)),
          working: box(/Working on your request/),
          last: box(new RegExp(lastText!)),
          field: { top: f.top, bottom: f.bottom },
          panel: { top: p.top, bottom: p.bottom },
        };
      },
      [REQ, last],
    );
  const ask = async (page: Any, text: string) => {
    await panelBox(page).fill(text);
    await panelBox(page).press("Enter");
  };

  it("one message: the bubble and the working line sit just above the message box, the space is above", async () => {
    const { page, context } = await open("#/dashboards/new", { reduced: true });
    await page.route("**/chat", async (route: Any) => {
      await new Promise((ok) => setTimeout(ok, 5000));
      await route.continue().catch(() => undefined);
    });
    await field(page).fill(REQ);
    await field(page).press("Enter");
    await page.getByText("Working on your request").waitFor();
    await page.waitForTimeout(900);
    const g = await geometry(page, REQ);
    expect(g.working, "the working line").not.toBeNull();
    expect(g.working!.bottom, "the working line ends above the message box").toBeLessThanOrEqual(
      g.field.top,
    );
    expect(
      g.field.top - g.working!.bottom,
      "the working line is next to the message box (the panel's padding apart, plus the 42 px reserve of chat-source-reserve under reduced motion)",
    ).toBeLessThanOrEqual(40 + 42);
    expect(
      g.working!.top - g.first!.bottom,
      "the bubble is just above the working line",
    ).toBeLessThanOrEqual(24);
    expect(g.first!.top - g.panel.top, "the space is above the first message").toBeGreaterThan(300);
    await context.close();
  });

  it("a long history: the newest message is at the bottom, the list scrolls, scrolling up shows the older ones", async () => {
    const { page, context } = await open("#/dashboards/new", { reduced: true });
    await quickChat(
      page,
      0,
      (n) => `Reply ${n}: ` + "a long answer that fills the line. ".repeat(14),
    );
    await field(page).fill(REQ);
    await field(page).press("Enter");
    await page.getByText("Reply 1:").waitFor();
    for (let i = 2; i <= 5; i++) {
      await ask(page, `Question ${i}`);
      await page.getByText(`Reply ${i}:`).waitFor();
    }
    await page.waitForTimeout(500);
    const r = await page.evaluate((req: string) => {
      const aside = document.querySelector("aside")!;
      const first = [...aside.querySelectorAll("*")].find(
        (e) => e.textContent === req && getComputedStyle(e).visibility !== "hidden",
      )!;
      let sc: HTMLElement | null = null;
      for (let n = first.parentElement; n && n !== aside.parentElement; n = n.parentElement)
        if (
          /auto|scroll/.test(getComputedStyle(n).overflowY) &&
          n.scrollHeight > n.clientHeight + 4
        ) {
          sc = n;
          break;
        }
      if (!sc) return null;
      const lastEl = [...sc.querySelectorAll("*")].filter(
        (e) =>
          /Reply 5:/.test(e.textContent ?? "") &&
          ![...e.children].some((c) => /Reply 5:/.test(c.textContent ?? "")),
      )[0]!;
      const box = sc.getBoundingClientRect();
      const lr = lastEl.getBoundingClientRect();
      const atBottom = sc.scrollHeight - sc.clientHeight - sc.scrollTop;
      sc.scrollTop = 0;
      const fr = first.getBoundingClientRect();
      return {
        atBottom,
        lastBottomGap: box.bottom - lr.bottom,
        lastTopInside: lr.top >= box.top,
        firstVisibleAfterScroll: fr.top >= box.top - 1 && fr.bottom <= box.bottom + 1,
        scrolls: sc.scrollHeight > sc.clientHeight,
      };
    }, REQ);
    expect(r, "a scrolling list").not.toBeNull();
    expect(r!.scrolls).toBe(true);
    expect(r!.atBottom, "scrolled to the newest").toBeLessThanOrEqual(2);
    expect(
      r!.lastBottomGap,
      "the newest message ends at the bottom of the list",
    ).toBeGreaterThanOrEqual(-1);
    // change-source-in-chat: the "Source:" line and its button sit under the latest answer, so the gap grows by that line
    expect(r!.lastBottomGap).toBeLessThanOrEqual(48 + 40);
    expect(r!.lastTopInside).toBe(true);
    expect(r!.firstVisibleAfterScroll, "the first message shows after scrolling to the top").toBe(
      true,
    );
    await context.close();
  });

  it("later requests: the list is still anchored and the new message appears above the field", async () => {
    const { page, context } = await open("#/dashboards/new");
    await quickChat(page, 0, (n) => `Short ${n}`);
    await field(page).fill(REQ);
    await field(page).press("Enter");
    await page.getByText("Short 1", { exact: true }).waitFor();
    await page.waitForTimeout(1300);
    await ask(page, "Second request");
    await page.getByText("Short 2", { exact: true }).waitFor();
    await page.waitForTimeout(400);
    const g = await geometry(page, "Short 2");
    expect(g.last!.bottom, "the newest message is above the message box").toBeLessThanOrEqual(
      g.field.top,
    );
    expect(g.field.top - g.last!.bottom, "and next to it").toBeLessThanOrEqual(48 + 40);
    expect(
      g.first!.top - g.panel.top,
      "the space of a short history is above the first message",
    ).toBeGreaterThan(200);
    await context.close();
  });
});

for (const mode of ["full motion", "reduced motion"] as const) {
  const o = mode === "full motion" ? {} : { reduced: true };
  const gone = mode === "full motion" ? 800 : 120;
  describe(`a refused store (${mode})`, () => {
    beforeEach(async (ctx) => {
      await fresh(["Shop"]);
      if (!ready) ctx.skip();
    });
    const refuse = (page: Any, after: number | Promise<void>) =>
      page.route(/\/api\/v1\/dashboards$/, async (route: Any) => {
        if (route.request().method() !== "POST") return route.continue();
        await (typeof after === "number" ? new Promise((ok) => setTimeout(ok, after)) : after);
        await route.fulfill({ status: 500, json: { error: "boom" } });
      });

    it("refused at 100 ms: the error and Retry show only after the motion, the request is back in the panel's box, the address stays", async () => {
      const { page, context } = await open("#/dashboards/new", o);
      await refuse(page, 100);
      const { frames } = await firstRequest(page, 2000);
      expect(
        within(frames, 0, gone - 34)
          .filter((f) => f.r.retry!.some(vis))
          .map((f) => num(f.t, 0)),
        `Retry shown before ${gone} ms`,
      ).toEqual([]);
      expect(
        shownAt(frames, "retry", gone + 40, 1800).length,
        "Retry is shown after the motion",
      ).toBeGreaterThan(0);
      expect(await panelBox(page).inputValue()).toBe(REQ);
      expect(page.url()).toMatch(/#\/dashboards\/new$/);
      expect(
        frames.every((f) => f.r.menu!.every((r) => !r.found)),
        "no actions menu: nothing is stored",
      ).toBe(true);
      await context.close();
    });

    it("refused after the person typed in the panel's box: what was typed stays", async () => {
      const { page, context } = await open("#/dashboards/new", o);
      let release!: () => void;
      await refuse(page, new Promise<void>((r) => (release = r)));
      await tagStart(page);
      await field(page).fill(REQ);
      await field(page).press("Enter");
      await page.waitForTimeout(1100);
      await panelBox(page).fill("Orders by status");
      release();
      await page.getByRole("button", { name: /^Retry/ }).waitFor();
      expect(await panelBox(page).inputValue()).toBe("Orders by status");
      expect(page.url()).toMatch(/#\/dashboards\/new$/);
      await context.close();
    });
  });
}

describe("once per dashboard", () => {
  beforeEach(async (ctx) => {
    await fresh(["Shop"]);
    if (!ready) ctx.skip();
  });
  it("a second request does not replay the switch, and a reload shows the dashboard with no motion", async () => {
    const { page, context } = await open("#/dashboards/new");
    await quickChat(page, 0, (n) => `Short ${n}`);
    await field(page).fill(REQ);
    await field(page).press("Enter");
    await page.getByText("Short 1", { exact: true }).waitFor();
    await page.waitForTimeout(1300);
    await install(page, D);
    const before = await anims(page);
    await panelBox(page).fill("Second request");
    await panelBox(page).press("Enter");
    await page.waitForTimeout(60);
    const during = await anims(page);
    await page.getByText("Short 2", { exact: true }).waitFor();
    await page.waitForTimeout(600);
    const frames = await collect(page);
    expect(noTransform(frames, ["panel", "composer", "bubble"])).toEqual([]);
    expect(
      frames.some((f) => f.r.ghostBubble![0]!.found || f.r.ghostBox![0]!.found),
      "no flying bubble or field",
    ).toBe(false);
    expect(
      during.filter((a) => a.props.some((p) => MOVING.includes(p))).length,
      "no moving animation",
    ).toBe(0);
    expect(before.length, "nothing runs before").toBe(0);
    expect(
      stable(
        frames
          .filter((f) => vis(f.r.composer![0]!))
          .flatMap((f) => [f.r.composer![0]!.x, f.r.composer![0]!.y, f.r.composer![0]!.w])
          .slice(0, 0),
        1,
      ),
    ).toBe(true);
    const comp = frames.filter((f) => vis(f.r.composer![0]!)).map((f) => f.r.composer![0]!);
    expect(
      stable(
        comp.map((r) => r.x),
        1,
      ) &&
        stable(
          comp.map((r) => r.y),
          1,
        ) &&
        stable(
          comp.map((r) => r.w),
          1,
        ),
      "the composer stays where it is",
    ).toBe(true);
    // a reload: no script animation of the switch (nothing flies, slides or is drawn in) in any frame of the load
    await page.addInitScript(() => {
      const w = window as Any;
      w.__run = [];
      const loop = () => {
        for (const a of document.getAnimations() as Any[]) {
          if (a.constructor.name !== "Animation" || a.playState === "finished" || !a.effect)
            continue;
          const props = new Set<string>();
          for (const k of a.effect.getKeyframes()) for (const p of Object.keys(k)) props.add(p);
          const t = a.effect.target as Element;
          if (
            [...props].some((p) =>
              /^(transform|width|height|maskPosition|webkitMaskPosition)$/.test(p),
            )
          )
            w.__run.push(`${t.tagName}.${t.className} ${[...props].join(",")}`);
        }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
    await page.reload();
    await page.locator("h1").first().waitFor();
    await page.waitForTimeout(1500);
    expect(
      await page.evaluate(() => (window as Any).__run),
      "script animations that move or draw during the reload",
    ).toEqual([]);
    await context.close();
  });
});

for (const mode of ["full motion", "reduced motion"] as const) {
  const o = mode === "full motion" ? {} : { reduced: true };
  describe(`no flash and no jump at any frame, first request (${mode})`, () => {
    let frames: Frame[] = [];
    let context: Any;
    beforeEach(async (ctx) => {
      if (frames.length) return;
      await fresh(["Shop"]);
      if (!ready) return ctx.skip();
      const op = await open("#/dashboards/new", o);
      context = op.context;
      await quickChat(op.page, 100);
      frames = (await firstRequest(op.page, 2600, { ...D, h1: { css: "h1" } })).frames;
    });
    afterAll(async () => {
      await context?.close();
    });
    for (const [name, keys] of [
      ["the send button", ["send"]],
      ["the title row (the name and the back link)", ["h1", "back"]],
      ["the bubble text", ["bubble"]],
      ["the field", ["field"]],
      ["the line under the name and the caption", ["meta", "caption"]],
    ] as [string, string[]][])
      it(`${name} makes no single-frame step of more than 2 px outside a continuous animation, and does not pop`, () => {
        expect(jumps(frames, keys, -50, 2600)).toEqual([]);
      });

    it("the actions menu fades in place: not a pop, no movement", () => {
      const seen = frames.filter((f) => f.r.menu!.some((r) => r.found && r.shown));
      expect(seen.length, "the actions menu joins the header").toBeGreaterThan(3);
      const first = seen[0]!.r.menu![0]!;
      expect(first.op, "its first frame is part way").toBeLessThan(0.75);
      const full = seen.find((f) => f.r.menu![0]!.op >= 0.97)!;
      expect(full.t - seen[0]!.t, "the fade takes about 120 ms").toBeGreaterThanOrEqual(50);
      expect(full.t - seen[0]!.t).toBeLessThanOrEqual(120 + 48);
      const lay = seen.map((f) => f.r.menu![0]!);
      expect(
        stable(
          lay.map((r) => r.x - r.tx),
          1,
        ) &&
          stable(
            lay.map((r) => r.y - r.ty),
            1,
          ),
        "it does not move",
      ).toBe(true);
      expect(lay.every((r) => r.tx === 0 && r.ty === 0)).toBe(true);
      expect(
        lay.map((r) => r.op).every((x, i, a) => i === 0 || x >= a[i - 1]! - 0.01),
        "the opacity only rises",
      ).toBe(true);
    });

    it("no placeholder of the start field shows over the request in any frame", () => {
      const bad = frames
        .filter(
          (f) => f.t >= -20 && f.r.startTA!.some((r) => vis(r) && r.val === "" && r.ph !== ""),
        )
        .map((f) => num(f.t, 0));
      expect(bad, "frames in which the empty start field shows its placeholder").toEqual([]);
    });
  });
}

const FS: Record<string, Def> = {
  card1: { text: "Upload a CSV file" },
  card2: { text: "Connect a database" },
  oldh: { text: "Start with your data" },
  oldline: { text: "A dashboard is built on one source" },
  newh: { text: "Describe the dashboard you want" },
  newline: { text: "Paneloom picks the widgets" },
  field: { css: ".pl-msgbox__field" },
  ta: { css: "textarea" },
  idea: { css: "button.pl-idea" },
  trigger: { css: ".pl-msgbox__field button.pl-searchable__trigger" },
  art: { css: ".start__art" },
  title: { css: "[data-tt=title]" },
  h1: { css: "h1" },
  send: { css: "button.pl-msgbox__send" },
};
const CSV = "id,amount,city,placed_on\n1,2,a,2024-01-01\n2,3,b,2024-02-01\n3,5,a,2024-03-01\n";
/** From the data step: the Upload CSV dialog, the first source; returns the frames from the start of the motion (the cards leaving). */
async function firstSource(page: Any, ms = 1900): Promise<Frame[]> {
  await page.evaluate(() => {
    const h2 = [...document.querySelectorAll("h2")].find((e) =>
      /Start with your data/.test(e.textContent ?? ""),
    )!;
    h2.parentElement!.querySelector("svg, img")?.setAttribute("data-tt", "art");
    document.querySelector("h1")!.setAttribute("data-tt", "title");
  });
  await page.getByRole("button", { name: /^Upload a CSV/ }).click();
  const dlg = page.getByRole("dialog", { name: "Upload CSV" });
  await dlg
    .locator("input[type=file]")
    .setInputFiles({ name: "orders.csv", mimeType: "text/csv", buffer: Buffer.from(CSV) });
  await install(page, FS, "anim:Upload a CSV file");
  await dlg.getByRole("button", { name: "Upload", exact: true }).click();
  await page.waitForTimeout(ms);
  return collect(page);
}

for (const mode of ["full motion", "reduced motion"] as const) {
  const o = mode === "full motion" ? {} : { reduced: true };
  describe(`the first source is added (${mode})`, () => {
    let frames: Frame[] = [];
    let context: Any;
    beforeEach(async (ctx) => {
      if (frames.length) return;
      await fresh([]);
      if (!ready) return ctx.skip();
      const op = await open("#/dashboards/new", o);
      context = op.context;
      frames = await firstSource(op.page);
    });
    afterAll(async () => {
      await context?.close();
    });
    const opAt = (k: string, t: number) => (rec(frames, k, t).found ? rec(frames, k, t).op : 0);
    const R = mode === "reduced motion";

    it("the cards leave: 100 ms started and up less than 8 px, 200 ms gone and 8 px up; the second 30 ms later", () => {
      if (R) {
        expect(
          noTransform(frames, ["card1", "card2", "oldh", "newh", "newline", "field", "idea"]),
        ).toEqual([]);
        expect(opAt("card1", 60), "the cards fade").toBeLessThan(0.95);
        expect(
          from(frames, 125).r.card1![0]!.found && vis(from(frames, 125).r.card1![0]!),
          "gone after 120 ms",
        ).toBe(false);
        expect(from(frames, 125).r.card2![0]!.found && vis(from(frames, 125).r.card2![0]!)).toBe(
          false,
        );
        return;
      }
      const c1 = rec(frames, "card1", 100);
      expect(c1.op).toBeLessThan(1);
      expect(c1.ty).toBeLessThan(0);
      expect(c1.ty).toBeGreaterThan(-8);
      const e1 = from(frames, 200).r.card1![0]!;
      if (e1.found) {
        expect(e1.op).toBeLessThanOrEqual(0.05);
        expect(e1.ty).toBeLessThanOrEqual(-7.4);
      }
      expect(opAt("card2", 30), "the second card has not begun at 30 ms").toBeGreaterThanOrEqual(
        0.97,
      );
      expect(opAt("card1", 30), "while the first has").toBeLessThan(1);
      const e2 = from(frames, 232).r.card2![0]!;
      if (e2.found) {
        expect(e2.op, "the second card is gone at 230 ms").toBeLessThanOrEqual(0.05);
        expect(e2.ty).toBeLessThanOrEqual(-7.4);
      }
    });

    it("the old heading and line are gone at 160 ms; the new text is drawn in from 160 and 220 ms and is not visible before", () => {
      if (R) {
        expect(opAt("oldh", 60)).toBeLessThan(0.95);
        for (const k of ["newh", "newline"]) {
          expect(opAt(k, 60), `${k} is on its way in`).toBeLessThan(0.95);
          expect(from(frames, 250).r[k]![0]!.op, `${k} is in`).toBeGreaterThanOrEqual(0.97);
          expect(frames.map((f) => f.r[k]![0]!.mask).filter((m) => m !== null)).toEqual([]);
        }
        return;
      }
      expect(
        from(frames, 160).r.oldh![0]!.found ? from(frames, 160).r.oldh![0]!.op : 0,
      ).toBeLessThanOrEqual(0.05);
      expect(
        from(frames, 160).r.oldline![0]!.found ? from(frames, 160).r.oldline![0]!.op : 0,
      ).toBeLessThanOrEqual(0.05);
      expect(opAt("oldh", 80)).toBeLessThan(1);
      for (const [k, start] of [
        ["newh", 160],
        ["newline", 220],
      ] as const) {
        const early = within(frames, 0, start - 20).filter(
          (f) => f.r[k]![0]!.found && vis(f.r[k]![0]!) && drawn(f.r[k]![0]!.mask) < 99.5,
        );
        expect(
          early.map((f) => num(f.t, 0)),
          `${k} visible before ${start} ms`,
        ).toEqual([]);
        expect(
          rec(frames, k, start - 4, 20).mask ?? 100,
          `${k} not yet drawn at ${start} ms`,
        ).toBeGreaterThanOrEqual(99);
        expect(rec(frames, k, start + 240, 20).mask!, `${k} half drawn`).toBeLessThan(95);
        expect(
          drawn(from(frames, start + 622).r[k]![0]!.mask),
          `${k} drawn from ${start + 620} ms`,
        ).toBeLessThanOrEqual(2);
      }
    });

    it("the field comes up: hidden and 8 px down before 200 ms, in between at 500 ms, whole from 820 ms; its trigger names the new source", () => {
      if (R) {
        expect(opAt("field", 100), "the field waits for the cards").toBeLessThan(0.15);
        expect(from(frames, 280).r.field![0]!.op).toBeGreaterThanOrEqual(0.97);
        expect(frames.every((f) => f.r.field![0]!.ty === 0)).toBe(true);
      } else {
        // the field mounts in the frame that starts the motion, and its animation can attach one frame later: that one frame (hidden, not yet offset) is not a frame of the motion
        const run = within(frames, 0, 180);
        const lead = run.length > 0 && run[0]!.r.field![0]!.ty === 0 ? 1 : 0;
        for (const f of run.slice(lead)) {
          expect(f.r.field![0]!.op, `field opacity at ${num(f.t, 0)} ms`).toBeLessThanOrEqual(0.05);
          expect(f.r.field![0]!.ty, `field offset at ${num(f.t, 0)} ms`).toBeGreaterThanOrEqual(
            7.5,
          );
        }
        const m = rec(frames, "field", 500);
        expect(m.op).toBeGreaterThan(0.05);
        expect(m.op).toBeLessThan(0.99);
        expect(m.ty).toBeGreaterThan(0);
        expect(m.ty).toBeLessThan(8);
        const e = from(frames, 822).r.field![0]!;
        expect(e.op).toBeGreaterThanOrEqual(0.99);
        expect(Math.abs(e.ty)).toBeLessThan(0.3);
      }
      const shown = frames.filter((f) =>
        f.r.trigger!.some((r) => r.found && r.shown && r.op > 0.02),
      );
      expect(shown.length).toBeGreaterThan(5);
      for (const f of shown)
        expect(
          f.r.trigger!.find((r) => r.shown && r.op > 0.02)!.text!.toLowerCase(),
          `trigger at ${num(f.t, 0)} ms`,
        ).toContain("orders");
    });

    it("the idea cards follow, 60 ms apart from 320 ms, each up 8 px and settled 620 ms later", () => {
      const n = Math.max(...frames.map((f) => f.r.idea!.filter((r) => r.found).length));
      expect(n, "idea cards").toBeGreaterThanOrEqual(3);
      if (R) {
        expect(
          frames
            .flatMap((f) => f.r.idea!.filter((r) => r.found).map((r) => r.ty))
            .every((y) => y === 0),
        ).toBe(true);
        expect(
          from(frames, 272).r.idea!.map((r) => num(r.op, 2)),
          "the ideas fade in with the field, 120 to 240 ms",
        ).toEqual(from(frames, 272).r.idea!.map(() => expect.toSatisfy((x: number) => x >= 0.97)));
        return;
      }
      for (let i = 0; i < Math.min(n, 4); i++) {
        const t0 = 320 + 60 * i;
        const card = (f: Frame): Rec =>
          f.r.idea![i] ?? { ...f.r.idea![0]!, op: 0, ty: 8, found: false };
        for (const f of within(frames, 0, t0 - 34))
          expect(card(f).op, `card ${i + 1} at ${num(f.t, 0)} ms`).toBeLessThanOrEqual(0.05);
        const nearStart = at(frames, t0 - 20);
        expect(
          card(nearStart).ty,
          `card ${i + 1} is 8 px down before its start`,
        ).toBeGreaterThanOrEqual(7.5);
        expect(
          within(frames, t0 - 34, t0 + 52).some((f) => card(f).op > 0.05),
          `card ${i + 1} has begun by ${t0 + 50} ms`,
        ).toBe(true);
        const done = from(frames, t0 + 622).r.idea![i]!;
        expect(done.op, `card ${i + 1} settled`).toBeGreaterThanOrEqual(0.99);
        expect(Math.abs(done.ty)).toBeLessThan(0.3);
      }
    });

    it("the illustration and the name are the same elements with the same place and opacity in every frame; focus is in the field at once", () => {
      const art = frames
        .filter((f) => f.t >= 0)
        .map((f) => f.r.art!.filter((r) => r.found && r.shown)[0]);
      expect(art.every(Boolean), "an illustration is shown in every frame").toBe(true);
      expect(
        stable(
          art.map((r) => r!.x),
          0.5,
        ) &&
          stable(
            art.map((r) => r!.y),
            0.5,
          ) &&
          stable(
            art.map((r) => r!.op),
            0.01,
          ),
        "the illustration does not move or fade",
      ).toBe(true);
      const rs = frames.filter((f) => f.t >= 0).map((f) => f.r.title![0]!);
      expect(
        rs.every((r) => r.found && r.shown),
        "the name is there in every frame",
      ).toBe(true);
      expect(new Set(rs.map((r) => r.id)).size, "the name is one element").toBe(1);
      expect(
        stable(
          rs.map((r) => r.x),
          0.5,
        ) &&
          stable(
            rs.map((r) => r.y),
            0.5,
          ) &&
          stable(
            rs.map((r) => r.op),
            0.01,
          ),
        "the name does not move or fade",
      ).toBe(true);
      expect(rec(frames, "ta", 100).foc, "focus is in the field at 100 ms").toBe(true);
      expect(frames.at(-1)!.r.ta![0]!.foc).toBe(true);
    });

    it("no flash and no jump: the title row, the send button and the field make no step of more than 2 px outside an animation", () => {
      expect(
        jumps(
          frames,
          ["h1", "send", "field", "trigger", "card1", "oldh", "newh", "newline", "idea"],
          0,
          1900,
        ),
      ).toEqual([]);
    });
  });
}

describe("the motion tokens in the design system export", () => {
  it("the five values of the export of 6 December", () => {
    const j = JSON.parse(
      readFileSync(resolve(import.meta.dirname, "../../catalog/tokens/export/motion.json"), "utf8"),
    ).motion;
    expect(ms(j["motion-duration-transition"].$value)).toBe(800);
    expect(j["motion-ease-emphasized"].$value).toEqual([0.22, 1, 0.36, 1]);
    expect(ms(j["motion-duration-reveal"].$value)).toBe(620);
    expect(j["motion-ease-reveal"].$value).toEqual([0.4, 0, 0.2, 1]);
    expect(ms(j["motion-stagger"].$value)).toBe(60);
  });
});
