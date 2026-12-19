import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of the "Export data" section of the inspector's Query tab, written by the tester from
 * openspec/changes/widget-data-export (widget-inspector) only, plus the lead's answer: a 422 query_too_expensive shows the
 * cost guard's sentence. The real backend serves the built app; failures that a real source cannot be made to give on demand are
 * answered by Playwright's routing. Skipped without a build or a browser (the CI integration job).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let AxeBuilder: Any;
let browser: Any;
let s: Service | undefined;
let issuer: FakeIssuer;
let ready = false;
let dashId = "";

const Q = (o: Record<string, unknown>) => ({ source: "crm", table: "leads", measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const WIDGETS = [
  { id: "stage-filter", component: "Filter", props: { label: "Stage", control: "select", targets: ["bar", "table"] }, query: Q({ dimensions: [{ field: "stage", alias: "stage" }] }), layout: { col: 0, row: 0, w: 3, h: 1 }, confidence: 0.7 },
  { id: "bar", component: "BarChart", props: { title: "By stage" }, query: Q({ measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "stage", alias: "stage" }], orderBy: [{ by: "n", dir: "desc" }] }), layout: { col: 0, row: 1, w: 6, h: 4 }, confidence: 0.9 },
  {
    id: "table", component: "DataTable", confidence: 0.9, layout: { col: 6, row: 1, w: 6, h: 4 },
    props: { title: "Продажі 📈", columns: [{ field: "id", label: "Id", type: "number", priority: 1 }, { field: "name", label: "Name", type: "text", priority: 1 }] },
    query: Q({ dimensions: [{ field: "id", alias: "id" }, { field: "name", alias: "name" }], orderBy: [{ by: "id", dir: "asc" }], limit: 1000 }),
  },
];

async function setup(env: Record<string, string | undefined> = {}) {
  await s?.stop();
  s = await startService({ STATIC_DIR: dist, RATE_LIMIT_EXPORT: "0", ...env });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  expect(src.status).toBe(201);
  const d = await s.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { version: 2, title: "Export UI", widgets: WIDGETS } });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  dashId = d.body.id;
}

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-export-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-export-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  issuer = await startFakeIssuer();
  await setup();
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  await issuer?.close();
});

type Req = { url: string; headers: Record<string, string>; body: string | null };
async function openDash(opts: { width?: number; dark?: boolean; cookie?: boolean } = {}) {
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: opts.width ?? 1280, height: 900 }, colorScheme: opts.dark ? "dark" : "light" });
  const page = await context.newPage();
  const base = `http://127.0.0.1:${s!.port}`;
  if (!opts.cookie) await signInWithToken(page, base, TOKEN);
  const exports: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/export")) exports.push({ url: r.url(), headers: r.headers(), body: r.postData() });
  });
  if (opts.cookie) {
    await page.goto(`${base}/auth/login`);
    await page.waitForURL(`${base}/**`);
  }
  await page.goto(`${base}/#/dashboards/${dashId}`);
  await page.getByRole("heading", { name: "Export UI", level: 1 }).waitFor();
  return { page, context, exports };
}
async function openQuery(page: Any, title: string) {
  await page.getByRole("button", { name: `Show query for ${title}` }).click();
  const region = page.getByRole("region", { name: "Export data" });
  await region.waitFor();
  return region;
}
const text = async (loc: Any) => ((await loc.textContent()) ?? "").replace(/\s+/g, " ").trim();
const focusedName = (page: Any) => page.evaluate(() => (document.activeElement?.textContent ?? "").trim());
const NO_CODE = /\b(4\d\d|5\d\d)\b|query_rejected|query_too_expensive|rate_limited|internal_error|E_[A-Z_]+|error/;
const fulfil = (page: Any, res: { status: number; json?: unknown; headers?: Record<string, string>; body?: string | Buffer }) =>
  page.route("**/export?**", (route: Any) =>
    route.fulfill({ status: res.status, headers: { "content-type": "application/json", ...(res.headers ?? {}) }, body: res.body ?? JSON.stringify(res.json ?? {}) }),
  );

