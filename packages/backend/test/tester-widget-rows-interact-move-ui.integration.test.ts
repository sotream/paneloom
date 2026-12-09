import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type Any, BAR, KPI, L, LINE, TABLE, FIX, bearer, closeContexts, drawn, dragDrop, dropLine, env, gapBelow, grip, headerOf, moveTo, open, openAtCanvas,
  placeAfter, placeBefore, rect, sec, seed, seedRows, setup, shape, startDrag, stored, teardown, view,
} from "./tester-widget-rows-interact-kit.js";

/*
 * Black-box browser tests of change widget-rows (#922): canvas "Moving a widget by hand" and widget-shell "The move grip, the drag chip
 * and the resize handle". Written from the delta specs only; real mouse input. Skipped without a build or a browser.
 */

beforeAll(() => setup("tester-widget-rows-interact-move-ui"), 240_000);
afterAll(teardown);
afterEach(closeContexts);
beforeEach((ctx) => {
  if (!env.ready) ctx.skip();
});

const THREE = () => [LINE("c1", "Chart one", L(0, 0, 4, 4)), BAR("c2", "Chart two", L(4, 0, 4, 4)), BAR("c3", "Chart three", L(8, 0, 4, 4)), TABLE("tb", "People", L(0, 4, 12, 5))];
const KPIROW = () => [KPI("k1", "Revenue", L(0, 0, 3, 2)), KPI("k2", "Orders", L(3, 0, 3, 2)), KPI("k3", "Refunds", L(6, 0, 3, 2)), KPI("k4", "Visits", L(9, 0, 3, 2)), BAR("b1", "Stages", L(0, 2, 6, 4)), LINE("l1", "Trend", L(6, 2, 6, 4))];

describe("A drag starts after 4 px and only from the header", () => {
  it("a click on the header selects the widget and starts no drag, also after a 3 px wobble", async () => {
    const id = await seedRows(THREE());
    const { page, layoutPuts } = await open(id);
    const h = await headerOf(page, "Chart one").boundingBox();
    const x = h.x + h.width * 0.5;
    const y = h.y + h.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 3, y, { steps: 3 });
    expect(await page.locator(".widget--placeholder, .canvas-drag-chip").count(), "3 px is no drag").toBe(0);
    await page.mouse.up();
    await page.waitForTimeout(500);
    expect(await sec(page, "Chart one").getAttribute("data-selected")).toBe("true");
    expect(layoutPuts()).toHaveLength(0);
  });

  it("a drag of more than 4 px starts: the chip with the title follows the pointer, the place is an empty sunken box", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id);
    const before = await rect(page, "Chart two");
    const p = await startDrag(page, "Chart two");
    const chip = page.locator(".canvas-drag-chip");
    expect(await chip.count()).toBe(1);
    expect(((await chip.textContent()) ?? "").trim()).toBe("Chart two");
    expect(await chip.locator("[aria-hidden=true]").count(), "chip is hidden from assistive technology").toBeGreaterThan(0);
    await moveTo(page, p.x + 150, p.y + 120);
    const cb = (await chip.boundingBox())!;
    expect(Math.abs(cb.x - (p.x + 150)) + Math.abs(cb.y - (p.y + 120)), "the chip is carried by the pointer").toBeLessThan(120);
    const ph = page.locator(".widget--placeholder");
    expect(await ph.count()).toBe(1);
    const pb = (await ph.boundingBox())!;
    expect(Math.abs(pb.width - before.width) + Math.abs(pb.height - before.height), "same size as the widget").toBeLessThan(2);
    const css = await ph.evaluate((e: HTMLElement) => {
      const probe = document.createElement("div");
      probe.style.cssText = "background: var(--color-surface-sunken); border-radius: var(--radius-widget)";
      document.body.append(probe);
      const want = { bg: getComputedStyle(probe).backgroundColor, radius: getComputedStyle(probe).borderTopLeftRadius };
      probe.remove();
      const cs = getComputedStyle(e);
      const inner = e.querySelector(".pl-shell") as HTMLElement | null;
      return { want, bg: cs.backgroundColor, radius: cs.borderTopLeftRadius, innerHidden: inner ? getComputedStyle(inner).visibility === "hidden" || getComputedStyle(inner).opacity === "0" : true };
    });
    expect(css.bg).toBe(css.want.bg);
    expect(css.radius).toBe(css.want.radius);
    expect(css.innerHidden, "nothing is drawn in the box").toBe(true);
    await page.keyboard.press("Escape");
    await page.mouse.up();
  });

  for (const name of ["Show query for Chart one", "Edit Chart one"])
    it(`the pointer going down on "${name}" and moving starts no drag`, async () => {
      const id = await seedRows(THREE());
      const { page, layoutPuts } = await open(id);
      const b = (await page.getByRole("button", { name, exact: true }).boundingBox())!;
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + 80, b.y + 150, { steps: 10 });
      expect(await page.locator(".widget--placeholder, .canvas-drag-chip, .canvas-drop-line").count()).toBe(0);
      await page.mouse.up();
      await page.waitForTimeout(500);
      expect(layoutPuts()).toHaveLength(0);
    });

  it("the grip's own click starts nothing and saves nothing", async () => {
    const id = await seedRows(THREE());
    const { page, layoutPuts } = await open(id);
    await grip(page, "Chart one").click({ force: true });
    await page.waitForTimeout(500);
    expect(await page.locator(".widget--placeholder, .canvas-drag-chip").count()).toBe(0);
    expect(layoutPuts()).toHaveLength(0);
  });
});

