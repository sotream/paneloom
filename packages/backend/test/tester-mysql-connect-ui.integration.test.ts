import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";

/*
 * Black-box browser tests of the MySQL Connect UI (mysql-adapter 3.5 and 3.6 with designer-review-4 2.6), written by the
 * tester from openspec/changes/review-fixes-3 and spec-text-corrections (source-screens "The Connect dialog offers a
 * database type", "Add source"), mysql-adapter (sources-api: `capabilities`) and designer-review-4 (source-screens "Test
 * connection"). The real backend serves the built app as the static admin. Test connection and Connect go to a real
 * MySQL server (MYSQL_TEST_URL, root) with a `pt_` read-only account made and dropped here; answers a server cannot give
 * on demand (auth_unsupported) are answered by Playwright's routing. Skipped without a build or a browser; the MySQL
 * cases are skipped without MYSQL_TEST_URL.
 *
 * Assumed:
 * - The MySQL adapter can estimate, so the test answer has no `capabilities` (sources-api-corrections); the cost guard line is checked on a routed answer.
 * - The control's options are radios of a radiogroup named "Type", as the design system's SegmentedControl renders them.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
const ADMIN = process.env["MYSQL_TEST_URL"];
const mysql = createRequire(resolve(import.meta.dirname, "../../data/package.json"))("mysql2/promise");
const A = ADMIN ? new URL(ADMIN) : new URL("mysql://u:p@127.0.0.1:1/x");
const PW = "pt-test-only-pw";
const USER = "pt_conn_ro";
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
let pw: Any;
let AxeBuilder: Any;
let browser: Any;
let s: Service;
let root: Any;
let ready = false;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-mysql-connect-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-mysql-connect-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist, RATE_LIMIT_SOURCE_TEST: "0", RATE_LIMIT_SOURCE_TEST_GLOBAL: "0" });
  // one source, so the page has "Add source" and its menu
  expect((await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).status).toBe(201);
  if (ADMIN) {
    root = await mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password) });
    await root.query("DROP DATABASE IF EXISTS `pt_conn`");
    await root.query("CREATE DATABASE `pt_conn`");
    await root.query("CREATE TABLE `pt_conn`.`orders` (`id` int PRIMARY KEY, `total` int)");
    await root.query("CREATE TABLE `pt_conn`.`items` (`id` int PRIMARY KEY)");
    await root.query(`DROP USER IF EXISTS '${USER}'@'%'`);
    await root.query(`CREATE USER '${USER}'@'%' IDENTIFIED BY '${PW}'`);
    await root.query(`GRANT SELECT ON \`pt_conn\`.* TO '${USER}'@'%'`);
  }
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  if (root) {
    await root.query(`DROP USER IF EXISTS '${USER}'@'%'`);
    await root.query("DROP DATABASE IF EXISTS `pt_conn`");
    await root.end();
  }
});

type Req = { method: string; path: string; body: Any };
async function open(opts: { dark?: boolean; width?: number } = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width ?? 1280, height: 900 }, colorScheme: opts.dark ? "dark" : "light", reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), TOKEN);
  const reqs: Req[] = [];
  page.on("request", (r: Any) => {
    const u = new URL(r.url());
    if (r.method() === "POST" && u.pathname.startsWith("/api/v1/sources")) reqs.push({ method: r.method(), path: u.pathname, body: JSON.parse(r.postData() ?? "null") });
  });
  await page.goto(`http://127.0.0.1:${s.port}/#/sources`);
  await page.getByRole("button", { name: "Add source" }).waitFor();
  return { page, context, reqs };
}
async function connect(page: Any, item: "PostgreSQL" | "MySQL or MariaDB" = "PostgreSQL") {
  await page.getByRole("button", { name: "Add source" }).click();
  // the menu has no MySQL item yet (review-fixes-3 4.2 waits for menu-button-icons, see the BUG test), so MySQL is reached
  // through the Type control of the dialog the PostgreSQL item opens
  await page.getByRole("menuitem", { name: "PostgreSQL" }).click();
  if (item === "MySQL or MariaDB") await page.getByRole("radio", { name: item }).click();
  await page.getByRole("dialog", { name: `Connect ${item}` }).waitFor();
  await page.waitForTimeout(450); // the open animation
  // the title follows the type, so the dialog is found by role only (there is one)
  return page.getByRole("dialog");
}
const type = (d: Any) => d.getByRole("radiogroup", { name: "Type" });
const text = async (loc: Any) => ((await loc.evaluate((e: HTMLElement) => e.innerText)) ?? "").replace(/\s+/g, " ").trim();
const openAdvanced = async (d: Any) => {
  const det = d.locator("details").first();
  if (!(await det.evaluate((e: HTMLDetailsElement) => e.open))) await det.locator("summary").click();
};

describe("the Connect dialog offers a database type", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("the control Type comes first, PostgreSQL then MySQL or MariaDB, PostgreSQL selected and focused; the arrows change the type and the title", async () => {
    const { page, context } = await open();
    const d = await connect(page);
    const radios = type(d).getByRole("radio");
    expect((await radios.allTextContents()).map((t: string) => t.trim())).toEqual(["PostgreSQL", "MySQL or MariaDB"]);
    expect(await radios.nth(0).getAttribute("aria-checked")).toBe("true");
    expect(await radios.nth(0).evaluate((e: Element) => e === document.activeElement), "first focus").toBe(true);
    // before Name in the tab order
    const order = await d.evaluate((dlg: Element) => [...dlg.querySelectorAll("button, input, select, textarea")].filter((e) => (e as HTMLElement).tabIndex >= 0).map((e) => e.getAttribute("role") ?? e.getAttribute("aria-label") ?? (e as HTMLInputElement).name ?? e.tagName));
    expect(order.indexOf("radio")).toBeLessThan(order.findIndex((x: string) => x !== "radio" && x !== "Close"));
    await page.keyboard.press("ArrowRight");
    await page.getByRole("dialog", { name: "Connect MySQL or MariaDB" }).waitFor();
    expect(await type(d).getByRole("radio", { name: "MySQL or MariaDB" }).getAttribute("aria-checked")).toBe("true");
    await page.keyboard.press("ArrowLeft");
    await page.getByRole("dialog", { name: "Connect PostgreSQL" }).waitFor();
    await context.close();
  });

  it("Opened from the menu: PostgreSQL opens with the control on PostgreSQL (control for the BUG below)", async () => {
    const { page, context } = await open();
    const p = await connect(page, "PostgreSQL");
    expect(await type(p).getByRole("radio", { name: "PostgreSQL" }).getAttribute("aria-checked")).toBe("true");
    await context.close();
  });

  // review-fixes-3 source-screens: "It SHALL open a menu of three items in this order ... "CSV file", "PostgreSQL" and "MySQL or MariaDB"."
  it.fails("BUG: the Add source menu has the item MySQL or MariaDB, which opens the Connect form with that type", async () => {
    const { page, context } = await open();
    await page.getByRole("button", { name: "Add source" }).click();
    await page.getByRole("menuitem", { name: "MySQL or MariaDB" }).click({ timeout: 3000 });
    await page.getByRole("dialog", { name: "Connect MySQL or MariaDB" }).waitFor({ timeout: 3000 });
    await context.close();
  });


  it("Choosing a type keeps what was typed; Port 3306 for MySQL; no Schema in Advanced; the Database hint", async () => {
    const { page, context } = await open();
    const d = await connect(page);
    await d.getByRole("textbox", { name: "Name" }).fill("Shop");
    await d.getByRole("textbox", { name: "Host" }).fill("db");
    await openAdvanced(d);
    expect(await d.getByRole("textbox", { name: /^Schema/ }).count(), "PostgreSQL has Schema").toBe(1);
    await type(d).getByRole("radio", { name: "MySQL or MariaDB" }).click();
    const m = page.getByRole("dialog", { name: "Connect MySQL or MariaDB" });
    await m.waitFor();
    expect(await m.getByRole("textbox", { name: "Name" }).inputValue()).toBe("Shop");
    expect(await m.getByRole("textbox", { name: "Host" }).inputValue()).toBe("db");
    expect(await m.getByRole("textbox", { name: "Port" }).inputValue()).toBe("3306");
    await openAdvanced(m);
    expect(await m.getByRole("textbox", { name: /^Schema/ }).count(), "no Schema for MySQL").toBe(0);
    expect(await text(m)).toContain("The database Paneloom reads. Its tables are the data source.");
    for (const f of ["Name", "Host", "Port", "Database", "User", "Password"]) expect(await m.getByRole("textbox", { name: f, exact: true }).count(), f).toBe(1);
    expect((await m.getByRole("button").allTextContents()).map((t: string) => t.trim()).slice(-3)).toEqual(["Test connection", "Cancel", "Connect"]);
    await type(m).getByRole("radio", { name: "PostgreSQL" }).click();
    expect(await page.getByRole("dialog", { name: "Connect PostgreSQL" }).getByRole("textbox", { name: "Port" }).inputValue(), "back to 5432").toBe("5432");
    await context.close();
  });

  it("the port rule: a typed port is kept when the type changes, both ways", async () => {
    const { page, context } = await open();
    const d = await connect(page);
    await d.getByRole("textbox", { name: "Port" }).fill("6543");
    await type(d).getByRole("radio", { name: "MySQL or MariaDB" }).click();
    expect(await d.getByRole("textbox", { name: "Port" }).inputValue()).toBe("6543");
    await type(d).getByRole("radio", { name: "PostgreSQL" }).click();
    expect(await d.getByRole("textbox", { name: "Port" }).inputValue()).toBe("6543");
    await context.close();
  });

  const authCase = async (plugin: string | undefined) => {
    const { page, context } = await open();
    await page.route("**/api/v1/sources/test", (route: Any) =>
      route.fulfill({ status: 422, contentType: "application/json", body: JSON.stringify({ error: "source_unreachable", reason: "auth_unsupported", ...(plugin ? { plugin } : {}) }) }),
    );
    const d = await connect(page, "MySQL or MariaDB");
    for (const [f, v] of [["Host", "host-canary.invalid"], ["Database", "db-canary"], ["User", "user-canary"], ["Password", "pw-canary"]]) await d.getByRole("textbox", { name: f, exact: true }).fill(v!);
    await d.getByRole("button", { name: "Test connection" }).click();
    const alert = d.getByRole("alert");
    await alert.waitFor();
    const t = await text(alert);
    expect(await alert.locator("b").count(), "the plugin is text, not markup").toBe(0);
    expect(await d.getByRole("textbox", { name: "User" }).evaluate((e: Element) => e === document.activeElement), "focus on User").toBe(true);
    expect(await d.getByRole("textbox", { name: "Password" }).inputValue()).toBe("");
    for (const c of ["host-canary", "db-canary", "user-canary"]) expect(t, c).not.toContain(c);
    expect(await page.evaluate(() => document.body.innerHTML.includes("pw-canary"))).toBe(false);
    await context.close();
    return t;
  };

  // mysql-adapter source-screens: "The server asks for the authentication plugin client_ed25519, which Paneloom does not support. Use caching_sha2_password (MySQL) or mysql_native_password (MariaDB) for this user."
  it.fails("BUG: an authentication plugin that is not supported: the sentence of the spec names the plugin", async () => {
    expect(await authCase("client_ed25519")).toBe("Couldn’t connect The server asks for the authentication plugin client_ed25519, which Paneloom does not support. Use caching_sha2_password (MySQL) or mysql_native_password (MariaDB) for this user.");
  });

  // mysql-adapter source-screens: "with no plugin, "The server asks for an authentication plugin that Paneloom does not support. Use caching_sha2_password (MySQL) or mysql_native_password (MariaDB) for this user.""
  it.fails("BUG: with no plugin (or one that is not a plain name, such as markup) the sentence is the one of the spec", async () => {
    expect(await authCase(undefined)).toBe("Couldn’t connect The server asks for an authentication plugin that Paneloom does not support. Use caching_sha2_password (MySQL) or mysql_native_password (MariaDB) for this user.");
  });

  it("Control for the BUGs above: a plugin name is shown as text, focus on User, Password empty, nothing of the host or user; a value that is not a plain name is treated as absent", async () => {
    expect(await authCase("client_ed25519")).toContain("client_ed25519");
    const t = await authCase("<b>client_ed25519</b>");
    expect(t).not.toContain("<b>");
    expect(t).not.toContain("client_ed25519");
  });

  it.skipIf(!ADMIN)("Test connection to a MySQL server: the body has type mysql and no schema; Connected with the tables, and no cost guard line while the adapter can estimate", async () => {
    const { page, context, reqs } = await open();
    const answers: Any[] = [];
    page.on("response", async (r: Any) => {
      if (new URL(r.url()).pathname === "/api/v1/sources/test") answers.push(await r.json().catch(() => null));
    });
    const d = await connect(page, "MySQL or MariaDB");
    await d.getByRole("textbox", { name: "Host", exact: true }).fill(A.hostname);
    await d.getByRole("textbox", { name: "Port" }).fill(A.port);
    await d.getByRole("textbox", { name: "Database" }).fill("pt_conn");
    await d.getByRole("textbox", { name: "User" }).fill(USER);
    await d.getByRole("textbox", { name: "Password" }).fill(PW);
    await openAdvanced(d);
    await d.getByRole("combobox", { name: "SSL mode" }).selectOption({ label: "Disable" });
    const before = await s.api("GET", "/api/v1/sources");
    await d.getByRole("button", { name: "Test connection" }).click();
    const status = d.getByRole("status").filter({ hasText: "Connected" });
    await status.waitFor({ timeout: 20_000 });
    const sent = reqs.find((r) => r.path === "/api/v1/sources/test")!.body;
    expect(sent).toEqual({ type: "mysql", host: A.hostname, port: Number(A.port), database: "pt_conn", user: USER, password: PW, sslmode: "disable" });
    // sources-api-corrections: "for a type whose adapter can estimate, the answer has no `capabilities`"; the MySQL adapter estimates
    expect(answers[0]).toEqual({ ok: true, tables: 2 });
    const paras = [await text(status)];
    console.log("STATUS", paras);
    expect(paras[0]).toContain(`${USER} can read 2 tables. Nothing was changed in the database.`);
    expect(paras.join(" ")).not.toContain("cost guard");
    expect((await s.api("GET", "/api/v1/sources")).body.sources.length, "nothing stored").toBe(before.body.sources.length);
    await context.close();
  });

  it("A test answer with capabilities { estimate: false } adds the paragraph \"The query cost guard is not available for this source.\" last in the Connected Notice (docs/ui.md)", async () => {
    const { page, context } = await open();
    await page.route("**/api/v1/sources/test", (route: Any) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, tables: 2, capabilities: { estimate: false } }) }));
    const d = await connect(page, "MySQL or MariaDB");
    for (const [f, v] of [["Host", "h.invalid"], ["Database", "d"], ["User", "u"], ["Password", "p"]]) await d.getByRole("textbox", { name: f, exact: true }).fill(v!);
    await d.getByRole("button", { name: "Test connection" }).click();
    const status = d.getByRole("status").filter({ hasText: "Connected" });
    await status.waitFor();
    expect((await status.locator("p").allTextContents()).map((t: string) => t.trim()).at(-1)).toBe("The query cost guard is not available for this source.");
    await context.close();
  });

  it("Test connection to PostgreSQL: the answer has no capabilities and the Notice has no cost guard line", async () => {
    const { page, context } = await open();
    const answers: Any[] = [];
    page.on("response", async (r: Any) => {
      if (new URL(r.url()).pathname === "/api/v1/sources/test") answers.push(await r.json().catch(() => null));
    });
    const u = new URL(SRC_URL);
    const d = await connect(page);
    await d.getByRole("textbox", { name: "Host", exact: true }).fill(u.hostname);
    await d.getByRole("textbox", { name: "Port" }).fill(u.port || "5432");
    await d.getByRole("textbox", { name: "Database" }).fill(u.pathname.slice(1));
    await d.getByRole("textbox", { name: "User" }).fill(decodeURIComponent(u.username));
    await d.getByRole("textbox", { name: "Password" }).fill(decodeURIComponent(u.password));
    await openAdvanced(d);
    await d.getByRole("textbox", { name: /^Schema/ }).fill("crm");
    await d.getByRole("button", { name: "Test connection" }).click();
    const status = d.getByRole("status").filter({ hasText: "Connected" });
    await status.waitFor({ timeout: 20_000 });
    expect(answers[0]).not.toHaveProperty("capabilities");
    expect(await text(status)).not.toContain("The query cost guard is not available for this source.");
    await context.close();
  });

  it.skipIf(!ADMIN)("Connect a MySQL source: the body (type mysql, no key, no schema), the dialog closes and Shop is in the list with its badge", async () => {
    const { page, context, reqs } = await open();
    const d = await connect(page, "MySQL or MariaDB");
    await d.getByRole("textbox", { name: "Name" }).fill("Shop");
    await d.getByRole("textbox", { name: "Host", exact: true }).fill(A.hostname);
    await d.getByRole("textbox", { name: "Port" }).fill(A.port);
    await d.getByRole("textbox", { name: "Database" }).fill("pt_conn");
    await d.getByRole("textbox", { name: "User" }).fill(USER);
    await d.getByRole("textbox", { name: "Password" }).fill(PW);
    await openAdvanced(d);
    await d.getByRole("combobox", { name: "SSL mode" }).selectOption({ label: "Disable" });
    await d.getByRole("button", { name: "Connect", exact: true }).click();
    await d.waitFor({ state: "detached", timeout: 20_000 });
    const sent = reqs.find((r) => r.path === "/api/v1/sources")!.body;
    expect(sent).toEqual({ name: "Shop", type: "mysql", host: A.hostname, port: Number(A.port), database: "pt_conn", user: USER, password: PW, sslmode: "disable" });
    const main = page.locator("main");
    await main.getByText("Shop", { exact: true }).first().waitFor();
    const flavor = /mariadb/i.test((await root.query("SELECT VERSION() AS v"))[0][0].v) ? "MariaDB" : "MySQL";
    expect(await text(main)).toContain(flavor);
    await page.waitForTimeout(600); // the closing clone of the dialog keeps the form values until its animation ends (docs/ui.md "Dialog")
    expect(await page.evaluate(() => document.body.innerHTML.includes("pt-test-only-pw")), "the password is not in the DOM").toBe(false);
    await context.close();
  });

  for (const width of [480, 320])
    for (const dark of [false, true])
      it(`Layout: MySQL at ${width} px (${dark ? "dark" : "light"}) with Advanced open and a long failure Notice: no horizontal scroll, axe finds nothing`, async () => {
        const { page, context } = await open({ width, dark });
        await page.route("**/api/v1/sources/test", (route: Any) =>
          route.fulfill({ status: 422, contentType: "application/json", body: JSON.stringify({ error: "source_unreachable", reason: "auth_unsupported", plugin: "client_ed25519" }) }),
        );
        const d = await connect(page, "MySQL or MariaDB");
        for (const [f, v] of [["Host", "db.example.test"], ["Database", "shop"], ["User", "reader"], ["Password", "pw"]]) await d.getByRole("textbox", { name: f, exact: true }).fill(v!);
        await openAdvanced(d);
        await d.getByRole("button", { name: "Test connection" }).click();
        await d.getByRole("alert").waitFor();
        await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
        const [sw, cw] = await page.evaluate(() => [document.scrollingElement!.scrollWidth, document.scrollingElement!.clientWidth]);
        expect(sw).toBeLessThanOrEqual(cw);
        const r = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(TAGS).analyze();
        expect(r.violations.map((v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`)).toEqual([]);
        await context.close();
      });
});
