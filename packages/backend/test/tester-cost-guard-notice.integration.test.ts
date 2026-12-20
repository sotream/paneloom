import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of "The source view says when the cost guard cannot check a source" (mysql-adapter, sources-api) and
 * "The list says when the cost guard is not available for a source" (mysql-adapter, source-screens), written by the tester
 * from the specs only. One MySQL-family server per run (MYSQL_TEST_URL or MARIADB_TEST_URL, root); objects are pt_ and dropped.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ROOT = process.env.MYSQL_TEST_URL ?? process.env.MARIADB_TEST_URL;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const NOTE = "The query cost guard is not available for this source.";
const PW = "reader-test-only";
let s: Service;
let my: Any;
let pgId = "";
let myId = "";
let myCaps: Any = "unset";

describe.skipIf(!ROOT)("the cost guard note", () => {
  beforeAll(async () => {
    const mysql = createRequire(resolve(import.meta.dirname, "../../data/package.json"))("mysql2/promise");
    const u = new URL(ROOT!);
    my = await mysql.createConnection({ host: u.hostname, port: Number(u.port), user: decodeURIComponent(u.username), password: decodeURIComponent(u.password) });
    for (const sql of ["DROP DATABASE IF EXISTS `pt_cg`", "CREATE DATABASE `pt_cg`", "CREATE TABLE `pt_cg`.`t` (`id` int PRIMARY KEY, `amount` int)", "DROP USER IF EXISTS 'pt_cgr'@'%'", `CREATE USER 'pt_cgr'@'%' IDENTIFIED BY '${PW}'`, "GRANT SELECT ON `pt_cg`.* TO 'pt_cgr'@'%'"]) await my.query(sql);
    await createFixtures();
    s = await startService({ QUERY_MAX_COST: "1000000", ...(existsSync(resolve(dist, "index.html")) ? { STATIC_DIR: dist } : {}) });
    const pg = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
    pgId = pg.body.id;
    expect(pg.body).not.toHaveProperty("capabilities");
    const m = await s.api("POST", "/api/v1/sources", { name: "Shop", key: "shop", type: "mysql", url: `mysql://pt_cgr:${PW}@${u.hostname}:${u.port}/pt_cg?sslmode=disable` });
    expect(m.status, JSON.stringify(m.body)).toBe(201);
    myId = m.body.id;
    myCaps = m.body.capabilities;
  }, 120_000);
  afterAll(async () => {
    await s?.stop();
    if (my) {
      for (const sql of ["DROP DATABASE IF EXISTS `pt_cg`", "DROP USER IF EXISTS 'pt_cgr'@'%'"]) await my.query(sql);
      await my.end();
    }
  });

  it("guard on: PostgreSQL has no capabilities; the MySQL-family source has none or exactly { estimate: false }, the same in the create, the list and the source", async () => {
    expect(myCaps === undefined || JSON.stringify(myCaps) === '{"estimate":false}', JSON.stringify(myCaps)).toBe(true);
    const list = (await s.api("GET", "/api/v1/sources")).body.sources as Any[];
    expect(list.find((x) => x.id === pgId)).not.toHaveProperty("capabilities");
    expect(list.find((x) => x.id === myId).capabilities).toEqual(myCaps);
    expect((await s.api("GET", `/api/v1/sources/${pgId}`)).body).not.toHaveProperty("capabilities");
    expect((await s.api("GET", `/api/v1/sources/${myId}`)).body.capabilities).toEqual(myCaps);
    console.log(`tester-cost-guard-notice: the ${process.env.MYSQL_TEST_URL ? "MySQL" : "MariaDB"} source has capabilities ${JSON.stringify(myCaps)}`);
  });

  describe("the Sources page", () => {
    let pw: Any;
    let browser: Any;
    beforeAll(async () => {
      if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-cost-guard-notice: the page tests are skipped, packages/frontend/dist is not built");
      try {
        pw = await import(pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs")).href);
        browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
      } catch (e) {
        browser = undefined;
        console.warn(`tester-cost-guard-notice: the page tests are skipped, no browser (${String(e).split("\n")[0]})`);
      }
    }, 60_000);
    afterAll(async () => {
      await browser?.close();
    });
    const open = async (rewrite?: (b: Any) => void) => {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
      if (rewrite)
        await page.route(/\/api\/v1\/sources(\?.*)?$/, async (route: Any) => {
          if (route.request().method() !== "GET") return route.continue();
          const res = await route.fetch();
          const body = await res.json();
          rewrite(body);
          await route.fulfill({ response: res, json: body });
        });
      await page.goto(`http://127.0.0.1:${s.port}/#/sources`);
      await page.locator("main h1").first().waitFor();
      await page.waitForTimeout(600);
      const card = (name: string) => page.getByRole("main").getByRole("listitem").filter({ has: page.getByRole("link", { name: `View data of ${name}`, exact: true }) }).first();
      return { page, context, card };
    };

    // designer-review-4 ("The list says when the cost guard is not available for a source"): a row SHALL NOT show the
    // note, whatever capabilities its source has; it shows only in the Test connection Notice of Connect (PostgreSQL only
    // until mysql-adapter 3.5), which tester-designer-review-4-ui covers with an answer given.
    it("No note on the card: neither the MySQL source (estimate false) nor PostgreSQL shows the note", async (ctx) => {
      if (!browser) return ctx.skip();
      const { page, context, card } = await open();
      await card("CRM").waitFor();
      await card("Shop").waitFor();
      expect(await page.getByText(NOTE).count()).toBe(0);
      expect(await card("Shop").getByRole("status").filter({ hasText: NOTE }).count()).toBe(0);
      await context.close();
    });

    it("with the answer given (estimate false on both, a role warning on CRM): no note anywhere, and the role warning stays", async (ctx) => {
      if (!browser) return ctx.skip();
      const { page, context, card } = await open((b) => {
        for (const x of b.sources as Any[]) {
          if (x.id === myId) x.capabilities = { estimate: false };
          if (x.id === pgId) {
            x.capabilities = { estimate: false };
            x.warnings = [{ code: "role_can_create", schema: "crm" }];
          }
        }
      });
      await card("CRM").waitFor();
      expect(await page.getByText(NOTE).count()).toBe(0);
      const texts = await card("CRM").evaluate((li: HTMLElement) =>
        (Array.from(li.querySelectorAll("[role=status], [role=alert], [role=note], .pl-notice, [class*=notice]")) as HTMLElement[]).map((e) => (e.textContent ?? "").trim()).filter(Boolean),
      );
      expect(texts.length, "the role warning is still on the card").toBeGreaterThan(0);
      await context.close();
    });
  });

  it("guard off (QUERY_MAX_COST and QUERY_MAX_ESTIMATED_ROWS 0): no source has capabilities", async () => {
    await s.stop();
    s = await startService({ QUERY_MAX_COST: "0", QUERY_MAX_ESTIMATED_ROWS: "0" }, { reset: false });
    const list = (await s.api("GET", "/api/v1/sources")).body.sources as Any[];
    expect(list.length).toBeGreaterThanOrEqual(2);
    for (const x of list) expect(x, x.name).not.toHaveProperty("capabilities");
    expect((await s.api("GET", `/api/v1/sources/${myId}`)).body).not.toHaveProperty("capabilities");
  }, 60_000);
});
