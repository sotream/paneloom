import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type Any, BAR, FIX, KPI, L, LINE, ROW, TABLE, WHO, bearer, closeContexts, colPx, dragDrop, drawn, env, grip, heightGutter, open, placeAfter, placeBefore, rect, resizeBy, sec,
  seed, seedRows, setup, shape, stored, teardown, view,
} from "./tester-widget-rows-interact-kit.js";

/*
 * Black-box browser tests of change widget-rows (#922): canvas "A layout change is saved into the current version" (with the Version
 * history and widget History, access, the saved dashboards thumbnail) and "no flash, no jump" while moving, resizing and saving. Written
 * from the delta specs only; real mouse input. Skipped without a build or a browser.
 */

beforeAll(() => setup("tester-widget-rows-interact-save-ui"), 240_000);
afterAll(teardown);
afterEach(closeContexts);
beforeEach((ctx) => {
  if (!env.ready) ctx.skip();
});

const THREE = () => [LINE("c1", "Chart one", L(0, 0, 4, 4)), BAR("c2", "Chart two", L(4, 0, 4, 4)), BAR("c3", "Chart three", L(8, 0, 4, 4)), TABLE("tb", "People", L(0, 4, 12, 5))];
const CONFLICT = "The dashboard changed in the meantime, so your change was not saved. Try again.";
const FAILED = "The layout wasn’t saved. Try again.";
const versionsOf = async (id: string) => (await env.s.api("GET", `/api/v1/dashboards/${id}/versions`, undefined, bearer("nina"))).body;
const pageText = (page: Any) => page.locator("body").innerText() as Promise<string>;

async function versionHistoryText(page: Any) {
  const opener = page.getByRole("button", { name: /Dashboard actions/ });
  await opener.click();
  await page.getByRole("menuitem", { name: /Version history/i }).click();
  const panel = page.getByRole("dialog").or(page.getByRole("complementary", { name: /Version history/i })).first();
  await panel.waitFor();
  await page.waitForTimeout(500);
  const text = ((await panel.innerText()) as string).replace(/\s+/g, " ");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  return text;
}

async function editTabText(page: Any, t: string) {
  await page.getByRole("button", { name: `Edit ${t}`, exact: true }).click();
  const insp = page.getByRole("complementary", { name: t });
  await insp.waitFor();
  const tab = insp.getByRole("tab", { name: "Edit", exact: true });
  if ((await tab.getAttribute("aria-selected")) !== "true") await tab.click();
  await page.waitForTimeout(600);
  const text = ((await insp.innerText()) as string).replace(/\s+/g, " ");
  await page.getByRole("button", { name: /^Close/ }).first().click().catch(() => undefined);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  return text;
}

