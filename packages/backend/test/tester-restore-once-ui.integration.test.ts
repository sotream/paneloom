import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of restore-once (#926), written by the tester from the deltas of dialog-notice ("The list dialog",
 * "Version row"), chat-panel, widget-tools and dashboard-versions only. The real backend serves the built app; the model is the
 * harness's scripted fake (no billed call). Skipped without a build of the app or a browser (A11Y_BROWSER).
 * Assumptions (as in tester-version-history-list): Version history opens from the "Dashboard actions" menu item /history/i as a
 * dialog named "Version history"; a row is the smallest element at least 300 px wide and 40 to 70 px high that holds a time (HH:mm);
 * rows are told apart by their place in the list (versions are made by the API, so their texts are alike). A change with no new
 * version (a layout saved into the current version, issue 922) is made by updating the document in the database.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let s: Service;
let ready = false;
let sourceId = "";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return void console.warn("tester-restore-once-ui: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return void console.warn(`tester-restore-once-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
beforeEach((ctx) => {
  if (!ready) ctx.skip();
});

const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const titled = (title: string): Any => ({ ...D, widgets: D.widgets.map((w: Any, i: number) => (i === 0 ? { ...w, props: { ...w.props, title } } : w)) });
const KPI = (id: string, title: string, row = 20) => ({
  id, component: "KpiCard", props: { title }, confidence: 0.9, layout: { col: 0, row, w: 3, h: 2 },
  query: { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 },
});
let seq = 0;
/** A dashboard with versions 1..n (v1 create, the rest saves). */
async function dash(n = 5): Promise<string> {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: `Restore UI ${++seq}` } });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  for (let v = 2; v <= n; v++) {
    const p = await s.api("PUT", `/api/v1/dashboards/${r.body.id}`, { baseVersion: v - 1, dashboard: titled(`t${v}`) });
    expect(p.status).toBe(200);
  }
  return r.body.id;
}
const vers = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}/versions`)).body.versions as Any[];
const nums = async (id: string) => (await vers(id)).map((v) => v.version as number);
const rev = (id: string, toVersion: number) => s.api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion });
const moveInPlace = (id: string, version: number) =>
  q("UPDATE dashboard_versions SET document = jsonb_set(document, '{widgets,0,layout,row}', '40') WHERE dashboard_id = $1 AND version = $2", [id, version]);

type Req = { method: string; url: string; body: Any };
async function open(id: string, o: { level?: string; width?: number } = {}) {
  const context = await browser.newContext({ viewport: { width: o.width ?? 1440, height: 900 }, reducedMotion: "reduce", timezoneId: "UTC", locale: "en-US" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (o.level)
    await page.route(new RegExp(`/api/v1/dashboards/${id}(\\?.*)?$`), async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      const res = await route.fetch();
      const body = await res.json();
      body.access = { ...body.access, mode: body.access?.mode ?? "restricted", level: o.level };
      await route.fulfill({ response: res, json: body });
    });
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET") {
      let body: Any = r.postData();
      try {
        body = JSON.parse(body ?? "null");
      } catch {
        /* raw */
      }
      requests.push({ method: r.method(), url: r.url(), body });
    }
  });
  await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${id}`);
  await page.getByRole("heading", { level: 1 }).waitFor();
  page.setDefaultTimeout(8000);
  return { page, context, requests };
}
const reverts = (reqs: Req[]) => reqs.filter((r) => r.method === "POST" && /\/revert$/.test(r.url));
const dlgOf = (page: Any) => page.getByRole("dialog", { name: "Version history" });
async function openHistory(page: Any) {
  const btn = page.getByRole("button", { name: "Dashboard actions" });
  const item = page.getByRole("menuitem", { name: /history/i });
  const focused = (l: Any) => l.evaluate((e: HTMLElement) => e === document.activeElement);
  for (let i = 0; i < 50 && (await btn.getAttribute("aria-expanded")) !== "true"; i++) {
    await btn.focus();
    if (await focused(btn)) await page.keyboard.press("Enter");
    await page.waitForTimeout(100);
  }
  await item.waitFor();
  for (let i = 0; i < 50 && !(await focused(item)); i++) {
    await item.focus();
    await page.waitForTimeout(50);
  }
  await page.keyboard.press("Enter");
  const d = dlgOf(page);
  await d.waitFor();
  await d.getByText("Loading").waitFor({ state: "detached" }).catch(() => undefined);
  await page.waitForTimeout(400);
  return d;
}
async function closeHistory(page: Any) {
  await dlgOf(page).getByRole("button", { name: "Close", exact: true }).click();
  await dlgOf(page).waitFor({ state: "detached" });
}

