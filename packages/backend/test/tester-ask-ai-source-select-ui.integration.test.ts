import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of the source picker, updated to dashboard-start-screen (chat-panel "The source picker in Ask AI" and
 * "The source of a draft", dashboard-start-screen "The source trigger in the field", form-components "Actions under the list of
 * a SelectMenu"). The real backend serves the built app. Skipped without a build or a browser (set A11Y_BROWSER). Located by
 * what the specs name: the trigger is a button named "Data source ..." inside the start screen's field (the panel layout has no
 * picker), the search field the combobox "Search sources", the list a listbox "Data source" of option rows (the row's `title`
 * is the whole name, its accessible name the name and the meta), the actions options "Upload CSV…" and "Connect database…" in
 * their own group, a no-match message by its text. A draft always has a source: here the most recently added one ("CRM", added
 * last), so there is no "Choose a source" state and the chosen row carries the check from the start.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
const CSV = { "content-type": "text/csv" };
const LONG = "quarterly_revenue_export_all_regions_final_reviewed_by_finance_2024-Q3_v12.csv";
const csvRows = (n: number) => "id,amount\n" + Array.from({ length: n }, (_, i) => `${i + 1},${i}`).join("\n") + "\n";
let pw: Any;
let browser: Any;
let s: Service | undefined;
let ready = false;
let started = false;
const ids: Record<string, string> = {};

async function launch(): Promise<boolean> {
  if (ready) return true;
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-ask-ai-source-select-ui: skipped, packages/frontend/dist is not built"), false;
  try {
    pw ??= await import(sb("playwright-core/index.mjs"));
    browser ??= await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-ask-ai-source-select-ui: skipped, no browser (${String(e).split("\n")[0]})`), false;
  }
  return (ready = true);
}
/** A service on a fresh database with the sources of the spec's "The open menu" scenario, plus the long one. */
async function fresh(extra: string[] = []) {
  if (!(await launch())) return false;
  if (!started) await createFixtures();
  started = true;
  await s?.stop();
  s = await startService({ STATIC_DIR: dist });
  const csv = async (name: string, rows: number) => {
    const r = await s!.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: csvRows(rows), headers: CSV });
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
    ids[name] = r.body.id;
  };
  await csv("Sales 2024 v10.csv", 30_534);
  await csv("Sales 2024 v2.csv", 1_204);
  await csv("one.csv", 1);
  for (const n of extra) await csv(n, 3);
  const r = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  expect(r.status).toBe(201);
  ids.CRM = r.body.id;
  return true;
}
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

async function open(hash: string, opts: { role?: string; height?: number; width?: number } = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width ?? 1440, height: opts.height ?? 900 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s!.port}`, TOKEN);
  if (opts.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: opts.role };
      await route.fulfill({ response: res, json: body });
    });
  await page.goto(`http://127.0.0.1:${s!.port}/${hash}`);
  if ((opts.width ?? 1440) < 700) await page.getByRole("heading", { level: 1 }).waitFor(); // the narrow window has no side navigation
  else await page.getByRole("navigation").first().waitFor();
  await page.waitForTimeout(800);
  page.setDefaultTimeout(8000);
  return { page, context };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
/** The field of the start screen, and the box of the panel layout. */
const field = (page: Any) => page.getByRole("textbox", { name: "Describe the dashboard you want" });
const trigger = (page: Any) => page.getByRole("button", { name: /^Data source/ });
const search = (page: Any) => page.getByRole("combobox", { name: "Search sources" });
const list = (page: Any) => page.getByRole("listbox", { name: "Data source" });
const sourceRows = (page: Any) => list(page).locator("[role=option][title]");
const actions = (page: Any) => page.locator("[role=group] [role=option]");
const openMenu = async (page: Any) => {
  await trigger(page).click();
  await search(page).waitFor();
};
const rowNames = (page: Any): Promise<string[]> => sourceRows(page).evaluateAll((els: HTMLElement[]) => els.map((e) => e.getAttribute("title") ?? ""));
const metas = (page: Any): Promise<string[]> =>
  sourceRows(page).evaluateAll((els: HTMLElement[]) => els.map((e) => (e.querySelector(".pl-option__desc")?.textContent ?? "").trim()));
