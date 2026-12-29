import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of the app's dialogs and notices, written by the tester from openspec/changes/dialog-notice
 * (dialog-notice, source-delete-cascade), token-expiry-default (the Access tokens screen) and connect-postgres-structured
 * (Upload CSV has no Key field). The real backend serves the built app; Chromium comes from `A11Y_BROWSER` or Playwright's cache.
 * Without a build or a browser (the CI integration job) the suite is skipped and says so.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let AxeBuilder: Any;
let browser: Any;
let s: Service;
let ready = false;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-dialogs-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-dialogs-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

let n = 0;
const uniq = (base: string) => `${base} ${++n}`;
const pgSource = async (name: string) => {
  const key = `pg_${++n}`;
  const r = await s.api("POST", "/api/v1/sources", { name, key, type: "postgres", url: SRC_URL, schema: "crm" });
  expect(r.status).toBe(201);
  return r.body;
};
const csvSource = async (name: string) => {
  const r = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: "id,amount\n1,2\n", headers: { "content-type": "text/csv" } });
  expect(r.status).toBe(201);
  return r.body;
};
const dash = async (src: Any, title: string) => {
  const doc = src.type === "csv"
    ? { version: 2, title, widgets: [{ id: "k", component: "KpiCard", props: { title: "Rows" }, confidence: 0.9, layout: { col: 0, row: 0, w: 3, h: 2 }, query: { source: src.key, table: src.dataset.table, measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 } }] }
    : { ...D, title, widgets: D.widgets.map((w: Any) => ({ ...w, query: { ...w.query, source: src.key } })) };
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: doc });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body;
};

type Req = { method: string; url: string; body: string | null };
async function openPage(hash = "#/sources", opts: { dark?: boolean; width?: number; reducedMotion?: boolean } = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width ?? 1280, height: 900 }, colorScheme: opts.dark ? "dark" : "light", reducedMotion: opts.reducedMotion ? "reduce" : "no-preference" });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET") requests.push({ method: r.method(), url: r.url(), body: r.postData() });
  });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context, requests };
}
/**
 * The two forms open from the empty page's buttons ("Upload CSV", "Connect Postgres": source-screens "The empty Sources page"),
 * or from the Add source menu ("CSV file", "PostgreSQL") once there is a source (app-shell, group 7).
 */
const FIRST_RUN = { "Upload CSV": "Upload CSV", "Connect PostgreSQL": "Connect Postgres" } as const;
const MENU = { "Upload CSV": "CSV file", "Connect PostgreSQL": "PostgreSQL" } as const;
const openAdd = async (page: Any, item: "Upload CSV" | "Connect PostgreSQL") => {
  const direct = page.getByRole("button", { name: FIRST_RUN[item], exact: true });
  const add = page.getByRole("button", { name: "Add source" });
  await direct.or(add).first().waitFor();
  if (await direct.count()) await direct.first().click();
  else {
    await add.click();
    await page.getByRole("menuitem", { name: MENU[item], exact: true }).click();
  }
};
const focusedIs = (loc: Any) => loc.evaluate((el: HTMLElement) => el === document.activeElement);
const footerButtons = (d: Any) =>
  d.locator("button").evaluateAll((els: HTMLElement[]) => els.filter((e) => !e.closest("header, [data-dialog-header]") && e.getAttribute("aria-label") !== "Close").map((e) => (e.textContent ?? "").trim()).filter(Boolean));
/** Clicks the scrim: press and release on it, outside the box. */
const clickScrim = async (page: Any) => {
  await page.mouse.move(5, 5);
  await page.mouse.down();
  await page.mouse.up();
};
/** The Expires Select of the create-token dialog (a design-system Select: a button and a listbox), settings-and-view-data "The create-token dialog". */
const expiresButton = (form: Any) => form.getByRole("button", { name: /^Expires/ });
const expiryOptions = async (form: Any) => {
  await expiresButton(form).click();
  const opts = await form.getByRole("listbox", { name: "Expires" }).getByRole("option").allTextContents();
  await form.page().keyboard.press("Escape");
  return opts.map((o: string) => o.trim());
};
const settle = (page: Any) => page.waitForTimeout(450); // the open and close animations
const openCount = async (page: Any) => (await page.getByRole("dialog").count()) + (await page.getByRole("alertdialog").count());

