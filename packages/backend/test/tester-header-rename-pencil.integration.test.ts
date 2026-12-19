import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of the change header-rename-pencil (task group 3.1), written by the tester from its specs only
 * (app-navigation "Dashboard page header" and "The dashboard card's menu", built on new-dashboard-draft). The real backend
 * serves the built app. The role is faked through GET /api/v1/session; a view-only level is faked by adding level: "view"
 * as access.level to the dashboard view (GET /api/v1/dashboards/:id) and as level to the list rows. Selectors: pencil = button "Rename dashboard";
 * field = textbox "Dashboard title" (a draft's field is found by its placeholder); title = heading level 1; card = button
 * "Actions for <title>" and the link <title>. Skipped without a build of the app or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) =>
  pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
const UUID = "[0-9a-f-]{36}";
let pw: Any;
let browser: Any;
let s: Service | undefined;
let ready = false;
let started = false;

/** A service on a fresh database with the named sources (all on the crm fixture schema). */
async function fresh(names: string[]): Promise<Record<string, string>> {
  if (!ready) {
    if (!existsSync(resolve(dist, "index.html")))
      return (
        console.warn("tester-header-rename-pencil: skipped, packages/frontend/dist is not built"),
        {}
      );
    try {
      pw ??= await import(sb("playwright-core/index.mjs"));
      browser ??= await pw.chromium.launch(
        process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
      );
    } catch (e) {
      return (
        console.warn(
          `tester-header-rename-pencil: skipped, no browser (${String(e).split("\n")[0]})`,
        ),
        {}
      );
    }
    ready = true;
  }
  if (!started) await createFixtures();
  started = true;
  await s?.stop();
  s = await startService({ STATIC_DIR: dist });
  const ids: Record<string, string> = {};
  for (const name of names) {
    const r = await s.api("POST", "/api/v1/sources", {
      name,
      key: name.toLowerCase(),
      type: "postgres",
      url: SRC_URL,
      schema: "crm",
    });
    expect(r.status).toBe(201);
    ids[name] = r.body.id;
  }
  return ids;
}
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
const svc = () => s!;