const active = (page: Any): Promise<string> =>
  page.evaluate(() => {
    const id = document.querySelector<HTMLElement>('[role=combobox][aria-label="Search sources"]')?.getAttribute("aria-activedescendant");
    const el = id ? document.getElementById(id) : null;
    return el ? (el.getAttribute("title") ?? el.textContent ?? "").trim() : "";
  });
const type = async (page: Any, text: string) => {
  await search(page).fill(text);
  await page.waitForTimeout(150);
};
const triggerText = async (page: Any) => ((await trigger(page).innerText()) ?? "").trim();
const sourcesList = async (): Promise<Any[]> => (await s!.api("GET", "/api/v1/sources")).body.sources;
/** The text a cut element shows: the middle cut is drawn from its data-shown attribute when it has one (the DOM text stays whole), else its own text. */
const shownText = (loc: Any): Promise<string> =>
  loc.evaluate((e: HTMLElement) => ((e.closest("[data-shown]") as HTMLElement | null)?.dataset.shown ?? e.querySelector<HTMLElement>("[data-shown]")?.dataset.shown ?? e.innerText).replace(/\s+/g, " ").trim());
const csvFile = (name: string) => ({ name, mimeType: "text/csv", buffer: Buffer.from("id,amount\n1,2\n2,3\n") });

