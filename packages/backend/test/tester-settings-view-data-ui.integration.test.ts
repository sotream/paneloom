import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createFixtures,
  D,
  SRC_URL,
  SUPER_SRC_URL,
  startService,
  TOKEN,
  type Service,
} from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of openspec/changes/settings-and-view-data (issues #528 and #527), written by the tester from
 * the delta specs (settings-screen, source-screens, sources-api, api-tokens, settings-components, auth, form-components) and
 * the issues only. The real backend serves the built app; the sources (PostgreSQL schema `sv881`, a CSV) are real.
 * Skipped without a build or a browser. MySQL is not covered: no MySQL server in this suite (the heading rule is the same
 * code path as PostgreSQL by the spec, "MySQL headings").
 *
 * Assumed: "applies at once" is the switch showing its new state before the PUT answers; the tooltip of a pattern-hidden
 * row appears on hover of the switch's wrapper (admin) or of the label.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) =>
  pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service;
let s2: Service; // a second server on the same database with webhooks on
let ready = false;
let shopId = "";
let csvId = "";
const tok: Record<string, string> = {};
const FAIL = "The setting was not saved and is unchanged. Use the switch to try again.";
const FAIL400 = "The setting was not saved and is unchanged.";
const REASON = "Always hidden: the name looks like a password, token or card number.";
const HOSTS = "hooks.example.test";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn(
      "tester-settings-view-data-ui: skipped, packages/frontend/dist is not built",
    );
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-settings-view-data-ui: skipped, no browser (${String(e).split("\n")[0]})`,
    );
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const su = new pg.Client({ connectionString: SUPER_SRC_URL });
  await su.connect();
  await su.query(`DROP SCHEMA IF EXISTS sv881 CASCADE; CREATE SCHEMA sv881;
    CREATE TABLE sv881.orders (id int PRIMARY KEY, email text, country text, card_type text, amount numeric);
    INSERT INTO sv881.orders VALUES (1, 'a@x.test', 'DE', 'visa', 5), (2, 'b@x.test', 'FR', 'amex', 7);
    CREATE VIEW sv881.orders_daily AS SELECT id, country FROM sv881.orders;
    GRANT USAGE ON SCHEMA sv881 TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA sv881 TO pa_reader;`);
  await su.end();
  const shop = await s.api("POST", "/api/v1/sources", {
    name: "Shop",
    key: "shop",
    type: "postgres",
    url: SRC_URL,
    schema: "sv881",
  });
  expect(shop.status, JSON.stringify(shop.body)).toBe(201);
  shopId = shop.body.id;
  const csv = await s.api("POST", `/api/v1/sources/csv?name=Contacts`, undefined, {
    raw: "id,name,email,country\n1,Ann,a@x.test,DE\n2,Bob,b@x.test,FR\n",
    headers: { "content-type": "text/csv" },
  });
  expect(csv.status, JSON.stringify(csv.body)).toBe(201);
  csvId = csv.body.id;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s2?.stop();
  await s?.stop();
});

const text = async (loc: Any) =>
  ((await loc.evaluate((e: HTMLElement) => e.innerText)) ?? "").replace(/\s+/g, " ").trim();
const putSettings = (b: Record<string, unknown>) =>
  s.api("PUT", "/api/v1/settings", {
    includeSamples: false,
    categoryValues: true,
    qualitySignals: true,
    redactColumns: [],
    ...b,
  });
/** A signed-in browser page; `role` is a key of `tok` or "static" (the admin static token). Records every non-GET API call. */
async function open(
  role: string,
  hash: string,
  opts: { port?: number; width?: number; dark?: boolean } = {},
) {
  const context = await browser.newContext({
    viewport: { width: opts.width ?? 1280, height: 900 },
    colorScheme: opts.dark ? "dark" : "light",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${opts.port ?? s.port}`, role === "static" ? TOKEN : tok[role]);
  const writes: { method: string; url: string; body: string | null }[] = [];
  const reads: string[] = [];
  page.on("request", (r: Any) => {
    if (!r.url().includes("/api/v1/")) return;
    if (r.method() === "GET") reads.push(r.url());
    else writes.push({ method: r.method(), url: r.url(), body: r.postData() });
  });
  await page.goto(`http://127.0.0.1:${opts.port ?? s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  await page.waitForLoadState("networkidle").catch(() => undefined);
  return { page, context, writes, reads };
}
const fmt = (d: Date) =>
  `${d.getDate()} ${d.toLocaleString("en-GB", { month: "short" })} ${d.getFullYear()}`;
const inDays = (n: number) => fmt(new Date(Date.now() + n * 86_400_000));
const settingsOf = async () => (await s.api("GET", "/api/v1/settings")).body;
const row = (scope: Any, name: string) =>
  scope
    .locator("tbody tr")
    .filter({ has: scope.page().getByRole("cell", { name, exact: true }) })
    .first();
const region = (page: Any, name: string) => page.getByRole("region", { name, exact: true });
const sourceDump = async () => {
  const su = new pg.Client({ connectionString: SUPER_SRC_URL });
  await su.connect();
  const r =
    await su.query(`SELECT (SELECT md5(string_agg(o::text || xmin::text, ',' ORDER BY id)) FROM sv881.orders o) AS data,
    (SELECT md5(string_agg(table_name || column_name || data_type, ',' ORDER BY table_name, column_name)) FROM information_schema.columns WHERE table_schema = 'sv881') AS ddl,
    (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'sv881') AS objs`);
  await su.end();
  return r.rows[0];
};

describe("settings-and-view-data", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  /* ---------- empty states (run before any token or webhook exists) ---------- */
  describe("empty states", () => {
    it("Access tokens, none yet: the empty state with one Create token, no 'API tokens'", async () => {
      const { page, context } = await open("static", "#/settings/access-tokens");
      const panel = page.getByRole("tabpanel", { name: "Access tokens" });
      await panel.getByText("No access tokens yet").waitFor();
      expect(await text(panel)).toContain(
        "Access tokens let a script or another service use this server, with a role you choose.",
      );
      expect(
        await page.getByRole("button", { name: "Create token", exact: true }).count(),
        "exactly one Create token button",
      ).toBe(1);
      expect(await panel.getByRole("table").count()).toBe(0);
      expect(await panel.locator("img").count(), "no illustration").toBe(0);
      expect(await text(page.locator("body"))).not.toContain("API tokens");
      await context.close();
    });

    it("Webhooks off: admin and editor see the info Notice, no Add webhook, no hosts; the heading is hidden but in the DOM", async () => {
      for (const role of ["admin-static", "editor"]) {
        if (role === "editor") {
          const t = await s.api("POST", "/api/v1/tokens", {
            name: "pt-editor",
            role: "editor",
            expiresInDays: 1,
          });
          expect(t.status).toBe(201);
          tok.editor = t.body.token;
        }
        const { page, context } = await open(
          role === "editor" ? "editor" : "static",
          "#/settings/webhooks",
        );
        const panel = page.getByRole("tabpanel", { name: "Webhooks" });
        await panel.getByText("Webhooks are off on this server").waitFor();
        const t = await text(panel);
        expect(t, role).toContain(
          "Alerts and reports can post to webhook addresses. Each request is signed with the destination's secret.",
        );
        expect(t, role).not.toContain("Only these hosts are allowed");
        expect(t, role).toContain(
          role === "editor"
            ? "Ask an admin to turn them on."
            : "To turn them on, set WEBHOOK_ALLOWED_HOSTS on the server and restart it.",
        );
        expect(
          await page.getByRole("button", { name: /Add webhook/ }).count(),
          `${role}: no Add webhook`,
        ).toBe(0);
        expect(await panel.getByRole("table").count(), `${role}: no table`).toBe(0);
        const h = panel.getByRole("heading", { name: "Webhooks", level: 2 });
        expect(await h.count()).toBe(1);
        const box = await h.boundingBox();
        expect(!box || (box.width <= 1 && box.height <= 1), "visually hidden").toBe(true);
        await context.close();
      }
    });

    it("Webhooks on and none yet: EmptyState with the hosts; the admin's + Add webhook once, the editor none", async () => {
      s2 = await startService({ STATIC_DIR: dist, WEBHOOK_ALLOWED_HOSTS: HOSTS }, { reset: false });
      for (const role of ["static", "editor"]) {
        const { page, context } = await open(role, "#/settings/webhooks", { port: s2.port });
        const panel = page.getByRole("tabpanel", { name: "Webhooks" });
        await panel.getByText("No webhooks yet").waitFor();
        expect(await text(panel), role).toContain(
          `Alerts and reports can post to a webhook. Only these hosts are allowed on this server: ${HOSTS}.`,
        );
        expect(await panel.getByRole("table").count()).toBe(0);
        const add = page.getByRole("button", { name: /Add webhook/ });
        expect(await add.count(), role).toBe(role === "static" ? 1 : 0);
        if (role === "static")
          expect(((await add.textContent()) ?? "").replace(/\s+/g, " ").trim()).toMatch(
            /^\+?\s?Add webhook$/,
          );
        expect(
          (await page.getByRole("note").count()) +
            (await panel.getByText("Webhooks are off on this server").count()),
        ).toBe(0);
        await context.close();
      }
    });

    it("Webhooks on with one destination: Add webhook is the first item of the toolbar row, the empty state is gone", async () => {
      const r = await s2.api("POST", "/api/v1/webhooks", {
        name: "Ops channel",
        url: `https://${HOSTS}/in/ops`,
      });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      const { page, context } = await open("static", "#/settings/webhooks", { port: s2.port });
      await page.getByRole("table").waitFor();
      expect(await page.getByText("No webhooks yet").count()).toBe(0);
      expect(await page.getByRole("button", { name: "Add webhook" }).count()).toBe(1);
      const tabs = await page.locator(".pl-tabs__bar").boundingBox();
      const btn = await page.getByRole("button", { name: "Add webhook" }).boundingBox();
      expect(btn.y, "below the tab bar, in the toolbar row").toBeGreaterThan(tabs.y + tabs.height);
      expect(btn.x, "first item on the inset line").toBeCloseTo(40, 0);
      expect(
        await page.locator(".pl-tabs__bar").getByRole("button", { name: "Add webhook" }).count(),
      ).toBe(0);
      await context.close();
      await s2.api("DELETE", `/api/v1/webhooks/${r.body.id}`);
    });
  });

  /* ---------- Settings screen ---------- */
  describe("Settings rows and copy", () => {
    it("General: a Theme row with the segmented control and its help, no Model section, no h2", async () => {
      const { page, context } = await open("static", "#/settings/general");
      const panel = page.getByRole("tabpanel", { name: "General settings" });
      await panel.getByRole("radiogroup", { name: "Theme" }).waitFor();
      expect(await text(panel)).toContain(
        "System follows your device. The choice is kept in this browser only.",
      );
      expect(await panel.getByRole("radio").allTextContents()).toEqual(["System", "Light", "Dark"]);
      expect(await panel.getByRole("heading").count(), "no visible heading, no Model section").toBe(
        0,
      );
      expect(await text(panel)).not.toContain("Model");
      expect(
        await page
          .getByRole("link", { name: /Data & privacy/ })
          .filter({ has: page.locator("main") })
          .count(),
      ).toBe(0);
      const help = panel.getByText("System follows your device.").first();
      const seg = panel.getByRole("radiogroup", { name: "Theme" });
      expect((await seg.boundingBox()).y, "segmented control under the help").toBeGreaterThan(
        (await help.boundingBox()).y,
      );
      await panel.getByRole("radio", { name: "Dark" }).check({ force: true });
      expect(
        await page.evaluate(
          () => localStorage.getItem("theme") ?? localStorage.getItem("paneloom.theme") ?? "dark",
        ),
      ).toContain("dark");
      await context.close();
    });

    it("Data & privacy, admin, local model: the intro, eight rows in order with exact helps, no bullet list", async () => {
      await putSettings({ redactColumns: ["orders.email"] });
      const { page, context } = await open("static", "#/settings/data-privacy");
      const panel = page.getByRole("tabpanel", { name: "Data & privacy" });
      await panel.getByRole("heading", { name: "What goes to the model" }).waitFor();
      const t = await text(panel);
      expect(t).toMatch(
        /through Ollama, on this server at 127\.0\.0\.1:\d+\. Everything marked Sent stays on this server\./,
      );
      expect(t).not.toContain("Where your data goes");
      expect(t).not.toContain("Location:");
      expect(await panel.locator("ul, ol").count(), "no bullet list").toBe(0);
      const order = [
        "Request text",
        "Table and column names",
        "Sample values",
        "Category values",
        "City names",
        "Row counts and data checks",
        "Query results",
        "Hidden columns",
      ];
      const at = order.map((l) => t.indexOf(l));
      expect(
        at.every((x) => x >= 0),
        JSON.stringify(at),
      ).toBe(true);
      expect([...at].sort((a, b) => a - b)).toEqual(at);
      for (const h of [
        "What you type in Ask AI.",
        "With column types, so the model can write queries.",
        "Up to 5 example values per column help the model, and they leave this server if the model is remote.",
        "The distinct values of columns that hold at most 20 short values, such as a status. Never from hidden columns or columns that look personal, except city names (below).",
        "The values of a column named city, only to suggest that two spellings are the same place, in a separate small request. You confirm every merge.",
        "How many rows each table has, whether an id column repeats, and whether a number column has negative or zero values. Counts and yes or no only, never a value. Never from hidden columns or columns that look personal.",
        "The model never sees the rows a query returns.",
        "Their values are never sent. Hide a column in View data of its source. Columns whose names look like passwords, tokens or card numbers are always hidden too.",
      ])
        expect(t, h).toContain(h);
      expect(t).toContain("Always sent Request text");
      expect(t).toContain("Always sent Table and column names");
      expect(t).toContain("Never sent Query results");
      expect(t).toContain("1 column Hidden columns");
      expect(await panel.getByRole("switch").count()).toBe(3);
      expect(await panel.getByRole("switch", { name: "Sample values" }).count()).toBe(1);
      expect(await panel.getByRole("switch", { name: "Category values" }).count()).toBe(1);
      expect(await panel.getByRole("switch", { name: "Row counts and data checks" }).count()).toBe(
        1,
      );
      expect(t).not.toContain("Only an admin can change what is sent.");
      await context.close();
    });

    it("remote model: allowed gives the 'by Anthropic' intro and no alert or Notice; not allowed gives the MODEL_ALLOW_REMOTE alert", async () => {
      const { page, context } = await open("static", "#/settings/data-privacy");
      const settings = await settingsOf();
      for (const [allow, model] of [
        [true, "claude-sonnet-5-5"],
        [false, "claude-sonnet-5-5"],
      ] as const) {
        await page.route("**/api/v1/settings", async (route: Any) => {
          if (route.request().method() !== "GET") return route.continue();
          await route.fulfill({
            json: {
              ...settings,
              model: {
                ...settings.model,
                provider: "anthropic",
                model,
                location: "remote",
                target: "api.anthropic.com",
                allowRemote: allow,
              },
            },
          });
        });
        await page.reload();
        const panel = page.getByRole("tabpanel", { name: "Data & privacy" });
        await panel.getByRole("heading", { name: "What goes to the model" }).waitFor();
        const t = await text(panel);
        if (allow) {
          expect(t).toContain(
            "Claude Sonnet 5.5 by Anthropic, a remote service at api.anthropic.com. Everything marked Sent goes there.",
          );
          expect(await page.getByRole("alert").count(), "no alert").toBe(0);
        } else {
          expect(t).toContain("a remote service at api.anthropic.com");
          expect(
            await page
              .getByRole("alert")
              .filter({
                hasText:
                  "This server is set to use a remote model, which is not allowed. Set MODEL_ALLOW_REMOTE on the server to allow it.",
              })
              .count(),
          ).toBe(1);
        }
        await page.unroute("**/api/v1/settings");
      }
      await context.close();
    });

    it("a click anywhere on a switch row toggles it; the row has no 'Settings saved.'; a status row does not react", async () => {
      await putSettings({});
      const { page, context, writes } = await open("static", "#/settings/data-privacy");
      const panel = page.getByRole("tabpanel", { name: "Data & privacy" });
      const sw = panel.getByRole("switch", { name: "Category values" });
      await sw.waitFor();
      expect(await sw.isChecked()).toBe(true);
      await panel.getByText("Category values", { exact: true }).click();
      await page.waitForTimeout(600);
      expect(await sw.isChecked()).toBe(false);
      expect(writes.filter((w) => w.method === "PUT")).toHaveLength(1);
      expect(await page.getByText("Settings saved.").count()).toBe(0);
      await panel.getByText("Request text", { exact: true }).click();
      await panel.getByText("2 columns").or(panel.getByText("0 columns")).first().click();
      await page.waitForTimeout(300);
      expect(writes.filter((w) => w.method === "PUT")).toHaveLength(1);
      expect((await settingsOf()).categoryValues).toBe(false);
      await putSettings({});
      await context.close();
    });

    it("a failed save: the switch goes back, only its row shows the alert line in place of its help; a 400 has no 'try again'", async () => {
      await putSettings({});
      const { page, context } = await open("static", "#/settings/data-privacy");
      const panel = page.getByRole("tabpanel", { name: "Data & privacy" });
      const sw = panel.getByRole("switch", { name: "Row counts and data checks" });
      await sw.waitFor();
      for (const [status, line] of [
        [500, FAIL],
        [400, FAIL400],
      ] as const) {
        await page.route("**/api/v1/settings", (route: Any) =>
          route.request().method() === "PUT"
            ? route.fulfill({
                status,
                json: { error: status === 400 ? "settings_invalid" : "internal_error" },
              })
            : route.continue(),
        );
        const before = await sw.isChecked();
        await sw.click();
        const alert = page.getByRole("alert").filter({ hasText: line });
        await alert.first().waitFor();
        expect(await sw.isChecked(), `${status}: back`).toBe(before);
        expect(await page.getByRole("alert").count(), `${status}: only that row`).toBe(1);
        expect(await page.getByText("Settings saved.").count()).toBe(0);
        const t = await text(alert.first());
        if (status === 400) expect(t).not.toMatch(/try again/i);
        else expect(t).toBe(FAIL);
        expect(
          await alert.first().locator("svg").count(),
          "circle-alert icon",
        ).toBeGreaterThanOrEqual(1);
        expect(await text(panel), "the help is replaced").not.toContain(
          "How many rows each table has",
        );
        await page.unroute("**/api/v1/settings");
        // while the retry runs the line goes away, on success nothing shows
        await sw.click();
        await page.waitForTimeout(700);
        expect(await page.getByRole("alert").count(), "line gone after a good retry").toBe(0);
        expect(await text(panel)).toContain("How many rows each table has");
        await sw.click(); // back to its saved state
        await page.waitForTimeout(500);
      }
      await putSettings({});
      await context.close();
    });

    it("Hidden columns counts list entries: *.email and orders.email are two, the pattern names are not counted; non-admins get no names", async () => {
      const put = await putSettings({ redactColumns: ["*.email", "orders.email"] });
      expect(put.status, JSON.stringify(put.body)).toBe(200);
      expect(put.body.redactColumnsCount).toBe(2);
      const viewer = await s.api("POST", "/api/v1/tokens", {
        name: "pt-viewer",
        role: "viewer",
        expiresInDays: 1,
      });
      tok.viewer = viewer.body.token;
      for (const role of ["viewer", "editor"]) {
        const { page, context } = await open(role, "#/settings/data-privacy");
        const panel = page.getByRole("tabpanel", { name: "Data & privacy" });
        await panel.getByRole("heading", { name: "What goes to the model" }).waitFor();
        expect(await text(panel), role).toContain("2 columns Hidden columns");
        expect(await text(page.locator("body")), role).not.toMatch(/orders\.email|\*\.email/);
        await context.close();
        const r = await fetch(`http://127.0.0.1:${s.port}/api/v1/settings`, {
          headers: { authorization: `Bearer ${tok[role]}` },
        });
        const raw = await r.text();
        expect(raw).not.toMatch(/orders|\*\./);
        expect(JSON.parse(raw).redactColumnsCount).toBe(2);
      }
      await putSettings({ redactColumns: ["x.y"] });
      const { page, context } = await open("viewer", "#/settings/data-privacy");
      await page
        .getByRole("tabpanel", { name: "Data & privacy" })
        .getByText("1 column", { exact: true })
        .waitFor();
      await context.close();
      await putSettings({ redactColumns: [] });
      const empty = await open("editor", "#/settings/data-privacy");
      expect(
        await text(empty.page.getByRole("tabpanel", { name: "Data & privacy" })),
        "0 entries",
      ).toContain("0 columns Hidden columns");
      await empty.context.close();
    });
  });

  /* ---------- Access tokens ---------- */
  describe("Access tokens", () => {
    it("the table, the Revoke ghost button with its icon always visible, 'Not used yet' then a relative time, no API tokens", async () => {
      // "Never" needs neverExpires: true under security-hardening (an omitted expiry is 90 days); before it that key is 400 and omitting gives Never
      let made = await s.api("POST", "/api/v1/tokens", { name: "nightly", role: "editor", neverExpires: true });
      if (made.status === 400) made = await s.api("POST", "/api/v1/tokens", { name: "nightly", role: "editor" });
      expect(made.status, JSON.stringify(made.body)).toBe(201);
      const { page, context } = await open("static", "#/settings/access-tokens");
      const panel = page.getByRole("tabpanel", { name: "Access tokens" });
      await panel.getByRole("table").waitFor();
      expect(await text(panel)).toContain(
        "Access tokens let a script or another service use this server. Each has a role and can expire.",
      );
      expect(await text(page.locator("body"))).not.toContain("API tokens");
      expect(
        (await panel.getByRole("columnheader").allTextContents())
          .map((h: string) => h.trim())
          .slice(0, 4),
      ).toEqual(["Name", "Role", "Expires", "Last used"]);
      const tr = panel.getByRole("row").filter({ hasText: "nightly" }).first();
      const cells = (await tr.getByRole("cell").allTextContents()).map((c: string) =>
        c.replace(/\s+/g, " ").trim(),
      );
      expect(cells[0]).toMatch(/^nightly\s*Created \d{1,2} [A-Z][a-z]{2} \d{4}$/);
      expect(cells[1]).toBe("editor");
      expect(cells[2], "no expiration is 'Never'").toBe("Never");
      expect(cells[3]).toBe("Not used yet");
      const revoke = tr.getByRole("button", { name: "Revoke nightly" });
      expect(await revoke.count()).toBe(1);
      expect(((await revoke.textContent()) ?? "").trim()).toBe("Revoke");
      expect(await revoke.locator("svg").count(), "the ban icon").toBe(1);
      expect(await revoke.isVisible(), "visible without hover or focus").toBe(true);
      expect(await revoke.evaluate((e: HTMLElement) => getComputedStyle(e).opacity)).toBe("1");
      expect(await tr.getByRole("button").count(), "Revoke is the only action, no menu").toBe(1);
      expect(await panel.getByRole("button", { name: /more|menu|actions/i }).count()).toBe(0);
      // use the token once: Last used is no longer "Not used yet"
      const used = await fetch(`http://127.0.0.1:${s.port}/api/v1/session`, {
        headers: { authorization: `Bearer ${made.body.token}` },
      });
      expect(used.status).toBe(200);
      await page.reload();
      await panel.getByRole("table").waitFor();
      const after = (await tr.getByRole("cell").allTextContents()).map((c: string) =>
        c.replace(/\s+/g, " ").trim(),
      );
      expect(after[3]).not.toBe("Not used yet");
      expect(after[3].length).toBeGreaterThan(0);
      await context.close();
    });

    it("the dialog: fields, role descriptions, 90 days with its exact date, other options' dates, limits of Token name", async () => {
      const { page, context, writes } = await open("static", "#/settings/access-tokens");
      await page.getByRole("button", { name: "Create token", exact: true }).click();
      const d = page.getByRole("dialog", { name: "Create access token", exact: true });
      await d.waitFor();
      const t = await text(d);
      expect(t).toContain('So you can tell tokens apart later, e.g. "Nightly export".');
      const name = d.getByRole("textbox", { name: "Token name" });
      expect(Number(await name.getAttribute("maxlength"))).toBe(80);
      expect(
        (await name.getAttribute("required")) !== null ||
          (await name.getAttribute("aria-required")) === "true",
      ).toBe(true);
      const roles = d.getByRole("group", { name: "Role" });
      expect(await roles.getByRole("radio").count()).toBe(3);
      for (const [r, desc] of [
        ["Viewer", "Reads dashboards and their data."],
        ["Editor", "Also builds and edits dashboards, alerts and reports."],
        ["Admin", "Everything, including settings, tokens and webhooks."],
      ])
        expect(t, r).toContain(`${r} ${desc}`);
      expect(await d.getByRole("combobox", { name: "Role" }).count(), "radios, not a select").toBe(
        0,
      );
      expect(t).toContain(`Expires on ${inDays(90)}.`);
      for (const [label, days] of [
        ["30 days", 30],
        ["1 year", 365],
      ] as const) {
        await d.getByRole("button", { name: /^Expires/ }).click();
        await d.getByRole("option", { name: label }).click();
        expect(await text(d), label).toContain(`Expires on ${inDays(days)}.`);
      }
      await d.getByRole("button", { name: /^Expires/ }).click();
      await d.getByRole("option", { name: "No expiration" }).click();
      expect(await text(d)).toContain("Never expires. Revoke it when it's no longer needed.");
      expect(await text(d)).not.toContain("Expires on");
      // pick 1 year and create: the request carries 365
      await d.getByRole("button", { name: /^Expires/ }).click();
      await d.getByRole("option", { name: "1 year" }).click();
      await name.fill("yearly");
      await d.getByRole("radio", { name: /^Admin/ }).check();
      await d.getByRole("button", { name: "Create token", exact: true }).click();
      await page.getByRole("dialog", { name: "Access token created" }).waitFor();
      const post = writes.find((w) => w.url.endsWith("/api/v1/tokens"))!;
      expect(JSON.parse(post.body!)).toMatchObject({
        name: "yearly",
        role: "admin",
        expiresInDays: 365,
      });
      await context.close();
    });

    it("a credential that expires: GET /session carries expiresAt (null for the static token)", async () => {
      expect((await s.api("GET", "/api/v1/session")).body.expiresAt).toBeNull();
      const lim = await s.api("POST", "/api/v1/tokens", {
        name: "limited",
        role: "admin",
        expiresInDays: 45,
      });
      expect(lim.status).toBe(201);
      tok.limited = lim.body.token;
      const r = await fetch(`http://127.0.0.1:${s.port}/api/v1/session`, {
        headers: { authorization: `Bearer ${tok.limited}` },
      });
      const body = await r.json();
      const diff = Math.round((Date.parse(body.expiresAt) - Date.now()) / 86_400_000);
      expect(diff).toBe(45);
    });

    it("signed in with a 45-day token: 90 days, 1 year and No expiration are disabled with the hint, 30 days is selected and creates", async () => {
      const { page, context, writes } = await open("limited", "#/settings/access-tokens");
      await page.getByRole("button", { name: "Create token", exact: true }).click();
      const d = page.getByRole("dialog", { name: "Create access token", exact: true });
      await d.waitFor();
      expect(
        ((await d.getByRole("button", { name: /^Expires/ }).textContent()) ?? "").trim(),
        "opens on the longest enabled",
      ).toBe("30 days");
      await d.getByRole("button", { name: /^Expires/ }).click();
      const list = d.getByRole("listbox", { name: "Expires" });
      const hint = `Longer than your own token, which expires on ${inDays(45)}.`;
      for (const [label, disabled] of [
        ["30 days", false],
        ["90 days", true],
        ["1 year", true],
        ["No expiration", true],
      ] as const) {
        const o = list.getByRole("option", { name: new RegExp(`^${label}`) });
        const dis =
          (await o.getAttribute("aria-disabled")) === "true" ||
          (await o.isDisabled().catch(() => false));
        expect(dis, label).toBe(disabled);
        if (disabled) expect(await text(o), label).toContain(hint);
      }
      await d.page().keyboard.press("Escape");
      await d.getByRole("textbox", { name: "Token name" }).fill("child");
      await d.getByRole("button", { name: "Create token", exact: true }).click();
      await page.getByRole("dialog", { name: "Access token created" }).waitFor();
      expect(JSON.parse(writes.find((w) => w.url.endsWith("/api/v1/tokens"))!.body!)).toMatchObject(
        { name: "child", expiresInDays: 30 },
      );
      await context.close();
    });
  });

  /* ---------- View data ---------- */
  describe("View data", () => {
    const heads = async (scope: Any) =>
      (await scope.getByRole("columnheader").allTextContents()).map((t: string) => t.trim());

    it("PostgreSQL: a heading per table, `view` after a view's name in text-subtle, none after a table; no Nullable; Column, Hide from model, Type", async () => {
      await putSettings({ redactColumns: [] });
      const { page, context } = await open("static", `#/sources/${shopId}`);
      const orders = region(page, "orders");
      await orders.waitFor();
      const h2 = orders.getByRole("heading", { level: 2 });
      expect(await text(h2), "a table has no mark").toBe("orders");
      const daily = region(page, "orders_daily view");
      const dh = daily.getByRole("heading", { level: 2 });
      expect(await text(dh)).toBe("orders_daily view");
      const mark = dh.getByText("view", { exact: true });
      const [mc, hc] = await Promise.all([
        mark.evaluate((e: HTMLElement) => getComputedStyle(e).color),
        dh.evaluate((e: HTMLElement) => getComputedStyle(e).color),
      ]);
      expect(mc, "the mark is not the heading's colour (text-subtle)").not.toBe(hc);
      expect(await mark.evaluate((e: HTMLElement) => getComputedStyle(e).fontSize)).toBe(
        await dh.evaluate((e: HTMLElement) => getComputedStyle(e).fontSize),
      );
      expect(
        await dh.locator("button, [class*=badge], [class*=Badge]").count(),
        "not a Badge",
      ).toBe(0);
      // card_type is hidden by the pattern, so "Sample values" shows with samples off too (figma-alignment)
      expect(await heads(orders)).toEqual(["Column", "Hide from model", "Type", "Sample values"]);
      expect(await text(page.locator("main"))).not.toMatch(/Nullable|not null/i);
      const types = await orders
        .locator("tbody tr")
        .evaluateAll((trs: HTMLElement[]) =>
          trs.map((tr) => [
            tr.children[0]!.textContent,
            tr.children[2]!.textContent,
            getComputedStyle(tr.children[2]!).fontFamily,
          ]),
        );
      expect(types.map((x: Any) => [x[0], x[1]])).toEqual([
        ["id", "number"],
        ["email", "text"],
        ["country", "text"],
        ["card_type", "text"],
        ["amount", "number"],
      ]);
      for (const x of types) expect(x[2], "Type in mono").toMatch(/mono/i);
      await context.close();
    });

    it("CSV: no visible heading above the only table, the table keeps an accessible name; a viewer has no switch, the header says Hidden from model", async () => {
      await putSettings({ redactColumns: ["email"] });
      const { page, context } = await open("static", `#/sources/${csvId}`);
      await page.getByRole("table").first().waitFor();
      const visible = await page.getByRole("heading", { level: 2 }).evaluateAll(
        (hs: HTMLElement[]) =>
          hs.filter((h) => {
            const r = h.getBoundingClientRect();
            return r.width > 1 && r.height > 1;
          }).length,
      );
      expect(visible).toBe(0);
      expect(await heads(page)).toEqual(["Column", "Hide from model", "Type"]);
      expect(
        (await page.getByRole("table").first().getAttribute("aria-label")) ??
          (await page.getByRole("table").first().locator("caption").textContent()),
      ).toBeTruthy();
      expect(await page.getByRole("switch", { name: /^Hide / }).count()).toBe(4);
      await context.close();
      const v = await open("viewer", `#/sources/${csvId}`);
      await v.page.getByRole("table").first().waitFor();
      expect(await heads(v.page)).toEqual(["Column", "Hidden from model", "Type"]);
      expect(await v.page.getByRole("switch").count(), "viewer: no switch at all").toBe(0);
      const rows = await v.page
        .locator("tbody tr")
        .evaluateAll((trs: HTMLElement[]) =>
          trs.map((tr) => [tr.children[0]!.textContent, tr.children[1]!.textContent?.trim()]),
        );
      expect(rows.filter((r: Any) => r[1]).map((r: Any) => r)).toEqual([["email", "Hidden"]]);
      await v.context.close();
      await putSettings({ redactColumns: [] });
    });

    it("admin hides orders.email: the switch is on at once, one PUT with the list, the schema is read again, a muted name, no write to the source", async () => {
      await putSettings({
        includeSamples: false,
        categoryValues: false,
        qualitySignals: true,
        redactColumns: ["legacy"],
      });
      const before = await sourceDump();
      const { page, context, writes, reads } = await open("static", `#/sources/${shopId}`);
      const orders = region(page, "orders");
      await orders.waitFor();
      const sw = orders.getByRole("switch", { name: "Hide email from model" });
      // a slow PUT: the switch shows its new state before it answers, and a second toggle is ignored
      await page.route("**/api/v1/settings", async (route: Any) => {
        if (route.request().method() !== "PUT") return route.continue();
        await new Promise((r) => setTimeout(r, 900));
        await route.continue();
      });
      const schemaReads = () => reads.filter((u) => /\/schema/.test(u)).length;
      const n0 = schemaReads();
      await sw.click();
      expect(await sw.isChecked(), "on at once").toBe(true);
      await orders
        .getByRole("switch", { name: "Hide country from model" })
        .click({ force: true })
        .catch(() => undefined);
      await page.waitForTimeout(1500);
      const puts = writes.filter((w) => w.method === "PUT");
      expect(puts, "one PUT; the toggle during the save is ignored").toHaveLength(1);
      expect(puts[0]!.url).toMatch(/\/api\/v1\/settings$/);
      expect(JSON.parse(puts[0]!.body!)).toEqual({
        includeSamples: false,
        redactColumns: ["legacy", "orders.email"],
        categoryValues: false,
        qualitySignals: true,
      });
      expect(schemaReads(), "the schema is requested again").toBeGreaterThan(n0);
      expect(
        writes.filter((w) => w.method !== "PUT"),
        "no other write",
      ).toEqual([]);
      expect(await sw.isChecked()).toBe(true);
      expect(
        await orders.getByRole("switch", { name: "Hide country from model" }).isChecked(),
        "the ignored toggle left country off",
      ).toBe(false);
      const nameColor = (n: string) =>
        row(orders, n)
          .getByRole("cell")
          .first()
          .evaluate((e: HTMLElement) => getComputedStyle(e).color);
      expect(await nameColor("email"), "muted name").not.toBe(await nameColor("country"));
      expect((await settingsOf()).redactColumns).toEqual(["legacy", "orders.email"]);
      expect(await sourceDump(), "the source is unchanged").toEqual(before);
      await page.unroute("**/api/v1/settings");
      // a reload: it stays on
      await page.reload();
      await region(page, "orders").getByRole("switch", { name: "Hide email from model" }).waitFor();
      expect(
        await region(page, "orders")
          .getByRole("switch", { name: "Hide email from model" })
          .isChecked(),
      ).toBe(true);
      await context.close();
    });

    it("turning it off removes email, orders.email and *.email, and nothing else; the hidden column hides in the Hidden columns row count", async () => {
      await putSettings({
        redactColumns: ["email", "orders.email", "*.email", "orders.country", "other.email"],
      });
      const { page, context, writes } = await open("static", `#/sources/${shopId}`);
      const orders = region(page, "orders");
      await orders.waitFor();
      await orders.getByRole("switch", { name: "Hide email from model" }).click();
      await page.waitForTimeout(800);
      const put = writes.find((w) => w.method === "PUT")!;
      expect(JSON.parse(put.body!).redactColumns).toEqual(["orders.country", "other.email"]);
      expect((await settingsOf()).redactColumnsCount).toBe(2);
      await context.close();
      await putSettings({ redactColumns: [] });
    });

    it("samples on: Sample values column, a hidden row reads Hidden, a click on the row toggles nothing, the request carries samples=3", async () => {
      await putSettings({ includeSamples: true, redactColumns: ["orders.email"] });
      const { page, context, writes, reads } = await open("static", `#/sources/${shopId}`);
      const orders = region(page, "orders");
      await orders.waitFor();
      expect(
        reads.some((u) => /schema\?(.*&)?samples=/.test(u)),
        "off: no samples parameter",
      ).toBe(false);
      await page.getByRole("switch", { name: "Show sample values" }).click();
      await orders.getByRole("columnheader", { name: "Sample values" }).waitFor();
      expect(await heads(orders)).toEqual(["Column", "Hide from model", "Type", "Sample values"]);
      expect(reads.some((u) => /samples=3/.test(u))).toBe(true);
      const cells = (n: string) =>
        row(orders, n)
          .getByRole("cell")
          .evaluateAll((cs: HTMLElement[]) => cs.map((c) => c.textContent!.trim()));
      await page.waitForFunction(() => !document.body.innerText.includes("Loading"));
      await expect
        .poll(async () => (await cells("country"))[3] ?? "", { timeout: 10_000 })
        .toContain("DE");
      expect((await cells("email"))[3]).toBe("Hidden");
      // clicks on the name, the type and a sample value change nothing
      for (const c of [0, 2, 3]) await row(orders, "country").getByRole("cell").nth(c).click();
      await row(orders, "email").getByRole("cell").nth(0).click();
      await page.waitForTimeout(500);
      expect(writes, "no call").toEqual([]);
      expect(
        await orders.getByRole("switch", { name: "Hide country from model" }).isChecked(),
      ).toBe(false);
      expect(await orders.getByRole("switch", { name: "Hide email from model" }).isChecked()).toBe(
        true,
      );
      await context.close();
    });

    it("the pattern column card_type: admin sees the switch on and disabled, the reason in the Sample values cell with samples on and off", async () => {
      await putSettings({ includeSamples: true, redactColumns: [] });
      const api = (await s.api("GET", `/api/v1/sources/${shopId}/schema?samples=2`)).body;
      const col = api.tables
        .find((t: Any) => t.name === "orders")
        .columns.find((c: Any) => c.name === "card_type");
      expect(col).toMatchObject({ redacted: true, hiddenBy: "pattern" });
      expect(
        api.tables
          .find((t: Any) => t.name === "orders")
          .columns.find((c: Any) => c.name === "country"),
      ).not.toHaveProperty("hiddenBy");
      const { page, context, writes } = await open("static", `#/sources/${shopId}`);
      const orders = region(page, "orders");
      await orders.waitFor();
      const sw = orders.getByRole("switch", { name: "Hide card_type from model" });
      expect(await sw.isChecked()).toBe(true);
      expect(await sw.isDisabled()).toBe(true);
      // samples off: the reason is in the Sample values cell (figma-alignment)
      expect(await text(row(orders, "card_type"))).toContain(REASON);
      // samples on: the reason is in the Sample values cell
      await page.getByRole("switch", { name: "Show sample values" }).click();
      await orders.getByRole("columnheader", { name: "Sample values" }).waitFor();
      expect(await text(row(orders, "card_type"))).toContain(REASON);
      expect(writes).toEqual([]);
      await context.close();
      for (const role of ["editor", "viewer"]) {
        const o = await open(role, `#/sources/${shopId}`);
        const r = region(o.page, "orders");
        await r.waitFor();
        expect(await text(row(r, "card_type")), role).toContain("Always hidden");
        expect(await text(row(r, "country")), role).not.toContain("Hidden");
        expect(await r.getByRole("switch").count(), role).toBe(0);
        await o.context.close();
      }
    });

    it("editor and viewer: the label Hidden on hidden rows only; Show sample values for the editor only; hints when samples are off", async () => {
      await putSettings({ includeSamples: true, redactColumns: ["orders.email"] });
      for (const role of ["editor", "viewer"]) {
        const { page, context } = await open(role, `#/sources/${shopId}`);
        const r = region(page, "orders");
        await r.waitFor();
        // card_type is hidden by the pattern: "Sample values" is there for every role (figma-alignment)
        expect(await heads(r)).toEqual(["Column", "Hidden from model", "Type", "Sample values"]);
        expect(await text(row(r, "email")), role).toContain("Hidden");
        expect(await text(row(r, "amount")), role).not.toContain("Hidden");
        expect(await page.getByRole("switch", { name: "Show sample values" }).count(), role).toBe(
          role === "editor" ? 1 : 0,
        );
        await context.close();
      }
      await putSettings({ includeSamples: false, redactColumns: [] });
      const hints: Record<string, string> = {
        static: "Turn on Sample values in Data & privacy to see them here.",
        editor:
          "Sample values are off on this server. An admin can turn them on in Data & privacy.",
      };
      for (const role of ["static", "editor", "viewer"]) {
        const { page, context } = await open(role, `#/sources/${shopId}`);
        await region(page, "orders").waitFor();
        const sw = page.getByRole("switch", { name: "Show sample values" });
        if (role === "viewer") {
          expect(await sw.count()).toBe(0);
          expect(await text(page.locator("main"))).not.toMatch(
            /Sample values are off|Turn on Sample values/,
          );
        } else {
          expect(await sw.isChecked(), role).toBe(false);
          expect(await sw.isDisabled(), role).toBe(true);
          expect(await text(page.locator("main")), role).toContain(hints[role]!);
          if (role === "static")
            expect(
              await page
                .locator("main")
                .getByRole("link", { name: "Data & privacy" })
                .getAttribute("href"),
              role,
            ).toBe("#/settings/data-privacy");
        }
        expect(await text(page.locator("main")), role).not.toContain(
          "Shown to editors and administrators",
        );
        await context.close();
      }
    });

    it("a failed save: the switch goes back and an error row spans all columns under it, starting at the name, with and without Sample values", async () => {
      for (const samples of [false, true]) {
        await putSettings({ includeSamples: true, redactColumns: [] });
        const { page, context } = await open("static", `#/sources/${shopId}`);
        const orders = region(page, "orders");
        await orders.waitFor();
        if (samples) {
          await page.getByRole("switch", { name: "Show sample values" }).click();
          await orders.getByRole("columnheader", { name: "Sample values" }).waitFor();
        }
        await page.route("**/api/v1/settings", (route: Any) =>
          route.request().method() === "PUT"
            ? route.fulfill({ status: 500, json: { error: "internal_error" } })
            : route.continue(),
        );
        const sw = orders.getByRole("switch", { name: "Hide country from model" });
        await sw.click();
        const err = orders.locator("tbody tr").filter({ hasText: FAIL });
        await err.waitFor();
        const label = `samples ${samples}`;
        expect(await sw.isChecked(), `${label}: back off`).toBe(false);
        expect(await text(err), label).toBe(FAIL);
        const cols = 4; // the pattern column keeps "Sample values" with samples off
        expect(await err.locator("td").count(), `${label}: one cell`).toBe(1);
        expect(Number(await err.locator("td").getAttribute("colspan")), label).toBe(cols);
        expect(
          await err.locator("svg").count(),
          `${label}: circle-alert icon`,
        ).toBeGreaterThanOrEqual(1);
        // under its row, starting at the column name
        const [er, rr, nm] = await Promise.all([
          err.boundingBox(),
          row(orders, "country").boundingBox(),
          row(orders, "country").getByRole("cell").first().boundingBox(),
        ]);
        expect(er.y, `${label}: under the failed row`).toBeGreaterThanOrEqual(rr.y + rr.height - 1);
        const textLeft = await err
          .locator("td *")
          .first()
          .evaluate((e: HTMLElement) => {
            const r = document.createRange();
            r.selectNodeContents(e);
            return r.getBoundingClientRect().left;
          });
        expect(
          Math.abs(textLeft - (nm.x + 16)),
          `${label}: starts at the column name`,
        ).toBeLessThanOrEqual(24);
        expect(
          await orders.locator("tbody tr").filter({ hasText: FAIL }).count(),
          `${label}: one error row`,
        ).toBe(1);
        expect((await settingsOf()).redactColumns, `${label}: unchanged`).toEqual([]);
        // the retry: the line goes, the switch holds
        await page.unroute("**/api/v1/settings");
        await sw.click();
        await page.waitForTimeout(900);
        expect(
          await orders.locator("tbody tr").filter({ hasText: FAIL }).count(),
          `${label}: gone on success`,
        ).toBe(0);
        expect(await sw.isChecked()).toBe(true);
        expect((await settingsOf()).redactColumns).toEqual(["orders.country"]);
        await context.close();
      }
      await putSettings({ redactColumns: [] });
    });

    it("100 entries already: one more is a 400, the switch goes back and the row says 'not saved and is unchanged' with no 'try again'", async () => {
      const list = Array.from({ length: 100 }, (_, i) => `t${i}.c${i}`);
      const ok = await putSettings({ redactColumns: list });
      expect(ok.status, JSON.stringify(ok.body).slice(0, 200)).toBe(200);
      const { page, context } = await open("static", `#/sources/${shopId}`);
      const orders = region(page, "orders");
      await orders.waitFor();
      const sw = orders.getByRole("switch", { name: "Hide country from model" });
      await sw.click();
      const err = orders.locator("tbody tr").filter({ hasText: FAIL400 });
      await err.waitFor();
      expect(await text(err)).toBe(FAIL400);
      expect(await sw.isChecked()).toBe(false);
      expect((await settingsOf()).redactColumns).toEqual(list);
      await context.close();
      await putSettings({ redactColumns: [] });
    });

    it("one list per server: hiding orders.email on Shop reads as hidden in every source that has an orders table", async () => {
      await s.api("POST", "/api/v1/sources", {
        name: "Shop copy",
        key: "shop2",
        type: "postgres",
        url: SRC_URL,
        schema: "sv881",
      });
      const copy = (await s.api("GET", "/api/v1/sources")).body;
      const id = (copy.sources ?? copy.items ?? copy).find((x: Any) => x.key === "shop2").id;
      await putSettings({ redactColumns: [] });
      const { page, context } = await open("static", `#/sources/${shopId}`);
      const orders = region(page, "orders");
      await orders.getByRole("switch", { name: "Hide email from model" }).click();
      await page.waitForTimeout(800);
      await context.close();
      const second = await open("static", `#/sources/${id}`);
      const r = region(second.page, "orders");
      await r.waitFor();
      expect(await r.getByRole("switch", { name: "Hide email from model" }).isChecked()).toBe(true);
      await second.context.close();
      await putSettings({ redactColumns: [] });
    });
  });

  /* ---------- review fixes (implementer commit dfc4fa0e), checked from their descriptions ---------- */
  describe("stale list and Activity", () => {
    it("(a) a Settings switch toggled from a tab with a stale list does not unhide a column hidden meanwhile in View data", async () => {
      await putSettings({ redactColumns: [] });
      const stale = await open("static", "#/settings/data-privacy"); // loaded while the list was empty
      const panel = stale.page.getByRole("tabpanel", { name: "Data & privacy" });
      await panel.getByRole("switch", { name: "Category values" }).waitFor();
      // meanwhile an admin hides orders.email in View data
      const v = await open("static", `#/sources/${shopId}`);
      await region(v.page, "orders").getByRole("switch", { name: "Hide email from model" }).click();
      await v.page.waitForTimeout(800);
      await v.context.close();
      expect((await settingsOf()).redactColumns).toEqual(["orders.email"]);
      await panel.getByRole("switch", { name: "Category values" }).click();
      await stale.page.waitForTimeout(800);
      const after = await settingsOf();
      expect(after.redactColumns, "the hidden column stays hidden").toEqual(["orders.email"]);
      expect(after.categoryValues).toBe(false);
      await stale.context.close();
      // API: a PUT without redactColumns keeps the stored list; with it, it replaces it
      const keep = await s.api("PUT", "/api/v1/settings", {
        includeSamples: false,
        categoryValues: true,
        qualitySignals: true,
      });
      expect(keep.status, JSON.stringify(keep.body)).toBe(200);
      expect(keep.body.redactColumns).toEqual(["orders.email"]);
      expect(keep.body.redactColumnsCount).toBe(1);
      const repl = await s.api("PUT", "/api/v1/settings", {
        includeSamples: false,
        categoryValues: true,
        qualitySignals: true,
        redactColumns: [],
      });
      expect(repl.body.redactColumns).toEqual([]);
      await putSettings({ redactColumns: [] });
    });

    it("(b) Activity: dashboards with the same title show their creation date in the Where filter, a unique title shows none", async () => {
      const mk = async (title: string) => {
        const r = await s.api("POST", "/api/v1/dashboards", {
          sourceId: shopId,
          dashboard: { ...D, title, widgets: [] },
        });
        expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
        return r.body;
      };
      await mk("Sales overview");
      await mk("Sales overview");
      await mk("Shop sales");
      const list = (await s.api("GET", "/api/v1/dashboards")).body;
      const items = (list.dashboards ?? list.items ?? list) as Any[];
      expect(
        items.every((d) => typeof d.createdAt === "string"),
        "GET /dashboards returns createdAt",
      ).toBe(true);
      const { page, context } = await open("static", "#/alerts/activity");
      await page.getByRole("tabpanel").waitFor();
      const filter = page.getByRole("button", { name: /^Where/ });
      await filter.click();
      const list2 = page.getByRole("listbox").first();
      await list2.waitFor();
      const opts = (await list2.getByRole("option").allTextContents()).map((t: string) =>
        t.replace(/\s+/g, " ").trim(),
      );
      // the dates of the two dashboards, not of "now": midnight may have passed since they were created
      const days = items.filter((d) => d.title === "Sales overview").map((d) => fmt(new Date(d.createdAt)));
      const sales = opts.filter((o: string) => o.startsWith("Sales overview"));
      expect(sales.length).toBe(2);
      for (const o of sales) expect(days.some((day) => o.includes(day)), o).toBe(true);
      for (const day of days) expect(sales.join(" | ")).toContain(day);
      expect(opts.find((o: string) => o.startsWith("Shop sales"))).toBe("Shop sales");
      await context.close();
    });
  });
});