describe("The drop line", () => {
  it("upright inside a row (before a widget), 4 px wide, text-default, as high as the row; the line follows the nearest place", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id);
    const p = await startDrag(page, "People");
    const seen: number[] = [];
    for (const t of ["Chart one", "Chart two", "Chart three"]) {
      const pt = await placeBefore(page, t);
      await moveTo(page, pt.x, pt.y);
      const l = await dropLine(page);
      expect(l, `a line before ${t}`).not.toBeNull();
      expect(l!.upright, "upright").toBe(true);
      expect(Math.round(l!.width)).toBe(4);
      const r = await rect(page, t);
      expect(Math.abs(l!.height - r.height)).toBeLessThan(3);
      seen.push(l!.x);
      const color = await page.locator(".canvas-drop-line").evaluate((e: HTMLElement) => {
        const probe = document.createElement("div");
        probe.style.background = "var(--color-text-default)";
        document.body.append(probe);
        const want = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return [getComputedStyle(e).backgroundColor, want];
      });
      expect(color[0]).toBe(color[1]);
    }
    expect(seen[0]!).toBeLessThan(seen[1]!);
    expect(seen[1]!).toBeLessThan(seen[2]!);
    const after = await placeAfter(page, "Chart three");
    await moveTo(page, after.x, after.y);
    const last = await dropLine(page);
    expect(last!.upright, "after the last widget").toBe(true);
    expect(last!.x).toBeGreaterThan(seen[2]!);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    void p;
  });

  it("flat between two rows, above the first row, below the last row (a new row)", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id);
    await startDrag(page, "Chart two");
    const gap = await gapBelow(page, "Chart one");
    await moveTo(page, gap.x, gap.y);
    const between = await dropLine(page);
    expect(between, "between the rows").not.toBeNull();
    expect(between!.flat).toBe(true);
    expect(Math.round(between!.height)).toBe(4);
    const r1 = await rect(page, "Chart one");
    const r2 = await rect(page, "People");
    expect(between!.y).toBeGreaterThan(r1.y + r1.height - 6);
    expect(between!.y).toBeLessThan(r2.y + 6);
    await moveTo(page, r1.x + r1.width / 2, r1.y + 3);
    const above = await dropLine(page);
    expect(above, "above the first row").not.toBeNull();
    expect(above!.flat).toBe(true);
    expect(above!.y).toBeLessThanOrEqual(r1.y + 3);
    await moveTo(page, r2.x + r2.width / 2, r2.y + r2.height - 3);
    const below = await dropLine(page);
    expect(below, "below the last row").not.toBeNull();
    expect(below!.flat).toBe(true);
    expect(below!.y).toBeGreaterThanOrEqual(r2.y + r2.height - 6);
    await page.keyboard.press("Escape");
    await page.mouse.up();
  });

  it("a row of four other widgets shows no upright line, the flat lines above and below it still show", async () => {
    const id = await seedRows(KPIROW());
    const { page } = await open(id);
    await startDrag(page, "Stages");
    const k = await rect(page, "Orders");
    for (const fx of [0.05, 0.5, 0.95]) {
      await moveTo(page, k.x + k.width * fx, k.y + k.height / 2);
      const l = await dropLine(page);
      expect(l === null || l.flat, `no upright line over the full row at ${fx}`).toBe(true);
    }
    await moveTo(page, k.x + k.width / 2, k.y + 3);
    const above = await dropLine(page);
    expect(above?.flat, "flat line above the full row").toBe(true);
    const gap = await gapBelow(page, "Orders");
    await moveTo(page, gap.x, gap.y);
    const below = await dropLine(page);
    expect(below?.flat, "flat line below the full row").toBe(true);
    await page.keyboard.press("Escape");
    await page.mouse.up();
  });
});

