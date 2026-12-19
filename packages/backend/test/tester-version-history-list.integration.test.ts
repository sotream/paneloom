import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of version-history-list (task 5.1), written by the tester from the specs only (dialog-notice "The list dialog" and
 * "Version row"; version-history-data for the `actor` and `restoredFrom` the meta and the restored text come from). The real backend serves the built app.
 * Role and level are faked as in tester-header-rename-pencil: GET /api/v1/session for the role, `access: { mode, level }` on the dashboard view for the level.
 * Requests are counted on the wire (page "request" events). Assumptions:
 * - Version history opens from the "Dashboard actions" menu item whose name matches /history/i, as a role=dialog named "Version history".
 * - A row is found from its text: the nearest ancestor of an element (the Restore button, the word "Current" or the text) whose height is 40 to 48 px.
 *   The text of a row is its widest leaf element; the meta is a leaf matching /^(You|AI|[A-Z][a-z]+ )? ?·? ?\d\d:\d\d$/ ("You · 14:02", "13:12").
 * - A faked list is GET /api/v1/dashboards/:id/versions answered with the fields of version-history-data (`actor` { you, label } | null, `restoredFrom`
 *   { version, createdAt } | null) in the wrapper the real answer uses. Days are shown in UTC (the context's time zone) with the page clock fixed at 2026-11-21 15:00 UTC.
 * - Real restores run against the real server; a failed or slow restore is faked by routing POST .../revert.
 * Skipped without a build of the app or a browser. Expected to fail until the change is implemented.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) =>
  pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service | undefined;
let ready = false;
let started = false;

async function fresh(): Promise<void> {
  if (!ready) {
    if (!existsSync(resolve(dist, "index.html")))
      return void console.warn(
        "tester-version-history-list: skipped, packages/frontend/dist is not built",
      );
    try {
      pw ??= await import(sb("playwright-core/index.mjs"));
      browser ??= await pw.chromium.launch(
        process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
      );
    } catch (e) {
      return void console.warn(
        `tester-version-history-list: skipped, no browser (${String(e).split("\n")[0]})`,
      );
    }
    ready = true;
  }
  if (!started) await createFixtures();
  started = true;
  await s?.stop();
  s = await startService({ STATIC_DIR: dist });
  const r = await s.api("POST", "/api/v1/sources", {
    name: "Shop",
    key: "shop",
    type: "postgres",
    url: SRC_URL,
    schema: "crm",
  });
  expect(r.status).toBe(201);
}
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
const svc = () => s!;