describe("One save into the current version", () => {
  it("one PUT .../layout with baseVersion and layoutRevision of the page, every widget in layout; the answer has the same version and layoutRevision + 1", async () => {
    const id = await seedRows(THREE());
    const v0 = await view(id);
    const { page, layoutPuts } = await open(id);
    const answers: Any[] = [];
    page.on("response", async (r: Any) => {
      if (r.request().method() === "PUT" && /\/layout$/.test(r.url())) answers.push({ status: r.status(), body: await r.json().catch(() => null) });
    });
    const pt = await placeAfter(page, "People");
    await dragDrop(page, "Chart two", pt.x, pt.y);
    const puts = layoutPuts();
    expect(puts).toHaveLength(1);
    expect(puts[0]!.url).toMatch(new RegExp(`/api/v1/dashboards/${id}/layout$`));
    expect(Object.keys(puts[0]!.body).sort()).toEqual(["baseVersion", "layout", "layoutRevision"]);
    expect(puts[0]!.body.baseVersion).toBe(v0.version);
    expect(puts[0]!.body.layoutRevision).toBe(v0.layoutRevision);
    expect(Object.keys(puts[0]!.body.layout).sort(), "the layout of every widget").toEqual(["c1", "c2", "c3", "tb"]);
    for (const l of Object.values(puts[0]!.body.layout) as Any[]) expect(Object.keys(l).sort()).toEqual(["col", "h", "row", "w"]);
    expect(answers).toHaveLength(1);
    expect(answers[0].status).toBe(200);
    expect(answers[0].body.version).toBe(v0.version);
    expect(answers[0].body.layoutRevision).toBe(v0.layoutRevision + 1);
  });

  it("adds no version: Version history has the same rows, the versions list is the same, the widget's History has no entry", async () => {
    const id = await seedRows(THREE());
    const { page, layoutPuts } = await open(id);
    const vBefore = await versionsOf(id);
    const textBefore = await versionHistoryText(page);
    const historyBefore = await editTabText(page, "People");
    const pt = await placeAfter(page, "People");
    await dragDrop(page, "Chart two", pt.x, pt.y);
    expect(layoutPuts()).toHaveLength(1);
    await resizeBy(page, "Chart one", 80, ROW + 3);
    expect(layoutPuts().length).toBeGreaterThan(1);
    expect(await versionsOf(id), "the versions list is unchanged").toEqual(vBefore);
    expect(await versionHistoryText(page), "Version history has the same rows").toBe(textBefore);
    // the widget's History (in the Edit tab of the inspector) has no entry for a move or a resize
    expect(await editTabText(page, "People")).toBe(historyBefore);
    expect(historyBefore.toLowerCase(), "the History section is empty before and after").toContain("no changes yet");
  });

  it("the stored layout of the current version is the one drawn; a reload shows it, and so does another user", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id);
    const pt = await placeAfter(page, "People");
    await dragDrop(page, "Chart two", pt.x, pt.y);
    const drawnNow = await drawn(page);
    await page.reload();
    await page.locator("section.widget").first().waitFor();
    await page.waitForTimeout(700);
    expect(await drawn(page), "after a reload").toEqual(drawnNow);
    const other = await open(id, { who: "finn" });
    expect(await drawn(other.page), "for another user").toEqual(drawnNow);
    expect(shape(await stored(id)).map((r) => r.ids)).toEqual([["c1", "c3"], ["tb", "c2"]]);
  });

  it("a dashboard stored in the old form: opening saves nothing; the first move saves the whole layout in rows", async () => {
    const id = await seed(FIX as Any[]); // the fixture crm-overview: heights 2, 4 / 3, 4 in the same rows, not in row form
    const original = await stored(id);
    const v0 = await view(id);
    const { page, layoutPuts } = await open(id);
    expect(layoutPuts()).toHaveLength(0);
    expect(await stored(id), "reading changes nothing stored").toEqual(original);
    const pt = await placeAfter(page, "Recent leads");
    await dragDrop(page, "Leads by stage", pt.x, pt.y);
    expect(layoutPuts()).toHaveLength(1);
    expect(Object.keys(layoutPuts()[0]!.body.layout).sort()).toEqual(Object.keys(original).sort());
    const now = await stored(id);
    for (const r of shape(now)) {
      expect(r.w.reduce((a: number, b: number) => a + b, 0), "a row fills 12 columns").toBe(12);
      expect(new Set(r.h).size, "one height per row").toBe(1);
    }
    expect((await view(id)).version).toBe(v0.version);
  });
});

describe("Saves go one at a time", () => {
  it("a change made while a save (answered after 6 s) is on its way is sent after it, with the revision of the answer before", async () => {
    const id = await seedRows(THREE());
    const v0 = await view(id);
    let calls = 0;
    const { page, layoutPuts } = await open(id, {
      route: async (p: Any) =>
        p.route("**/api/v1/dashboards/*/layout", async (r: Any) => {
          if (++calls === 1) await new Promise((x) => setTimeout(x, 6000));
          await r.continue();
        }),
    });
    const pt = await placeAfter(page, "People");
    await dragDrop(page, "Chart two", pt.x, pt.y); // the first save waits 6 s
    expect(layoutPuts()).toHaveLength(1);
    await resizeBy(page, "Chart one", 0, ROW + 3); // a second change while the first is on its way
    await page.waitForTimeout(500);
    expect(layoutPuts(), "the second is not sent before the first is answered").toHaveLength(1);
    await page.waitForTimeout(7000);
    const puts = layoutPuts();
    expect(puts).toHaveLength(2);
    expect(puts[0]!.body.layoutRevision).toBe(v0.layoutRevision);
    expect(puts[1]!.body.layoutRevision, "the latest revision").toBe(v0.layoutRevision + 1);
    expect(puts[1]!.body.baseVersion).toBe(v0.version);
    expect((await view(id)).layoutRevision).toBe(v0.layoutRevision + 2);
  });
});