describe("Cancel and release", () => {
  it("Escape puts the widget back and no save is sent, also after the release", async () => {
    const id = await seedRows(THREE());
    const { page, layoutPuts, writes } = await open(id);
    const base = await drawn(page);
    await startDrag(page, "Chart two");
    const pt = await placeAfter(page, "People");
    await moveTo(page, pt.x, pt.y);
    expect(await dropLine(page)).not.toBeNull();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    expect(await page.locator(".widget--placeholder, .canvas-drag-chip, .canvas-drop-line").count()).toBe(0);
    await page.mouse.up();
    await page.waitForTimeout(900);
    expect(await drawn(page)).toEqual(base);
    expect(layoutPuts()).toHaveLength(0);
    expect(writes().filter((r) => r.method === "PUT")).toHaveLength(0);
    expect(shape(await stored(id))).toEqual(shape(Object.fromEntries(THREE().map((w) => [w.id, w.layout]))));
  });

  it("releasing outside the canvas (no line) changes nothing", async () => {
    const id = await seedRows(THREE());
    const { page, layoutPuts } = await open(id);
    const base = await drawn(page);
    await startDrag(page, "Chart two");
    await moveTo(page, 20, 400);
    expect(await dropLine(page), "no line outside the canvas").toBeNull();
    await page.mouse.up();
    await page.waitForTimeout(900);
    expect(await drawn(page)).toEqual(base);
    expect(layoutPuts()).toHaveLength(0);
    expect(await page.locator(".widget--placeholder").count()).toBe(0);
  });
});