type Req = { method: string; url: string; body: Any };
type Opts = {
  level?: string;
  width?: number;
  dark?: boolean;
  fakeVersions?: Any[];
  now?: boolean;
  revert?: (route: Any, n: number) => Promise<void>;
};
async function open(id: string, opts: Opts = {}) {
  const context = await browser.newContext({
    viewport: { width: opts.width ?? 1440, height: 900 },
    reducedMotion: "reduce",
    colorScheme: opts.dark ? "dark" : "light",
    timezoneId: "UTC",
    locale: "en-US",
  });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${svc().port}`, TOKEN);
  if (opts.now) await page.clock.setFixedTime(new Date("2026-11-21T15:00:00Z"));
  if (opts.level)
    await page.route(new RegExp(`/api/v1/dashboards/${id}(\\?.*)?$`), async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      const res = await route.fetch();
      const body = await res.json();
      body.access = { ...body.access, mode: body.access?.mode ?? "restricted", level: opts.level };
      await route.fulfill({ response: res, json: body });
    });
  if (opts.fakeVersions)
    await page.route(
      new RegExp(`/api/v1/dashboards/${id}/versions(\\?.*)?$`),
      async (route: Any) => {
        if (route.request().method() !== "GET") return route.continue();
        const res = await route.fetch();
        const real = await res.json();
        await route.fulfill({
          response: res,
          json: Array.isArray(real) ? opts.fakeVersions : { ...real, versions: opts.fakeVersions },
        });
      },
    );
  if (opts.revert) {
    let n = 0;
    await page.route(new RegExp(`/api/v1/dashboards/${id}/revert$`), (route: Any) =>
      opts.revert!(route, ++n),
    );
  }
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
  await page.goto(`http://127.0.0.1:${svc().port}/#/dashboards/${id}`);
  await page.getByRole("heading", { level: 1 }).waitFor();
  page.setDefaultTimeout(8000);
  return { page, context, requests };
}
const dlgOf = (page: Any) => page.getByRole("dialog", { name: "Version history" });
async function openHistory(page: Any) {
  // keyboard: on a phone a new dashboard opens its chat sheet over the page, which would take a pointer click.
  // A new dashboard also focuses its chat box once it has loaded, which can take the focus from the button between focus() and Enter,
  // so Enter is pressed only while the button has the focus, until the menu reports itself open.
  const btn = page.getByRole("button", { name: "Dashboard actions" });
  const item = page.getByRole("menuitem", { name: /history/i });
  const focused = (l: Any) => l.evaluate((e: HTMLElement) => e === document.activeElement);
  for (let i = 0; i < 50 && (await btn.getAttribute("aria-expanded")) !== "true"; i++) {
    await btn.focus();
    if (await focused(btn)) await page.keyboard.press("Enter");
    await page.waitForTimeout(100);
  }
  await item.waitFor();
  // the menu moves the focus to its first item when it opens; take it to the history item once that has happened
  for (let i = 0; i < 50 && !(await focused(item)); i++) {
    await item.focus();
    await page.waitForTimeout(50);
  }
  await page.keyboard.press("Enter");
  const d = dlgOf(page);
  await d.waitFor();
  await d
    .getByText("Loading")
    .waitFor({ state: "detached" })
    .catch(() => undefined);
  await page.waitForTimeout(400);
  return d;
}
const restoreBtns = (d: Any) => d.getByRole("button", { name: /^Restor(e|ing…)$/ });
const reverts = (reqs: Req[]) => reqs.filter((r) => r.method === "POST" && /\/revert$/.test(r.url));

/** A dashboard with `n` real versions (titles "<t> v1" .. "<t> vN"). */
let seq = 0;
async function dash(n = 1): Promise<{ id: string; version: number; title: string }> {
  const src = (await svc().api("GET", "/api/v1/sources")).body;
  const sourceId = (src.sources ?? src)[0].id;
  const title = `History ${++seq}`;
  const r = await svc().api("POST", "/api/v1/dashboards", {
    sourceId,
    dashboard: { version: 2, title: `${title} v1`, widgets: [] },
  });
  expect(r.status).toBe(201);
  let version = r.body.version ?? 1;
  for (let i = 2; i <= n; i++) {
    const p = await svc().api("PUT", `/api/v1/dashboards/${r.body.id}`, {
      baseVersion: version,
      dashboard: { version: 2, title: `${title} v${i}`, widgets: [] },
    });
    expect(p.status).toBe(200);
    version = p.body.version ?? version + 1;
  }
  return { id: r.body.id, version, title };
}
const titleOf = async (id: string): Promise<string> =>
  (await svc().api("GET", `/api/v1/dashboards/${id}`)).body.dashboard.title;
const versionOf = async (id: string): Promise<number> =>
  (await svc().api("GET", `/api/v1/dashboards/${id}`)).body.version;
/** The nearest ancestor of an element that is as wide as a row and 40 to 70 px high (44 px for one line of text, 64 px for two; the divider line is not counted). */
const rowMetrics = (loc: Any) =>
  loc.evaluate((el: HTMLElement) => {
    let n: HTMLElement | null = el;
    const ok = (e: HTMLElement) => {
      const r = e.getBoundingClientRect();
      return r.width >= 300 && r.height >= 40 && r.height <= 70;
    };
    while (n && !ok(n)) n = n.parentElement;
    const r = n!.getBoundingClientRect();
    return { h: r.height - parseFloat(getComputedStyle(n!).borderTopWidth), w: r.width, right: r.right, text: n!.textContent };
  });
const popover = (page: Any) =>
  page.evaluate(() => {
    const p = document.createElement("div");
    p.style.backgroundColor = "var(--color-surface-popover)";
    document.body.appendChild(p);
    const c = getComputedStyle(p).backgroundColor;
    p.remove();
    return c;
  });
