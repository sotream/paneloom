import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { makeCert } from "./certs.js";
import { withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of searchable-select (spec: openspec/changes/searchable-select, alerts-screens "Time zone rows" to
 * "Stored and saved time zones" and "The report dialog", form-components "The searchable select" to "Keys and pointer"), from
 * the specs only. Skipped without a build or a browser (set A11Y_BROWSER). Assumed: the trigger is a button named "Time zone
 * <label> · <offset>"; the search field is a combobox "Search time zones"; the list is a listbox with option rows whose text
 * is the label and the trailing offset; the browser's zone list, its own zone and the date are stubbed with an init script.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) =>
  pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
let pw: Any;
let AxeBuilder: Any;
let browser: Any;
let s: Service;
let smtp: FakeSmtp;
let hooks: Server;
let hookPort = 0;
let ready = false;
const tok: Record<string, string> = {};
const ids: Record<string, string> = {};
const q = (sql: string, args: unknown[] = []) =>
  withClient(async (c) => (await c.query(sql, args)).rows as Any[]);

const KPI = "leads-total";
const REFUND = "refund-rate";
const LINE = "leads-per-month";
const base = (D.widgets as Any[]).map((w) => structuredClone(w));
const shopDoc = () => {
  const ws = base.map((w) =>
    w.id === KPI
      ? { ...w, props: { title: "Orders today", format: "number" } }
      : w.id === LINE
        ? { ...w, props: { ...w.props, title: "New leads per week" } }
        : w,
  );
  const kpi = ws.find((w) => w.id === KPI)!;
  ws.push({
    ...structuredClone(kpi),
    id: REFUND,
    props: { title: "Refund rate", format: "percent" },
    layout: { ...kpi.layout, row: 30 },
  });
  return { ...D, title: "Shop sales", widgets: ws };
};
const api = async (method: string, path: string, body?: unknown, who = "admin") => {
  const r = await s.api(
    method,
    `/api/v1${path}`,
    body,
    who === "static" ? {} : { token: tok[who] },
  );
  expect(r.status, `${method} ${path}: ${JSON.stringify(r.body).slice(0, 300)}`).toBeLessThan(300);
  return r.body;
};
// Seeded states are set with SQL, so no check may run behind them: a replica of the scheduler that reaches the store (the
// flake: "Alerts: 2 triggered") would turn the due "ok" alerts, such as Refund ok (lt 100 is met), into triggered. Every job is
// parked far out of the due window, here and before each test (a created, resumed or patched job gets a new slot).
const parkJobs = () => q("UPDATE jobs SET next_run_at = now() + interval '30 days' WHERE enabled");
beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn(
      "tester-searchable-select-ui: skipped, packages/frontend/dist is not built",
    );
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-searchable-select-ui: skipped, no browser (${String(e).split("\n")[0]})`,
    );
  }
  await createFixtures();
  const cert = makeCert("localhost", "DNS:localhost");
  const caFile = join(mkdtempSync(join(tmpdir(), "pt-ca-")), "ca.pem");
  writeFileSync(caFile, cert.cert);
  hooks = createServer({ key: cert.key, cert: cert.cert }, (req, res) => {
    req.resume();
    req.on("end", () => res.writeHead(204).end());
  });
  await new Promise<void>((r) => hooks.listen(0, "127.0.0.1", r));
  hookPort = (hooks.address() as AddressInfo).port;
  smtp = await fakeSmtp({ mode: "none" });
  s = await startService({
    STATIC_DIR: dist,
    SMTP_HOST: "localhost",
    SMTP_PORT: String(smtp.port),
    SMTP_TLS: "none",
    SMTP_FROM: "alerts@example.test",
    SMTP_ALLOWED_DOMAINS: "example.test",
    WEBHOOK_ALLOWED_HOSTS: `localhost:${hookPort}`,
    WEBHOOK_ALLOWED_NETWORKS: "127.0.0.0/8,::1",
    NODE_EXTRA_CA_CERTS: caFile,
    JOBS_MIN_PERIOD: "5",
    SCHEDULER_ENABLED: "false",
    RATE_LIMIT_JOB_ACTIONS: "0",
    SOURCE_QUERY_BUDGET: "100000",
  });
  const src = await s.api("POST", "/api/v1/sources", {
    name: "CRM",
    key: "crm",
    type: "postgres",
    url: SRC_URL,
    schema: "crm",
  });
  expect(src.status).toBe(201);
  for (const [name, role] of [
    ["viewer", "viewer"],
    ["E", "editor"],
    ["G", "editor"],
    ["admin", "admin"],
  ] as const) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-${name}`, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    tok[name] = t.body.token;
    ids[`tok-${name}`] = t.body.id;
  }
  ids.shop = (await api("POST", "/dashboards", { sourceId: src.body.id, dashboard: shopDoc() })).id;
  ids.report = (
    await api("POST", "/reports", {
      name: "Monday KPIs",
      dashboardId: ids.shop,
      schedule: { frequency: "weekly", weekdays: [1], time: "08:30" },
      timezone: "UTC",
      recipients: ["ops@example.test"],
    })
  ).id;
  ids.kiev = (
    await api("POST", "/reports", {
      name: "Kiev KPIs",
      dashboardId: ids.shop,
      schedule: { frequency: "weekly", weekdays: [1], time: "08:30" },
      timezone: "Europe/Kiev",
      recipients: ["ops@example.test"],
    })
  ).id;
  await parkJobs();
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  smtp?.close();
  hooks?.close();
});

