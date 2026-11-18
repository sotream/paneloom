import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";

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
      await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), TOKEN);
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

    it("the note shows as a status in the card exactly when the source has capabilities.estimate false; PostgreSQL shows none", async (ctx) => {
      if (!browser) return ctx.skip();
      const { context, card } = await open();
      await card("CRM").waitFor();
      expect(await card("CRM").getByText(NOTE).count()).toBe(0);
      const notes = card("Shop").getByRole("status").filter({ hasText: NOTE });
      expect(await notes.count()).toBe(myCaps ? 1 : 0);
      await context.close();
    });

    it("the scenarios with the answer given: the note for estimate false, none without capabilities, and both with the role warning first", async (ctx) => {
      if (!browser) return ctx.skip();
      const { context, card } = await open((b) => {
        for (const x of b.sources as Any[]) {
          if (x.id === myId) x.capabilities = { estimate: false };
          if (x.id === pgId) {
            x.capabilities = { estimate: false };
            x.warnings = [{ code: "role_can_create", schema: "crm" }];
          }
        }
      });
      await card("CRM").waitFor();
      expect(await card("Shop").getByRole("status").filter({ hasText: NOTE }).count()).toBe(1);
      const order = await card("CRM").evaluate((li: HTMLElement, note: string) => {
        const els = Array.from(li.querySelectorAll("[role=status], [role=alert], [role=note], .pl-notice, [class*=notice]")) as HTMLElement[];
        const texts = els.map((e) => (e.textContent ?? "").trim()).filter(Boolean);
        const iNote = texts.findIndex((t) => t.includes(note));
        const iWarn = texts.findIndex((t) => !t.includes(note));
        return { iNote, iWarn, count: texts.length };
      }, NOTE);
      expect(order.iNote).toBeGreaterThanOrEqual(0);
      expect(order.iWarn).toBeGreaterThanOrEqual(0);
      expect(order.iWarn).toBeLessThan(order.iNote);
      await context.close();
      const plain = await open((b) => {
        for (const x of b.sources as Any[]) delete x.capabilities;
      });
      await plain.card("Shop").waitFor();
      expect(await plain.page.getByText(NOTE).count()).toBe(0);
      await plain.context.close();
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