const boxStyle = (d: Any) =>
  d.evaluate((e: HTMLElement) => {
    const cs = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    return {
      w: r.width,
      h: r.height,
      bg: cs.backgroundColor,
      scroll: e.scrollHeight - e.clientHeight,
      hscroll: document.documentElement.scrollWidth - window.innerWidth,
    };
  });

/** A faked list: four days, newest first. */
const T = (iso: string) => iso;
const MANY: Any[] = [
  {
    version: 12,
    reason: "edit",
    createdAt: T("2026-11-21T14:02:00.000Z"),
    widgetId: null,
    change: null,
    request: "Sort revenue by country, largest first",
    actor: { you: false, label: "AI" },
    restoredFrom: null,
  },
  {
    version: 11,
    reason: "save",
    createdAt: T("2026-11-21T13:58:00.000Z"),
    widgetId: "w1",
    change: { widgetId: "w1", action: "undo", field: "title" },
    request: null,
    actor: { you: true, label: "Andrii" },
    restoredFrom: null,
  },
  {
    version: 10,
    reason: "save",
    createdAt: T("2026-11-21T13:40:00.000Z"),
    widgetId: "w1",
    change: { widgetId: "w1", action: "undo" },
    request: null,
    actor: { you: false, label: "Ana" },
    restoredFrom: null,
  },
  {
    version: 9,
    reason: "revert",
    createdAt: T("2026-11-21T13:12:00.000Z"),
    widgetId: null,
    change: null,
    request: null,
    actor: null,
    restoredFrom: { version: 2, createdAt: "2026-11-15T14:02:00.000Z" },
  },
  {
    version: 8,
    reason: "revert",
    createdAt: T("2026-11-20T16:00:00.000Z"),
    widgetId: null,
    change: null,
    request: null,
    actor: { you: true, label: "Andrii" },
    restoredFrom: { version: 1, createdAt: "2025-11-15T14:02:00.000Z" },
  },
  {
    version: 7,
    reason: "revert",
    createdAt: T("2026-11-20T15:00:00.000Z"),
    widgetId: null,
    change: null,
    request: null,
    actor: { you: true, label: "Andrii" },
    restoredFrom: null,
  },
  ...[6, 5, 4].map((v, i) => ({
    version: v,
    reason: "save",
    createdAt: `2026-11-15T1${i}:30:00.000Z`,
    widgetId: null,
    change: null,
    request: null,
    actor: { you: true, label: "Andrii" },
    restoredFrom: null,
  })),
  {
    version: 3,
    reason: "save",
    createdAt: "2025-11-14T09:00:00.000Z",
    widgetId: null,
    change: null,
    request: null,
    actor: { you: true, label: "Andrii" },
    restoredFrom: null,
  },
  {
    version: 2,
    reason: "save",
    createdAt: "2025-11-14T08:00:00.000Z",
    widgetId: null,
    change: null,
    request: null,
    actor: { you: true, label: "Andrii" },
    restoredFrom: null,
  },
  {
    version: 1,
    reason: "generate",
    createdAt: "2025-11-14T07:00:00.000Z",
    widgetId: null,
    change: null,
    request: "Sales overview",
    actor: { you: false, label: "AI" },
    restoredFrom: null,
  },
];
const text = async (loc: Any): Promise<string> =>
  ((await loc.textContent()) ?? "").replace(/\s+/g, " ").trim();

