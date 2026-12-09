import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type Any, BAR, KPI, L, LINE, TABLE, closeContexts, env, grip, heightGutter, open, openAtCanvas, seedRows, setup, shape, stored, teardown, widthGutter } from "./tester-widget-rows-interact-kit.js";

/*
 * Black-box browser tests of change widget-rows (#922): canvas "Moving and resizing by keyboard". Written from the delta specs only; real
 * keyboard input. Skipped without a build or a browser.
 */

beforeAll(() => setup("tester-widget-rows-interact-keys-ui"), 240_000);
afterAll(teardown);
afterEach(closeContexts);
beforeEach((ctx) => {
  if (!env.ready) ctx.skip();
});

const KR = () => [KPI("k", "Revenue", L(0, 0, 3, 4)), LINE("o", "Orders", L(3, 0, 9, 4)), TABLE("tb", "People", L(0, 4, 12, 5))];
const say = (page: Any) => page.locator(".canvas-sr").first().textContent().then((t: string | null) => (t ?? "").trim());
const focused = (page: Any) => page.evaluate(() => document.activeElement?.getAttribute("aria-label"));

describe("The move grip", () => {
  it("a button named Move <title>, first in the tab order before the header's other buttons, one per widget", async () => {
    const id = await seedRows(KR());
    const { page } = await open(id);
    for (const t of ["Revenue", "Orders", "People"]) expect(await grip(page, t).count()).toBe(1);
    const order = await page.evaluate(() => [...document.querySelectorAll("section.widget[data-widget-id=o] button")].map((e) => e.getAttribute("aria-label")));
    expect(order[0]).toBe("Move Orders");
    expect(order.indexOf("Show query for Orders")).toBeGreaterThan(0);
    expect(order.indexOf("Edit Orders")).toBeGreaterThan(0);
  });

  it("Right then Down within 500 ms: after the chart, then alone in a new row between the rows; the live region says so; one save", async () => {
    const id = await seedRows(KR());
    const { page, layoutPuts } = await open(id);
    await grip(page, "Revenue").focus();
    await page.keyboard.press("ArrowRight");
    expect(await say(page)).toBe("Revenue: row 1, place 2 of 2.");
    expect(await focused(page), "the focus stays on the grip").toBe("Move Revenue");
    await page.keyboard.press("ArrowDown");
    expect(await say(page)).toBe("Revenue: row 2, place 1 of 1.");
    expect(await focused(page)).toBe("Move Revenue");
    expect(layoutPuts(), "nothing is sent before 500 ms of quiet").toHaveLength(0);
    await page.waitForTimeout(1200);
    expect(layoutPuts(), "one save for the series").toHaveLength(1);
    expect(shape(await stored(id)).map((r) => r.ids)).toEqual([["o"], ["k"], ["tb"]]);
    expect(await page.locator("[aria-live=polite]").filter({ hasText: "Revenue: row 2, place 1 of 1." }).count()).toBeGreaterThan(0);
  });

  it("Left at the start and Right at the end do nothing (no announcement, no save)", async () => {
    const id = await seedRows(KR());
    const { page, layoutPuts } = await open(id);
    await grip(page, "Revenue").focus();
    await page.keyboard.press("ArrowLeft");
    await grip(page, "Orders").focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(1000);
    expect(await say(page)).toBe("");
    expect(layoutPuts()).toHaveLength(0);
  });

  it("Left moves one place within the row, keeping widths and height", async () => {
    const id = await seedRows(KR());
    const { page } = await open(id);
    await grip(page, "Orders").focus();
    await page.keyboard.press("ArrowLeft");
    expect(await say(page)).toBe("Orders: row 1, place 1 of 2.");
    await page.waitForTimeout(1000);
    expect(shape(await stored(id))[0]).toEqual({ ids: ["o", "k"], w: [9, 3], h: [4, 4] });
  });

  it("Up from a shared row makes a new row of its own just above", async () => {
    const id = await seedRows(KR());
    const { page } = await open(id);
    await grip(page, "Orders").focus();
    await page.keyboard.press("ArrowUp");
    expect(await say(page)).toBe("Orders: row 1, place 1 of 1.");
    await page.waitForTimeout(1000);
    expect(shape(await stored(id)).map((r) => r.ids)).toEqual([["o"], ["k"], ["tb"]]);
  });

  it("Up from a widget alone in its row goes to the end of the row above; a row of four gets a new row above it", async () => {
    const id = await seedRows(KR());
    const { page } = await open(id);
    await grip(page, "People").focus();
    await page.keyboard.press("ArrowUp");
    expect(await say(page)).toBe("People: row 1, place 3 of 3.");
    await page.waitForTimeout(1000);
    const id2 = await seedRows([KPI("a", "A", L(0, 0, 3, 2)), KPI("b", "B", L(3, 0, 3, 2)), KPI("c", "C", L(6, 0, 3, 2)), KPI("d", "D", L(9, 0, 3, 2)), TABLE("tb", "People", L(0, 2, 12, 5))]);
    const o2 = await open(id2);
    await grip(o2.page, "People").focus();
    await o2.page.keyboard.press("ArrowUp");
    expect(await say(o2.page)).toBe("People: row 1, place 1 of 1.");
    await o2.page.waitForTimeout(1000);
    expect(shape(await stored(id2)).map((r) => r.ids)).toEqual([["tb"], ["a", "b", "c", "d"]]);
  });

  it("Down from a widget alone in its row goes to the start of the row below", async () => {
    const id = await seedRows([LINE("c1", "Chart one", L(0, 0, 12, 4)), BAR("c2", "Chart two", L(0, 4, 6, 4)), BAR("c3", "Chart three", L(6, 4, 6, 4))]);
    const { page } = await open(id);
    await grip(page, "Chart one").focus();
    await page.keyboard.press("ArrowDown");
    expect(await say(page)).toBe("Chart one: row 1, place 1 of 3.");
    await page.waitForTimeout(1000);
    expect(shape(await stored(id)).map((r) => r.ids)).toEqual([["c1", "c2", "c3"]]);
  });

  it("a series of keys gives one save only after 500 ms of quiet", async () => {
    const id = await seedRows(KR());
    const { page, layoutPuts } = await open(id);
    await grip(page, "Revenue").focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(250);
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(250);
    await page.keyboard.press("ArrowRight");
    expect(layoutPuts()).toHaveLength(0);
    await page.waitForTimeout(1300);
    expect(layoutPuts()).toHaveLength(1);
  });
});

