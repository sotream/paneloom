import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, json, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of openspec/changes/chat-source-reserve (#1067), chat-panel "The Source line and reduced motion" (widened
 * window) and "The working row reserves the Source line", written by the tester from the delta spec and design.md only. The real
 * backend serves the built app; the model is the harness's scripted fake (no billed call). A sampler in the page records, per
 * animation frame from the first frame that shows "Working on your request" to 1 s after the answer text appears: every empty
 * `aria-hidden` block at least 30 px high (the reserve box; the dots are small), the top of every text leaf that exists in two
 * consecutive frames, and the log's scrollTop. Skipped without a build or a browser (A11Y_BROWSER).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) =>
  pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
const CSV = { "content-type": "text/csv" };
let browser: Any;
let s: Service;
let ready = false;
let shopId = "";
let shopTable = "";
const ANSWER = "Reserve probe: region and revenue.";
const LONGTEXT =
  "A long earlier answer so that the conversation log is taller than its panel and scrolls. ".repeat(
    12,
  );

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn("tester-chat-source-reserve: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-chat-source-reserve: skipped, no browser (${String(e).split("\n")[0]})`,
    );
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  for (const [name, body] of [
    ["Orders", "status,quantity\nopen,1\nclosed,2\n"],
    ["Shop", "region,revenue\nnorth,10\nsouth,20\n"],
  ]) {
    const r = await s.api(
      "POST",
      `/api/v1/sources/csv?key=${name!.toLowerCase()}&name=${name}`,
      undefined,
      { raw: body, headers: CSV },
    );
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
    if (name === "Shop") {
      shopId = r.body.id;
      shopTable = r.body.dataset.table;
    }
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
/** A stored dashboard with an earlier, long conversation (so the log scrolls). With `locked` it also has a widget, so its source is locked. */
async function seed(locked: boolean) {
  let widgets: Any[] = [];
  if (locked) {
    widgets = [
      {
        id: "k1",
        component: "KpiCard",
        props: { title: "Rows" },
        confidence: 0.9,
        layout: { col: 0, row: 0, w: 3, h: 2 },
        query: {
          source: "shop",
          table: shopTable,
          measures: [{ agg: "count", alias: "n" }],
          dimensions: [],
          filters: [],
          orderBy: [],
          limit: 1,
        },
      },
    ];
  }
  const r = await s.api("POST", "/api/v1/dashboards", {
    sourceId: shopId,
    dashboard: { version: 2, title: `res ${++n}`, widgets },
  });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  const turns = [1, 2, 3];
  s.script(turns.map((i) => text(`${i}. ${LONGTEXT}`)));
  for (const i of turns) {
    const c = await s.api("POST", `/api/v1/dashboards/${r.body.id}/chat`, {
      message: `earlier ${i}`,
      baseVersion: r.body.version,
    });
    expect(c.body.status, JSON.stringify(c.body).slice(0, 300)).toBe("ok");
  }
  return r.body.id as string;
}

type Frame = {
  t: number;
  working: boolean;
  answered: boolean;
  boxes: { h: number; html: string }[];
  moved: { text: string; dy: number }[];
  bubble: number | null;
  st: number;
  sourceH: number;
};
type Run = { frames: Frame[] };

/** Opens the dashboard, sends a message whose answer takes 600 ms, samples from the first working frame to 1 s after the answer. */
async function probe(o: { reduced: boolean; locked?: boolean }): Promise<Run> {
  const id = await seed(!!o.locked);
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: o.reduced ? "reduce" : "no-preference",
  });
  try {
    const page = await context.newPage();
    await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
    await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${id}`);
    const panel = page.getByRole("complementary", { name: "Ask AI" });
    const box = page.getByRole("textbox", { name: "Message to Ask AI" });
    await panel
      .getByText(/earlier answer/)
      .first()
      .waitFor({ timeout: 15_000 });
    await page.waitForTimeout(1500); // earlier lines have finished opening
    expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(
      o.reduced,
    );
    s.script([{ content: JSON.stringify({ outcome: "message", text: ANSWER }), delayMs: 600 }]);
    const sampling = page.evaluate(
      (answer: string) =>
        new Promise<Run>((done) => {
          const leaves = () =>
            [...document.querySelectorAll("aside *")].filter(
              (e) => !e.children.length && (e.textContent ?? "").trim(),
            );
          const scroller = () => {
            const any = leaves().find((e) => /earlier answer/.test(e.textContent ?? ""));
            for (let e: Element | null = any ?? null; e; e = e.parentElement) {
              const ov = getComputedStyle(e).overflowY;
              if ((ov === "auto" || ov === "scroll") && e.scrollHeight > e.clientHeight) return e;
            }
            return document.querySelector("aside")!;
          };
          const frames: Frame[] = [];
          let prev = new Map<Element, number>();
          let t0 = -1;
          let tAns = -1;
          const tick = (now: number) => {
            const ls = leaves();
            const working = ls.some((e) => /Working on your request/.test(e.textContent ?? ""));
            const ans = ls.find((e) => new RegExp(answer.slice(0, 30)).test(e.textContent ?? ""));
            if (working && t0 < 0) t0 = now;
            if (ans && tAns < 0) tAns = now;
            if (t0 >= 0) {
              const boxes = [...document.querySelectorAll("aside [aria-hidden=true]")]
                .filter(
                  (e) =>
                    e.tagName.toLowerCase() !== "svg" &&
                    !e.children.length &&
                    !(e.textContent ?? "").trim() &&
                    e.getBoundingClientRect().height >= 30,
                )
                .map((e) => ({
                  h: e.getBoundingClientRect().height,
                  html: e.outerHTML.slice(0, 120),
                }));
              const cur = new Map<Element, number>();
              const moved: { text: string; dy: number }[] = [];
              for (const e of ls) {
                const top = e.getBoundingClientRect().top;
                cur.set(e, top);
                const p = prev.get(e);
                if (p !== undefined && Math.abs(top - p) > 2)
                  moved.push({ text: (e.textContent ?? "").slice(0, 30), dy: top - p });
              }
              prev = cur;
              const b = ls.find((e) => e.textContent === "probe");
              const src = [...document.querySelectorAll("aside button")].find((e) => e.textContent?.trim() === "Change source");
              // the line's box: the smallest box among the text and its ancestors up to the one that also holds the answer text
              let sh = -1;
              if (src) {
                const hs: number[] = [];
                for (
                  let e: Element | null = src;
                  e && !(ans && e.contains(ans));
                  e = e.parentElement
                )
                  hs.push(e.getBoundingClientRect().height);
                sh = Math.min(...hs);
              }
              frames.push({
                t: now - t0,
                working,
                answered: !!ans,
                boxes,
                moved,
                bubble: b ? b.getBoundingClientRect().top : null,
                st: ((x) => x.scrollHeight - x.clientHeight - x.scrollTop)(scroller()),
                sourceH: sh,
              });
              if (tAns >= 0 && now - tAns >= 1000) return done({ frames });
            }
            if (now > 20_000) return done({ frames });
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

const working = (r: Run) => r.frames.filter((f) => f.working);

describe("chat-panel: The working row reserves the Source line (#1067)", () => {
  // these fail on a build without the change
  it(
    "reduced motion: the working row holds one empty aria-hidden box 42 px high",
    async () => {
      const r = await probe({ reduced: true });
      const w = working(r);
      expect(w.length, "no working frame sampled").toBeGreaterThan(5);
      for (const f of w) {
        expect(f.boxes.length, `boxes at ${f.t} ms`).toBe(1);
        expect(f.boxes[0]!.h).toBeCloseTo(42, 0);
      }
    },
    60_000,
  );

  it("normal motion: the working row has no such box", async () => {
    const w = working(await probe({ reduced: false }));
    expect(w.length).toBeGreaterThan(5);
    for (const f of w) expect(f.boxes, `at ${f.t} ms`).toEqual([]);
  }, 60_000);

  it("reduced motion, source locked by a widget (no Source line): the working row has no such box", async () => {
    const r = await probe({ reduced: true, locked: true });
    const w = working(r);
    expect(w.length).toBeGreaterThan(5);
    for (const f of w) expect(f.boxes, `at ${f.t} ms`).toEqual([]);
    expect(
      r.frames.some((f) => f.sourceH >= 0),
      "a locked dashboard must not show a Source line",
    ).toBe(false);
  }, 60_000);

  it(
    "reduced motion: the reserve is as high as the Source line with its margin, and the request bubble does not move when the answer replaces the row",
    async () => {
      const r = await probe({ reduced: true });
      const w = working(r);
      const withLine = r.frames.filter((f) => f.sourceH >= 0);
      expect(withLine.length, "the Change source row never appeared").toBeGreaterThan(0);
      expect(w[0]!.boxes[0]!.h).toBeGreaterThanOrEqual(withLine[0]!.sourceH);
      const tops = r.frames.filter((f) => f.bubble !== null).map((f) => f.bubble!);
      expect(tops.length).toBeGreaterThan(10);
      for (const t of tops) expect(t).toBeCloseTo(tops[0]!, 0);
    },
    60_000,
  );
});

describe("chat-panel: The Source line and reduced motion, widened window (#1067)", () => {
  it(
    "reduced motion: from the first working frame to 1 s after the answer nothing moves more than 2 px between frames",
    async () => {
      const r = await probe({ reduced: true });
      expect(r.frames[0]!.working, "the window must start at the working dots").toBe(true);
      expect(r.frames.some((f) => f.answered)).toBe(true);
      const moves = r.frames.flatMap((f) =>
        f.moved.map((m) => `${Math.round(f.t)} ms: "${m.text}" ${Math.round(m.dy)} px`),
      );
      expect(moves).toEqual([]);
    },
    60_000,
  );

  it("reduced motion: the log stays at its end (scrollTop changes only to stay there)", async () => {
    const r = await probe({ reduced: true });
    for (const f of r.frames)
      expect(f.st, `distance from the end at ${f.t} ms`).toBeLessThanOrEqual(1);
  }, 60_000);

  it("normal motion keeps the growing line: from height 0 over the reveal duration", async () => {
    const r = await probe({ reduced: false });
    const withLine = r.frames.filter((f) => f.sourceH >= 0);
    expect(withLine.length, "the Change source row never appeared").toBeGreaterThan(0);
    expect(withLine[0]!.sourceH).toBeLessThan(40);
    expect(new Set(withLine.map((f) => Math.round(f.sourceH))).size).toBeGreaterThan(3);
  }, 60_000);
});
