import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, json, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of openspec/changes/chat-source-reduced-motion (#1067): chat-panel "The Source line and reduced motion",
 * written by the tester from the delta spec and design.md only. The real backend serves the built app; the model is the harness's
 * scripted fake (no billed call). A sampler in the page records, per animation frame from the first frame that has the answer, the
 * height of the box of the row of "Change source", the top of the answer bubble, the log's scrollTop and the line's effective opacity.
 * Skipped without a build or a browser (A11Y_BROWSER).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
const CSV = { "content-type": "text/csv" };
let browser: Any;
let s: Service;
let ready = false;
let shopId = "";
const ANSWER = "Reduced motion probe answer: the table has the columns region and revenue.";
const LONGTEXT = "A long earlier answer so that the conversation log is taller than its panel and scrolls. ".repeat(12);

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-chat-source-reduced-motion: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-chat-source-reduced-motion: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  for (const [name, body] of [["Orders", "status,quantity\nopen,1\nclosed,2\n"], ["Shop", "region,revenue\nnorth,10\nsouth,20\n"]]) {
    const r = await s.api("POST", `/api/v1/sources/csv?name=${name}`, undefined, { raw: body, headers: CSV });
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
    if (name === "Shop") shopId = r.body.id;
    await new Promise((ok) => setTimeout(ok, 30));
  }
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
beforeEach((ctx) => {
  if (!ready) ctx.skip();
});

const text = (t: string) => json({ outcome: "message", text: t });
let n = 0;
/** A stored dashboard with no widget and an earlier, long conversation (so the log scrolls). Returns its id. */
async function seed() {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: shopId, dashboard: { version: 2, title: `rm ${++n}`, widgets: [] } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  const turns = [1, 2, 3];
  s.script(turns.map((i) => text(`${i}. ${LONGTEXT}`)));
  for (const i of turns) {
    const c = await s.api("POST", `/api/v1/dashboards/${r.body.id}/chat`, { message: `earlier ${i}`, baseVersion: r.body.version });
    expect(c.body.status, JSON.stringify(c.body).slice(0, 300)).toBe("ok");
  }
  return r.body.id as string;
}

type Frame = { t: number; h: number; top: number; st: number; op: number };
type Run = { frames: Frame[]; fastMs: number };

/** Opens the dashboard, sends a message, and samples every animation frame for 1 s from the first one that has the answer text. */
async function probe(reduced: boolean): Promise<Run> {
  const id = await seed();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...(reduced ? { reducedMotion: "reduce" } : { reducedMotion: "no-preference" }) });
  try {
    const page = await context.newPage();
    await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
    await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${id}`);
    const panel = page.getByRole("complementary", { name: "Ask AI" });
    const box = page.getByRole("textbox", { name: "Message to Ask AI" });
    await panel.getByRole("button", { name: "Change source", exact: true }).waitFor({ timeout: 15_000 });
    await page.waitForTimeout(1500); // the earlier line's own opening is over
    expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(reduced);
    s.script([{ content: JSON.stringify({ outcome: "message", text: ANSWER }), delayMs: 400 }]);
    // start the sampler first, then send
    const sampling = page.evaluate(
      (answer: string) =>
        new Promise<Run>((done) => {
          const chain = (el: Element, stop: (e: Element) => boolean) => {
            const out: Element[] = [];
            for (let e: Element | null = el; e && !stop(e); e = e.parentElement) out.push(e);
            return out;
          };
          const leaf = (re: RegExp) =>
            [...document.querySelectorAll("aside *")].reverse().find((e) => !e.children.length && re.test(e.textContent ?? ""));
          const scroller = (el: Element) => {
            for (let e: Element | null = el; e; e = e.parentElement) {
              const o = getComputedStyle(e).overflowY;
              if ((o === "auto" || o === "scroll") && e.scrollHeight > e.clientHeight) return e;
            }
            return el.closest("aside")!;
          };
          const fast = getComputedStyle(document.documentElement).getPropertyValue("--motion-duration-fast").trim();
          const fastMs = fast.endsWith("ms") ? parseFloat(fast) : parseFloat(fast) * 1000;
          const frames: Frame[] = [];
          let t0 = -1;
          const tick = (now: number) => {
            const ans = leaf(new RegExp(answer.slice(0, 30)));
            if (ans && t0 < 0) t0 = now;
            if (t0 >= 0) {
              const src = [...document.querySelectorAll("aside button")].find((e) => e.textContent?.trim() === "Change source");
              let h = -1;
              let op = 1;
              if (src) {
                // the line's box: the smallest box among the element and its ancestors up to the one that also holds the answer text
                const up = chain(src.parentElement!, (e) => e.contains(ans!));
                h = Math.min(...up.map((e) => e.getBoundingClientRect().height));
                op = up.reduce((a, e) => a * parseFloat(getComputedStyle(e).opacity), 1);
              }
              frames.push({ t: now - t0, h, top: ans!.getBoundingClientRect().top, st: scroller(ans!).scrollTop, op });
              if (now - t0 >= 1000) return done({ frames, fastMs });
            }
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }),
      ANSWER,
    );
    await box.fill("probe");
    await page.waitForFunction(() => {
      const b = document.querySelector(".pl-msgbox button");
      return !!b && b.getAttribute("aria-disabled") !== "true";
    });
    await box.press("Enter");
    return (await sampling) as Run;
  } finally {
    await context.close();
  }
}

describe("chat-panel: The Source line and reduced motion (#1067)", () => {
  it("normal motion keeps the growing line: the height grows from 0 over the reveal duration", async () => {
    const { frames } = await probe(false);
    const withLine = frames.filter((f) => f.h >= 0);
    expect(withLine.length, "the Change source row never appeared").toBeGreaterThan(0);
    expect(withLine[0]!.h, "first frame with the line").toBeLessThan(5);
    const last = withLine[withLine.length - 1]!;
    expect(last.h).toBeGreaterThan(10);
    // it grows, not steps: at least a few distinct heights in between
    expect(new Set(withLine.map((f) => Math.round(f.h))).size).toBeGreaterThan(4);
  }, 60_000);

  it("reduced motion: the line has its final height in the first frame that has the answer", async () => {
    const { frames } = await probe(true);
    expect(frames[0]!.h, "line missing in the first frame with the answer").toBeGreaterThan(10);
    const final = frames[frames.length - 1]!.h;
    for (const f of frames) expect(f.h).toBeCloseTo(final, 0);
  }, 60_000);

  it("reduced motion: the bubble's top and the log's scrollTop do not change from the first frame to 1 s later", async () => {
    const { frames } = await probe(true);
    const a = frames[0]!;
    expect(frames.length).toBeGreaterThan(10);
    for (const f of frames) {
      expect(f.top).toBeCloseTo(a.top, 0);
      expect(f.st).toBeCloseTo(a.st, 0);
    }
  }, 60_000);

  it("reduced motion: only the opacity moves, 0 to 1 within the fast duration, never going back", async () => {
    const { frames, fastMs } = await probe(true);
    expect(frames[0]!.op).toBeLessThan(0.5);
    expect(frames[frames.length - 1]!.op).toBe(1);
    for (let i = 1; i < frames.length; i++) expect(frames[i]!.op).toBeGreaterThanOrEqual(frames[i - 1]!.op - 0.001);
    const full = frames.find((f) => f.op >= 0.999)!;
    expect(full.t).toBeLessThanOrEqual(fastMs + 150);
  }, 60_000);
});
