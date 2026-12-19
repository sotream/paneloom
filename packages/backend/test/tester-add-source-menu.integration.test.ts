import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of review-fixes-3 group 4 (source-screens "Add source", "The Connect dialog offers a database type"),
 * written from the spec only. Skipped without a build of the app or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service;
let ready = false;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-add-source-menu: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-add-source-menu: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  // one source, so the page has "Add source" and its menu
  expect((await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).status).toBe(201);
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
beforeEach((ctx) => {
  if (!ready) ctx.skip();
});

async function open(role?: string) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role };
      await route.fulfill({ response: res, json: body });
    });
  await page.goto(`http://127.0.0.1:${s.port}/#/sources`);
  await page.getByRole("heading", { name: "Sources" }).first().waitFor();
  return { page, context };
}
const add = (page: Any) => page.getByRole("button", { name: "Add source", exact: true });
const choose = async (page: Any, name: string) => {
  await add(page).click();
  await page.getByRole("menuitem", { name, exact: true }).click();
};
/** "svg" children of `el` that come before / after its text, by document order. */
const iconsAround = (loc: Any) =>
  loc.evaluate((el: HTMLElement) => {
    const svgs = [...el.querySelectorAll("svg")];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let t: Node | null = null;
    while ((t = walker.nextNode())) if ((t.textContent ?? "").trim()) break;
    const before = svgs.filter((v) => t && (v.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0).length;
    const after = svgs.filter((v) => t && (v.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_PRECEDING) !== 0).length;
    return { before, after };
  });

describe("the Add source menu", () => {
  it("the menu holds CSV file, PostgreSQL and MySQL or MariaDB in that order", async () => {
    const { page, context } = await open();
    await add(page).click();
    const items = page.getByRole("menu").getByRole("menuitem");
    await items.first().waitFor();
    expect((await items.evaluateAll((els: HTMLElement[]) => els.map((e) => e.innerText.trim())))).toEqual(["CSV file", "PostgreSQL", "MySQL or MariaDB"]);
    await context.close();
  });

  it("each menu item has an icon before its label (16 px)", async () => {
    const { page, context } = await open();
    await add(page).click();
    const items = page.getByRole("menu").getByRole("menuitem");
    await items.first().waitFor();
    for (let i = 0; i < 3; i++) {
      const it = items.nth(i);
      expect(await iconsAround(it), `item ${i}`).toEqual({ before: 1, after: 0 });
      const box = await it.locator("svg").first().boundingBox();
      expect(Math.round(box.width), `item ${i} width`).toBe(16);
      expect(Math.round(box.height), `item ${i} height`).toBe(16);
    }
    await context.close();
  });

  it("the button shows an icon (the plus) before the label and one (the chevron) after it", async () => {
    const { page, context } = await open();
    expect(await iconsAround(add(page))).toEqual({ before: 1, after: 1 });
    await context.close();
  });

  it("CSV file opens the Upload CSV form", async () => {
    const { page, context } = await open();
    await choose(page, "CSV file");
    await page.getByRole("dialog", { name: "Upload CSV" }).waitFor({ timeout: 5000 });
    await context.close();
  });

  it("PostgreSQL opens Connect PostgreSQL with the control Type on PostgreSQL and Port 5432", async () => {
    const { page, context } = await open();
    await choose(page, "PostgreSQL");
    const d = page.getByRole("dialog", { name: "Connect PostgreSQL" });
    await d.waitFor({ timeout: 5000 });
    expect(await d.getByRole("radiogroup", { name: "Type" }).getByRole("radio", { name: "PostgreSQL" }).getAttribute("aria-checked")).toBe("true");
    expect(await d.getByRole("textbox", { name: "Port" }).inputValue()).toBe("5432");
    await context.close();
  });

  it("MySQL or MariaDB opens Connect MySQL or MariaDB with the control Type on it, Port 3306, no Schema", async () => {
    const { page, context } = await open();
    await choose(page, "MySQL or MariaDB");
    const d = page.getByRole("dialog", { name: "Connect MySQL or MariaDB" });
    await d.waitFor({ timeout: 5000 });
    const g = d.getByRole("radiogroup", { name: "Type" });
    expect(await g.getByRole("radio", { name: "MySQL or MariaDB" }).getAttribute("aria-checked")).toBe("true");
    expect(await g.getByRole("radio", { name: "PostgreSQL" }).getAttribute("aria-checked")).toBe("false");
    expect(await d.getByRole("textbox", { name: "Port" }).inputValue()).toBe("3306");
    await d.locator("details").first().locator("summary").click();
    expect(await d.getByRole("textbox", { name: /^Schema/ }).count()).toBe(0);
    await context.close();
  });

  it("the type can still be changed inside the dialog after choosing it in the menu", async () => {
    const { page, context } = await open();
    await choose(page, "MySQL or MariaDB");
    const d = page.getByRole("dialog", { name: "Connect MySQL or MariaDB" });
    await d.waitFor({ timeout: 5000 });
    await d.getByRole("radiogroup", { name: "Type" }).getByRole("radio", { name: "PostgreSQL" }).click();
    await page.getByRole("dialog", { name: "Connect PostgreSQL" }).waitFor({ timeout: 5000 });
    await context.close();
  });

  it("after MySQL, the menu's PostgreSQL opens the dialog on PostgreSQL again", async () => {
    const { page, context } = await open();
    await choose(page, "MySQL or MariaDB");
    await page.getByRole("dialog", { name: "Connect MySQL or MariaDB" }).getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("dialog").waitFor({ state: "detached", timeout: 5000 });
    await choose(page, "PostgreSQL");
    await page.getByRole("dialog", { name: "Connect PostgreSQL" }).waitFor({ timeout: 5000 });
    await context.close();
  });

  it("an editor sees no Add source", async () => {
    const { page, context } = await open("editor");
    expect(await add(page).count()).toBe(0);
    await context.close();
  });
});
