import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type Any,
  BAR, KPI, L, LINE, ROW, TABLE, closeContexts, colPx, dblGutter, dragGutter, env, heightGutter, open, openAtCanvas, rect, resizeBy, sec, seedRows, setup, shape, stored,
  teardown, widthGutter, gutters,
} from "./tester-widget-rows-interact-kit.js";

/*
 * Black-box browser tests of change widget-rows (#922): canvas "Resizing a widget by hand". Written from the delta specs only; real mouse
 * input. One column is 1/12 of the canvas width, one row step is 72 + 16 px. Skipped without a build or a browser.
 */

beforeAll(() => setup("tester-widget-rows-interact-resize-ui"), 240_000);
afterAll(teardown);
afterEach(closeContexts);
beforeEach((ctx) => {
  if (!env.ready) ctx.skip();
});

const TWO = () => [LINE("c1", "Chart one", L(0, 0, 6, 4)), BAR("c2", "Chart two", L(6, 0, 6, 4)), TABLE("tb", "People", L(0, 4, 12, 5))];
const KPIS = () => [KPI("k1", "Revenue", L(0, 0, 3, 2)), KPI("k2", "Orders", L(3, 0, 3, 2)), KPI("k3", "Refunds", L(6, 0, 3, 2)), KPI("k4", "Visits", L(9, 0, 3, 2)), BAR("b1", "Stages", L(0, 2, 6, 4)), LINE("l1", "Trend", L(6, 2, 6, 4))];
const px = (rows: number) => rows * 72 + (rows - 1) * 16;

describe("The corner", () => {
  it("wider by two columns and one row down: [8, 4], 5 rows, shown live while the pointer moves and saved once on release", async () => {
    const id = await seedRows(TWO());
    const { page, layoutPuts, runs } = await open(id);
    const runsBefore = runs().length;
    const col = await colPx(page);
    await page.mouse.move(5, 5);
    await resizeBy(page, "Chart one", 2 * col + 3, ROW + 3, false);
    const live1 = await rect(page, "Chart one");
    const live2 = await rect(page, "Chart two");
    expect(Math.round(live1.height), "the row follows the pointer").toBe(px(5));
    expect(live1.width / live2.width, "8 to 4 live").toBeGreaterThan(1.8);
    expect(layoutPuts(), "nothing is saved while the pointer moves").toHaveLength(0);
    await page.mouse.up();
    await page.waitForTimeout(900);
    expect(layoutPuts()).toHaveLength(1);
    const sh = shape(await stored(id));
    expect(sh[0]).toEqual({ ids: ["c1", "c2"], w: [8, 4], h: [5, 5] });
    expect(sh[1]!.ids).toEqual(["tb"]);
    expect(runs().length, "no query runs again for a resize").toBe(runsBefore);
  });

  it("Escape cancels: the rows go back and release saves nothing", async () => {
    const id = await seedRows(TWO());
    const { page, layoutPuts } = await open(id);
    const col = await colPx(page);
    const before = await rect(page, "Chart one");
    await resizeBy(page, "Chart one", 2 * col + 3, ROW + 3, false);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    await page.mouse.up();
    await page.waitForTimeout(900);
    const after = await rect(page, "Chart one");
    expect(Math.abs(after.width - before.width) + Math.abs(after.height - before.height)).toBeLessThan(2);
    expect(layoutPuts()).toHaveLength(0);
  });

  it("the last widget of a row: sideways changes nothing, down changes the row's height", async () => {
    const id = await seedRows(TWO());
    const { page, layoutPuts } = await open(id);
    const col = await colPx(page);
    await resizeBy(page, "Chart two", -3 * col, 0);
    expect(shape(await stored(id))[0]).toEqual({ ids: ["c1", "c2"], w: [6, 6], h: [4, 4] });
    await resizeBy(page, "Chart two", 0, 2 * ROW + 3);
    expect(layoutPuts().length).toBeGreaterThan(0);
    expect(shape(await stored(id))[0]).toEqual({ ids: ["c1", "c2"], w: [6, 6], h: [6, 6] });
  });

  it("the limits: a chart stops at 3 columns, a KPI card at 2, a KPI row at 2 rows, a row at 8", async () => {
    const id = await seedRows(KPIS());
    const { page } = await open(id);
    const col = await colPx(page);
    await dragGutter(page, widthGutter(page, "Orders", "Refunds"), -4 * col, 0);
    expect(shape(await stored(id))[0]!.w, "the KPI card Orders stops at 2").toEqual([3, 2, 4, 3]);
    await dragGutter(page, heightGutter(page, 1), 0, -4 * ROW);
    expect(shape(await stored(id))[0]!.h[0], "a row of KPI cards is never lower than 2").toBe(2);
    await dragGutter(page, widthGutter(page, "Stages", "Trend"), 8 * col, 0);
    expect(shape(await stored(id))[1]!.w, "the chart Trend stops at 3").toEqual([9, 3]);
    await dragGutter(page, heightGutter(page, 2), 0, 8 * ROW);
    expect(shape(await stored(id))[1]!.h[0], "no row is higher than 8").toBe(8);
  });
});