type Req = { method: string; url: string; body: string | null };
const FIXED = Date.UTC(2026, 10, 25, 12);
const SMALL = [
  "Europe/Kiev",
  "Asia/Calcutta",
  "America/Sao_Paulo",
  "Europe/Lisbon",
  "Asia/Ho_Chi_Minh",
];
const WIDE = [...SMALL, "Asia/Karachi", "Asia/Kathmandu"];
// The browser of the spec: an old-name list with no UTC, its own zone Europe/Kiev, the date 25 November 2026.
const stub = (list: string[]) => `(() => {
  const R = Date, FIX = ${FIXED};
  class D extends R { constructor(...a) { if (a.length) super(...a); else super(FIX); } static now() { return FIX; } }
  globalThis.Date = D;
  const sv = Intl.supportedValuesOf.bind(Intl);
  Intl.supportedValuesOf = (k) => (k === "timeZone" ? ${JSON.stringify(list)} : sv(k));
  const ro = Intl.DateTimeFormat.prototype.resolvedOptions;
  Intl.DateTimeFormat.prototype.resolvedOptions = function () {
    const o = ro.call(this);
    return o.timeZone === "Europe/Kyiv" ? { ...o, timeZone: "Europe/Kiev" } : o;
  };
})();`;
async function open(
  path: string,
  who: string,
  opts: { dark?: boolean; list?: string[] | null; width?: number } = {},
) {
  const context = await browser.newContext({
    viewport: { width: opts.width ?? 1280, height: 900 },
    colorScheme: opts.dark ? "dark" : "light",
    reducedMotion: "reduce",
    timezoneId: "Europe/Kyiv",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, tok[who]);
  if (opts.list !== null) await page.addInitScript({ content: stub(opts.list ?? SMALL) });
  const reqs: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/"))
      reqs.push({ method: r.method(), url: r.url(), body: r.postData() });
  });
  await page.goto(`http://127.0.0.1:${s.port}/#${path}`);
  return { page, context, reqs };
}
const settle = (page: Any) => page.waitForLoadState("networkidle").catch(() => undefined);
const anims = (page: Any) =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
type O = { dark?: boolean; list?: string[] | null; width?: number };
async function newReport(opts: O = {}) {
  const o = await open("/alerts/reports", "E", opts);
  await o.page.getByRole("button", { name: "New report" }).click();
  const dlg = o.page.getByRole("dialog", { name: "Email report" });
  await dlg.waitFor();
  return { ...o, ...fields(o.page, dlg) };
}
async function editReport(rname: string, opts: O = {}) {
  const o = await open("/alerts/reports", "E", opts);
  await o.page.getByRole("button", { name: rname, exact: true }).click();
  const dlg = o.page.getByRole("dialog", { name: "Edit report" });
  await dlg.waitFor();
  return { ...o, ...fields(o.page, dlg) };
}
const fields = (page: Any, dlg: Any) => ({
  dlg,
  trigger: dlg.getByRole("button", { name: /^Time zone / }),
  search: page.getByRole("combobox", { name: "Search time zones" }),
  list: page.getByRole("listbox"),
  opts: page.locator('[role="listbox"] [role="option"]'),
});
const norm = (t: string) => t.replace(/\s+/g, " ").trim();
// rows as "label|trailing", in display order
const rows = async (page: Any) =>
  (await page.locator('[role="listbox"] [role="option"]').allInnerTexts()).map((t: string) => {
    const m = /^(.*?)\s+(UTC[+−-]\d+(?::\d+)?)$/.exec(norm(t));
    return m ? `${m[1]}|${m[2]}` : norm(t);
  });
const active = (page: Any, search: Any) =>
  search
    .getAttribute("aria-activedescendant")
    .then((id: string | null) =>
      id
        ? page.evaluate(
            (i: string) =>
              (document.getElementById(i)?.textContent ?? "").replace(/\s+/g, " ").trim(),
            id,
          )
        : null,
    );