describe("the source picker of an admin's draft", () => {
  let ok = false;
  beforeAll(async () => {
    ok = await fresh();
  }, 240_000);

  it("the open menu: the trigger names the default source (most recently added), focus in the search, natural order, two-line rows with meta, the check on the chosen row, the actions under a divider with their icons", async (ctx) => {
    if (!ok) ctx.skip();
    const { page, context } = await open("#/dashboards/new");
    expect(await triggerText(page)).toBe("CRM");
    expect(await page.getByText("Choose a source").count()).toBe(0);
    expect(await trigger(page).getAttribute("aria-haspopup")).toBe("listbox");
    await openMenu(page);
    expect(await search(page).evaluate((e: HTMLElement) => e === document.activeElement)).toBe(true);
    expect(await rowNames(page)).toEqual(["CRM", "one.csv", "Sales 2024 v2.csv", "Sales 2024 v10.csv"]); // natural, case-insensitive; v2 before v10
    expect(await metas(page)).toEqual(["PostgreSQL · 2 tables", "CSV · 1 row", "CSV · 1,204 rows", "CSV · 30,534 rows"]);
    // the accessible name is the whole name and the meta; the active row is the first
    expect(await page.getByRole("option", { name: "Sales 2024 v10.csv CSV · 30,534 rows", exact: true }).count()).toBe(1);
    expect(await active(page)).toBe("CRM");
    expect(await list(page).locator('[role=option][aria-selected="true"]').getAttribute("title")).toBe("CRM");
    expect(await list(page).locator(".pl-option__check svg").count()).toBe(1);
    // the action block: a divider, then the two actions in order with their icons, in one group, after the last row
    const acts = actions(page);
    expect((await acts.allTextContents()).map((t: string) => t.trim())).toEqual(["Upload CSV…", "Connect database…"]);
    expect(await acts.nth(0).locator("svg.lucide-file-text").count()).toBe(1);
    expect(await acts.nth(1).locator("svg.lucide-database").count()).toBe(1);
    expect(await page.locator("[role=group]").count()).toBe(1);
    expect(await page.locator('[role=group][class*="actions"]').evaluate((g: HTMLElement) => g.previousElementSibling?.className ?? "")).toContain("divider");
    expect(await acts.nth(0).getAttribute("aria-selected")).toBe("false");
    expect(await page.getByText("Connect Postgres…").count()).toBe(0);
    await context.close();
  });

  it("a database source whose count is not known shows the engine alone; a count of one reads '1 table'", async (ctx) => {
    if (!ok) ctx.skip();
    await withClient((c) => c.query("UPDATE sources SET table_count = NULL WHERE id = $1", [ids.CRM]));
    let { page, context } = await open("#/dashboards/new");
    await openMenu(page);
    expect((await metas(page))[0]).toBe("PostgreSQL");
    await page.waitForLoadState("networkidle"); // the page's suggestions request rewrites table_count; let it land first
    await context.close();
    await withClient((c) => c.query("UPDATE sources SET table_count = 1 WHERE id = $1", [ids.CRM]));
    ({ page, context } = await open("#/dashboards/new"));
    await openMenu(page);
    expect((await metas(page))[0]).toBe("PostgreSQL · 1 table");
    await page.waitForLoadState("networkidle"); // the page's suggestions request rewrites table_count; let it land first
    await context.close();
    await withClient((c) => c.query("UPDATE sources SET table_count = 12 WHERE id = $1", [ids.CRM]));
    ({ page, context } = await open("#/dashboards/new"));
    await openMenu(page);
    expect((await metas(page))[0]).toBe("PostgreSQL · 12 tables");
    await page.waitForLoadState("networkidle"); // the page's suggestions request rewrites table_count; let it land first
    await context.close();
  });

  it("opens upward: with little room below, the menu is 4 px above the trigger and inside the viewport", async (ctx) => {
    if (!ok) ctx.skip();
    const { page, context } = await open("#/dashboards/new", { height: 600 });
    await openMenu(page);
    const tb = await trigger(page).boundingBox();
    const g = await page.evaluate(() => {
      const m = document.querySelector(".pl-select-menu")!.getBoundingClientRect();
      return { mTop: m.top, mBottom: m.bottom, vh: innerHeight };
    });
    Object.assign(g, { tTop: tb.y });
    expect(g.mBottom).toBeLessThanOrEqual(g.tTop - 3);
    expect(Math.abs(g.tTop - 4 - g.mBottom)).toBeLessThanOrEqual(1.5);
    expect(g.mTop).toBeGreaterThanOrEqual(0);
    expect(g.mBottom).toBeLessThanOrEqual(g.vh);
    await context.close();
  });

  it("search by type and engine, case-insensitively: the first match is active and the actions stay; the count is not searched", async (ctx) => {
    if (!ok) ctx.skip();
    const { page, context } = await open("#/dashboards/new");
    await openMenu(page);
    await type(page, "POSTGRES");
    expect(await rowNames(page)).toEqual(["CRM"]);
    expect(await active(page)).toBe("CRM");
    expect(await actions(page).count()).toBe(2);
    await type(page, "csv");
    expect(await rowNames(page)).toEqual(["one.csv", "Sales 2024 v2.csv", "Sales 2024 v10.csv"]);
    expect(await active(page)).toBe("one.csv");
    expect(await actions(page).count()).toBe(2);
    await type(page, "PostgreSQL");
    expect(await rowNames(page)).toEqual(["CRM"]);
    await type(page, "sales 2024 V2");
    expect(await rowNames(page)).toEqual(["Sales 2024 v2.csv"]);
    await type(page, "tables"); // the meta's count text is not matched
    expect(await rowNames(page)).toEqual([]);
    await type(page, "30,534");
    expect(await rowNames(page)).toEqual([]);
    // typing changes nothing chosen
    expect(await triggerText(page)).toBe("CRM");
    await context.close();
  });

  it("no match, an admin: the message with the trimmed query, the actions under it, Enter does nothing, ArrowDown makes 'Upload CSV…' active", async (ctx) => {
    if (!ok) ctx.skip();
    const { page, context } = await open("#/dashboards/new");
    await openMenu(page);
    await type(page, "  invoices ");
    expect(await page.getByText("No sources match “invoices”.", { exact: true }).count()).toBe(1);
    expect(await rowNames(page)).toEqual([]);
    expect((await actions(page).allTextContents()).map((t: string) => t.trim())).toEqual(["Upload CSV…", "Connect database…"]);
    expect(await page.locator('[role=option][aria-selected="true"]').count()).toBe(0); // the chosen row is not listed while nothing matches
    await page.keyboard.press("Enter");
    expect(await page.getByRole("dialog").count()).toBe(0);
    expect(await search(page).count()).toBe(1); // still open
    expect(await triggerText(page)).toBe("CRM");
    await page.keyboard.press("ArrowDown");
    expect(await active(page)).toBe("Upload CSV…");
    await page.keyboard.press("ArrowDown");
    expect(await active(page)).toBe("Connect database…");
    await context.close();
  });

  it("keyboard: ArrowDown from the last source reaches the actions, ArrowUp from the first action returns, Enter on a source chooses it", async (ctx) => {
    if (!ok) ctx.skip();
    const { page, context } = await open("#/dashboards/new");
    await openMenu(page);
    expect(await active(page)).toBe("CRM"); // the chosen source is the active row on opening
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    expect(await active(page)).toBe("Sales 2024 v10.csv");
    await page.keyboard.press("ArrowDown");
    expect(await active(page)).toBe("Upload CSV…");
    await page.keyboard.press("ArrowDown");
    expect(await active(page)).toBe("Connect database…");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    expect(await active(page)).toBe("Sales 2024 v10.csv");
    await page.keyboard.press("Enter");
    await search(page).waitFor({ state: "detached" });
    expect(await triggerText(page)).toBe("Sales 2024 v10.csv");
    // reopened, the chosen row has the check and is the active one; a fresh query each time
    await openMenu(page);
    expect(await search(page).inputValue()).toBe("");
    expect(await list(page).locator('[role=option][aria-selected="true"]').getAttribute("title")).toBe("Sales 2024 v10.csv");
    expect(await list(page).locator(".pl-option__check svg").count()).toBe(1);
    expect(await active(page)).toBe("Sales 2024 v10.csv");
    await page.keyboard.press("Escape");
    await search(page).waitFor({ state: "detached" });
    expect(await triggerText(page)).toBe("Sales 2024 v10.csv");
    await context.close();
  });

  it("Cancel keeps the value and returns focus to the trigger: the Connect database dialog by Cancel, Escape and the close button; nothing is stored", async (ctx) => {
    if (!ok) ctx.skip();
    const { page, context } = await open("#/dashboards/new");
    await openMenu(page);
    await sourceRows(page).filter({ hasText: "CRM" }).click();
    expect(await triggerText(page)).toBe("CRM");
    expect(await page.getByRole("dialog").count()).toBe(0);
    const before = (await sourcesList()).length;
    for (const how of ["Cancel", "Escape", "Close"]) {
      await openMenu(page);
      await actions(page).filter({ hasText: "Connect database…" }).click();
      const dlg = page.getByRole("dialog", { name: "Connect PostgreSQL" });
      await dlg.waitFor();
      expect(await page.locator(".pl-select-menu[data-state=open]").count(), "the menu closed before the dialog").toBe(0);
      if (how === "Cancel") await dlg.getByRole("button", { name: "Cancel", exact: true }).click();
      else if (how === "Escape") await page.keyboard.press("Escape");
      else await dlg.getByRole("button", { name: /^Close/ }).first().click();
      await page.waitForFunction(() => !document.querySelector("[role=dialog]"));
      expect(await triggerText(page), how).toBe("CRM");
      expect(await trigger(page).evaluate((e: HTMLElement) => e === document.activeElement), `${how}: focus on the trigger`).toBe(true);
    }
    expect((await sourcesList()).length).toBe(before);
    await context.close();
  });

  it("Upload CSV… opens the dialog 'Upload CSV'; Cancel leaves the chosen source as it was and focuses the trigger", async (ctx) => {
    if (!ok) ctx.skip();
    const { page, context } = await open("#/dashboards/new");
    await openMenu(page);
    await page.keyboard.press("ArrowDown");
    await actions(page).filter({ hasText: "Upload CSV…" }).click();
    const dlg = page.getByRole("dialog", { name: "Upload CSV" });
    await dlg.waitFor();
    await dlg.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector("[role=dialog]"));
    expect(await triggerText(page)).toBe("CRM");
    expect(await trigger(page).evaluate((e: HTMLElement) => e === document.activeElement)).toBe(true);
    await context.close();
  });

  it("an editor sees no actions and no divider for them, with no query and with one", async (ctx) => {
    if (!ok) ctx.skip();
    const { page, context } = await open("#/dashboards/new", { role: "editor" });
    await openMenu(page);
    expect(await rowNames(page)).toHaveLength(4);
    expect(await page.getByText("Upload CSV…").count()).toBe(0);
    expect(await page.getByText("Connect database…").count()).toBe(0);
    expect(await page.getByText("Connect Postgres…").count()).toBe(0);
    expect(await page.locator("[role=group]").count()).toBe(0);
    expect(await list(page).locator('[role=presentation][class*="divider"], [role=separator]').count()).toBe(0);
    await type(page, "invoices");
    expect(await page.getByText("No sources match “invoices”.", { exact: true }).count()).toBe(1);
    expect(await page.getByText("Upload CSV…").count()).toBe(0);
    expect(await page.locator("[role=group], [role=option]").count()).toBe(0);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    expect(await page.getByRole("dialog").count()).toBe(0);
    await context.close();
  });

  it("the Sources page's Add source menu is unchanged", async (ctx) => {
    if (!ok) ctx.skip();
    const { page, context } = await open("#/sources");
    await page.getByRole("button", { name: "Add source" }).first().click();
    const items = (await page.getByRole("menuitem").allTextContents()).map((t: string) => t.trim());
    expect(items).toEqual(["CSV file", "PostgreSQL", "MySQL or MariaDB"]);
    await context.close();
  });

  it("an empty stored dashboard has the same picker with the actions; a source chosen from the list is saved", async (ctx) => {
    if (!ok) ctx.skip();
    const d = await s!.api("POST", "/api/v1/dashboards", { sourceId: ids.CRM, dashboard: { version: 2, title: "Empty picker", widgets: [] } });
    expect(d.status).toBe(201);
    const { page, context } = await open(`#/dashboards/${d.body.id}`);
    await openMenu(page);
    expect(await rowNames(page)).toEqual(["CRM", "one.csv", "Sales 2024 v2.csv", "Sales 2024 v10.csv"]);
    expect((await actions(page).allTextContents()).map((t: string) => t.trim())).toEqual(["Upload CSV…", "Connect database…"]);
    await sourceRows(page).filter({ hasText: "one.csv" }).click();
    await page.waitForTimeout(800);
    expect((await s!.api("GET", `/api/v1/dashboards/${d.body.id}`)).body.sourceId).toBe(ids["one.csv"]);
    await context.close();
  });
});