describe("The gutters", () => {
  it("between two KPI cards: whole columns; a double click restores the default widths; under a row: the height and its default", async () => {
    // three cards: a card of 2 columns (175 px) is below its 200 px minimum and would make the row two lines, with no width gutters
    const id = await seedRows([KPI("k1", "Revenue", L(0, 0, 4, 2)), KPI("k2", "Orders", L(4, 0, 4, 2)), KPI("k3", "Refunds", L(8, 0, 4, 2)), BAR("b1", "Stages", L(0, 2, 6, 4)), LINE("l1", "Trend", L(6, 2, 6, 4))]);
    const { page, layoutPuts } = await open(id);
    const col = await colPx(page);
    await dragGutter(page, widthGutter(page, "Revenue", "Orders"), col + 2, 0);
    expect(shape(await stored(id))[0]!.w).toEqual([5, 3, 4]);
    expect(layoutPuts()).toHaveLength(1);
    await dblGutter(page, widthGutter(page, "Revenue", "Orders"));
    expect(shape(await stored(id))[0]!.w, "default widths of the row").toEqual([4, 4, 4]);
    await dragGutter(page, heightGutter(page, 1), 0, ROW + 3);
    expect(shape(await stored(id))[0]!.h[0]).toBe(3);
    await dblGutter(page, heightGutter(page, 1));
    expect(shape(await stored(id))[0]!.h[0], "default height of a KPI row").toBe(2);
  });

  it("separators are in the DOM for every gutter of a one-line row: width gutters between widgets, a height gutter under each row", async () => {
    const id = await seedRows(KPIS());
    const { page } = await open(id);
    expect(await gutters(page, "w").count()).toBe(3 + 1);
    expect(await gutters(page, "h").count()).toBe(2);
  });

  it("the pointer shows ew-resize over a width gutter, ns-resize over a height gutter and nwse-resize over the corner (ns-resize for the last widget)", async () => {
    const id = await seedRows(TWO());
    const { page } = await open(id);
    const cur = (loc: Any) => loc.first().evaluate((e: HTMLElement) => getComputedStyle(e).cursor);
    expect(await cur(gutters(page, "w"))).toBe("ew-resize");
    expect(await cur(gutters(page, "h"))).toBe("ns-resize");
    expect(await cur(sec(page, "Chart one").locator(".pl-shell__handle--resize"))).toBe("nwse-resize");
    expect(await cur(sec(page, "Chart two").locator(".pl-shell__handle--resize")), "the last widget changes the height only").toBe("ns-resize");
  });
});

describe("A row in two lines", () => {
  it("at 760 px a row of four KPI cards has no width handles; the corner and the gutter under the row change the height only", async () => {
    const id = await seedRows(KPIS());
    const { page } = await openAtCanvas(id, 760);
    const lines = await page.evaluate(() => [...document.querySelectorAll("section.widget")].slice(0, 4).map((s) => Math.round(s.getBoundingClientRect().y)));
    expect(new Set(lines).size, "four KPI cards drawn in two lines").toBe(2);
    expect(await page.getByRole("separator", { name: /^Width of (Revenue|Orders|Refunds|Visits)/ }).count()).toBe(0);
    const cur = await sec(page, "Revenue").locator(".pl-shell__handle--resize").evaluate((e: HTMLElement) => getComputedStyle(e).cursor);
    expect(cur).toBe("ns-resize");
    const col = (await page.locator(".canvas-grid").boundingBox())!.width / 12;
    await resizeBy(page, "Revenue", 3 * col, ROW + 3);
    const first = shape(await stored(id))[0]!;
    expect(first.w, "widths unchanged").toEqual([3, 3, 3, 3]);
    expect(first.h[0], "the height changed").toBe(3);
    await dragGutter(page, heightGutter(page, 1), 0, ROW + 3);
    expect(shape(await stored(id))[0]!.h[0], "the gutter under the row changes it too").toBe(4);
  });
});

describe("The bodies draw again for the new size, from the result they have", () => {
  // widget-content-fit (#1189): the canvas table always renders every row in a scroll area; made higher it gets a taller scroll area, not more rows
  it("a table's scroll area is taller when it is made higher with every row present, a bar chart not fewer; no query runs", async () => {
    const id = await seedRows(TWO());
    const { page, runs } = await open(id);
    const runsBefore = runs().length;
    // canvas-table-windowing (#1204): only the rows in view are drawn, so the rows of the table are read from aria-rowcount (rows + the header)
    const rows = () =>
      sec(page, "People").evaluate((root: Element) => {
        const t = root.querySelector("table")!;
        const n = t.getAttribute("aria-rowcount");
        return n === null ? t.querySelectorAll("tbody tr").length : Number(n) - 1;
      });
    const scrollH = () =>
      sec(page, "People").evaluate((root: Element) => {
        let best = 0;
        for (const e of [root, ...root.querySelectorAll("*")]) {
          const o = getComputedStyle(e).overflowY;
          if ((o === "auto" || o === "scroll") && e.clientHeight > best) best = e.clientHeight;
        }
        return best;
      });
    const bars = () => sec(page, "Chart two").locator(".pl-bar-row").count();
    const t0 = await rows();
    const b0 = await bars();
    const h0 = await scrollH();
    expect(h0, "the table has a scroll area").toBeGreaterThan(0);
    await dragGutter(page, heightGutter(page, 2), 0, 3 * ROW + 3);
    await dragGutter(page, heightGutter(page, 1), 0, 3 * ROW + 3);
    expect(await scrollH(), "the scroll area follows the height").toBeGreaterThan(h0);
    expect(await rows(), "every row stays present").toBe(t0);
    expect(await bars()).toBeGreaterThanOrEqual(b0);
    expect(runs().length, "the result they have is drawn again").toBe(runsBefore);
  });
});