describe("the Export data section", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("is at the end of the Query tab, after Parameters and before the read-only note, with the limit and two buttons", async () => {
    const { page, context } = await openDash();
    const region = await openQuery(page, "By stage");
    expect(await text(region)).toContain("Download the rows of this widget, with the dashboard filters you chose. At most 50 rows.");
    const order = await page.getByRole("tabpanel", { name: "Query" }).evaluate((el: HTMLElement) => [...el.querySelectorAll("h3, p")].map((n) => (n.textContent ?? "").trim()));
    const iParams = order.indexOf("Parameters");
    const iExport = order.indexOf("Export data");
    const iNote = order.findIndex((t: string) => t.startsWith("This query is read-only"));
    expect(iParams).toBeGreaterThanOrEqual(0);
    expect(iExport).toBeGreaterThan(iParams);
    expect(iNote).toBeGreaterThan(iExport);
    for (const b of ["Download CSV", "Download Excel"]) {
      const btn = region.getByRole("button", { name: b, exact: true });
      expect(await btn.count(), b).toBe(1);
      expect(await btn.locator("svg").count(), `${b} has the icon`).toBeGreaterThan(0);
    }
    // the widget header is unchanged: no export control
    const header = await page.getByRole("group", { name: "By stage" }).getByRole("button").evaluateAll((els: HTMLElement[]) => els.map((e) => e.getAttribute("aria-label") ?? e.textContent?.trim()));
    expect(header.filter((n: string) => /export|download/i.test(n))).toEqual([]);
    await context.close();
  });

  it("a Filter widget has no Export data section", async () => {
    const { page, context } = await openDash();
    expect(await page.getByRole("button", { name: "Show query for Stage" }).count()).toBe(0);
    await page.getByRole("button", { name: "Edit Stage" }).click();
    const qtab = page.getByRole("tab", { name: "Query" });
    if (await qtab.count()) await qtab.click();
    await page.waitForTimeout(400);
    expect(await page.getByRole("region", { name: "Export data" }).count()).toBe(0);
    await context.close();
  });

  // it.fails until token-session-and-signout is merged: the browser holds no token, so the export is a cookie request with the CSRF value
  it.fails("Download CSV in token mode: the session cookie and the CSRF header, no Authorization", async () => {
    const { page, context, exports } = await openDash();
    const region = await openQuery(page, "Продажі 📈");
    await Promise.all([page.waitForEvent("download"), region.getByRole("button", { name: "Download CSV" }).click()]);
    expect(exports).toHaveLength(1);
    expect(exports[0]!.headers["authorization"]).toBeUndefined();
    expect(exports[0]!.headers["x-paneloom-csrf"]).toBeTruthy();
    await context.close();
  });

  it("Download CSV in token mode: a real file with the name of filename*, the status line", async () => {
    const { page, context, exports } = await openDash();
    const region = await openQuery(page, "Продажі 📈");
    const [download] = await Promise.all([page.waitForEvent("download"), region.getByRole("button", { name: "Download CSV" }).click()]);
    expect(download.suggestedFilename()).toBe("Продажі 📈.csv");
    const bytes = readFileSync(await download.path());
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const lines = bytes.subarray(3).toString("utf8").split("\r\n").filter(Boolean);
    expect(lines[0]).toBe("Id,Name");
    expect(lines).toHaveLength(31);
    expect(exports).toHaveLength(1);
    expect(new URL(exports[0]!.url).searchParams.get("format")).toBe("csv");
    // "none when none is chosen": no filters key, or an empty list
    expect([JSON.stringify({}), JSON.stringify({ filters: [] })]).toContain(JSON.stringify(JSON.parse(exports[0]!.body ?? "{}")));
    await region.getByRole("status").filter({ hasText: "Downloaded Продажі 📈.csv. 30 rows." }).waitFor();
    expect(await focusedName(page)).toBe("Download CSV");
    expect(await region.getByRole("alert").count()).toBe(0);
    await context.close();
  });

  it("Download Excel: a real workbook", async () => {
    const { page, context } = await openDash();
    const region = await openQuery(page, "By stage");
    const [download] = await Promise.all([page.waitForEvent("download"), region.getByRole("button", { name: "Download Excel" }).click()]);
    expect(download.suggestedFilename()).toBe("By stage.xlsx");
    const bytes = readFileSync(await download.path());
    expect(bytes.subarray(0, 2).toString("latin1")).toBe("PK");
    await region.getByRole("status").filter({ hasText: /^Downloaded By stage\.xlsx\. 4 rows\.$/ }).waitFor();
    await context.close();
  });

  it("the current dashboard filters are sent", async () => {
    const { page, context, exports } = await openDash();
    await page.getByRole("combobox", { name: "Stage" }).click();
    await page.getByRole("option", { name: "won", exact: true }).click();
    await page.waitForTimeout(400);
    const region = await openQuery(page, "Продажі 📈");
    const [download] = await Promise.all([page.waitForEvent("download"), region.getByRole("button", { name: "Download CSV" }).click()]);
    expect(JSON.parse(exports.at(-1)!.body ?? "{}")).toEqual({ filters: [{ filterId: "stage-filter", value: "won" }] });
    const lines = readFileSync(await download.path()).subarray(3).toString("utf8").split("\r\n").filter(Boolean);
    expect(lines.length - 1).toBe(8); // the won leads of the fixture
    await region.getByRole("status").filter({ hasText: "8 rows." }).waitFor();
    await context.close();
  });

  it("busy: both buttons disabled and aria-busy, Preparing…, the status, no second request; Cancel aborts, clears, re-enables, no Notice, focus on the pressed button", async () => {
    const { page, context, exports } = await openDash();
    const region = await openQuery(page, "By stage");
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    let aborted = false;
    await page.route("**/export?**", async (route: Any) => {
      await gate;
      await route.continue().catch(() => (aborted = true));
    });
    page.on("requestfailed", (r: Any) => {
      if (r.url().includes("/export")) aborted = true;
    });
    const csv = region.getByRole("button", { name: /Download CSV|Preparing/ }).first();
    const xlsx = region.getByRole("button", { name: /Download Excel|Preparing/ }).last();
    await region.getByRole("button", { name: "Download CSV" }).click();
    await region.getByText("Preparing your file. This can take a few seconds.").waitFor();
    expect(await region.getByRole("button", { name: "Preparing…" }).count()).toBe(1);
    for (const b of [csv, xlsx]) {
      expect(await b.isDisabled()).toBe(true);
      expect(await b.getAttribute("aria-busy")).toBe("true");
    }
    await xlsx.click({ force: true }).catch(() => undefined);
    await csv.click({ force: true }).catch(() => undefined);
    expect(exports).toHaveLength(1);
    await region.getByRole("button", { name: "Cancel" }).click();
    release();
    await page.waitForTimeout(500);
    expect(aborted).toBe(true);
    expect(await region.getByText("Preparing your file").count()).toBe(0);
    expect(await region.getByRole("button", { name: "Download CSV" }).isDisabled()).toBe(false);
    expect(await region.getByRole("button", { name: "Download Excel" }).isDisabled()).toBe(false);
    expect(await region.getByRole("alert").count()).toBe(0);
    expect(await focusedName(page)).toBe("Download CSV");
    await context.close();
  });

  it("a cut file shows the warning with the grouped row count", async () => {
    const { page, context } = await openDash();
    const region = await openQuery(page, "By stage");
    await fulfil(page, { status: 200, headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="By stage-truncated.csv"; filename*=UTF-8''By%20stage-truncated.csv`, "x-paneloom-truncated": "true", "x-paneloom-rows": "10000" }, body: "﻿a\r\n1\r\n" });
    const [download] = await Promise.all([page.waitForEvent("download"), region.getByRole("button", { name: "Download CSV" }).click()]);
    expect(download.suggestedFilename()).toBe("By stage-truncated.csv");
    const warn = region.getByRole("alert").filter({ hasText: "The file has the first 10,000 rows. The result is longer than the limit of this service." });
    await warn.or(region.getByText("The file has the first 10,000 rows. The result is longer than the limit of this service.")).first().waitFor();
    await region.getByRole("status").filter({ hasText: "Downloaded By stage-truncated.csv. 10,000 rows." }).waitFor();
    await context.close();
  });

  it("filename falls back to filename when there is no filename*", async () => {
    const { page, context } = await openDash();
    const region = await openQuery(page, "By stage");
    await fulfil(page, { status: 200, headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="plain name.csv"`, "x-paneloom-truncated": "false", "x-paneloom-rows": "1" }, body: "a\r\n1\r\n" });
    const [download] = await Promise.all([page.waitForEvent("download"), region.getByRole("button", { name: "Download CSV" }).click()]);
    expect(download.suggestedFilename()).toBe("plain name.csv");
    await context.close();
  });

  const FAILURES: [string, { status: number; json?: unknown }, string][] = [
    ["429", { status: 429, json: { error: "rate_limited" } }, "Too many downloads in a short time. Wait a moment and try again."],
    ["422 query_rejected", { status: 422, json: { error: "query_rejected", message: "The query was rejected (column_hidden)." } }, "This query can't be run on the source as it is. Try editing the widget."],
    ["504", { status: 504, json: { error: "query_timeout" } }, "The query took too long. Nothing was downloaded."],
    ["502", { status: 502, json: { error: "source_unreachable" } }, "The data source could not be reached."],
    ["404", { status: 404, json: { error: "widget_not_found" } }, "This widget no longer exists."],
    ["500", { status: 500, json: { error: "internal_error" } }, "The file could not be created. Try again."],
    ["400", { status: 400, json: { error: "invalid_filters", message: "raw server text" } }, "The file could not be created. Try again."],
    [
      "422 query_too_expensive (rows)",
      { status: 422, json: { error: "query_too_expensive", reason: "rows", estimated: 12000000, limit: 5000000, message: "raw" } },
      "This query is expected to sort or group about 12 million rows. The limit is 5 million. Narrow the period or add a filter.",
    ],
    [
      "422 query_too_expensive (cost)",
      { status: 422, json: { error: "query_too_expensive", reason: "cost", estimated: 1200000, limit: 1000000 } },
      // designer-review-4: reason cost shows no number in the UI
      "This query is expected to be very heavy for the data source. Narrow the period or add a filter.",
    ],
  ];
  for (const [label, res, sentence] of FAILURES) {
    it(`failure ${label}: the plain sentence as an alert, no code or status, focus kept`, async () => {
      const { page, context } = await openDash();
      const region = await openQuery(page, "By stage");
      await fulfil(page, res);
      await region.getByRole("button", { name: "Download CSV" }).click();
      const alert = region.getByRole("alert");
      await alert.filter({ hasText: sentence }).waitFor();
      const t = await text(alert);
      expect(t).toBe(sentence);
      expect(t.replace(sentence, "")).not.toMatch(NO_CODE);
      expect(await text(region)).not.toContain("raw");
      expect(await focusedName(page)).toBe("Download CSV");
      expect(await region.getByRole("button", { name: "Download CSV" }).isDisabled()).toBe(false);
      await context.close();
    });
  }

  it("a network failure and a body that stops: the connection sentence", async () => {
    for (const how of ["abort", "cut"] as const) {
      const { page, context } = await openDash();
      const region = await openQuery(page, "By stage");
      if (how === "abort") await page.route("**/export?**", (route: Any) => route.abort("connectionreset"));
      else {
        // a server that sends the headers and part of a body, then drops the connection
        const net = await import("node:net");
        const srv = net.createServer((sock) => {
          sock.on("data", () => {
            sock.write("HTTP/1.1 200 OK\r\ncontent-type: text/csv; charset=utf-8\r\ncontent-length: 100000\r\ncontent-disposition: attachment; filename=\"x.csv\"\r\nx-paneloom-rows: 5\r\nx-paneloom-truncated: false\r\n\r\npartial");
            setTimeout(() => sock.destroy(), 100);
          });
        });
        await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
        const port = (srv.address() as Any).port;
        await page.route("**/export?**", async (route: Any) => {
          const res = await fetch(`http://127.0.0.1:${port}/`).catch(() => undefined);
          if (!res) return route.abort("failed");
          try {
            await res.arrayBuffer();
            await route.fulfill({ response: res });
          } catch {
            await route.abort("failed");
          }
        });
      }
      await region.getByRole("button", { name: "Download CSV" }).click();
      await region.getByRole("alert").filter({ hasText: "The file could not be downloaded. Check your connection and try again." }).waitFor();
      await context.close();
    }
  });

  it("a viewer with a cookie session sees the section and downloads, with the CSRF header", async () => {
    issuer.user = { sub: "viewer-1", name: "Vera Viewer", groups: ["eng"] };
    await setup({ AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,admin=platform" });
    try {
      const { page, context, exports } = await openDash({ cookie: true });
      expect(await page.getByRole("button", { name: "Edit By stage" }).count()).toBe(0); // a viewer
      const region = await openQuery(page, "By stage");
      const [download] = await Promise.all([page.waitForEvent("download"), region.getByRole("button", { name: "Download CSV" }).click()]);
      expect(download.suggestedFilename()).toBe("By stage.csv");
      expect(exports[0]!.headers["x-paneloom-csrf"]).toBeTruthy();
      expect(exports[0]!.headers["authorization"]).toBeUndefined();
      await region.getByRole("status").filter({ hasText: "Downloaded By stage.csv. 4 rows." }).waitFor();
      await context.close();
    } finally {
      await setup();
    }
  });

  for (const dark of [false, true]) {
    it(`axe finds no violation with the section open and after a failure (${dark ? "dark" : "light"})`, async () => {
      const { page, context } = await openDash({ dark });
      const region = await openQuery(page, "By stage");
      const scan = async (label: string) => {
        await page.waitForTimeout(300);
        const r = await new AxeBuilder({ page }).include('[role="complementary"]').withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`), label).toEqual([]);
      };
      await scan("idle");
      await fulfil(page, { status: 504, json: { error: "query_timeout" } });
      await region.getByRole("button", { name: "Download CSV" }).click();
      await region.getByRole("alert").waitFor();
      await scan("failure");
      await context.close();
    });
  }

  it("at 390 px: the sheet holds the section, both buttons visible and reachable by keyboard after Parameters, no sideways scroll", async () => {
    const { page, context } = await openDash({ width: 390 });
    await page.getByRole("button", { name: "Show query for By stage" }).click();
    const region = page.getByRole("region", { name: "Export data" });
    await region.waitFor();
    await region.scrollIntoViewIfNeeded();
    for (const b of ["Download CSV", "Download Excel"]) {
      const box = await region.getByRole("button", { name: b }).boundingBox();
      expect(box, b).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    // keyboard: from Copy SQL, Tab reaches Download CSV then Download Excel
    await page.getByRole("button", { name: "Copy SQL" }).focus();
    const seen: string[] = [];
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Tab");
      seen.push(await focusedName(page));
    }
    const iCsv = seen.indexOf("Download CSV");
    expect(iCsv).toBeGreaterThanOrEqual(0);
    expect(seen[iCsv + 1]).toBe("Download Excel");
    const ring = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle !== "none" || getComputedStyle(document.activeElement!).boxShadow !== "none");
    expect(ring).toBe(true);
    await context.close();
  });
});