type Req = { method: string; url: string; body: Any };
async function open(hash: string, opts: { role?: string; level?: string; width?: number } = {}) {
  const context = await browser.newContext({
    viewport: { width: opts.width ?? 1440, height: 900 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${svc().port}`, TOKEN);
  if (opts.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: opts.role };
      await route.fulfill({ response: res, json: body });
    });
  if (opts.level)
    await page.route(
      new RegExp("/api/v1/dashboards(/[0-9a-f-]{36})?(\\?.*)?$"),
      async (route: Any) => {
        if (route.request().method() !== "GET") return route.continue();
        const res = await route.fetch();
        const body = await res.json();
        if (Array.isArray(body.dashboards))
          body.dashboards = body.dashboards.map((d: Any) => ({ ...d, level: opts.level }));
        else
          body.access = {
            ...body.access,
            mode: body.access?.mode ?? "restricted",
            level: opts.level,
          };
        await route.fulfill({ response: res, json: body });
      },
    );
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET") {
      const raw = r.postData();
      let body: Any = raw;
      try {
        body = JSON.parse(raw ?? "null");
      } catch {
        /* raw */
      }
      requests.push({ method: r.method(), url: r.url(), body });
    }
  });
  await page.goto(`http://127.0.0.1:${svc().port}/${hash}`);
  if (opts.width && opts.width < 700) await page.getByRole("heading", { level: 1 }).waitFor();
  else await page.getByRole("navigation").first().waitFor();
  await page.waitForTimeout(800);
  page.setDefaultTimeout(8000);
  return { page, context, requests };
}
const puts = (reqs: Req[]) => reqs.filter((r) => r.method === "PUT");
const settle = (page: Any, ms = 500) => page.waitForTimeout(ms);
const pencil = (page: Any) => page.getByRole("button", { name: "Rename dashboard", exact: true });
const actions = (page: Any) => page.getByRole("button", { name: "Dashboard actions", exact: true });
const field = (page: Any) => page.getByRole("textbox", { name: "Dashboard title" });
const h1 = (page: Any) => page.getByRole("heading", { level: 1 });
const draftField = (page: Any) => page.getByPlaceholder("Untitled dashboard");
const allSelected = (loc: Any): Promise<boolean> =>
  loc.evaluate(
    (el: HTMLInputElement) =>
      document.activeElement === el &&
      el.value.length > 0 &&
      el.selectionStart === 0 &&
      el.selectionEnd === el.value.length,
  );
const bump = async (page: Any) => page.locator("body").click({ position: { x: 3, y: 3 } });
let n = 0;
async function dash(title: string): Promise<{ id: string; sourceId: string }> {
  const src = (await svc().api("GET", "/api/v1/sources")).body;
  const sourceId = (src.sources ?? src)[0].id;
  const r = await svc().api("POST", "/api/v1/dashboards", {
    sourceId,
    dashboard: { version: 2, title, widgets: [] },
  });
  expect(r.status).toBe(201);
  return { id: r.body.id, sourceId };
}
const stored = async (id: string): Promise<string> => {
  const b = (await svc().api("GET", `/api/v1/dashboards/${id}`)).body;
  return b.title ?? b.dashboard?.title;
};
const unique = (p: string) => `${p} ${++n}`;

describe("the pencil button in the header", () => {
  beforeEach(async (ctx) => {
    await fresh(["Shop"]);
    if (!ready) ctx.skip();
  });

  it("is visible without hover, named and tooltipped Rename dashboard, right of the title and before the actions button", async () => {
    const t = unique("Shop sales");
    const d = await dash(t);
    for (const role of ["editor", "admin"]) {
      const { page, context } = await open(`#/dashboards/${d.id}`, { role });
      await h1(page).waitFor();
      await page.mouse.move(2, 2);
      expect(await pencil(page).isVisible()).toBe(true);
      expect(
        await pencil(page).evaluate((el: HTMLElement) => Number(getComputedStyle(el).opacity)),
        role,
      ).toBeGreaterThan(0.9);
      const hb = await h1(page).boundingBox();
      const pb = await pencil(page).boundingBox();
      const ab = await actions(page).boundingBox();
      expect(pb!.x, "right of the title text").toBeGreaterThanOrEqual(hb!.x + 1);
      expect(pb!.x, "before the actions button").toBeLessThan(ab!.x);
      expect(await pencil(page).locator("svg").count()).toBeGreaterThan(0);
      await pencil(page).hover();
      const tip = page.getByRole("tooltip").first();
      await tip.waitFor();
      expect(((await tip.textContent()) ?? "").trim()).toBe("Rename dashboard");
      await page.mouse.move(2, 2);
      await pencil(page).focus();
      await page.getByRole("tooltip").first().waitFor();
      await context.close();
    }
  });

  it("click opens the title field with all the text selected and the pencil hidden; Enter saves one PUT and focus returns to the title", async () => {
    const t = unique("Shop sales");
    const d = await dash(t);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await pencil(page).click();
    await field(page).waitFor();
    expect(await field(page).inputValue()).toBe(t);
    expect(await allSelected(field(page))).toBe(true);
    expect(await pencil(page).count()).toBe(0);
    await page.keyboard.type("Sales");
    await page.keyboard.press("Enter");
    await h1(page).filter({ hasText: "Sales" }).waitFor();
    await settle(page, 800);
    const p = puts(requests);
    expect(p).toHaveLength(1);
    expect(p[0]!.url).toContain(`/dashboards/${d.id}`);
    expect(p[0]!.body).toMatchObject({ baseVersion: 1, dashboard: { title: "Sales" } });
    expect(await field(page).count()).toBe(0);
    expect(await pencil(page).count()).toBe(1);
    expect(await stored(d.id)).toBe("Sales");
    expect(await page.evaluate(() => (document.activeElement?.textContent ?? "").trim())).toContain(
      "Sales",
    );
    await context.close();
  });

  it("leaving the field (Tab, or a click elsewhere) saves with one PUT", async () => {
    for (const how of ["tab", "click"]) {
      const d = await dash(unique("Blur"));
      const { page, context, requests } = await open(`#/dashboards/${d.id}`);
      await pencil(page).click();
      await field(page).fill(`Blurred ${how}`);
      if (how === "tab") await page.keyboard.press("Tab");
      else await bump(page);
      await h1(page)
        .filter({ hasText: `Blurred ${how}` })
        .waitFor();
      await settle(page, 800);
      expect(puts(requests), how).toHaveLength(1);
      expect(puts(requests)[0]!.body.dashboard.title).toBe(`Blurred ${how}`);
      expect(await stored(d.id)).toBe(`Blurred ${how}`);
      await context.close();
    }
  });

  it("Escape cancels: no PUT, the previous title", async () => {
    const t = unique("Keep");
    const d = await dash(t);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await pencil(page).click();
    await field(page).fill("Not kept");
    await page.keyboard.press("Escape");
    await field(page).waitFor({ state: "detached" });
    await settle(page, 800);
    expect(await h1(page).innerText()).toBe(t);
    expect(puts(requests)).toEqual([]);
    expect(await stored(d.id)).toBe(t);
    expect(await pencil(page).count()).toBe(1);
    await context.close();
  });

  it("an empty, whitespace-only or unchanged value saves nothing on Enter and on blur, and keeps the title", async () => {
    const t = unique("Unchanged");
    const d = await dash(t);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    for (const [value, leave] of [
      ["", "Enter"],
      ["", "blur"],
      ["   ", "Enter"],
      ["   ", "blur"],
      [t, "Enter"],
      [t, "blur"],
    ] as const) {
      await pencil(page).click();
      await field(page).fill(value);
      if (leave === "Enter") await page.keyboard.press("Enter");
      else await bump(page);
      await settle(page, 500);
      expect(await h1(page).innerText(), `${JSON.stringify(value)} ${leave}`).toBe(t);
    }
    expect(puts(requests)).toEqual([]);
    expect(await stored(d.id)).toBe(t);
    await context.close();
  });

  it("Enter then the blur that follows closing the field is one PUT, not two", async () => {
    const d = await dash(unique("Twice"));
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await pencil(page).click();
    await field(page).fill("Once");
    await page.keyboard.press("Enter");
    await bump(page);
    await settle(page, 1000);
    expect(puts(requests)).toHaveLength(1);
    await context.close();
  });

  it("Rename in the ⋯ menu opens the same field (all selected) and behaves the same: Enter saves, Escape cancels", async () => {
    const t = unique("Menu rename");
    const d = await dash(t);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await actions(page).click();
    await page.getByRole("menuitem", { name: "Rename" }).click();
    await field(page).waitFor();
    expect(await field(page).count()).toBe(1);
    expect(await allSelected(field(page))).toBe(true);
    await page.keyboard.type("Via menu");
    await page.keyboard.press("Enter");
    await h1(page).filter({ hasText: "Via menu" }).waitFor();
    await settle(page, 600);
    expect(puts(requests)).toHaveLength(1);
    expect(puts(requests)[0]!.body.dashboard.title).toBe("Via menu");
    await actions(page).click();
    await page.getByRole("menuitem", { name: "Rename" }).click();
    await field(page).fill("Nope");
    await page.keyboard.press("Escape");
    await settle(page, 600);
    expect(await h1(page).innerText()).toBe("Via menu");
    expect(puts(requests)).toHaveLength(1);
    await context.close();
  });

  it("a narrow header (400 px): a long title is on one line with an ellipsis; the pencil and ⋯ buttons are visible and inside the viewport", async () => {
    const t = unique(
      "A very long dashboard title that cannot possibly fit into a narrow header ".repeat(2),
    );
    const d = await dash(t.slice(0, 120));
    const { page, context } = await open(`#/dashboards/${d.id}`, { width: 400 });
    await h1(page).waitFor();
    expect(await pencil(page).isVisible()).toBe(true);
    expect(await actions(page).isVisible()).toBe(true);
    for (const b of [pencil(page), actions(page)]) {
      const bb = await b.boundingBox();
      expect(bb!.x).toBeGreaterThanOrEqual(0);
      expect(bb!.x + bb!.width).toBeLessThanOrEqual(400);
      expect(bb!.width).toBeGreaterThan(8);
    }
    const info = await h1(page).evaluate((el: HTMLElement) => {
      const chain = [
        el,
        ...Array.from(el.querySelectorAll("*")),
        ...[el.parentElement, el.parentElement?.parentElement],
      ].filter(Boolean) as HTMLElement[];
      const ell = chain.find((e) => getComputedStyle(e).textOverflow === "ellipsis");
      const lh = parseFloat(getComputedStyle(el).lineHeight) || 20;
      return {
        ellipsis: !!ell,
        nowrap: ell ? getComputedStyle(ell).whiteSpace === "nowrap" : false,
        height: el.getBoundingClientRect().height,
        lh,
        overflowing: ell ? ell.scrollWidth > ell.clientWidth : false,
      };
    });
    expect(info.ellipsis).toBe(true);
    expect(info.nowrap).toBe(true);
    expect(info.overflowing).toBe(true);
    expect(info.height).toBeLessThan(info.lh * 1.9);
    const noScroll = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    );
    expect(noScroll).toBe(true);
    await context.close();
  });
});

describe("who sees the pencil", () => {
  beforeEach(async (ctx) => {
    await fresh(["Shop"]);
    if (!ready) ctx.skip();
  });

  it("a viewer has no pencil and no Rename in the menu", async () => {
    const d = await dash(unique("Viewer"));
    const { page, context } = await open(`#/dashboards/${d.id}`, { role: "viewer" });
    await h1(page).waitFor();
    expect(await pencil(page).count()).toBe(0);
    await actions(page).click();
    await page.getByRole("menuitem", { name: "Copy link" }).waitFor();
    expect(await page.getByRole("menuitem", { name: "Rename" }).count()).toBe(0);
    await context.close();
  });

  it("an editor on a dashboard whose level is view has no pencil and no Rename; at level edit or manage it is there", async () => {
    const d = await dash(unique("View only"));
    const v = await open(`#/dashboards/${d.id}`, { role: "editor", level: "view" });
    await h1(v.page).waitFor();
    expect(await pencil(v.page).count()).toBe(0);
    await actions(v.page).click();
    await v.page.getByRole("menuitem", { name: "Copy link" }).waitFor();
    expect(await v.page.getByRole("menuitem", { name: "Rename" }).count()).toBe(0);
    await v.context.close();
    for (const level of ["edit", "manage"]) {
      const e = await open(`#/dashboards/${d.id}`, { role: "editor", level });
      await h1(e.page).waitFor();
      expect(await pencil(e.page).count(), level).toBe(1);
      await e.context.close();
    }
  });
});

describe("the pencil on a draft", () => {
  beforeEach(async (ctx) => {
    await fresh(["Shop"]);
    if (!ready) ctx.skip();
  });

  it("is shown to an editor, focuses the draft's title field with its text selected and sends nothing; the title is kept for the first request", async () => {
    const { page, context, requests } = await open("#/dashboards/new", { role: "editor" });
    const start = page.getByRole("textbox", { name: "Describe the dashboard you want" });
    expect(await pencil(page).isVisible()).toBe(true);
    expect(await actions(page).count()).toBe(0);
    // the draft title is text "Untitled dashboard" until the pencil (or a click on it) opens the field: empty with the placeholder
    expect(((await page.getByRole("heading", { level: 1 }).textContent()) ?? "").trim()).toBe("Untitled dashboard");
    await pencil(page).click();
    await draftField(page).waitFor();
    expect(await draftField(page).inputValue()).toBe("");
    expect(await draftField(page).evaluate((e: Element) => e === document.activeElement)).toBe(true);
    await draftField(page).fill("Pipeline");
    await start.click();
    await pencil(page).click();
    await settle(page, 400);
    expect(await allSelected(draftField(page))).toBe(true);
    expect(requests).toEqual([]);
    expect(page.url()).toMatch(/#\/dashboards\/new$/);
    svc().script([json({ outcome: "message", text: "ok" })]);
    await page.keyboard.type("Sales");
    await start.fill("Deals");
    await start.press("Enter");
    await page.waitForURL(new RegExp(`#/dashboards/${UUID}$`));
    const st = requests.filter((r) => r.method === "POST" && /\/api\/v1\/dashboards$/.test(r.url));
    expect(st).toHaveLength(1);
    expect(st[0]!.body.dashboard.title).toBe("Sales");
    expect(puts(requests)).toEqual([]);
    await context.close();
  });
});

describe("the dashboard card's Rename on the Dashboards page", () => {
  beforeEach(async (ctx) => {
    await fresh(["Shop"]);
    if (!ready) ctx.skip();
  });
  const start = async (t: string) => {
    const d = await dash(t);
    const r = await open("#/dashboards");
    await r.page.getByRole("button", { name: `Actions for ${t}` }).click();
    await r.page.getByRole("menuitem", { name: "Rename" }).click();
    await r.page.getByRole("textbox").first().waitFor();
    return { ...r, d };
  };

  it("Enter saves with one PUT; the card shows the new title", async () => {
    const t = unique("Card enter");
    const { page, context, requests, d } = await start(t);
    await page.getByRole("textbox").first().fill("Sales");
    await page.keyboard.press("Enter");
    await page.getByRole("link", { name: "Sales", exact: true }).waitFor();
    await settle(page, 600);
    expect(puts(requests)).toHaveLength(1);
    expect(puts(requests)[0]!.url).toContain(`/dashboards/${d.id}`);
    expect(puts(requests)[0]!.body.dashboard.title).toBe("Sales");
    await context.close();
  });

  it("leaving the field saves with one PUT", async () => {
    const t = unique("Card blur");
    const { page, context, requests, d } = await start(t);
    await page.getByRole("textbox").first().fill("Blurred card");
    await bump(page);
    await page.getByRole("link", { name: "Blurred card", exact: true }).waitFor();
    await settle(page, 600);
    expect(puts(requests)).toHaveLength(1);
    expect(puts(requests)[0]!.body.dashboard.title).toBe("Blurred card");
    expect(await stored(d.id)).toBe("Blurred card");
    await context.close();
  });

  it("Escape cancels: no PUT and the previous title", async () => {
    const t = unique("Card esc");
    const { page, context, requests, d } = await start(t);
    await page.getByRole("textbox").first().fill("Not kept");
    await page.keyboard.press("Escape");
    await settle(page, 700);
    expect(await page.getByRole("link", { name: t, exact: true }).count()).toBe(1);
    expect(puts(requests)).toEqual([]);
    expect(await stored(d.id)).toBe(t);
    await context.close();
  });

  it("an empty or unchanged value sends no PUT on Enter or on blur", async () => {
    const t = unique("Card empty");
    const { page, context, requests, d } = await start(t);
    for (const [value, leave] of [
      ["", "Enter"],
      ["", "blur"],
      [t, "Enter"],
      [t, "blur"],
    ] as const) {
      const box = page.getByRole("textbox").first();
      if (!(await box.count())) {
        await page.getByRole("button", { name: `Actions for ${t}` }).click();
        await page.getByRole("menuitem", { name: "Rename" }).click();
      }
      await page.getByRole("textbox").first().fill(value);
      if (leave === "Enter") await page.keyboard.press("Enter");
      else await bump(page);
      await settle(page, 500);
      expect(
        await page.getByRole("link", { name: t, exact: true }).count(),
        `${JSON.stringify(value)} ${leave}`,
      ).toBe(1);
    }
    expect(puts(requests)).toEqual([]);
    expect(await stored(d.id)).toBe(t);
    await context.close();
  });
});