describe("Dropping applies moveWidget and saves", () => {
  it("into the next row: after the table; first row 6/6, second the table and the chart 6/6; no query runs; one save", async () => {
    const id = await seedRows(THREE());
    const { page, layoutPuts, runs } = await open(id);
    const runsBefore = runs().length;
    expect(runsBefore, "the widgets ran once on load").toBeGreaterThan(0);
    const pt = await placeAfter(page, "People");
    await dragDrop(page, "Chart two", pt.x, pt.y);
    expect(await drawn(page)).toEqual([["Chart one", "Chart three"], ["People", "Chart two"]]);
    expect(layoutPuts()).toHaveLength(1);
    expect(runs().length, "no widget query runs again for a move").toBe(runsBefore);
    const sh = shape(await stored(id));
    expect(sh[0]!.ids).toEqual(["c1", "c3"]);
    expect(sh[0]!.w).toEqual([6, 6]);
    expect(sh[0]!.h[0]).toBeGreaterThanOrEqual(4);
    expect(sh[1]!.ids).toEqual(["tb", "c2"]);
    expect(sh[1]!.w).toEqual([6, 6]);
    expect(sh[1]!.h[0]).toBeGreaterThanOrEqual(5);
  });

  it("a drop is drawn at once, before the save answers (the table moves before the third chart)", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id, { route: async (p: Any) => p.route("**/api/v1/dashboards/*/layout", async (r: Any) => { await new Promise((x) => setTimeout(x, 1500)); await r.continue(); }) });
    const pt = await placeBefore(page, "Chart three");
    await startDrag(page, "People");
    await moveTo(page, pt.x, pt.y);
    await page.mouse.up();
    await page.waitForTimeout(300);
    // four widgets that do not all fit their minimum widths in one line are drawn in two lines, in the reading order
    expect((await drawn(page)).flat(), "drawn before the (delayed) save answers").toEqual(["Chart one", "Chart two", "People", "Chart three"]);
  });

  it("within the same row the widths and the height stay, only the order changes", async () => {
    const id = await seedRows([KPI("k1", "Revenue", L(0, 0, 3, 4)), LINE("l1", "Trend", L(3, 0, 9, 4)), TABLE("tb", "People", L(0, 4, 12, 5))]);
    const { page, layoutPuts } = await open(id);
    const pt = await placeAfter(page, "Trend");
    await dragDrop(page, "Revenue", pt.x, pt.y);
    expect(layoutPuts()).toHaveLength(1);
    const sh = shape(await stored(id));
    expect(sh[0]).toEqual({ ids: ["l1", "k1"], w: [9, 3], h: [4, 4] });
  });

  it("between two rows: the widget becomes a row of its own, w 12 and the default height of its type", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id);
    const gap = await gapBelow(page, "Chart one");
    await dragDrop(page, "Chart two", gap.x, gap.y);
    const sh = shape(await stored(id));
    expect(sh.map((r) => r.ids)).toEqual([["c1", "c3"], ["c2"], ["tb"]]);
    expect(sh[1]).toEqual({ ids: ["c2"], w: [12], h: [4] });
  });

  it("above the first row and below the last row", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id);
    const r = await rect(page, "Chart one");
    await dragDrop(page, "People", r.x + r.width / 2, r.y + 3);
    expect(shape(await stored(id)).map((x) => x.ids)).toEqual([["tb"], ["c1", "c2", "c3"]]);
    const t = await rect(page, "Chart one");
    void t;
    const last = await rect(page, "Chart three");
    await dragDrop(page, "Chart one", last.x + last.width / 2, last.y + last.height - 3);
    const sh = shape(await stored(id));
    expect(sh.map((x) => x.ids)).toEqual([["tb"], ["c2", "c3"], ["c1"]]);
    expect(sh[2]).toEqual({ ids: ["c1"], w: [12], h: [4] });
  });

  it("a drop over a row that already has four widgets never puts a fifth into it", async () => {
    const id = await seedRows(KPIROW());
    const { page, layoutPuts } = await open(id);
    const k = await rect(page, "Orders");
    await startDrag(page, "Stages");
    await moveTo(page, k.x + 6, k.y + k.height / 2);
    await page.mouse.up();
    await page.waitForTimeout(900);
    // the pointer over a full row goes to the nearest flat line (a new row above or below it), never into the row
    const rows = shape(await stored(id)).map((r) => r.ids);
    expect(rows.find((r) => r.includes("k1"))).toEqual(["k1", "k2", "k3", "k4"]);
    expect(rows.every((r) => r.length <= 4)).toBe(true);
    void layoutPuts;
  });
});