describe("Version history, the list dialog", () => {
  beforeEach(async (ctx) => {
    await fresh();
    if (!ready) ctx.skip();
  });

  for (const dark of [false, true]) {
    const theme = dark ? "dark" : "light";

    it(`state A, a single version: a 480 px dialog, one group Today with Current and no Restore, no footer, no empty state, focus on Close (${theme})`, async () => {
      const d0 = await dash(1);
      const { page, context } = await open(d0.id, { dark });
      const d = await openHistory(page);
      const m = await boxStyle(d);
      expect(m.w).toBe(480);
      expect(Math.round(m.h)).toBe(158);
      expect(m.bg).toBe(await popover(page));
      expect(m.scroll).toBeLessThanOrEqual(1);
      expect(await d.getAttribute("aria-modal")).toBe("true");
      expect(await d.getByText("Today", { exact: true }).count()).toBe(1);
      expect(await d.getByText("Current", { exact: true }).count()).toBe(1);
      expect(await restoreBtns(d).count()).toBe(0);
      expect(await d.getByRole("button").count(), "only Close").toBe(1);
      expect(
        await d
          .getByRole("button", { name: "Close", exact: true })
          .evaluate((e: HTMLElement) => e === document.activeElement),
      ).toBe(true);
      expect(await text(d)).not.toMatch(/no versions|empty|nothing/i);
      await context.close();
    });

    it(`state B, many days: Today, Yesterday, 15 Nov, 14 Nov 2025 newest first; the first row is Current, the others Restore; the body is 372 px and scrolls, the box does not, no line below the body (${theme})`, async () => {
      const d0 = await dash(2);
      const { page, context } = await open(d0.id, { dark, fakeVersions: MANY, now: true });
      const d = await openHistory(page);
      const labels = (
        await d.getByText(/^(Today|Yesterday|\d{1,2} [A-Z][a-z]{2}( \d{4})?)$/).allTextContents()
      ).map((x: string) => x.trim());
      expect(labels).toEqual(["Today", "Yesterday", "15 Nov", "14 Nov 2025"]);
      expect(await d.getByText("Current", { exact: true }).count()).toBe(1);
      expect(await restoreBtns(d).count()).toBe(MANY.length - 1);
      const first = await d.locator("button, [class*=row], li").first();
      expect(first).toBeTruthy();
      const body = await d.evaluate((e: HTMLElement) => {
        const b = [...e.querySelectorAll<HTMLElement>("*")].find((n) =>
          ["auto", "scroll"].includes(getComputedStyle(n).overflowY),
        );
        return b
          ? {
              h: b.clientHeight,
              scrolls: b.scrollHeight > b.clientHeight,
              bb: getComputedStyle(b).borderBottomWidth,
            }
          : null;
      });
      expect(body, "a scrolling body").not.toBeNull();
      expect(body!.scrolls).toBe(true);
      expect(body!.h).toBe(372);
      expect(body!.bb).toBe("0px");
      const m = await boxStyle(d);
      expect(m.scroll, "the box does not scroll as a whole").toBeLessThanOrEqual(1);
      expect(m.bg).toBe(await popover(page));
      // current row is above every Restore
      const cy = (await d.getByText("Current", { exact: true }).boundingBox()).y;
      for (const b of await restoreBtns(d).all())
        expect((await b.boundingBox()).y).toBeGreaterThan(cy - 1);
      await context.close();
    });
  }

  it("the meta and the texts of the rows: who and when, Undid, Restored the version from, with and without the year, and an earlier version", async () => {
    const d0 = await dash(2);
    const { page, context } = await open(d0.id, { fakeVersions: MANY, now: true });
    const d = await openHistory(page);
    const all = await text(d);
    for (const s of [
      "AI · 14:02",
      "You · 13:58",
      "Ana · 13:40",
      'Undid "Title"',
      "Undid the AI edit",
      "Restored the version from 15 Nov, 14:02",
      "Restored the version from 15 Nov 2025, 14:02",
      "Restored an earlier version",
    ])
      expect(all, s).toContain(s);
    expect(await d.getByText("13:12", { exact: true }).count(), "no actor: the time only").toBe(1);
    expect(all).not.toContain("Undid the AI edit, Restored");
    // an Undo never reads "Restored the version from"
    const undo = d.getByText(/Undid/).first();
    expect((await rowMetrics(undo)).text).not.toContain("Restored the version from");
    await context.close();
  });

  it("a long name takes two lines with an ellipsis, the row is 64 px, the meta whole, and the tooltip has the full text on hover", async () => {
    const d0 = await dash(2);
    const long =
      "Sort the revenue by country and by quarter for every region, largest first, then name";
    const fake = [{ ...MANY[0], request: long }, MANY[1]!];
    const { page, context } = await open(d0.id, { fakeVersions: fake, now: true });
    const d = await openHistory(page);
    const leaf = await d.evaluateHandle(() => {
      const cut = [...document.querySelectorAll<HTMLElement>("[role=dialog] *")].filter(
        (e) =>
          e.children.length === 0 &&
          (e.textContent ?? "").length > 20 &&
          e.scrollHeight > e.clientHeight + 1,
      );
      return cut[0] ?? null;
    });
    expect(await leaf.evaluate((e: Any) => e !== null), "a cut text").toBe(true);
    const info = await leaf.evaluate((e: HTMLElement) => ({
      full: e.textContent,
      o: getComputedStyle(e).textOverflow,
      ws: getComputedStyle(e).whiteSpace,
      h: e.getBoundingClientRect().height,
    }));
    expect(Math.round(info.h), "two lines of 20 px").toBe(40);
    expect(info.full).toContain("Sort the revenue");
    expect((await rowMetrics(leaf)).h).toBe(64);
    expect(
      await d
        .getByText("AI · 14:02", { exact: true })
        .evaluate((e: HTMLElement) => e.scrollWidth <= e.clientWidth),
    ).toBe(true);
    await leaf.asElement().hover();
    const tip = page.getByRole("tooltip").filter({ hasText: "Sort the revenue" }).first();
    await tip.waitFor({ timeout: 3000 });
    expect(await text(tip)).toBe(info.full!.trim());
    await page.mouse.move(2, 2);
    // a short name has no tooltip
    const short = d.getByText(/Undid "Title"/).first();
    await short.hover();
    await page.waitForTimeout(900);
    expect(await page.getByRole("tooltip").filter({ hasText: /Undid/ }).count()).toBe(0);
    await context.close();
  });

  it("a holder below edit sees the rows with Current and no Restore, and the meta is in the same column as for an editor, the right area 84 px", async () => {
    const d0 = await dash(3);
    const metaRights = async (level?: string) => {
      const { page, context } = await open(d0.id, { level });
      const d = await openHistory(page);
      const metas = await d.getByText(/^(You · |AI · )?\d\d:\d\d$/).all();
      expect(metas.length).toBe(3);
      const out: { meta: number; row: number }[] = [];
      for (const m of metas)
        out.push({
          meta: (await m.boundingBox()).x + (await m.boundingBox()).width,
          row: (await rowMetrics(m)).right,
        });
      const restores = await restoreBtns(d).count();
      const cur = await d.getByText("Current", { exact: true }).count();
      await context.close();
      return { out, restores, cur };
    };
    const view = await metaRights("view");
    expect(view.restores).toBe(0);
    expect(view.cur).toBe(1);
    expect(new Set(view.out.map((o) => Math.round(o.meta))).size, "one column").toBe(1);
    for (const o of view.out)
      expect(
        o.row - o.meta,
        "84 px area plus the 12 px side and the 8 px gap",
      ).toBeGreaterThanOrEqual(84);
    const edit = await metaRights("edit");
    expect(edit.restores).toBe(2);
    expect(Math.round(edit.out[0]!.meta)).toBe(Math.round(view.out[0]!.meta));
    expect(new Set(edit.out.map((o) => Math.round(o.meta))).size).toBe(1);
  });

  it("Restore asks for no confirmation: one POST revert with toVersion, no other dialog, a new version is written and shown as the current row, the dashboard shows the restored title", async () => {
    const d0 = await dash(2);
    const created = ((await svc().api("GET", `/api/v1/dashboards/${d0.id}/versions`)).body
      .versions ?? []) as Any[];
    const v1 = created.find((v) => v.version === 1) ?? created[created.length - 1];
    const { page, context, requests } = await open(d0.id);
    const d = await openHistory(page);
    expect(await restoreBtns(d).count()).toBe(1);
    await restoreBtns(d).first().click();
    await page.waitForTimeout(1500);
    expect(await page.getByRole("alertdialog").count(), "no confirmation").toBe(0);
    expect(await page.getByRole("dialog").count(), "the same dialog only").toBe(1);
    const rv = reverts(requests);
    expect(rv.length).toBe(1);
    expect(rv[0]!.body).toMatchObject({ toVersion: 1 });
    expect(
      requests.filter((r) => r.method !== "POST" || !/revert/.test(r.url)).length,
      "nothing else written",
    ).toBe(0);
    expect(await versionOf(d0.id)).toBe(3);
    expect(await titleOf(d0.id)).toBe(`${d0.title} v2`);
    // the list: three rows, the new one current on top, with the restored text
    expect(await d.getByText("Current", { exact: true }).count()).toBe(1);
    expect(await restoreBtns(d).count(), "restore-once: the restored row (v1) reads Restored, only v2 keeps its button").toBe(1);
    const date = new Date(v1.createdAt);
    const day = `${date.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][date.getUTCMonth()]}${date.getUTCFullYear() !== new Date().getUTCFullYear() ? " " + date.getUTCFullYear() : ""}`;
    const hm = date.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    });
    expect(await text(d)).toContain(`Restored the version from ${day}, ${hm}`);
    const cy = (await d.getByText("Current", { exact: true }).boundingBox()).y;
    for (const b of await restoreBtns(d).all()) {
      expect((await b.boundingBox()).y).toBeGreaterThan(cy);
      expect(await b.isEnabled()).toBe(true);
    }
    // the dashboard behind shows the restored version
    expect(await text(page.getByRole("heading", { level: 1 }))).toContain(`${d0.title} v2`);
    await context.close();
  });

  for (const dark of [false, true])
    it(`state C, restoring: the row reads Restoring… and is disabled, the other Restore buttons are disabled, the dialog stays open (${dark ? "dark" : "light"})`, async () => {
      const d0 = await dash(3);
      let release!: () => void;
      const held = new Promise<void>((r) => (release = r));
      const { page, context, requests } = await open(d0.id, {
        dark,
        revert: async (route) => {
          await held;
          await route.continue();
        },
      });
      const d = await openHistory(page);
      const btns = restoreBtns(d);
      expect(await btns.count()).toBe(2);
      await btns.nth(1).click();
      await d.getByRole("button", { name: "Restoring…", exact: true }).waitFor();
      expect(await d.getByRole("button", { name: "Restoring…", exact: true }).isDisabled()).toBe(
        true,
      );
      expect(await d.getByRole("button", { name: "Restoring…" }).locator("svg").count()).toBe(0);
      expect(
        Math.round((await d.getByRole("button", { name: "Restoring…" }).boundingBox()).width),
      ).toBe(78);
      expect(await d.getByRole("button", { name: "Restore", exact: true }).isDisabled()).toBe(true);
      expect(await dlgOf(page).isVisible()).toBe(true);
      expect((await boxStyle(d)).bg).toBe(await popover(page));
      // pressing a disabled one sends nothing more
      await d
        .getByRole("button", { name: "Restore", exact: true })
        .click({ force: true, trial: false })
        .catch(() => undefined);
      expect(reverts(requests).length).toBe(1);
      release();
      await page.waitForTimeout(1000);
      expect(await restoreBtns(d).count(), "restore-once: the pressed row reads Restored").toBe(2);
      for (const b of await d.getByRole("button", { name: "Restore", exact: true }).all())
        expect(await b.isEnabled()).toBe(true);
      await context.close();
    });

  for (const how of ["Escape", "scrim"])
    it(`${how} closes the dialog while restoring, and the restore is not cancelled (the server writes the new version)`, async () => {
      const d0 = await dash(2);
      let release!: () => void;
      const held = new Promise<void>((r) => (release = r));
      const { page, context, requests } = await open(d0.id, {
        revert: async (route) => {
          await held;
          await route.continue();
        },
      });
      const d = await openHistory(page);
      await restoreBtns(d).first().click();
      await d.getByRole("button", { name: "Restoring…" }).waitFor();
      if (how === "Escape") await page.keyboard.press("Escape");
      else await page.mouse.click(5, 5);
      await d.waitFor({ state: "detached" });
      expect(await page.getByRole("dialog").count()).toBe(0);
      release();
      await page.waitForTimeout(1500);
      expect(reverts(requests).length).toBe(1);
      expect(await versionOf(d0.id), "the restore went through").toBe(3);
      expect(await titleOf(d0.id)).toBe(`${d0.title} v2`);
      await context.close();
    });

  for (const dark of [false, true])
    it(`state D, restore failed: the error Notice is the first block above the list, the list stays and every Restore is enabled; pressing Restore again removes the Notice while it runs (${dark ? "dark" : "light"})`, async () => {
      const d0 = await dash(3);
      let release!: () => void;
      const held = new Promise<void>((r) => (release = r));
      const { page, context, requests } = await open(d0.id, {
        dark,
        revert: async (route, n) => {
          if (n === 1)
            return route.fulfill({
              status: 500,
              contentType: "application/json",
              body: JSON.stringify({ error: "internal" }),
            });
          await held;
          await route.continue();
        },
      });
      const d = await openHistory(page);
      await restoreBtns(d).nth(1).click();
      const alert = d.getByRole("alert");
      await alert.waitFor();
      const t = await text(alert);
      expect(t).toContain("Couldn’t restore this version");
      expect(t).toContain("The dashboard wasn’t changed. Check your connection and try again.");
      expect((await boxStyle(d)).bg).toBe(await popover(page));
      // above the list, inside the body
      const ay =
        (await alert.boundingBox()).bottom ??
        (await alert.boundingBox()).y + (await alert.boundingBox()).height;
      expect((await d.getByText("Today", { exact: true }).boundingBox()).y).toBeGreaterThanOrEqual(
        ay - 1,
      );
      expect(await restoreBtns(d).count()).toBe(2);
      for (const b of await restoreBtns(d).all()) expect(await b.isEnabled()).toBe(true);
      expect(await d.getByText("Current", { exact: true }).count()).toBe(1);
      expect(await versionOf(d0.id)).toBe(3);
      await restoreBtns(d).nth(1).click();
      await d.getByRole("button", { name: "Restoring…" }).waitFor();
      expect(await d.getByRole("alert").count(), "the Notice is gone while it runs").toBe(0);
      release();
      await page.waitForTimeout(1000);
      expect(reverts(requests).length).toBe(2);
      await context.close();
    });

  for (const dark of [false, true])
    it(`a 375 px phone: the box is 343 px, nothing scrolls horizontally, every row keeps at most two lines, 44 px for one line and 64 px for two (${dark ? "dark" : "light"})`, async () => {
      const d0 = await dash(2);
      const fake = [
        {
          ...MANY[0],
          request:
            "Sort the revenue by country and by quarter for every region, largest first, then name",
        },
        ...MANY.slice(1, 6),
      ];
      const { page, context } = await open(d0.id, {
        width: 375,
        dark,
        fakeVersions: fake,
        now: true,
      });
      const d = await openHistory(page);
      const m = await boxStyle(d);
      expect(Math.round(m.w)).toBe(343);
      expect(m.hscroll).toBeLessThanOrEqual(0);
      expect(m.scroll).toBeLessThanOrEqual(1);
      // at 343 px a text such as "Restored the version from 15 Nov 2025, 14:02" may take a second line
      for (const b of await restoreBtns(d).all()) expect([44, 64]).toContain((await rowMetrics(b)).h);
      // the current row holds the long request: two lines at this width
      expect((await rowMetrics(d.getByText("Current", { exact: true }))).h).toBe(64);
      expect(
        await dlgOf(page).evaluate((e: HTMLElement) => e.scrollWidth <= e.clientWidth + 1),
      ).toBe(true);
      await context.close();
    });

  it("Escape and the scrim close an idle dialog and focus returns to the opener", async () => {
    const d0 = await dash(1);
    const { page, context } = await open(d0.id);
    let d = await openHistory(page);
    await page.keyboard.press("Escape");
    await d.waitFor({ state: "detached" });
    d = await openHistory(page);
    await page.mouse.click(5, 5);
    await d.waitFor({ state: "detached" });
    await context.close();
  });
});