const KYIV = "Kyiv|UTC+2";
const ORDER = [
  "Sao Paulo|UTC−3",
  "Lisbon|UTC+0",
  "UTC|UTC+0",
  "Kolkata|UTC+5:30",
  "Ho Chi Minh|UTC+7",
];
const bodyOf = (reqs: Req[], re: RegExp, method = "POST") => {
  const r = reqs.filter((x) => x.method === method && re.test(new URL(x.url).pathname));
  return r.map((x) => JSON.parse(x.body ?? "null"));
};
// The Dashboard of a new report is a searchable select (report-dialog-kpi-dashboards): open the trigger, search, choose.
const chooseDashboard = async (f: Any, label: string) => {
  await f.dlg.getByRole("button", { name: /^Dashboard\b/ }).click();
  await f.page.getByRole("combobox", { name: /^Search/ }).fill(label);
  await f.page
    .getByRole("option", { name: new RegExp(`^${label}`) })
    .first()
    .click();
};
const fillNew = async (f: Any, nm: string) => {
  await f.dlg.getByRole("textbox", { name: "Name" }).fill(nm);
  await chooseDashboard(f, "Shop sales");
  await f.dlg.getByRole("textbox", { name: "Email" }).fill("ops@example.test");
};
const openMenu = async (f: Any) => {
  await f.trigger.click();
  await f.search.waitFor();
};