describe("Who cannot move", () => {
  it("a viewer has no grip, no corner, no gutter handle, and a drag on the header moves nothing", async () => {
    const id = await seedRows(THREE());
    const { page, layoutPuts } = await open(id, { who: "vera" });
    expect(await page.getByRole("button", { name: /^Move / }).count()).toBe(0);
    expect(await page.locator(".pl-shell__grip, .pl-shell__handle--resize, .canvas-gutter").count()).toBe(0);
    expect(await page.getByRole("separator", { name: /^(Width|Height) of/ }).count()).toBe(0);
    const base = await drawn(page);
    const h = (await headerOf(page, "Chart two").boundingBox())!;
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(h.x + 200, h.y + 300, { steps: 10 });
    expect(await page.locator(".widget--placeholder, .canvas-drag-chip, .canvas-drop-line").count()).toBe(0);
    await page.mouse.up();
    await page.waitForTimeout(500);
    expect(await drawn(page)).toEqual(base);
    expect(layoutPuts()).toHaveLength(0);
  });

  it("a canvas of 500 px has no grip and no drag", async () => {
    const id = await seedRows(THREE());
    const { page, layoutPuts } = await openAtCanvas(id, 500);
    expect(await page.getByRole("button", { name: /^Move / }).count()).toBe(0);
    const h = (await headerOf(page, "Chart two").boundingBox())!;
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(h.x + 100, h.y + 200, { steps: 10 });
    expect(await page.locator(".widget--placeholder, .canvas-drag-chip").count()).toBe(0);
    await page.mouse.up();
    expect(layoutPuts()).toHaveLength(0);
  });

  it("a touch screen only ((hover: none), (pointer: coarse)): no grip and no drag", async () => {
    const id = await seedRows(THREE());
    const { page, layoutPuts } = await open(id, { touch: true, width: 1100 });
    const mq = await page.evaluate(() => [matchMedia("(hover: none)").matches, matchMedia("(pointer: coarse)").matches]);
    expect(mq, "the emulated context is a touch screen").toEqual([true, true]);
    const shown = await page.evaluate(() => [...document.querySelectorAll(".pl-shell__grip, .pl-shell__handle--resize")].filter((e) => { const c = getComputedStyle(e); return c.visibility !== "hidden" && Number(c.opacity) > 0 && c.display !== "none"; }).map((e) => e.className + " op=" + getComputedStyle(e).opacity));
    expect(shown, "no grip is shown on a touch screen").toEqual([]);
    const h = (await headerOf(page, "Chart two").boundingBox())!;
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(h.x + 100, h.y + 200, { steps: 10 });
    expect(await page.locator(".widget--placeholder, .canvas-drag-chip").count()).toBe(0);
    await page.mouse.up();
    expect(layoutPuts()).toHaveLength(0);
  });

  it("a Filter has no grip and no move; the other widgets keep theirs", async () => {
    const f = { ...FIX[0], id: "flt", component: "Filter", props: { label: "Stage filter", control: "select", targets: ["c1"] }, layout: L(0, 0, 3, 1), query: { ...(FIX[0] as Any).query, measures: [], dimensions: [{ field: "stage", alias: "stage" }] } };
    const id = await seed([f, LINE("c1", "Chart one", L(0, 1, 6, 4)), BAR("c2", "Chart two", L(6, 1, 6, 4))]);
    const { page } = await open(id);
    expect(await page.getByRole("button", { name: "Move Stage filter" }).count()).toBe(0);
    expect(await grip(page, "Chart one").count()).toBe(1);
  });
});