describe("Failures", () => {
  it("409 from another editor's save in between: the canvas reloads, draws the stored layout and shows the fixed sentence", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id);
    const v = await view(id);
    const theirs = { c1: L(0, 0, 6, 4), c2: L(6, 0, 6, 4), c3: L(0, 4, 12, 4), tb: L(0, 8, 12, 5) };
    const r = await env.s.api("PUT", `/api/v1/dashboards/${id}/layout`, { baseVersion: v.version, layoutRevision: v.layoutRevision, layout: theirs }, bearer("finn"));
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const pt = await placeAfter(page, "People");
    await dragDrop(page, "Chart two", pt.x, pt.y);
    await page.waitForTimeout(800);
    expect(await drawn(page), "the other editor's layout is drawn").toEqual([["Chart one", "Chart two"], ["Chart three"], ["People"]]);
    expect(await pageText(page)).toContain(CONFLICT);
    expect(await page.getByText(CONFLICT, { exact: true }).count()).toBeGreaterThan(0);
    expect(shape(await stored(id)).map((x) => x.ids), "nothing of the second change is stored").toEqual([["c1", "c2"], ["c3"], ["tb"]]);
  });

  it("two editors on the same revision: the first save is 200, the second 409 and shows the first editor's layout", async () => {
    const id = await seedRows(THREE());
    const a = await open(id);
    const b = await open(id, { who: "finn" });
    const pa = await placeAfter(a.page, "People");
    await dragDrop(a.page, "Chart two", pa.x, pa.y);
    expect(a.layoutPuts()).toHaveLength(1);
    await resizeBy(b.page, "Chart one", 0, ROW + 3);
    await b.page.waitForTimeout(800);
    expect(await drawn(b.page)).toEqual(await drawn(a.page));
    expect(await pageText(b.page)).toContain(CONFLICT);
    expect(shape(await stored(id)).map((x) => x.ids)).toEqual([["c1", "c3"], ["tb", "c2"]]);
  });

  it("a network error: the widgets go back to the last saved layout and the sentence shows", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id, { route: async (p: Any) => p.route("**/api/v1/dashboards/*/layout", (r: Any) => r.abort("failed")) });
    const base = await drawn(page);
    const pt = await placeAfter(page, "People");
    await dragDrop(page, "Chart two", pt.x, pt.y);
    await page.waitForTimeout(600);
    expect(await drawn(page)).toEqual(base);
    expect(await pageText(page)).toContain(FAILED);
    expect(FAILED).toContain("’");
    expect(shape(await stored(id)).map((x) => x.ids)).toEqual([["c1", "c2", "c3"], ["tb"]]);
  });

  it("any other failure (500) does the same", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id, { route: async (p: Any) => p.route("**/api/v1/dashboards/*/layout", (r: Any) => r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "internal", message: "x" }) })) });
    const base = await drawn(page);
    await resizeBy(page, "Chart one", 0, ROW + 3);
    await page.waitForTimeout(600);
    expect(await drawn(page)).toEqual(base);
    expect(await pageText(page)).toContain(FAILED);
  });
});