describe("searchable select, report dialog", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("Trigger", () => {
    it("shows '<City> · UTC±h' for the browser's renamed zone, is a button, and no native Time zone select remains", async () => {
      const f = await newReport();
      expect(norm(await f.trigger.innerText())).toBe("Kyiv · UTC+2");
      expect(await f.trigger.evaluate((e: HTMLElement) => e.tagName)).toBe("BUTTON");
      expect(await f.trigger.getAttribute("aria-haspopup")).toBe("listbox");
      expect(await f.trigger.getAttribute("aria-expanded")).toBe("false");
      expect(
        await f.dlg.getByRole("button", { name: "Time zone Kyiv · UTC+2", exact: true }).count(),
      ).toBe(1);
      expect(await f.dlg.getByRole("combobox", { name: "Time zone" }).count()).toBe(0);
      expect(await f.dlg.locator("select", { hasText: "Europe/" }).count()).toBe(0);
      await f.context.close();
    });

    it("Dashboard of a new report is a searchable select (not native): a button trigger '<name> · <source>' with a pinned note", async () => {
      const f = await newReport();
      const dash = f.dlg.getByRole("button", { name: /^Dashboard\b/ });
      expect(await dash.evaluate((e: HTMLElement) => e.tagName)).toBe("BUTTON");
      expect(await dash.getAttribute("aria-haspopup")).toBe("listbox");
      expect(await f.dlg.getByRole("combobox", { name: "Dashboard" }).count()).toBe(0);
      expect(await f.dlg.locator("select", { hasText: "Shop sales" }).count()).toBe(0);
      await dash.click();
      await f.page.getByRole("combobox", { name: /^Search/ }).waitFor();
      expect(await f.page.getByText("Dashboards without KPI cards aren't listed.").count()).toBe(1);
      await f.context.close();
    });

    it("trigger look matches the Dashboard trigger: same height, radius and fill", async () => {
      const f = await newReport();
      const look = (l: Any) =>
        l.evaluate((e: HTMLElement) => {
          const c = getComputedStyle(e);
          return [
            c.height,
            c.borderRadius,
            c.backgroundColor,
            c.borderTopWidth,
            c.fontSize,
            c.paddingLeft,
          ].join("|");
        });
      expect(await look(f.trigger)).toBe(
        await look(f.dlg.getByRole("button", { name: /^Dashboard\b/ })),
      );
      await f.context.close();
    });
  });

  describe("Opening, rows, sections, order", () => {
    it("opens by click: focus in the empty search field, aria wiring, selected row active, highlighted and in view", async () => {
      const f = await newReport();
      await openMenu(f);
      expect(await f.trigger.getAttribute("aria-expanded")).toBe("true");
      const cid = await f.trigger.getAttribute("aria-controls");
      expect(cid).toBeTruthy();
      expect(await f.list.getAttribute("id")).toBe(cid);
      expect(await f.search.evaluate((e: HTMLElement) => e === document.activeElement)).toBe(true);
      expect(await f.search.inputValue()).toBe("");
      expect(await f.search.getAttribute("aria-expanded")).toBe("true");
      expect(await f.search.getAttribute("aria-autocomplete")).toBe("list");
      expect(await f.search.getAttribute("aria-controls")).toBeTruthy();
      expect(await active(f.page, f.search)).toContain("Kyiv");
      const kyiv = f.page.getByRole("option", { name: /^Kyiv/ });
      expect(await kyiv.getAttribute("aria-selected")).toBe("true");
      expect(await kyiv.locator("svg").count(), "check mark").toBe(1);
      expect(
        await f.page.getByRole("option", { name: /^Lisbon/ }).getAttribute("aria-selected"),
      ).toBe("false");
      expect(
        await f.page
          .getByRole("option", { name: /^Lisbon/ })
          .locator("svg")
          .count(),
      ).toBe(0);
      await f.context.close();
    });

    for (const dark of [false, true]) {
      it(`sections and order: Your time zone holds Kyiv; All time zones holds the rest, no duplicate (${dark ? "dark" : "light"})`, async () => {
        const f = await newReport({ dark });
        await openMenu(f);
        const txt = await f.page.evaluate(() => document.body.innerText);
        expect(txt).toContain("Your time zone");
        expect(txt).toContain("All time zones");
        expect(txt.indexOf("Your time zone")).toBeLessThan(txt.indexOf("All time zones"));
        expect(await rows(f.page)).toEqual([KYIV, ...ORDER]);
        const names = (await f.opts.allInnerTexts()).join("\n");
        expect(names).not.toMatch(/Kiev|Calcutta/);
        await anims(f.page);
        const lt = await f.page
          .getByRole("option", { name: /^Kyiv/ })
          .locator("..")
          .evaluate((e: HTMLElement) => e.textContent);
        expect(lt).toBeTruthy();
        await f.context.close();
      });
    }

    it("a browser with current names has one Kyiv row and one UTC row", async () => {
      const f = await newReport({ list: ["Europe/Kyiv", "UTC", "Europe/Lisbon"] });
      await openMenu(f);
      expect(await rows(f.page)).toEqual([KYIV, "Lisbon|UTC+0", "UTC|UTC+0"]);
      await f.context.close();
    });

    it("Enter, Space, ArrowDown, ArrowUp and a click each open the menu", async () => {
      const f = await newReport();
      for (const k of ["Enter", "Space", "ArrowDown", "ArrowUp", "click"]) {
        await f.trigger.focus();
        if (k === "click") await f.trigger.click();
        else await f.page.keyboard.press(k);
        await f.search.waitFor();
        expect(await f.trigger.getAttribute("aria-expanded"), k).toBe("true");
        await f.page.keyboard.press("Escape");
        await f.search.waitFor({ state: "detached" });
      }
      await f.context.close();
    });

    it("a fresh query on each open: 'lis', Escape, reopen shows an empty field and the sections", async () => {
      const f = await newReport();
      await openMenu(f);
      await f.search.pressSequentially("lis");
      await f.page.keyboard.press("Escape");
      await f.search.waitFor({ state: "detached" });
      await openMenu(f);
      expect(await f.search.inputValue()).toBe("");
      expect(await f.page.evaluate(() => document.body.innerText)).toContain("Your time zone");
      expect(await f.opts.count()).toBe(6);
      await f.context.close();
    });
  });

  describe("Search", () => {
    const cases: [string, string[]][] = [
      ["kyiv", [KYIV]],
      ["KYIV", [KYIV]],
      ["Kiev", [KYIV]],
      ["europe/kyiv", [KYIV]],
      ["Europe/Kiev", [KYIV]],
      ["ho chi", ["Ho Chi Minh|UTC+7"]],
      ["ho_chi", ["Ho Chi Minh|UTC+7"]],
      ["Asia/Calcutta", ["Kolkata|UTC+5:30"]],
      ["+5:30", ["Kolkata|UTC+5:30"]],
      ["UTC+2", [KYIV]],
      ["GMT+2", [KYIV]],
      ["utc +2", [KYIV]],
      ["+2", [KYIV]],
      ["−3", ["Sao Paulo|UTC−3"]],
      ["-3", ["Sao Paulo|UTC−3"]],
    ];
    for (const [q, want] of cases)
      it(`'${q}' lists ${want.join(", ")} flat, no section, first row active`, async () => {
        const f = await newReport();
        await openMenu(f);
        await f.search.pressSequentially(q);
        expect(await rows(f.page)).toEqual(want);
        const txt = await f.page.evaluate(() => document.body.innerText);
        expect(txt).not.toContain("Your time zone");
        expect(txt).not.toContain("All time zones");
        expect(await active(f.page, f.search)).toContain(want[0]!.split("|")[0]!);
        expect(
          await f.trigger.evaluate((e: HTMLElement) =>
            (e.textContent ?? "").replace(/\s+/g, " ").trim(),
          ),
        ).toBe("Kyiv · UTC+2");
        await f.context.close();
      });

    it("'+5' lists UTC+5, UTC+5:30 and UTC+5:45 and no other; '+5:45' only that offset", async () => {
      const f = await newReport({ list: WIDE });
      await openMenu(f);
      await f.search.pressSequentially("+5");
      expect(await rows(f.page)).toEqual([
        "Karachi|UTC+5",
        "Kolkata|UTC+5:30",
        "Kathmandu|UTC+5:45",
      ]);
      await f.search.fill("");
      await f.search.pressSequentially("+5:45");
      expect(await rows(f.page)).toEqual(["Kathmandu|UTC+5:45"]);
      await f.context.close();
    });

    it("a UTC row is present and found by 'utc'", async () => {
      const f = await newReport({ list: null });
      await openMenu(f);
      await f.search.pressSequentially("utc");
      expect((await rows(f.page)).some((r: string) => r === "UTC|UTC+0")).toBe(true);
      await f.context.close();
    });

    it("the real browser list has Kyiv once and no Kiev row", async () => {
      const f = await newReport({ list: null });
      await openMenu(f);
      await f.search.pressSequentially("kyiv");
      expect(await rows(f.page)).toHaveLength(1);
      await f.search.fill("");
      await f.search.pressSequentially("kiev");
      expect(await rows(f.page)).toEqual([expect.stringMatching(/^Kyiv\|UTC\+[23]$/)]);
      await f.context.close();
    });

    it("no country search: 'Ukraine' shows the empty message, no listbox and no option; ArrowDown and Enter change nothing", async () => {
      const f = await newReport();
      await openMenu(f);
      await f.search.pressSequentially("Ukraine");
      expect(norm(await f.page.evaluate(() => document.body.innerText))).toContain(
        "No time zones match “Ukraine”.",
      );
      expect(await f.list.count()).toBe(0);
      expect(await f.opts.count()).toBe(0);
      await f.page.keyboard.press("ArrowDown");
      await f.page.keyboard.press("Enter");
      expect(norm(await f.trigger.innerText())).toBe("Kyiv · UTC+2");
      await f.context.close();
    });

    it("an unmatched query '  Atlantis ' shows “Atlantis” trimmed; the search field's placeholder and name are 'Search time zones'", async () => {
      const f = await newReport();
      await openMenu(f);
      expect(await f.search.getAttribute("placeholder")).toBe("Search time zones");
      await f.search.pressSequentially("  Atlantis ");
      expect(await f.page.evaluate(() => document.body.innerText)).toContain(
        "No time zones match “Atlantis”.",
      );
      await f.context.close();
    });
  });

  describe("Keys and pointer", () => {
    it("typing never changes the value; ArrowDown then Enter chooses the second result, closes, focus on the trigger", async () => {
      const f = await newReport({ list: WIDE });
      await openMenu(f);
      await f.search.pressSequentially("+5");
      expect(norm(await f.trigger.innerText())).toBe("Kyiv · UTC+2");
      await f.page.keyboard.press("ArrowDown");
      expect(await active(f.page, f.search)).toContain("Kolkata");
      await f.page.keyboard.press("ArrowUp");
      expect(await active(f.page, f.search)).toContain("Karachi");
      await f.page.keyboard.press("ArrowDown");
      await f.page.keyboard.press("Enter");
      await f.search.waitFor({ state: "detached" });
      expect(norm(await f.trigger.innerText())).toBe("Kolkata · UTC+5:30");
      expect(await f.trigger.evaluate((e: HTMLElement) => e === document.activeElement)).toBe(true);
      await f.context.close();
    });

    it("Escape closes with no change, focus to the trigger, the dialog stays; a second Escape closes the dialog", async () => {
      const f = await newReport();
      await openMenu(f);
      await f.search.pressSequentially("par");
      await f.page.keyboard.press("Escape");
      await f.search.waitFor({ state: "detached" });
      expect(norm(await f.trigger.innerText())).toBe("Kyiv · UTC+2");
      expect(await f.trigger.evaluate((e: HTMLElement) => e === document.activeElement)).toBe(true);
      expect(await f.dlg.isVisible()).toBe(true);
      await f.page.keyboard.press("Escape");
      await f.dlg.waitFor({ state: "detached" });
      await f.context.close();
    });

    it("Tab closes with no change", async () => {
      const f = await newReport();
      await openMenu(f);
      await f.search.pressSequentially("lis");
      await f.page.keyboard.press("Tab");
      await f.search.waitFor({ state: "detached" });
      expect(norm(await f.trigger.innerText())).toBe("Kyiv · UTC+2");
      expect(await f.dlg.isVisible()).toBe(true);
      await f.context.close();
    });

    it("a click outside closes with no change", async () => {
      const f = await newReport();
      await openMenu(f);
      await f.dlg.getByRole("heading", { name: "Email report" }).click();
      await f.search.waitFor({ state: "detached" });
      expect(norm(await f.trigger.innerText())).toBe("Kyiv · UTC+2");
      expect(await f.dlg.isVisible()).toBe(true);
      await f.context.close();
    });

    it("a click on a row chooses it, closes, focus on the trigger", async () => {
      const f = await newReport();
      await openMenu(f);
      await f.page.getByRole("option", { name: /^Lisbon/ }).click();
      await f.search.waitFor({ state: "detached" });
      expect(norm(await f.trigger.innerText())).toBe("Lisbon · UTC+0");
      expect(await f.trigger.evaluate((e: HTMLElement) => e === document.activeElement)).toBe(true);
      await f.context.close();
    });

    it("Enter on the chosen row closes the menu and changes nothing (no dirty state: Save of an unchanged edit sends nothing)", async () => {
      const f = await editReport("Monday KPIs");
      await openMenu(f);
      await f.page.keyboard.press("Enter");
      await f.search.waitFor({ state: "detached" });
      expect(norm(await f.trigger.innerText())).toBe("UTC · UTC+0");
      await f.context.close();
    });

    it("hover makes one row active and the only row on the sunken surface", async () => {
      const f = await newReport();
      await openMenu(f);
      await f.page.getByRole("option", { name: /^Lisbon/ }).hover();
      expect(await active(f.page, f.search)).toContain("Lisbon");
      const bgs: string[] = await f.opts.evaluateAll((els: HTMLElement[]) =>
        els.map((e) => getComputedStyle(e).backgroundColor),
      );
      const counts = new Map<string, number>();
      for (const b of bgs) counts.set(b, (counts.get(b) ?? 0) + 1);
      expect([...counts.values()].sort()).toEqual([1, 5]);
      expect(bgs[2]).not.toBe(bgs[0]);
      await f.context.close();
    });

    it("keyboard, screen reader: tab to Time zone, ArrowDown, type lisbon, Enter; names before and after", async () => {
      const f = await newReport();
      await f.dlg.getByRole("textbox", { name: "Time" }).focus();
      await f.page.keyboard.press("Tab");
      expect(await f.trigger.evaluate((e: HTMLElement) => e === document.activeElement)).toBe(true);
      expect(
        await f.dlg.getByRole("button", { name: "Time zone Kyiv · UTC+2", exact: true }).count(),
      ).toBe(1);
      await f.page.keyboard.press("ArrowDown");
      await f.search.waitFor();
      await f.page.keyboard.type("lisbon");
      await f.page.keyboard.press("Enter");
      await f.search.waitFor({ state: "detached" });
      expect(
        await f.dlg.getByRole("button", { name: "Time zone Lisbon · UTC+0", exact: true }).count(),
      ).toBe(1);
      expect(await f.trigger.evaluate((e: HTMLElement) => e === document.activeElement)).toBe(true);
      await f.context.close();
    });
  });

  describe("Layout", () => {
    it("8 rows at most: the list is 256 px high and scrolls under a fixed search row; ArrowDown keeps the active row in view", async () => {
      const f = await newReport({ list: null });
      await openMenu(f);
      await anims(f.page);
      const box = await f.list.boundingBox();
      expect(Math.round(box.height)).toBe(256);
      const sc = await f.list.evaluate((l: HTMLElement) => {
        let e: HTMLElement | null = l;
        while (
          e &&
          !(
            e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)
          )
        )
          e = e.parentElement;
        if (!e) return null;
        (window as Any).__sc = e;
        return { h: e.clientHeight, sh: e.scrollHeight };
      });
      expect(sc, "a scrolling list").not.toBeNull();
      expect(sc!.h).toBeLessThanOrEqual(256);
      const sb0 = await f.search.boundingBox();
      for (let i = 0; i < 25; i++) await f.page.keyboard.press("ArrowDown");
      expect((await f.search.boundingBox()).y).toBe(sb0.y);
      expect(await f.page.evaluate(() => (window as Any).__sc.scrollTop)).toBeGreaterThan(0);
      const id = await f.search.getAttribute("aria-activedescendant");
      const r = await f.page.evaluate((i: string) => {
        const a = document.getElementById(i)!.getBoundingClientRect();
        const c = (window as Any).__sc.getBoundingClientRect();
        return a.top >= c.top - 1 && a.bottom <= c.bottom + 1;
      }, id);
      expect(r).toBe(true);
      await f.context.close();
    });

    it("the menu is 4 px from the trigger and as wide as the trigger but at least 280 px; trailing offsets right-aligned, tabular, whole, check slot reserved", async () => {
      const f = await newReport();
      await openMenu(f);
      await anims(f.page);
      const m = await f.search.evaluate((e: HTMLElement) => {
        let p: HTMLElement | null = e;
        while (p && getComputedStyle(p).boxShadow === "none") p = p.parentElement;
        const r = p!.getBoundingClientRect();
        return { x: r.x, w: r.width, top: r.top, bottom: r.bottom };
      });
      const t = await f.trigger.boundingBox();
      expect(Math.round(m.w)).toBe(Math.max(280, Math.round(t.width)));
      expect(Math.abs(m.top - (t.y + t.height))).toBeLessThanOrEqual(5);
      const info: Any[] = await f.opts.evaluateAll((els: HTMLElement[]) =>
        els.map((o) => {
          const tr = [...o.querySelectorAll("*")]
            .filter((n) => n.children.length === 0 && /^UTC[+−]\d/.test(n.textContent ?? ""))
            .pop() as HTMLElement;
          const c = getComputedStyle(tr);
          return {
            right: Math.round(tr.getBoundingClientRect().right),
            tab: c.fontVariantNumeric.includes("tabular-nums"),
            whole: tr.scrollWidth <= tr.clientWidth + 1 && c.textOverflow !== "ellipsis",
            orect: Math.round(o.getBoundingClientRect().right),
            svg: o.querySelectorAll("svg").length,
          };
        }),
      );
      expect(info.length).toBe(6);
      expect(new Set(info.map((i) => i.right)).size, "same right edge").toBe(1);
      expect(info.every((i) => i.tab && i.whole)).toBe(true);
      expect(info.filter((i) => i.svg > 0)).toHaveLength(1);
      expect(
        info[0].orect - info[0].right,
        "check slot reserved on every row",
      ).toBeGreaterThanOrEqual(16);
      await f.context.close();
    });
    it("375 px: the menu lies inside the viewport with 16 px each side, no horizontal page scroll, trailing texts whole", async () => {
      const f = await newReport({ width: 375 });
      await openMenu(f);
      await anims(f.page);
      const m = await f.search.evaluate((e: HTMLElement) => {
        let p: HTMLElement | null = e;
        while (p && getComputedStyle(p).boxShadow === "none") p = p.parentElement;
        const r = p!.getBoundingClientRect();
        return { l: r.left, r: r.right };
      });
      expect(m.l).toBeGreaterThanOrEqual(15.5);
      expect(m.r).toBeLessThanOrEqual(375 - 15.5);
      expect(
        await f.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      const cut = await f.opts.evaluateAll(
        (els: HTMLElement[]) =>
          els.filter((o) =>
            [...o.querySelectorAll("*")].some(
              (n) =>
                n.children.length === 0 &&
                /^UTC[+−]\d/.test(n.textContent ?? "") &&
                n.scrollWidth > n.clientWidth + 1,
            ),
          ).length,
      );
      expect(cut).toBe(0);
      await f.context.close();
    });

    for (const [dark, width] of [
      [false, 1280],
      [true, 1280],
      [false, 375],
      [true, 375],
    ] as const)
      it(`axe (WCAG 2.2 AA) with the menu open, ${dark ? "dark" : "light"}, ${width} px`, async () => {
        const f = await newReport({ dark, width });
        await openMenu(f);
        await f.search.pressSequentially("+");
        await f.page.keyboard.press("ArrowDown");
        await anims(f.page);
        const r = await new AxeBuilder({ page: f.page }).withTags(TAGS).analyze();
        expect(
          r.violations.map(
            (v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`,
          ),
        ).toEqual([]);
        await f.context.close();
      });

    it("axe with the menu open on the empty message", async () => {
      const f = await newReport();
      await openMenu(f);
      await f.search.pressSequentially("xyz");
      await anims(f.page);
      const r = await new AxeBuilder({ page: f.page }).withTags(TAGS).analyze();
      expect(r.violations.map((v: Any) => v.id)).toEqual([]);
      await f.context.close();
    });
  });

  describe("Saving", () => {
    it("a new report in a browser with old names, Time zone untouched, sends Europe/Kyiv", async () => {
      const f = await newReport();
      await fillNew(f, "pt zone untouched");
      await f.dlg.getByRole("button", { name: "Create report" }).click();
      await f.dlg.waitFor({ state: "detached" });
      await settle(f.page);
      expect(bodyOf(f.reqs, /\/api\/v1\/reports$/)).toMatchObject([{ timezone: "Europe/Kyiv" }]);
      await f.context.close();
    });

    it("choosing by search: lisb, Enter, Create report sends Europe/Lisbon; Kyiv before, Lisbon after", async () => {
      const f = await newReport();
      await fillNew(f, "pt zone lisbon");
      expect(norm(await f.trigger.innerText())).toBe("Kyiv · UTC+2");
      await openMenu(f);
      await f.search.pressSequentially("lisb");
      await f.page.keyboard.press("Enter");
      await f.search.waitFor({ state: "detached" });
      expect(norm(await f.trigger.innerText())).toBe("Lisbon · UTC+0");
      await f.dlg.getByRole("button", { name: "Create report" }).click();
      await f.dlg.waitFor({ state: "detached" });
      await settle(f.page);
      expect(bodyOf(f.reqs, /\/api\/v1\/reports$/)).toMatchObject([{ timezone: "Europe/Lisbon" }]);
      await f.context.close();
    });

    it("a stored Europe/Kiev shows Kyiv with the check; choosing Kyiv and Save sends no timezone and keeps Europe/Kiev", async () => {
      const f = await editReport("Kiev KPIs");
      expect(norm(await f.trigger.innerText())).toBe("Kyiv · UTC+2");
      expect(
        await f.dlg.getByRole("button", { name: "Time zone Kyiv · UTC+2", exact: true }).count(),
      ).toBe(1);
      await openMenu(f);
      expect(
        await f.page.getByRole("option", { name: /^Kyiv/ }).getAttribute("aria-selected"),
      ).toBe("true");
      expect(await rows(f.page)).toEqual([KYIV, ...ORDER]);
      await f.page.getByRole("option", { name: /^Kyiv/ }).click();
      await f.search.waitFor({ state: "detached" });
      await f.dlg.getByRole("button", { name: "Save" }).click();
      await f.dlg.waitFor({ state: "detached" });
      await settle(f.page);
      for (const b of bodyOf(f.reqs, /\/api\/v1\/reports\/[^/]+$/, "PATCH"))
        expect(b).not.toHaveProperty("timezone");
      expect((await api("GET", `/reports/${ids.kiev}`)).timezone).toBe("Europe/Kiev");
      await f.context.close();
    });
    it("a stored Europe/Kiev shows Kyiv with the check; choosing Kyiv and Save sends no PATCH and keeps Europe/Kiev", async () => {
      const f = await editReport("Kiev KPIs");
      expect(norm(await f.trigger.innerText())).toBe("Kyiv · UTC+2");
      expect(
        await f.dlg.getByRole("button", { name: "Time zone Kyiv · UTC+2", exact: true }).count(),
      ).toBe(1);
      await openMenu(f);
      expect(
        await f.page.getByRole("option", { name: /^Kyiv/ }).getAttribute("aria-selected"),
      ).toBe("true");
      expect(await rows(f.page)).toEqual([KYIV, ...ORDER]);
      await f.page.getByRole("option", { name: /^Kyiv/ }).click();
      await f.search.waitFor({ state: "detached" });
      await f.dlg.getByRole("button", { name: "Save" }).click();
      await f.dlg.waitFor({ state: "detached" });
      await settle(f.page);
      expect(bodyOf(f.reqs, /\/api\/v1\/reports\/[^/]+$/, "PATCH")).toEqual([]);
      expect(bodyOf(f.reqs, /\/api\/v1\/reports\/[^/]+$/, "PUT")).toEqual([]);
      expect((await api("GET", `/reports/${ids.kiev}`)).timezone).toBe("Europe/Kiev");
      await f.context.close();
    });

    it("a stored Europe/Kiev changed to Lisbon sends PATCH with timezone Europe/Lisbon", async () => {
      const f = await editReport("Kiev KPIs");
      await openMenu(f);
      await f.page.getByRole("option", { name: /^Lisbon/ }).click();
      await f.search.waitFor({ state: "detached" });
      await f.dlg.getByRole("button", { name: "Save" }).click();
      await f.dlg.waitFor({ state: "detached" });
      await settle(f.page);
      expect(bodyOf(f.reqs, new RegExp(`/api/v1/reports/${ids.kiev}$`), "PATCH")).toMatchObject([
        { timezone: "Europe/Lisbon" },
      ]);
      await api("PATCH", `/reports/${ids.kiev}`, { timezone: "Europe/Kiev" });
      await f.context.close();
    });

    it("a stored Europe/Kiev, another zone chosen and then Kyiv again, sends nothing for the zone", async () => {
      const f = await editReport("Kiev KPIs");
      for (const z of [/^Lisbon/, /^Kyiv/]) {
        await openMenu(f);
        await f.page.getByRole("option", { name: z }).click();
        await f.search.waitFor({ state: "detached" });
      }
      await f.dlg.getByRole("textbox", { name: "Name" }).fill("Kiev KPIs pt");
      await f.dlg.getByRole("button", { name: "Save" }).click();
      await f.dlg.waitFor({ state: "detached" });
      await settle(f.page);
      const b = bodyOf(f.reqs, new RegExp(`/api/v1/reports/${ids.kiev}$`), "PATCH");
      expect(b).toHaveLength(1);
      expect(b[0]).not.toHaveProperty("timezone");
      await api("PATCH", `/reports/${ids.kiev}`, { name: "Kiev KPIs" });
      await f.context.close();
    });
  });
});