describe("The grip and the corner on hover (widget-shell)", () => {
  it("hover shows the grip left of the title without moving it, and the corner with a hit area of at least 16 x 16", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id);
    const g = grip(page, "Chart one");
    const title = sec(page, "Chart one").locator(".pl-shell__title");
    const vis = () => g.evaluate((e: HTMLElement) => { const c = getComputedStyle(e); return c.visibility !== "hidden" && Number(c.opacity) > 0.5; });
    const why = () => g.evaluate((e: HTMLElement) => { const c = getComputedStyle(e); return JSON.stringify({ vis: c.visibility, op: c.opacity, hoverMq: matchMedia("(hover: hover)").matches, selected: e.closest(".pl-shell")?.getAttribute("data-selected") }); });
    const idle = (await title.boundingBox())!;
    await page.mouse.move(5, 5);
    await page.waitForTimeout(800);
    expect(await vis(), `invisible while idle ${await why()}`).toBe(false);
    const hb = (await headerOf(page, "Chart one").boundingBox())!;
    await page.mouse.move(hb.x + hb.width * 0.5, hb.y + hb.height / 2);
    await page.waitForTimeout(300);
    expect(await vis(), `visible on header hover ${await why()}`).toBe(true);
    const gb = (await g.boundingBox())!;
    const tb = (await title.boundingBox())!;
    expect(gb.x + gb.width, "left of the title").toBeLessThanOrEqual(tb.x + 1);
    expect(Math.abs(tb.x - idle.x), "the title does not move").toBeLessThan(0.5);
    const corner = await sec(page, "Chart one").locator(".pl-shell__handle--resize").evaluate((e: HTMLElement) => {
      const r = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      return { w: r.width, h: r.height, vis: cs.visibility, op: cs.opacity, cursor: cs.cursor };
    });
    expect(corner.op === "0" || corner.vis === "hidden", "the corner is shown on hover").toBe(false);
    expect(await sec(page, "Chart one").locator(".pl-shell__handle--resize").getAttribute("tabindex"), "not focusable").toBeNull();
    // hit area: the points that reach the corner handle span at least 16 x 16 (it may extend up/left inside the clipped shell)
    const cb = (await sec(page, "Chart one").locator(".pl-shell__handle--resize").boundingBox())!;
    const span = await page.evaluate(([x0, y0]: number[]) => {
      let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
      for (let x = x0! - 24; x <= x0! + 24; x++)
        for (let y = y0! - 24; y <= y0! + 24; y++) {
          const e = document.elementFromPoint(x, y);
          if (e?.closest(".pl-shell__handle--resize")) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
        }
      return { w: maxX - minX + 1, h: maxY - minY + 1 };
    }, [cb.x + cb.width / 2, cb.y + cb.height / 2]);
    expect(span.w, `hit width ${JSON.stringify(span)}`).toBeGreaterThanOrEqual(16);
    expect(span.h, `hit height ${JSON.stringify(span)}`).toBeGreaterThanOrEqual(16);
  });

  it("keyboard focus shows the grip with a focus ring and the name Move <title>; it is first in the tab order of the widget", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id);
    const g = grip(page, "Chart one");
    await page.mouse.move(5, 5);
    await g.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await page.waitForTimeout(400);
    const info = await g.evaluate((e: HTMLElement) => { const c = getComputedStyle(e); return { vis: c.visibility, op: c.opacity, outline: c.outlineStyle + c.outlineWidth, shadow: c.boxShadow, focused: document.activeElement === e }; });
    expect(info.focused).toBe(true);
    expect(info.vis !== "hidden" && info.op !== "0", "visible while focused").toBe(true);
    expect(info.outline !== "none0px" || info.shadow !== "none", "a focus ring").toBe(true);
    const order = await page.evaluate(() => { const s = document.querySelector("section.widget[data-widget-id=c1]")!; return [...s.querySelectorAll("button, [tabindex='0']")].map((e) => e.getAttribute("aria-label")); });
    expect(order[0]).toBe("Move Chart one");
  });

  it("without edit rights there is no grip and no corner", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id, { who: "vera" });
    await hoverHeader(page, "Chart one");
    expect(await page.locator(".pl-shell__grip, .pl-shell__handle--resize").count()).toBe(0);
  });
});
async function hoverHeader(page: Any, t: string) {
  const b = (await headerOf(page, t).boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(250);
}
void view;
void bearer;
void sec;