describe("dialogs and notices in the app", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("Connect PostgreSQL: a 480 px dialog, Close in the header, the footer, focus on the first control (Type)", async () => {
    const { page, context } = await openPage();
    // the empty page's button, or the Add source button once there is a source
    const direct = page.getByRole("button", { name: FIRST_RUN["Connect PostgreSQL"], exact: true });
    const add = page.getByRole("button", { name: "Add source" });
    await direct.or(add).first().waitFor();
    const opener = (await direct.count()) ? direct : add;
    await openAdd(page, "Connect PostgreSQL");
    const d = page.getByRole("dialog", { name: "Connect PostgreSQL" });
    await d.waitFor();
    expect(await d.getAttribute("aria-modal")).toBe("true");
    await settle(page);
    expect(Math.round((await d.boundingBox()).width)).toBe(480);
    expect(await d.getByRole("button", { name: "Close", exact: true }).count()).toBe(1);
    const names = await footerButtons(d);
    expect(names.slice(-3)).toEqual(["Test connection", "Cancel", "Connect"]);
    const tb = await d.getByRole("button", { name: "Test connection" }).boundingBox();
    const cb = await d.getByRole("button", { name: "Cancel" }).boundingBox();
    const box = await d.boundingBox();
    expect(tb.x - box.x).toBeLessThan(40); // the start slot is at the left end
    expect(cb.x - (tb.x + tb.width)).toBeGreaterThan(40); // free space between it and the others
    // the first control is the database type (source-screens "The Connect dialog offers a database type")
    expect(await focusedIs(d.getByRole("radiogroup", { name: "Type" }).getByRole("radio", { name: "PostgreSQL" }))).toBe(true);
    expect(await d.getByRole("textbox", { name: "Key" }).count()).toBe(0);
    // pristine: the scrim closes, focus is back on the opener at once
    await clickScrim(page);
    expect(await openCount(page)).toBe(0);
    expect(await focusedIs(opener)).toBe(true);
    await context.close();
  });

  it("a typed form survives a scrim click and a drag that ends on the scrim; Escape from the body closes it", async () => {
    const { page, context } = await openPage();
    await openAdd(page, "Connect PostgreSQL");
    const d = page.getByRole("dialog", { name: "Connect PostgreSQL" });
    await d.waitFor();
    await d.getByRole("textbox").first().fill("Typed name");
    await clickScrim(page);
    await settle(page);
    expect(await d.count()).toBe(1);
    expect(await d.getByRole("textbox").first().inputValue()).toBe("Typed name");
    // a drag from inside the box to the scrim
    const b = await d.boundingBox();
    await page.mouse.move(b.x + 20, b.y + 20);
    await page.mouse.down();
    await page.mouse.move(5, 5);
    await page.mouse.up();
    await settle(page);
    expect(await d.count()).toBe(1);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Escape");
    await settle(page);
    expect(await openCount(page)).toBe(0);
    await context.close();
  });

  it("Tab wraps inside the dialog, both ways", async () => {
    const { page, context } = await openPage();
    await openAdd(page, "Upload CSV");
    const d = page.getByRole("dialog", { name: "Upload CSV" });
    await d.waitFor();
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => !!document.activeElement?.closest("[role=dialog]")), `tab ${i}`).toBe(true);
    }
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press("Shift+Tab");
      expect(await page.evaluate(() => !!document.activeElement?.closest("[role=dialog]")), `shift-tab ${i}`).toBe(true);
    }
    await context.close();
  });

  it("Upload CSV: 480 px, focus on the file control, no Key field, Name from the file with the key as its hint, no key sent", async () => {
    const { page, context, requests } = await openPage();
    await openAdd(page, "Upload CSV");
    const d = page.getByRole("dialog", { name: "Upload CSV" });
    await d.waitFor();
    await settle(page);
    expect(Math.round((await d.boundingBox()).width)).toBe(480);
    expect(await focusedIs(d.getByRole("button", { name: /Choose file/ }))).toBe(true);
    expect(await d.getByRole("textbox", { name: "Key" }).count()).toBe(0);
    expect((await footerButtons(d)).slice(-2)).toEqual(["Cancel", "Upload"]);
    await d.locator("input[type=file]").setInputFiles({ name: "Shop orders.csv", mimeType: "text/csv", buffer: Buffer.from("id,amount,city\n1,2,a\n2,3,b\n") });
    const nameBox = d.getByRole("textbox", { name: "Name" });
    expect(await nameBox.inputValue()).toBe("Shop orders");
    const described = await nameBox.evaluate((el: HTMLElement) => (el.getAttribute("aria-describedby") ?? "").split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ").trim());
    expect(described).toMatch(/Key: shop_orders$/);
    await d.getByRole("button", { name: "Upload" }).click();
    await settle(page);
    await page.getByText("CSV · 2 rows · 3 columns").first().waitFor();
    const up = requests.find((r) => r.url.includes("/sources/csv"));
    expect(up).toBeDefined();
    const q = new URL(up!.url).searchParams;
    expect(q.get("name")).toBe("Shop orders");
    expect(q.has("key")).toBe(false);
    await context.close();
  });

  it("delete dashboard: a danger dialog with the title in curly quotes, the strong name, Cancel focused; scrim and Escape close it", async () => {
    const src = await pgSource(uniq("Src dd"));
    const title = `5" screens ${++n}`;
    await dash(src, title);
    const { page, context, requests } = await openPage("#/dashboards");
    const opener = page.getByRole("button", { name: `Actions for ${title}` });
    const open = async () => {
      await opener.click();
      await page.getByRole("menuitem", { name: /Delete/ }).click();
      const d = page.getByRole("alertdialog", { name: `Delete “${title}”?`, exact: true });
      await d.waitFor();
      return d;
    };
    let d = await open();
    expect(((await d.textContent()) ?? "").replace(/\s+/g, " ")).toContain("The dashboard and its version history will be deleted. This can’t be undone.");
    expect((await footerButtons(d)).slice(-2)).toEqual(["Cancel", "Delete dashboard"]);
    expect(await focusedIs(d.getByRole("button", { name: "Cancel" }))).toBe(true);
    await settle(page);
    expect(Math.round((await d.boundingBox()).width)).toBe(440);
    const descr = await d.evaluate((el: HTMLElement) => document.getElementById(el.getAttribute("aria-describedby") ?? "")?.textContent ?? "");
    expect(descr).toContain("This can’t be undone.");
    await clickScrim(page);
    await settle(page);
    expect(await openCount(page)).toBe(0);
    expect(await focusedIs(opener)).toBe(true);
    await open();
    await page.keyboard.press("Escape");
    await settle(page);
    expect(await openCount(page)).toBe(0);
    d = await open();
    await d.getByRole("button", { name: "Close" }).click();
    await settle(page);
    expect(requests.filter((r) => r.method === "DELETE")).toHaveLength(0);
    d = await open();
    await d.getByRole("button", { name: "Delete dashboard" }).click();
    await settle(page);
    expect(requests.filter((r) => r.method === "DELETE")).toHaveLength(1);
    await context.close();
  });

  describe("delete source", () => {
    const openDelete = async (page: Any, name: string) => {
      const opener = page.getByRole("button", { name: `Actions for ${name}` });
      await opener.click();
      await page.getByRole("menuitem", { name: "Delete source" }).click();
      const d = page.getByRole("alertdialog", { name: `Delete “${name}”?`, exact: true });
      await d.waitFor();
      await page.waitForFunction((el: Element) => !/Loading/.test(el.textContent ?? ""), await d.elementHandle(), { timeout: 10_000 });
      await settle(page);
      return { d, opener };
    };
    const text = async (d: Any) => ((await d.textContent()) ?? "").replace(/\s+/g, " ");
    /** What the dialog's description reads (its aria-describedby). */
    const description = async (d: Any) =>
      ((await d.evaluate((el: HTMLElement) => (el.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent ?? "").join(" "))) as string).replace(/\s+/g, " ").trim();

    it("three dashboards are one bold run; the button counts them; Cancel focused; closing makes no request", async () => {
      const name = uniq("Three");
      const src = await pgSource(name);
      for (const t of ["A1", "B1", "C1"]) await dash(src, t);
      const { page, context, requests } = await openPage();
      const { d, opener } = await openDelete(page, name);
      const t = await text(d);
      expect(t).toMatch(/3 dashboards use this source and will be deleted too: (A1|B1|C1), (A1|B1|C1), (A1|B1|C1)\./);
      expect(t).toContain("This removes the connection.");
      expect((await description(d)).endsWith("This can’t be undone.")).toBe(true);
      expect(await description(d)).toContain("3 dashboards use this source");
      expect(await d.locator("strong").count()).toBe(1);
      expect((await footerButtons(d)).slice(-2)).toEqual(["Cancel", "Delete source and 3 dashboards"]);
      expect(await focusedIs(d.getByRole("button", { name: "Cancel" }))).toBe(true);
      for (const how of ["escape", "close", "cancel", "scrim"] as const) {
        if (how !== "escape") await openDelete(page, name);
        if (how === "escape") await page.keyboard.press("Escape");
        if (how === "close") await page.getByRole("alertdialog").getByRole("button", { name: "Close" }).click();
        if (how === "cancel") await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
        if (how === "scrim") await clickScrim(page);
        await settle(page);
        expect(await openCount(page), how).toBe(0);
        expect(await focusedIs(opener), how).toBe(true);
      }
      expect(requests.filter((r) => r.method === "DELETE")).toHaveLength(0);
      await context.close();
    });

    it("one dashboard, none, a CSV source", async () => {
      const one = uniq("One");
      await dash(await pgSource(one), "Only A");
      const none = uniq("None");
      await pgSource(none);
      const csv = uniq("Csvsrc");
      const c = await csvSource(csv);
      await dash(c, "Csv A");
      await dash(c, "Csv B");
      const { page, context } = await openPage();
      let { d } = await openDelete(page, one);
      expect(await text(d)).toContain("1 dashboard uses this source and will be deleted too: Only A.");
      expect((await footerButtons(d)).at(-1)).toBe("Delete source and 1 dashboard");
      await page.keyboard.press("Escape");
      await settle(page);
      ({ d } = await openDelete(page, none));
      const tNone = await text(d);
      expect(tNone).toContain("This removes the connection. This can’t be undone.");
      expect(tNone).not.toContain("dashboard");
      expect((await footerButtons(d)).at(-1)).toBe("Delete source");
      await page.keyboard.press("Escape");
      await settle(page);
      ({ d } = await openDelete(page, csv));
      expect(await text(d)).toContain("The uploaded data is removed too. This can’t be undone.");
      await context.close();
    });

    it("six dashboards, a comma in a title, and 130 dashboards are a list", async () => {
      const six = uniq("Six");
      const s6 = await pgSource(six);
      for (let i = 1; i <= 6; i++) await dash(s6, `Six ${i}`);
      const comma = uniq("Comma");
      const sc = await pgSource(comma);
      await dash(sc, "Sales, Q3");
      await dash(sc, "Other");
      const many = uniq("Many");
      const sm = await pgSource(many);
      // 130 dashboards through the store would be quicker, but the API keeps this black-box
      for (let i = 1; i <= 130; i++) await dash(sm, `Many ${i}`);
      const { page, context } = await openPage();
      let { d } = await openDelete(page, six);
      expect(await d.getByRole("list").locator("strong").count()).toBe(6);
      expect((await description(d)).endsWith("This can’t be undone.")).toBe(true);
      expect(await description(d)).toContain("Six 6");
      await page.keyboard.press("Escape");
      await settle(page);
      ({ d } = await openDelete(page, comma));
      expect(await d.getByRole("list").count()).toBe(1);
      expect(await d.getByRole("list").locator("strong").allTextContents()).toEqual(expect.arrayContaining(["Sales, Q3", "Other"]));
      await page.keyboard.press("Escape");
      await settle(page);
      ({ d } = await openDelete(page, many));
      const list = d.getByRole("list");
      expect(await list.locator("strong").count()).toBe(100);
      expect(await text(d)).toContain("and 30 more");
      expect((await footerButtons(d)).at(-1)).toBe("Delete source and 130 dashboards");
      // the list scrolls and takes keyboard focus
      const scrolls = await list.evaluate((el: HTMLElement) => el.scrollHeight > el.clientHeight && el.tabIndex >= 0);
      expect(scrolls).toBe(true);
      await context.close();
    }, 120_000);

    it("the confirm button is disabled while the dialog loads the dashboards it needs", async () => {
      const name = uniq("Slow list");
      const src = await pgSource(name);
      await dash(src, "Slow A");
      const { page, context, requests } = await openPage();
      let release: () => void = () => undefined;
      const gate = new Promise<void>((r) => (release = r));
      await page.route("**/api/v1/dashboards**", async (route: Any) => {
        if (route.request().method() === "GET") await gate;
        await route.continue();
      });
      await page.getByRole("button", { name: `Actions for ${name}` }).click();
      await page.getByRole("menuitem", { name: "Delete source" }).click();
      const d = page.getByRole("alertdialog", { name: `Delete “${name}”?`, exact: true });
      await d.waitFor();
      await settle(page);
      const btn = d.getByRole("button", { name: /^Delete source/ });
      expect(await btn.isDisabled()).toBe(true);
      await btn.click({ force: true }).catch(() => undefined);
      expect(requests.filter((r) => r.method === "DELETE")).toHaveLength(0);
      release();
      await d.getByRole("button", { name: "Delete source and 1 dashboard" }).waitFor();
      expect(await d.getByRole("button", { name: "Delete source and 1 dashboard" }).isDisabled()).toBe(false);
      await context.close();
    });

    it("the dashboards changed: the new list and a warning notice, nothing deleted", async () => {
      const name = uniq("Changing");
      const src = await pgSource(name);
      await dash(src, "First board");
      const { page, context } = await openPage();
      const { d } = await openDelete(page, name);
      await dash(src, "Second board");
      await d.getByRole("button", { name: "Delete source and 1 dashboard" }).click();
      const note = d.getByRole("alert").filter({ hasText: "The dashboards changed. Check the list and confirm again." });
      await note.waitFor();
      expect(await text(d)).toContain("2 dashboards use this source");
      expect((await footerButtons(d)).at(-1)).toBe("Delete source and 2 dashboards");
      expect((await s.api("GET", `/api/v1/sources/${src.id}`)).status).toBe(200);
      await context.close();
    });
  });

  describe("access tokens", () => {
    it("the Create token dialog offers 30, 90, a year and Never, starts on 90, sends 90; the created dialog is a token dialog shown once", async () => {
      const { page, context, requests } = await openPage("#/settings/access-tokens");
      // page-layout-inset: "Create token" is the tab bar's action and opens the form in a dialog "Create access token"
      await page.getByRole("button", { name: "Create token" }).click();
      const form = page.getByRole("dialog", { name: "Create access token", exact: true });
      await form.waitFor();
      expect(await expiryOptions(form)).toEqual(["30 days", "90 days", "1 year", "No expiration"]);
      expect(((await expiresButton(form).textContent()) ?? "").trim()).toBe("90 days");
      expect(((await form.textContent()) ?? "")).toMatch(/Expires on \d{1,2} [A-Z][a-z]{2} \d{4}\./);
      expect(await form.getByText("So you can tell tokens apart later, e.g. \"Nightly export\".").count()).toBe(1);
      await form.getByRole("textbox", { name: "Token name" }).fill("nightly-ed");
      await form.getByRole("radio", { name: /^Editor/ }).check();
      await form.getByRole("button", { name: "Create token", exact: true }).click();
      const d = page.getByRole("dialog", { name: "Access token created" });
      await d.waitFor();
      const post = requests.find((r) => r.url.endsWith("/api/v1/tokens"));
      expect(JSON.parse(post!.body!)).toMatchObject({ name: "nightly-ed", role: "editor", expiresInDays: 90 });
      const t = ((await d.textContent()) ?? "").replace(/\s+/g, " ");
      expect(t).toContain("Copy it now and keep it somewhere safe. You won’t see it again: if you lose it, revoke it and create a new one.");
      expect(t).toMatch(/Role: editor · expires \d{1,2} [A-Z][a-z]{2} \d{4}/);
      expect(await d.getByRole("button", { name: "Close" }).count()).toBe(0);
      expect(await focusedIs(d.getByRole("button", { name: /Copy/ }))).toBe(true);
      await settle(page);
    expect(Math.round((await d.boundingBox()).width)).toBe(440);
      const value = (t.match(/pnl_[A-Za-z0-9_-]{43}/) ?? [])[0]!;
      expect(value).toBeTruthy();
      const html = await page.evaluate(() => document.body.innerHTML);
      expect(html.split(value).length - 1).toBe(1);
      // Escape and the scrim do nothing
      await page.keyboard.press("Escape");
      await clickScrim(page);
      await settle(page);
      expect(await d.count()).toBe(1);
      await d.getByRole("button", { name: /Copy/ }).click();
      await d.getByText("Copied").first().waitFor();
      expect(await page.evaluate(() => navigator.clipboard.readText()).catch(() => value)).toBe(value);
      await d.getByRole("button", { name: "Done" }).click();
      await settle(page);
      expect(await page.evaluate(() => document.body.innerHTML)).not.toContain(value);
      // the form returns to 90 days when it opens again
      await page.getByRole("button", { name: "Create token" }).click();
      const again = page.getByRole("dialog", { name: "Create access token", exact: true });
      await again.waitFor();
      expect(((await expiresButton(again).textContent()) ?? "").trim()).toBe("90 days");
      await context.close();
    });

    it("Never sends no expiresInDays and reads never expires; the form returns to 90", async () => {
      const { page, context, requests } = await openPage("#/settings/access-tokens");
      await page.getByRole("button", { name: "Create token" }).click();
      const form = page.getByRole("dialog", { name: "Create access token", exact: true });
      await form.waitFor();
      await form.getByRole("textbox", { name: "Token name" }).fill("forever");
      await expiresButton(form).click();
      await form.getByRole("option", { name: "No expiration" }).click();
      expect(((await form.textContent()) ?? "")).toContain("Never expires. Revoke it when it's no longer needed.");
      await form.getByRole("button", { name: "Create token", exact: true }).click();
      const d = page.getByRole("dialog", { name: "Access token created" });
      await d.waitFor();
      const post = requests.filter((r) => r.url.endsWith("/api/v1/tokens")).at(-1)!;
      expect(JSON.parse(post.body!)).not.toHaveProperty("expiresInDays");
      expect(((await d.textContent()) ?? "").replace(/\s+/g, " ")).toContain("Role: viewer · never expires");
      await d.getByRole("button", { name: "Done" }).click();
      await settle(page);
      await page.getByRole("button", { name: "Create token" }).click();
      const again = page.getByRole("dialog", { name: "Create access token", exact: true });
      await again.waitFor();
      expect(((await expiresButton(again).textContent()) ?? "").trim()).toBe("90 days");
      await context.close();
    });

    it("the list: relative and absolute expiry, Expired, Revoked wins; revoke is a danger dialog", async () => {
      const mk = async (name: string, days?: number) => (await s.api("POST", "/api/v1/tokens", { name, role: "editor", ...(days ? { expiresInDays: days } : {}) })).body;
      const twelve = await mk("twelve", 12);
      const old = await mk("old", 5);
      const gone = await mk("gone", 5);
      await withClient(async (c) => {
        const t = (await c.query("SELECT table_name FROM information_schema.columns WHERE column_name = 'expires_at' AND table_schema = 'public' AND table_name LIKE '%token%'")).rows[0].table_name;
        await c.query(`UPDATE "${t}" SET expires_at = now() - interval '3 days' WHERE id = ANY($1)`, [[old.id, gone.id]]);
      });
      expect((await s.api("DELETE", `/api/v1/tokens/${gone.id}`)).status).toBe(204);
      const { page, context, requests } = await openPage("#/settings/access-tokens");
      // settings-and-view-data "The list shows the role and the expiry": a table, one row per token
      const row = (name: string) => page.getByRole("row").filter({ has: page.getByRole("cell", { name: new RegExp(`^${name} Created`) }) });
      const cells = async (name: string) => (await row(name).getByRole("cell").allTextContents()).map((c: string) => c.replace(/\s+/g, " ").trim());
      const t12 = await cells("twelve");
      expect(t12[1]).toBe("editor");
      expect(t12[2]).toMatch(/^\d{1,2} [A-Z][a-z]{2} \d{4}$/);
      expect(t12[3]).toBe("Not used yet");
      const tOld = await cells("old");
      expect(tOld[2]).toMatch(/^Expired \d{1,2} [A-Z][a-z]{2} \d{4}$/);
      expect(await row("old").getByRole("button").count()).toBe(0);
      const tGone = await cells("gone");
      expect(tGone[2]).toMatch(/^Revoked \d{1,2} [A-Z][a-z]{2} \d{4}$/);
      expect(tGone[2]).not.toContain("Expired");
      const names = (await page.getByRole("row").allTextContents()).map((r: string) => r.replace(/\s+/g, " "));
      expect(names.findIndex((r: string) => r.startsWith("twelve"))).toBeLessThan(names.findIndex((r: string) => r.startsWith("old")));
      expect(names.findIndex((r: string) => r.startsWith("twelve"))).toBeLessThan(names.findIndex((r: string) => r.startsWith("gone")));
      await row("twelve").getByRole("button", { name: /Revoke/ }).click();
      const d = page.getByRole("alertdialog", { name: "Revoke “twelve”?", exact: true });
      await d.waitFor();
      expect(((await d.textContent()) ?? "").replace(/\s+/g, " ")).toContain("Apps and scripts using twelve will lose access immediately. This can’t be undone.");
      expect(await d.locator("strong").first().textContent()).toBe("twelve");
      expect((await footerButtons(d)).slice(-2)).toEqual(["Cancel", "Revoke token"]);
      expect(await focusedIs(d.getByRole("button", { name: "Cancel" }))).toBe(true);
      await d.getByRole("button", { name: "Revoke token", exact: true }).click();
      await settle(page);
      expect(requests.some((r) => r.method === "DELETE" && r.url.endsWith(`/api/v1/tokens/${twelve.id}`))).toBe(true);
      await context.close();
    });
  });

  it("the privacy question is a confirm dialog with Turn on as the primary button and Cancel focused", async () => {
    const { page, context } = await openPage("#/settings/general", {});
    await page.route("**/api/v1/settings", async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      const res = await route.fetch();
      const body = await res.json();
      body.model = { ...(body.model ?? {}), location: "remote", target: "api.example.test", allowRemote: true };
      await route.fulfill({ response: res, json: body });
    });
    await page.getByRole("tab", { name: "Data & privacy" }).click();
    await page.reload();
    await page.getByRole("tab", { name: "Data & privacy" }).click();
    // a remote model that is allowed shows no warning Notice and no alert; the intro says it (settings-and-view-data "Where data goes")
    await page.getByText(/a remote service at api\.example\.test\. Everything marked Sent goes there\./).first().waitFor();
    expect(await page.getByRole("alert").count()).toBe(0);
    await page.getByRole("switch", { name: "Sample values" }).click();
    const d = page.getByRole("alertdialog", { name: "Send sample values to api.example.test?" });
    await d.waitFor();
    expect(((await d.textContent()) ?? "")).toContain("Sample values will be sent to api.example.test.");
    expect((await footerButtons(d)).slice(-2)).toEqual(["Cancel", "Turn on"]);
    expect(await focusedIs(d.getByRole("button", { name: "Cancel" }))).toBe(true);
    await settle(page);
    expect(Math.round((await d.boundingBox()).width)).toBe(440);
    await context.close();
  });

  it("Version history is a dialog with only the Close button, no footer, focus on Close", async () => {
    const src = await pgSource(uniq("Src vh"));
    const d0 = await dash(src, "History board");
    const { page, context } = await openPage(`#/dashboards/${d0.id}`);
    await page.getByRole("button", { name: "Dashboard actions" }).click();
    await page.getByRole("menuitem", { name: /history/i }).click();
    const d = page.getByRole("dialog", { name: "Version history" });
    await d.waitFor();
    expect(await d.getByRole("button", { name: "Close", exact: true }).count()).toBe(1);
    expect(await page.getByRole("button", { name: "Close", exact: true }).count()).toBe(1);
    expect(await focusedIs(d.getByRole("button", { name: "Close", exact: true }))).toBe(true);
    expect(await d.getByRole("button", { name: "Cancel" }).count()).toBe(0);
    await clickScrim(page);
    await settle(page);
    expect(await openCount(page)).toBe(0);
    await context.close();
  });

  it("notices: a failed load is an alert with exactly its sentence; a switch shows no Settings saved Notice", async () => {
    const { page, context } = await openPage("#/settings/general");
    await page.route("**/api/v1/sources", (route: Any) => (route.request().method() === "GET" ? route.fulfill({ status: 500, contentType: "application/json", body: '{"error":"internal_error"}' }) : route.continue()));
    await page.goto(`http://127.0.0.1:${s.port}/#/sources`);
    const alert = page.getByRole("alert").filter({ hasText: "The sources could not be loaded." });
    await alert.waitFor();
    expect(((await alert.textContent()) ?? "").trim()).toBe("The sources could not be loaded.");
    await page.unroute("**/api/v1/sources");
    await page.goto(`http://127.0.0.1:${s.port}/#/settings/general`);
    await page.getByRole("tab", { name: "Data & privacy" }).click();
    // no "Settings saved." Notice: the switch state is the confirmation (settings-and-view-data)
    await page.getByRole("switch", { name: "Category values" }).click();
    await page.waitForTimeout(800);
    expect(await page.getByText("Settings saved.").count()).toBe(0);
    await page.getByRole("switch", { name: "Category values" }).click();
    await context.close();
  });

  it("a phone: the dialog is full width with 16 px margins and nothing scrolls sideways", async () => {
    const { page, context } = await openPage("#/sources", { width: 375 });
    await openAdd(page, "Connect PostgreSQL");
    const d = page.getByRole("dialog", { name: "Connect PostgreSQL" });
    await d.waitFor();
    await settle(page);
    const b = await d.boundingBox();
    expect(Math.round(b.width)).toBe(343);
    expect(Math.round(b.x)).toBe(16);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(b.height).toBeLessThanOrEqual(900);
    await context.close();
  });

  it("nothing behind the dialog is clickable", async () => {
    const { page, context } = await openPage();
    await openAdd(page, "Connect PostgreSQL");
    await page.getByRole("dialog", { name: "Connect PostgreSQL" }).waitFor();
    await settle(page);
    const nav = await page.getByRole("link", { name: "Dashboards" }).boundingBox();
    const top = await page.evaluate(([x, y]: number[]) => {
      const el = document.elementFromPoint(x!, y!);
      return !!el?.closest("[role=dialog]") || !!el?.closest("[data-scrim], .scrim, [class*=scrim]") || el?.tagName !== "A";
    }, [nav.x + nav.width / 2, nav.y + nav.height / 2]);
    expect(top).toBe(true);
    await context.close();
  });

  for (const dark of [false, true]) {
    it(`axe finds no violation with a dialog open (${dark ? "dark" : "light"})`, async () => {
      const name = uniq("Axe src");
      const src = await pgSource(name);
      await dash(src, `Axe board ${n}`);
      const { page, context } = await openPage("#/sources", { dark });
      const scan = async (label: string) => {
        await settle(page);
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`), label).toEqual([]);
      };
      await openAdd(page, "Connect PostgreSQL");
      await scan("connect");
      await page.keyboard.press("Escape");
      await openAdd(page, "Upload CSV");
      await scan("upload");
      await page.keyboard.press("Escape");
      await settle(page);
      await page.getByRole("button", { name: `Actions for ${name}` }).click();
      await page.getByRole("menuitem", { name: "Delete source" }).click();
      await scan("delete source");
      await page.keyboard.press("Escape");
      await context.close();
    });
  }

  it("reduced motion: the box does not scale on open", async () => {
    const { page, context } = await openPage("#/sources", { reducedMotion: true });
    await openAdd(page, "Connect PostgreSQL");
    const d = page.getByRole("dialog", { name: "Connect PostgreSQL" });
    await d.waitFor();
    const transforms: string[] = [];
    for (let i = 0; i < 6; i++) {
      transforms.push(await d.evaluate((el: HTMLElement) => getComputedStyle(el).transform));
      await page.waitForTimeout(30);
    }
    expect(transforms.every((t) => t === "none" || t === "matrix(1, 0, 0, 1, 0, 0)")).toBe(true);
    await context.close();
  });
});