describe("The separators", () => {
  const TWOK = () => [KPI("k", "Revenue", L(0, 0, 6, 4)), LINE("o", "Orders", L(6, 0, 6, 4)), TABLE("tb", "People", L(0, 4, 12, 5))];

  it("a width separator: role, orientation, name, value, bounds and text; in the tab order after the widget it follows", async () => {
    const id = await seedRows(TWOK());
    const { page } = await open(id);
    const g = widthGutter(page, "Revenue", "Orders");
    expect(await g.count()).toBe(1);
    expect(await g.getAttribute("role")).toBe("separator");
    expect(await g.getAttribute("aria-orientation")).toBe("vertical");
    expect(await g.getAttribute("aria-valuenow")).toBe("6");
    expect(await g.getAttribute("aria-valuemin")).toBe("2");
    expect(await g.getAttribute("aria-valuemax")).toBe("9");
    expect(await g.getAttribute("aria-valuetext")).toBe("6 of 12 columns");
    expect(await g.evaluate((e: HTMLElement) => e.tabIndex)).toBeGreaterThanOrEqual(0);
    const after = await g.evaluate((e: HTMLElement) => {
      const left = document.querySelector("section.widget[data-widget-id=k]")!;
      const right = document.querySelector("section.widget[data-widget-id=o]")!;
      return [!!(left.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING), !!(e.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING) || true];
    });
    expect(after[0], "after the widget it follows").toBe(true);
  });

  it("Right twice: 6 of 12 columns to 8 of 12 columns, the widths change and one save is sent; Left goes one column back", async () => {
    const id = await seedRows(TWOK());
    const { page, layoutPuts } = await open(id);
    const g = widthGutter(page, "Revenue", "Orders");
    await g.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    expect(await g.getAttribute("aria-valuetext")).toBe("8 of 12 columns");
    expect(await g.getAttribute("aria-valuenow")).toBe("8");
    await page.waitForTimeout(1200);
    expect(layoutPuts()).toHaveLength(1);
    expect(shape(await stored(id))[0]!.w).toEqual([8, 4]);
    await widthGutter(page, "Revenue", "Orders").focus();
    await page.keyboard.press("ArrowLeft");
    expect(await widthGutter(page, "Revenue", "Orders").getAttribute("aria-valuetext")).toBe("7 of 12 columns");
    await page.waitForTimeout(1200);
    expect(shape(await stored(id))[0]!.w).toEqual([7, 5]);
  });

  it("Enter on a width separator restores the default widths", async () => {
    const id = await seedRows(TWOK());
    const { page } = await open(id);
    const g = widthGutter(page, "Revenue", "Orders");
    await g.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(1200);
    expect(shape(await stored(id))[0]!.w, "a KPI card is 3 beside another type").toEqual([3, 9]);
    expect(await widthGutter(page, "Revenue", "Orders").getAttribute("aria-valuetext")).toBe("3 of 12 columns");
  });

  it("a height separator: role, orientation, name Height of row <r>, value, text; Up and Down by one row; Enter restores the default", async () => {
    const id = await seedRows(TWOK());
    const { page, layoutPuts } = await open(id);
    const g = heightGutter(page, 1);
    expect(await g.getAttribute("aria-orientation")).toBe("horizontal");
    expect(await g.getAttribute("aria-valuenow")).toBe("4");
    expect(await g.getAttribute("aria-valuetext")).toBe("4 rows");
    expect(Number(await g.getAttribute("aria-valuemin"))).toBeGreaterThanOrEqual(3);
    expect(await g.getAttribute("aria-valuemax")).toBe("8");
    expect(await heightGutter(page, 2).getAttribute("aria-valuetext")).toBe("5 rows");
    await g.focus();
    await page.keyboard.press("ArrowDown");
    expect(await g.getAttribute("aria-valuetext")).toBe("5 rows");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowUp");
    expect(await g.getAttribute("aria-valuenow")).toBe("5");
    await page.waitForTimeout(1200);
    expect(layoutPuts()).toHaveLength(1);
    expect(shape(await stored(id))[0]!.h).toEqual([5, 5]);
    await heightGutter(page, 1).focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(1200);
    expect(shape(await stored(id))[0]!.h, "the default height of a row with a chart").toEqual([4, 4]);
  });

  it("a row drawn in two lines has no width separators, only its height separator", async () => {
    const id = await seedRows([KPI("a", "A", L(0, 0, 3, 2)), KPI("b", "B", L(3, 0, 3, 2)), KPI("c", "C", L(6, 0, 3, 2)), KPI("d", "D", L(9, 0, 3, 2)), TABLE("tb", "People", L(0, 2, 12, 5))]);
    const { page } = await openAtCanvas(id, 760);
    expect(await page.getByRole("separator", { name: /^Width of [A-D] and [A-D]$/ }).count()).toBe(0);
    expect(await heightGutter(page, 1).count()).toBe(1);
  });

  it("a viewer has no Move button and no separator", async () => {
    const id = await seedRows(TWOK());
    const { page } = await open(id, { who: "vera" });
    expect(await page.getByRole("button", { name: /^Move / }).count()).toBe(0);
    expect(await page.getByRole("separator", { name: /^(Width|Height) of/ }).count()).toBe(0);
  });
});