describe("Access", () => {
  it("an editor with only view on a restricted dashboard sees no grips, corners or separators; the layout route gives that editor the answer PUT gives", async () => {
    const id = await seed(THREE(), { restricted: true, grants: [["group", "analytics", "view"]] });
    const v = await view(id, "nina");
    const { page, layoutPuts } = await open(id, { who: "finn" });
    expect(await page.locator("section.widget").count()).toBeGreaterThan(0);
    expect(await page.getByRole("button", { name: /^Move / }).count()).toBe(0);
    expect(await page.locator(".pl-shell__grip, .pl-shell__handle--resize, .canvas-gutter").count()).toBe(0);
    expect(await page.getByRole("separator", { name: /^(Width|Height) of/ }).count()).toBe(0);
    const h = (await sec(page, "Chart one").locator(".pl-shell__header").boundingBox())!;
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(h.x + 200, h.y + 200, { steps: 8 });
    expect(await page.locator(".widget--placeholder, .canvas-drag-chip").count()).toBe(0);
    await page.mouse.up();
    expect(layoutPuts()).toHaveLength(0);
    const lay = Object.fromEntries(THREE().map((w) => [w.id, w.layout]));
    const viaLayout = await env.s.api("PUT", `/api/v1/dashboards/${id}/layout`, { baseVersion: v.version, layoutRevision: v.layoutRevision, layout: lay }, bearer("finn"));
    const viaPut = await env.s.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: v.version, layoutRevision: v.layoutRevision, dashboard: v.dashboard }, bearer("finn"));
    expect(viaLayout.status).toBe(viaPut.status);
    expect(viaLayout.status).toBeGreaterThanOrEqual(400);
    expect(shape(await stored(id)).map((x) => x.ids)).toEqual([["c1", "c2", "c3"], ["tb"]]);
  });

  it("an editor with edit level on a restricted dashboard has the handles", async () => {
    const id = await seed(THREE(), { restricted: true, grants: [["group", "analytics", "edit"]] });
    const { page } = await open(id, { who: "finn" });
    expect(await grip(page, "Chart one").count()).toBe(1);
  });
});

describe("Saved dashboards thumbnail", () => {
  it("the thumbnail on the dashboards page shows the saved layout after a move", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id);
    const shot = async () => {
      await page.goto(`http://127.0.0.1:${env.s.port}/#/dashboards`);
      await page.locator("main h1").first().waitFor();
      await page.waitForTimeout(800);
      const name = (await view(id)).title as string;
      const card = page.locator("main").getByText(name, { exact: true }).first().locator("xpath=ancestor::*[.//*[contains(@class,'thumb')]][1]");
      const t = card.locator("[class*=thumb]").first();
      return (await t.evaluate((e: HTMLElement) => [...e.querySelectorAll("*")].map((c) => { const r = c.getBoundingClientRect(); return [Math.round(r.x - e.getBoundingClientRect().x), Math.round(r.y - e.getBoundingClientRect().y), Math.round(r.width), Math.round(r.height)].join(","); }).join("|"))) as string;
    };
    const before = await shot();
    await page.goBack();
    await page.locator("section.widget").first().waitFor();
    await page.waitForTimeout(500);
    const pt = await placeAfter(page, "People");
    await dragDrop(page, "Chart two", pt.x, pt.y);
    const after = await shot();
    expect(after).not.toBe(before);
  });
});