describe("long names", () => {
  let ok = false;
  beforeAll(async () => {
    ok = await fresh([LONG]);
  }, 240_000);

  it("the row wraps in two lines and is cut in the middle (the end stays, the title is the whole name); the chosen trigger is one line cut in the middle with the whole name as title", async (ctx) => {
    if (!ok) ctx.skip();
    const { page, context } = await open("#/dashboards/new", { width: 320 });
    await openMenu(page);
    const row = list(page).locator(`[role=option][title="${LONG}"]`);
    expect(await row.getAttribute("title")).toBe(LONG);
    const name = row.locator(".pl-option__name");
    const shown = await shownText(name);
    expect(shown.endsWith("v12.csv")).toBe(true);
    expect(shown).toContain("…");
    expect(shown.startsWith("quarterly")).toBe(true);
    const lines = await name.evaluate((e: HTMLElement) => {
      const cs = getComputedStyle(e);
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
      return { n: Math.round(e.getBoundingClientRect().height / lh), h: e.getBoundingClientRect().height, lh };
    });
    expect(lines.n, JSON.stringify(lines)).toBe(2);
    // the row's accessible name is the whole name, never the cut text
    expect(await page.getByRole("option", { name: new RegExp(`^${LONG.replace(/[.]/g, "\\.")}`) }).count()).toBe(1);
    await row.click();
    const t = trigger(page);
    await page.waitForTimeout(300);
    const text = await shownText(t);
    expect(text.endsWith("v12.csv")).toBe(true);
    expect(text).toContain("…");
    expect(text.startsWith("quarterly")).toBe(true);
    expect(await t.getAttribute("title")).toBe(LONG);
    const one = await t.locator(".pl-cut").evaluate((e: HTMLElement) => {
      const cs = getComputedStyle(e);
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
      return { h: e.getBoundingClientRect().height, lh };
    });
    expect(one.h, JSON.stringify(one)).toBeLessThan(one.lh * 1.9);
    expect(await trigger(page).evaluate((e: HTMLElement) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    // a narrower window cuts again, still one line that ends with the version
    await page.setViewportSize({ width: 380, height: 900 });
    await page.waitForTimeout(300);
    const text2 = await shownText(trigger(page));
    expect(text2).toContain("…");
    expect(text2.length).toBeLessThan(LONG.length);
    expect(text2.endsWith("v12.csv")).toBe(true);
    await context.close();
  });
});

describe("adding a source from the menu", () => {
  let ok = false;
  beforeAll(async () => {
    ok = await fresh();
  }, 240_000);

  it("Upload CSV…: the menu closes before the dialog opens; the new source is stored, listed, chosen with the check, the field keeps its text and is enabled; it outlives the draft", async (ctx) => {
    if (!ok) ctx.skip();
    const { page, context } = await open("#/dashboards/new");
    await field(page).fill("Revenue per month");
    await openMenu(page);
    await sourceRows(page).filter({ hasText: "CRM" }).click();
    const beforeIds = new Set((await sourcesList()).map((x) => x.id));
    await openMenu(page);
    await actions(page).filter({ hasText: "Upload CSV…" }).click();
    const dlg = page.getByRole("dialog", { name: "Upload CSV" });
    await dlg.waitFor();
    expect(await page.locator(".pl-select-menu[data-state=open]").count(), "the menu closed before the dialog").toBe(0);
    await dlg.locator("input[type=file]").setInputFiles(csvFile("orders_2024-11.csv"));
    await dlg.getByRole("button", { name: "Upload", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector("[role=dialog]"));
    await page.waitForTimeout(800);
    // the Upload dialog names the source from the file as on Sources ("Orders 2024 11"); the spec scenario writes the file name
    const added = (await sourcesList()).find((x) => !beforeIds.has(x.id));
    expect(added, "stored in Sources: " + JSON.stringify((await sourcesList()).map((x) => x.name))).toBeTruthy();
    const name: string = added!.name;
    expect(await triggerText(page)).toBe(name);
    await openMenu(page);
    expect(await rowNames(page)).toContain(name);
    expect(await list(page).locator('[role=option][aria-selected="true"]').getAttribute("title")).toBe(name);
    expect(await list(page).locator(".pl-option__check svg").count()).toBe(1);
    await page.keyboard.press("Escape");
    expect(await panel(page).count()).toBe(0);
    expect(await field(page).inputValue()).toBe("Revenue per month"); // the field keeps its text
    expect(await field(page).evaluate((e: HTMLTextAreaElement) => e.disabled || e.readOnly || e.getAttribute("aria-disabled") === "true")).toBe(false);
    // it outlives the draft
    await page.getByRole("navigation").first().getByRole("link", { name: "Dashboards", exact: true }).click();
    await page.waitForTimeout(600);
    expect((await sourcesList()).map((x) => x.name)).toContain(name);
    expect(((await s!.api("GET", "/api/v1/dashboards")).body.dashboards ?? []).length).toBe(0);
    await context.close();
  });
});

describe("no picker in the panel layout", () => {
  let ok = false;
  beforeAll(async () => {
    ok = await fresh();
  }, 240_000);

  it("after the first request the panel and the page offer no start-screen picker or chip; the source is in the meta line and, as the chat's own 'Source: <name>' line (change-source-in-chat, replaces #523), under the latest answer", async (ctx) => {
    if (!ok) ctx.skip();
    s!.script([{ content: JSON.stringify({ outcome: "message", text: "Done." }) }]);
    const { page, context } = await open("#/dashboards/new");
    expect(await trigger(page).count()).toBe(1);
    await field(page).fill("Revenue per month");
    await field(page).press("Enter");
    await panel(page).getByText("Done.").waitFor();
    expect(await trigger(page).count()).toBe(0);
    expect(await page.locator("#ask-ai-source").count()).toBe(0);
    expect(await page.getByRole("combobox", { name: "Search sources" }).count()).toBe(0);
    // change-source-in-chat: a never-widget dashboard shows "Source: <name>" and "Change source" under the latest answer
    expect(await panel(page).getByText(/^Source: CRM$/).count()).toBe(1);
    expect(await panel(page).getByRole("button", { name: "Change source", exact: true }).count()).toBe(1);
    await page.getByText(/^CRM · /).first().waitFor();
    await context.close();
  });
});