type Row = { text: string; current: boolean; restored: boolean; restore: boolean; restoring: boolean; top: number; h: number; wordRight: number | null; wordW: number | null; wordColor: string | null; wordSize: string | null; wordWeight: string | null; right: number; buttonRight: number | null };
/** The rows of the dialog, top to bottom: the smallest elements that are a row wide, 40 to 70 px high and hold a time. */
const rowsOf = (d: Any): Promise<Row[]> =>
  d.evaluate((root: HTMLElement) => {
    const ok = (e: Element) => {
      const r = e.getBoundingClientRect();
      return r.width >= 300 && r.height >= 40 && r.height <= 70 && /\d\d:\d\d/.test(e.textContent ?? "");
    };
    const all = [...root.querySelectorAll("*")].filter(ok);
    const leaf = all.filter((e) => !all.some((o) => o !== e && e.contains(o)));
    return leaf.map((e) => {
      const r = e.getBoundingClientRect();
      const leaves = [...e.querySelectorAll("*")].filter((n) => n.children.length === 0);
      const word = leaves.find((n) => ["Current", "Restored"].includes((n.textContent ?? "").trim())) as HTMLElement | undefined;
      const wr = word?.getBoundingClientRect();
      const btn = [...e.querySelectorAll("button")].find((b) => /^Restor(e|ing…)$/.test((b.textContent ?? "").trim()));
      const cs = word ? getComputedStyle(word) : null;
      return {
        text: (e.textContent ?? "").replace(/\s+/g, " ").trim(),
        current: word?.textContent?.trim() === "Current",
        restored: word?.textContent?.trim() === "Restored",
        restore: !!btn && (btn.textContent ?? "").trim() === "Restore",
        restoring: !!btn && (btn.textContent ?? "").trim() === "Restoring…",
        top: r.top,
        h: r.height - parseFloat(getComputedStyle(e).borderTopWidth),
        wordRight: wr ? wr.right : null,
        wordW: wr ? wr.width : null,
        wordColor: cs ? cs.color : null,
        wordSize: cs ? cs.fontSize : null,
        wordWeight: cs ? cs.fontWeight : null,
        right: r.right,
        buttonRight: btn ? btn.getBoundingClientRect().right : null,
      };
    });
  });
const pressRestore = async (page: Any, d: Any, index: number) => {
  await d.evaluate((root: HTMLElement, i: number) => {
    const ok = (e: Element) => {
      const r = e.getBoundingClientRect();
      return r.width >= 300 && r.height >= 40 && r.height <= 70 && /\d\d:\d\d/.test(e.textContent ?? "");
    };
    const all = [...root.querySelectorAll("*")].filter(ok);
    const leaf = all.filter((e) => !all.some((o) => o !== e && e.contains(o)));
    const btn = [...leaf[i]!.querySelectorAll("button")].find((b) => (b.textContent ?? "").trim() === "Restore");
    btn!.setAttribute("data-ro-press", "1");
  }, index);
  const b = page.locator("[data-ro-press]");
  await b.click();
  await page.evaluate(() => document.querySelectorAll("[data-ro-press]").forEach((e) => e.removeAttribute("data-ro-press")));
};
const settle = (page: Any, ms = 700) => page.waitForTimeout(ms);
const bodyOf = (d: Any) =>
  d.evaluateHandle((root: HTMLElement) => [...root.querySelectorAll<HTMLElement>("*")].find((n) => ["auto", "scroll"].includes(getComputedStyle(n).overflowY)));
const activeName = (page: Any) =>
  page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    return a ? (a.getAttribute("aria-label") ?? (a.textContent ?? "").trim()) : "";
  });
const RESTORE_TEXT = /^Restored the version from /;
const countRestoreRows = (rows: Row[]) => rows.filter((r) => RESTORE_TEXT.test(r.text) || /Restored the version from/.test(r.text)).length;
const dashTitle0 = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body.dashboard.widgets[0].props.title as string;