/** Samples the rect of every widget and the scroll positions at every animation frame. */
async function startSampler(page: Any) {
  await page.evaluate(() => {
    const w = window as Any;
    w.__S = [];
    w.__on = true;
    const f = () => {
      const r: Record<string, number[]> = {};
      for (const s of document.querySelectorAll("section.widget")) {
        const b = s.getBoundingClientRect();
        r[s.getAttribute("data-widget-id")!] = [Math.round(b.x * 10) / 10, Math.round(b.y * 10) / 10, Math.round(b.width * 10) / 10, Math.round(b.height * 10) / 10];
      }
      const sc = [window.scrollY, document.querySelector("main")?.scrollTop ?? 0, document.querySelector(".canvas")?.scrollTop ?? 0, document.querySelector(".canvas-layout")?.scrollTop ?? 0];
      w.__S.push({ r, sc });
      if (w.__on) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
}
const stopSampler = async (page: Any) => {
  await page.evaluate(() => ((window as Any).__on = false));
  await page.waitForTimeout(100);
  return (await page.evaluate(() => (window as Any).__S)) as { r: Record<string, number[]>; sc: number[] }[];
};
const same = (a: number[] | undefined, b: number[] | undefined) => !!a && !!b && a.every((v, i) => Math.abs(v - b[i]!) < 0.6);

describe("No flash and no jump", () => {
  it("a drag never moves the other widgets; after the drop each goes from where it was to its final place once, also when the save answer arrives; no widget is remounted; no scroll jump", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id, {
      route: async (p: Any) => p.route("**/api/v1/dashboards/*/layout", async (r: Any) => { await new Promise((x) => setTimeout(x, 900)); await r.continue(); }),
    });
    await page.evaluate(() => document.querySelectorAll("section.widget").forEach((s) => ((s as Any).__tag = s.getAttribute("data-widget-id"))));
    const base = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll("section.widget")].map((s) => [s.getAttribute("data-widget-id"), (() => { const b = s.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map((v) => Math.round(v * 10) / 10); })()])));
    await startSampler(page);
    const pt = await placeAfter(page, "People");
    await dragDrop(page, "Chart two", pt.x, pt.y);
    await page.waitForTimeout(1800);
    const S = await stopSampler(page);
    const final = S[S.length - 1]!.r;
    for (const w of ["c1", "c3", "tb"]) {
      let left = false;
      for (const f of S) {
        const r = f.r[w];
        if (same(r, base[w])) expect(left, `${w} goes back to its old place after leaving it`).toBe(false);
        else {
          left = true;
          expect(same(r, final[w]), `${w} is only ever at its old or its final place, was ${JSON.stringify(r)}`).toBe(true);
        }
      }
    }
    const tags = await page.evaluate(() => [...document.querySelectorAll("section.widget")].map((s) => (s as Any).__tag));
    expect(tags.sort(), "no widget is remounted").toEqual(["c1", "c2", "c3", "tb"]);
    for (const f of S) expect(f.sc).toEqual(S[0]!.sc);
  });

  it("a resize: after the release the rows keep the released size through the save and its answer; no remount; no scroll jump", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id, {
      height: 700,
      route: async (p: Any) => p.route("**/api/v1/dashboards/*/layout", async (r: Any) => { await new Promise((x) => setTimeout(x, 700)); await r.continue(); }),
    });
    await page.evaluate(() => document.querySelectorAll("section.widget").forEach((s) => ((s as Any).__tag = s.getAttribute("data-widget-id"))));
    const col = await colPx(page);
    await startSampler(page);
    await resizeBy(page, "Chart one", col + 2, ROW + 3, false);
    await page.waitForTimeout(100);
    const mark = await page.evaluate(() => (window as Any).__S.length);
    await page.mouse.up();
    await page.waitForTimeout(1800);
    const S = await stopSampler(page);
    const atRelease = S[mark - 1]!.r;
    for (const f of S.slice(mark)) for (const k of Object.keys(atRelease)) expect(same(f.r[k], atRelease[k]), `${k} keeps the released size, was ${JSON.stringify(f.r[k])} not ${JSON.stringify(atRelease[k])}`).toBe(true);
    const tags = await page.evaluate(() => [...document.querySelectorAll("section.widget")].map((s) => (s as Any).__tag));
    expect(tags.sort()).toEqual(["c1", "c2", "c3", "tb"]);
    for (const f of S) expect(f.sc).toEqual(S[0]!.sc);
  });

  it("a scrolled page does not jump while moving, resizing and when the save answers", async () => {
    const id = await seedRows(THREE());
    const { page } = await open(id, { height: 620 });
    const sc = await page.evaluate(() => {
      const els = [document.scrollingElement, document.querySelector("main"), document.querySelector(".canvas")] as (HTMLElement | null)[];
      const e = els.find((x) => x && x.scrollHeight > x.clientHeight + 40);
      if (e) e.scrollTop = 120;
      return !!e;
    });
    expect(sc, "the page can be scrolled at this height").toBe(true);
    await page.waitForTimeout(300);
    await startSampler(page);
    const pt = await placeBefore(page, "Chart one");
    await dragDrop(page, "Chart two", pt.x, pt.y);
    await resizeBy(page, "Chart three", 0, 40);
    await page.waitForTimeout(500);
    const S = await stopSampler(page);
    for (const f of S) expect(f.sc, "no scroll jump").toEqual(S[0]!.sc);
  });
});
void heightGutter;
void rect;
void KPI;
void WHO;