describe("restore-once: the dialog", () => {
  it("Restored takes the place of the button; the new restore row is on top with Current; Current is on one row only; the others keep Restore", async () => {
    const id = await dash(5);
    const { page, context, requests } = await open(id);
    const d = await openHistory(page);
    let rows = await rowsOf(d);
    expect(rows.length).toBe(5);
    expect(rows.map((r) => [r.current, r.restore])).toEqual([[true, false], [false, true], [false, true], [false, true], [false, true]]);
    await pressRestore(page, d, 2); // version 3
    await d.getByText(/^Restored the version from /).waitFor();
    await settle(page);
    rows = await rowsOf(d);
    expect(rows.length).toBe(6);
    expect(RESTORE_TEXT.test(rows[0]!.text.replace(/\s*(You|AI|\S+) · \d\d:\d\d.*$/, "")) || rows[0]!.text.includes("Restored the version from")).toBe(true);
    expect(rows[0]!.current).toBe(true);
    expect(rows.filter((r) => r.current).length, "Current on the top row only").toBe(1);
    // old rows v5 v4 v3 v2 v1 are rows 1..5: v3 (row 3) reads Restored, the others keep Restore
    expect(rows.slice(1).map((r) => [r.restored, r.restore])).toEqual([[false, true], [false, true], [true, false], [false, true], [false, true]]);
    expect(reverts(requests).map((r) => r.body)).toEqual([{ toVersion: 3 }]);
    expect(await nums(id)).toEqual([6, 5, 4, 3, 2, 1]);
    expect(await dashTitle0(id)).toBe("t3");
    // Restored looks and sits like Current: same size, weight, colour, width and right edge; the row is 44 px
    const cur = rows[0]!;
    const rs = rows[3]!;
    expect([rs.wordSize, rs.wordWeight, rs.wordColor]).toEqual([cur.wordSize, cur.wordWeight, cur.wordColor]);
    expect(Math.abs(rs.wordRight! - cur.wordRight!)).toBeLessThanOrEqual(1);
    expect(Math.round(rs.h)).toBe(44);
    // the meta ends at the same place in every row (one column)
    for (const r of rows) expect(Math.abs(r.right - cur.right)).toBeLessThanOrEqual(1);
    const btnRight = rows[1]!.buttonRight!;
    expect(btnRight).toBeLessThanOrEqual(cur.right + 1);
    await context.close();
  });

  it("Restored is muted text, not a control: no button, not focusable, same colour as Current", async () => {
    const id = await dash(4);
    const { page, context } = await open(id);
    const d = await openHistory(page);
    await pressRestore(page, d, 1);
    await d.getByText(/^Restored the version from /).waitFor();
    await settle(page);
    expect(await d.getByRole("button", { name: "Restored", exact: true }).count()).toBe(0);
    const w = d.getByText("Restored", { exact: true });
    expect(await w.count()).toBe(1);
    expect(await w.evaluate((e: HTMLElement) => e.closest("button") === null && e.tabIndex < 0)).toBe(true);
    const ps = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.color = "var(--color-text-muted)";
      document.body.append(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    });
    expect(await w.evaluate((e: HTMLElement) => getComputedStyle(e).color)).toBe(ps);
    await context.close();
  });

  it("the list keeps its place: scrolled down, the row in view stays where it is, for a restore that adds a row and for one that replaces it", async () => {
    const id = await dash(30);
    const { page, context } = await open(id);
    const d = await openHistory(page);
    const body = await bodyOf(d);
    await body.evaluate((e: HTMLElement) => (e.scrollTop = 700));
    await settle(page, 300);
    const before = await rowsOf(d);
    const inView = before.findIndex((r) => r.top > 300 && r.top < 500); // a row near the middle of the body
    expect(inView).toBeGreaterThan(5);
    const topBefore = before[inView]!.top;
    const scrollBefore = await body.evaluate((e: HTMLElement) => e.scrollTop);
    expect(scrollBefore).toBeGreaterThan(300);
    await pressRestore(page, d, inView);
    await d.getByText(/^Restored the version from /).waitFor();
    await settle(page);
    let after = await rowsOf(d);
    expect(await body.evaluate((e: HTMLElement) => e.scrollTop), "not scrolled to the top").toBeGreaterThan(300);
    // the pressed row is now the one one place lower in the list (a row was added above it), on screen where it was, reading Restored
    const pressed = after.findIndex((r) => r.restored);
    expect(pressed).toBe(inView + 1);
    expect(Math.abs(after[pressed]!.top - topBefore), "the row stays where it was on screen").toBeLessThanOrEqual(3);
    // the next restore replaces the restore row: the rows in view stay again
    const pos2 = after.findIndex((r, i) => i > pressed && r.top > 300 && r.top < 500 && r.restore);
    const keepTop = after[pos2]!.top;
    await pressRestore(page, d, pos2);
    await settle(page, 900);
    const again = await rowsOf(d);
    expect(again.length, "the restore row was replaced, not added").toBe(after.length);
    expect(await body.evaluate((e: HTMLElement) => e.scrollTop)).toBeGreaterThan(300);
    const pressed2 = again.findIndex((r) => r.restored);
    expect(pressed2).toBe(pos2);
    expect(Math.abs(again[pressed2]!.top - keepTop)).toBeLessThanOrEqual(3);
    after = again;
    expect(countRestoreRows(after)).toBe(1);
    await context.close();
  });

  it("at the top the list does not move at all", async () => {
    const id = await dash(30);
    const { page, context } = await open(id);
    const d = await openHistory(page);
    const body = await bodyOf(d);
    expect(await body.evaluate((e: HTMLElement) => e.scrollTop)).toBe(0);
    await pressRestore(page, d, 1);
    await d.getByText(/^Restored the version from /).waitFor();
    await settle(page);
    expect(await body.evaluate((e: HTMLElement) => e.scrollTop)).toBe(0);
    await context.close();
  });

  it("focus goes to Close after the restore, not to the page behind; Escape then closes the dialog", async () => {
    const id = await dash(5);
    const { page, context } = await open(id);
    const d = await openHistory(page);
    await pressRestore(page, d, 2);
    await d.getByText(/^Restored the version from /).waitFor();
    await settle(page, 400);
    expect(await activeName(page)).toBe("Close");
    expect(await d.evaluate((e: HTMLElement) => e.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await d.waitFor({ state: "detached" });
    await context.close();
  });

  it("focus goes to Close also when the restore was pressed with the keyboard", async () => {
    const id = await dash(5);
    const { page, context } = await open(id);
    const d = await openHistory(page);
    const btns = d.getByRole("button", { name: "Restore", exact: true });
    await btns.nth(1).focus();
    await page.keyboard.press("Enter");
    await d.getByText(/^Restored the version from /).waitFor();
    await settle(page, 400);
    expect(await activeName(page)).toBe("Close");
    await context.close();
  });

  it("no flash: the pressed row goes from Restore to Restoring… to Restored with no frame of a plain Restore after it; the list never empties or shows a loader; the body never jumps to the top", async () => {
    const id = await dash(30);
    const { page, context } = await open(id);
    const d = await openHistory(page);
    const body = await bodyOf(d);
    await body.evaluate((e: HTMLElement) => (e.scrollTop = 700));
    await settle(page, 300);
    const before = await rowsOf(d);
    const idx = before.findIndex((r) => r.top > 300 && r.top < 500);
    await d.evaluate((root: HTMLElement, i: number) => {
      const w = window as Any;
      w.__ro = { frames: [] as Any[], stop: false };
      const sc = [...root.querySelectorAll<HTMLElement>("*")].find((n) => ["auto", "scroll"].includes(getComputedStyle(n).overflowY))!;
      const rowsNow = () => {
        const ok = (e: Element) => {
          const r = e.getBoundingClientRect();
          return r.width >= 300 && r.height >= 40 && r.height <= 70 && /\d\d:\d\d/.test(e.textContent ?? "");
        };
        const all = [...root.querySelectorAll("*")].filter(ok);
        return all.filter((e) => !all.some((o) => o !== e && e.contains(o)));
      };
      const tick = () => {
        const rs = rowsNow();
        const states = rs.map((r) => {
          const b = [...r.querySelectorAll("button")].find((x) => /^Restor(e|ing…)$/.test((x.textContent ?? "").trim()));
          const t = (r.textContent ?? "").includes("Restored") && !/Restored the version/.test(r.textContent ?? "") ? "Restored" : b ? (b.textContent ?? "").trim() : (r.textContent ?? "").includes("Current") ? "Current" : "-";
          return t;
        });
        w.__ro.frames.push({ n: rs.length, scroll: sc.scrollTop, states, loading: /Loading|skeleton/i.test(root.innerHTML), dlgH: root.getBoundingClientRect().height, tops: rs.map((r) => r.getBoundingClientRect().top), i });
        if (!w.__ro.stop) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, idx);
    await pressRestore(page, d, idx);
    await d.getByText(/^Restored the version from /).waitFor();
    await settle(page, 1000);
    const frames: Any[] = await page.evaluate(() => {
      (window as Any).__ro.stop = true;
      return (window as Any).__ro.frames;
    });
    const firstRestoring = frames.findIndex((f) => f.states[idx] === "Restoring…");
    expect(firstRestoring, "the pressed row showed Restoring…").toBeGreaterThanOrEqual(0);
    const n0 = before.length;
    for (const [k, f] of frames.slice(firstRestoring).entries()) {
      expect(f.n, `frame ${k}: the list never loses rows`).toBeGreaterThanOrEqual(n0);
      expect(f.loading, `frame ${k}: no loader`).toBe(false);
      expect(f.scroll, `frame ${k}: no jump to the top`).toBeGreaterThan(300);
    }
    // a row added above shows with the row it moved Restored: no frame with the new row on top and the old state of the pressed row
    const added = frames.findIndex((f) => f.n === n0 + 1);
    expect(added).toBeGreaterThan(firstRestoring);
    for (const [k, f] of frames.slice(firstRestoring).entries()) {
      const pressedNow = f.n === n0 + 1 ? idx + 1 : idx;
      expect(f.states[pressedNow], `frame ${k}: ${JSON.stringify(f.states.slice(idx - 1, idx + 3))}`).not.toBe("Restore");
    }
    // the rows in view never move more than a few px while the list changes
    for (const f of frames.slice(added)) {
      const t = f.tops[idx + 1];
      expect(Math.abs(t - before[idx]!.top), "no jump of the pressed row").toBeLessThanOrEqual(3);
    }
    // the dialog box keeps its height (it is capped at 372 px of body)
    const hs = new Set(frames.slice(firstRestoring).map((f) => Math.round(f.dlgH)));
    expect(hs.size, `dialog heights ${[...hs]}`).toBe(1);
    await context.close();
  });

  it("Restored is still there after the dialog is closed and opened again, and after a reload", async () => {
    const id = await dash(5);
    const { page, context, requests } = await open(id);
    let d = await openHistory(page);
    await pressRestore(page, d, 2);
    await d.getByText(/^Restored the version from /).waitFor();
    await settle(page);
    await closeHistory(page);
    d = await openHistory(page);
    let rows = await rowsOf(d);
    expect(rows.map((r) => (r.current ? "C" : r.restored ? "R" : r.restore ? "b" : "?")).join("")).toBe("CbbRbb");
    await closeHistory(page);
    await page.reload();
    await page.getByRole("heading", { level: 1 }).waitFor();
    d = await openHistory(page);
    rows = await rowsOf(d);
    expect(rows.map((r) => (r.current ? "C" : r.restored ? "R" : r.restore ? "b" : "?")).join("")).toBe("CbbRbb");
    expect(reverts(requests).length).toBe(1);
    // a new page (another session) sees it too
    const o = await open(id);
    const d2 = await openHistory(o.page);
    expect((await rowsOf(d2)).map((r) => (r.current ? "C" : r.restored ? "R" : r.restore ? "b" : "?")).join("")).toBe("CbbRbb");
    await o.context.close();
    await context.close();
  });

  it("the restored version cannot be restored again: no Restore on its row, so no second request; pressing the same one over a stale list adds nothing", async () => {
    const id = await dash(5);
    const a = await open(id);
    const b = await open(id);
    const da = await openHistory(a.page);
    const db = await openHistory(b.page); // b's list is read now: v3 has Restore
    await pressRestore(a.page, da, 2);
    await da.getByText(/^Restored the version from /).waitFor();
    // b's stale dialog presses Restore on the same version 3
    await pressRestore(b.page, db, 2);
    await settle(b.page, 1000);
    expect(reverts(b.requests).map((r) => r.body)).toEqual([{ toVersion: 3 }]);
    expect(await nums(id), "no second version").toEqual([6, 5, 4, 3, 2, 1]);
    expect(await db.getByText(/Couldn’t restore/).count(), "no error: the answer was 200").toBe(0);
    const rows = await rowsOf(db);
    expect(rows.length).toBe(6);
    expect(rows.map((r) => (r.current ? "C" : r.restored ? "R" : r.restore ? "b" : "?")).join("")).toBe("CbbRbb");
    await a.context.close();
    await b.context.close();
  });

  it("concurrent reverts from two sessions (same version, at the same moment) add one version, and both dialogs end consistent", async () => {
    const id = await dash(5);
    const a = await open(id);
    const b = await open(id);
    const da = await openHistory(a.page);
    const db = await openHistory(b.page);
    await Promise.all([pressRestore(a.page, da, 2), pressRestore(b.page, db, 2)]);
    await a.page.waitForTimeout(1500);
    expect(await nums(id)).toEqual([6, 5, 4, 3, 2, 1]);
    for (const [pg, dd] of [[a.page, da], [b.page, db]] as Any[]) {
      expect(await dd.getByText(/Couldn’t restore/).count()).toBe(0);
      const rows = await rowsOf(dd);
      expect(rows.map((r) => (r.current ? "C" : r.restored ? "R" : r.restore ? "b" : "?")).join(""), `a dialog ${pg === a.page ? "A" : "B"}`).toBe("CbbRbb");
    }
    await a.context.close();
    await b.context.close();
  });

  it("concurrent reverts of different versions from two sessions leave one restore row at the top", async () => {
    const id = await dash(5);
    const a = await open(id);
    const b = await open(id);
    const da = await openHistory(a.page);
    const db = await openHistory(b.page);
    await Promise.all([pressRestore(a.page, da, 2), pressRestore(b.page, db, 3)]); // versions 3 and 2
    await a.page.waitForTimeout(1500);
    const vs = await vers(id);
    expect(vs.filter((v) => v.reason === "revert").length).toBe(1);
    expect(vs.length).toBe(6);
    await closeHistory(a.page);
    const d2 = await openHistory(a.page);
    const rows = await rowsOf(d2);
    expect(rows.filter((r) => r.restored).length).toBe(1);
    expect(countRestoreRows(rows)).toBe(1);
    await a.context.close();
    await b.context.close();
  });

  it("any change brings the button back: a save, a change with no new version (a widget moved), an AI turn", async () => {
    // a save
    let id = await dash(5);
    let o = await open(id);
    let d = await openHistory(o.page);
    await pressRestore(o.page, d, 2);
    await d.getByText(/^Restored the version from /).waitFor();
    await closeHistory(o.page);
    expect((await s.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 6, dashboard: titled("later") })).status).toBe(200);
    d = await openHistory(o.page);
    let rows = await rowsOf(d);
    expect(rows.some((r) => r.restored), "after a save").toBe(false);
    expect(rows.slice(1).every((r) => r.restore)).toBe(true);
    await o.context.close();
    // a change with no new version
    id = await dash(5);
    o = await open(id);
    d = await openHistory(o.page);
    await pressRestore(o.page, d, 2);
    await d.getByText(/^Restored the version from /).waitFor();
    await closeHistory(o.page);
    await moveInPlace(id, 6);
    d = await openHistory(o.page);
    rows = await rowsOf(d);
    expect(rows.some((r) => r.restored), "after a layout change in the current version").toBe(false);
    expect(rows.filter((r) => r.restore).length).toBe(5);
    expect(await nums(id)).toEqual([6, 5, 4, 3, 2, 1]);
    await o.context.close();
    // an AI turn
    id = await dash(5);
    o = await open(id);
    d = await openHistory(o.page);
    await pressRestore(o.page, d, 2);
    await d.getByText(/^Restored the version from /).waitFor();
    await closeHistory(o.page);
    s.script([json({ outcome: "changes", text: "Added a count.", widgets: [KPI("ro-ai", "AI count")] })]);
    const ws = (await s.api("GET", `/api/v1/dashboards/${id}`)).body.dashboard.widgets;
    s.script([json({ outcome: "changes", text: "Added a count.", widgets: [...ws, KPI("ro-ai", "AI count")] })]);
    const c = await s.api("POST", `/api/v1/dashboards/${id}/chat`, { message: "add a count", baseVersion: 6 });
    expect(c.body.status, JSON.stringify(c.body).slice(0, 200)).toBe("ok");
    d = await openHistory(o.page);
    rows = await rowsOf(d);
    expect(rows.some((r) => r.restored), "after an AI turn").toBe(false);
    await o.context.close();
  });

  it("the name is left out: a restore row whose dashboard title differs from the restored version's still shows Restored", async () => {
    const id = await dash(5);
    const { page, context } = await open(id);
    let d = await openHistory(page);
    await pressRestore(page, d, 2);
    await d.getByText(/^Restored the version from /).waitFor();
    await closeHistory(page);
    await q("UPDATE dashboard_versions SET document = jsonb_set(document, '{title}', '\"Renamed elsewhere\"') WHERE dashboard_id = $1 AND version = 6", [id]);
    d = await openHistory(page);
    const rows = await rowsOf(d);
    expect(rows.map((r) => (r.current ? "C" : r.restored ? "R" : r.restore ? "b" : "?")).join("")).toBe("CbbRbb");
    await context.close();
  });

  it("several restores in a row keep one restore row: the next replaces it, Restored moves to the last version, the first one has its button back", async () => {
    const id = await dash(5);
    const { page, context } = await open(id);
    const d = await openHistory(page);
    await pressRestore(page, d, 2); // v3
    await d.getByText(/^Restored the version from /).waitFor();
    await settle(page);
    let rows = await rowsOf(d);
    expect(rows.length).toBe(6);
    await pressRestore(page, d, 4); // v2 (rows: R, 5, 4, 3(Restored), 2, 1)
    await settle(page, 1000);
    rows = await rowsOf(d);
    expect(rows.length, "one restore row").toBe(6);
    expect(countRestoreRows(rows)).toBe(1);
    expect(rows.map((r) => (r.current ? "C" : r.restored ? "R" : r.restore ? "b" : "?")).join("")).toBe("CbbbRb");
    expect(await nums(id)).toEqual([7, 5, 4, 3, 2, 1]);
    await pressRestore(page, d, 2); // v4
    await settle(page, 1000);
    rows = await rowsOf(d);
    expect(rows.length).toBe(6);
    expect(rows.map((r) => (r.current ? "C" : r.restored ? "R" : r.restore ? "b" : "?")).join("")).toBe("CbRbbb");
    expect(await nums(id)).toEqual([8, 5, 4, 3, 2, 1]);
    await context.close();
  });

  it("the replaced restore row names the version of the last restore, with its date and time", async () => {
    const id = await dash(5);
    // one-date-format: the year is written when it is not this year
    const Y = new Date().getFullYear() === 2026 ? "" : " 2026";
    await q("UPDATE dashboard_versions SET created_at = '2026-11-15T14:02:00Z' WHERE dashboard_id = $1 AND version = 2", [id]);
    await q("UPDATE dashboard_versions SET created_at = '2026-11-16T09:30:00Z' WHERE dashboard_id = $1 AND version = 3", [id]);
    const { page, context } = await open(id);
    const d = await openHistory(page);
    await pressRestore(page, d, 2); // v3
    await d.getByText(`Restored the version from 16 Nov${Y}, 09:30`).waitFor();
    await settle(page);
    const rows = await rowsOf(d);
    await pressRestore(page, d, rows.length - 2); // v2
    await d.getByText(`Restored the version from 15 Nov${Y}, 14:02`).waitFor();
    await settle(page);
    expect(await d.getByText(`Restored the version from 16 Nov${Y}, 09:30`).count(), "the first restore row is gone").toBe(0);
    await context.close();
  });

  it("another version in between: a restore, then an edit (a new version), then a restore of another version adds a new row and the earlier restore row stays", async () => {
    const id = await dash(5);
    const { page, context } = await open(id);
    let d = await openHistory(page);
    await pressRestore(page, d, 2); // v6 restores 3
    await d.getByText(/^Restored the version from /).waitFor();
    await closeHistory(page);
    expect((await s.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 6, dashboard: titled("edit"), change: { widgetId: D.widgets[0]!.id, action: "edit", field: "title", value: "edit" } })).status).toBe(200);
    d = await openHistory(page);
    const before = await rowsOf(d);
    expect(before.length).toBe(7);
    await pressRestore(page, d, before.length - 2); // version 2
    await settle(page, 1000);
    const rows = await rowsOf(d);
    expect(rows.length).toBe(8);
    expect(countRestoreRows(rows), "the earlier restore row stays").toBe(2);
    expect(await nums(id)).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);
    await context.close();
  });

  it("a holder below edit sees Restored as text (no buttons), and the right areas are 84 px wide, in one column", async () => {
    const id = await dash(5);
    expect((await rev(id, 3)).status).toBe(200);
    const { page, context } = await open(id, { level: "view" });
    const d = await openHistory(page);
    const rows = await rowsOf(d);
    expect(rows.length).toBe(6);
    expect(await d.getByRole("button").count(), "only Close").toBe(1);
    expect(rows.map((r) => (r.current ? "C" : r.restored ? "R" : r.restore ? "b" : "-")).join("")).toBe("C--R--");
    const w = d.getByText("Restored", { exact: true });
    const box = await w.boundingBox();
    const cur = await d.getByText("Current", { exact: true }).boundingBox();
    expect(Math.abs(box!.x + box!.width - (cur!.x + cur!.width))).toBeLessThanOrEqual(1);
    for (const r of rows) expect(Math.abs(r.right - rows[0]!.right)).toBeLessThanOrEqual(1);
    // the meta of every row ends at the same place
    const metaRight = await d.evaluate((root: HTMLElement) =>
      [...root.querySelectorAll("*")].filter((n) => n.children.length === 0 && /^((You|AI|[A-Z][a-z]+) · )?\d\d:\d\d$/.test((n.textContent ?? "").trim())).map((n) => Math.round(n.getBoundingClientRect().right)),
    );
    expect(new Set(metaRight).size, `meta right edges ${metaRight}`).toBe(1);
    await context.close();
  });

  it("a failed restore keeps the list and shows the error; pressing again (now working) ends as Restored", async () => {
    const id = await dash(5);
    const { page, context } = await open(id);
    let fail = true;
    await page.route(new RegExp(`/api/v1/dashboards/${id}/revert$`), (route: Any) => (fail ? route.abort() : route.continue()));
    const d = await openHistory(page);
    await pressRestore(page, d, 2);
    await d.getByText("Couldn’t restore this version").waitFor();
    let rows = await rowsOf(d);
    expect(rows.length).toBe(5);
    expect(rows.some((r) => r.restored)).toBe(false);
    fail = false;
    await pressRestore(page, d, 2);
    await d.getByText(/^Restored the version from /).waitFor();
    await settle(page);
    expect(await d.getByText("Couldn’t restore this version").count()).toBe(0);
    rows = await rowsOf(d);
    expect(rows.map((r) => (r.current ? "C" : r.restored ? "R" : r.restore ? "b" : "?")).join("")).toBe("CbbRbb");
    await context.close();
  });

  it("a phone: nothing scrolls sideways and every row keeps one line with Restored in place", async () => {
    const id = await dash(5);
    expect((await rev(id, 3)).status).toBe(200);
    const { page, context } = await open(id, { width: 375 });
    const d = await openHistory(page);
    const rows = await rowsOf(d);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    expect(rows.filter((r) => r.restored).length).toBe(1);
    await context.close();
  });
});

describe("restore-once: Undo in the chat panel and Undo last change", () => {
  const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
  const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
  async function turn(page: Any, reply: Any, text: string, wait: string) {
    s.script([json(reply)]);
    await box(page).fill(text);
    await box(page).press("Enter");
    await panel(page).getByText(wait).waitFor();
  }
  const stored = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body.dashboard.widgets as Any[];

  it("Undo of a turn: one revert { toVersion: the version before }, the line reads Version N · Undone, and History shows the version before as Restored", async () => {
    const id = await dash(3);
    const { page, context, requests } = await open(id);
    await turn(page, { outcome: "changes", text: "Done.", widgets: [...(await stored(id)), KPI("ro-u1", "Undo me")] }, "add one", "Done.");
    expect(await nums(id)).toEqual([4, 3, 2, 1]);
    await panel(page).getByRole("button", { name: "Undo", exact: true }).click();
    await panel(page).getByText(/Undone/).waitFor();
    await settle(page);
    expect(reverts(requests).map((r) => r.body)).toEqual([{ toVersion: 3, undoTurn: true }]);
    expect(await nums(id)).toEqual([5, 4, 3, 2, 1]);
    expect(((await panel(page).locator(".pl-actions").textContent()) ?? "").replace(/\s+/g, " ").trim()).toBe("Version 4 · Undone");
    expect(await panel(page).getByRole("button", { name: "Undo", exact: true }).count()).toBe(0);
    const d = await openHistory(page);
    const rows = await rowsOf(d);
    expect(rows.length).toBe(5);
    // rows: v5 (Undo, Current), v4 (AI), v3 (Restored), v2, v1
    expect(rows.map((r) => (r.current ? "C" : r.restored ? "R" : r.restore ? "b" : "?")).join("")).toBe("CbRbb");
    await context.close();
  });

  it("Undo after a restore from History: the turn's Undo restores the restore row's version and both rows stay", async () => {
    const id = await dash(4);
    const { page, context, requests } = await open(id);
    let d = await openHistory(page);
    await pressRestore(page, d, 2); // v5 restores 2
    await d.getByText(/^Restored the version from /).waitFor();
    await closeHistory(page);
    await turn(page, { outcome: "changes", text: "Again.", widgets: [...(await stored(id)), KPI("ro-u2", "Second")] }, "add another", "Again.");
    expect(await nums(id)).toEqual([6, 5, 4, 3, 2, 1]);
    await panel(page).getByRole("button", { name: "Undo", exact: true }).click();
    await panel(page).getByText(/Undone/).waitFor();
    await settle(page);
    expect(reverts(requests).map((r) => r.body)).toEqual([{ toVersion: 2 }, { toVersion: 5, undoTurn: true }]);
    expect(await nums(id)).toEqual([7, 6, 5, 4, 3, 2, 1]);
    d = await openHistory(page);
    const rows = await rowsOf(d);
    expect(rows.length).toBe(7);
    expect(countRestoreRows(rows)).toBe(2);
    expect(rows.filter((r) => r.restored).length).toBe(1);
    await context.close();
  });

  it("Restore after Undo: a restore from History replaces the row that the Undo wrote", async () => {
    const id = await dash(3);
    const { page, context } = await open(id);
    await turn(page, { outcome: "changes", text: "Done.", widgets: [...(await stored(id)), KPI("ro-u3", "Undo me")] }, "add one", "Done.");
    await panel(page).getByRole("button", { name: "Undo", exact: true }).click();
    await panel(page).getByText(/Undone/).waitFor();
    expect(await nums(id)).toEqual([5, 4, 3, 2, 1]);
    const d = await openHistory(page);
    await pressRestore(page, d, 4); // version 1
    await settle(page, 1000);
    expect(await nums(id), "version 6 replaces version 5").toEqual([6, 4, 3, 2, 1]);
    const rows = await rowsOf(d);
    expect(rows.length).toBe(5);
    expect(countRestoreRows(rows)).toBe(1);
    expect(rows.filter((r) => r.restored).length).toBe(1);
    await context.close();
  });

  // The built app has no "Undo last change" and no inline "Edit <title> with AI" form: "Edit <title>" now selects the widget for the Ask AI panel
  // (widget-tools "Undo last change" is a living requirement with no UI). The route side is covered in tester-restore-once.integration.test.ts.
  it.skip("Undo last change after a widget edit with AI (no such button in the built app)", () => undefined);
});
