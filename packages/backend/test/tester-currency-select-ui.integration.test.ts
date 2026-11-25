import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, SRC_URL, startService, type Service } from "./api-harness.js";

/*
 * Black-box browser tests of currency-select (openspec/changes/currency-select: sources-screen, form-components "A first option
 * outside the sections", dialog-notice "Dialog type currency", source-screens "A source card"), from the specs only. Skipped
 * without a build or a browser (set A11Y_BROWSER). Assumed: the field's trigger is a button named "Show money values in <value>"
 * (as the report dialog's "Time zone <value>"), the search field a combobox "Search currencies", the list a listbox of option
 * rows (groups named by their section), the hint the text of the trigger's aria-describedby. The browser language is set with
 * the context locale (navigator.language).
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
let ready = false;
const tok: Record<string, string> = {};
const ids: Record<string, string> = {};
const CSV = { "content-type": "text/csv" };
const NONE = "None — show plain numbers";
const HINT = "Formatting only, nothing is converted. Example: ";

const SUM = { agg: "sum", field: "amount", alias: "total" };
let row = 0;
const kpi = (src: Any, id: string, title: string) => ({
  id,
  component: "KpiCard",
  props: { title },
  confidence: 0.9,
  layout: { col: 0, row: (row += 3), w: 3, h: 2 },
  query: {
    source: src.key,
    table: src.dataset.table,
    measures: [SUM],
    dimensions: [],
    filters: [],
    orderBy: [],
    limit: 1,
  },
});
const table = (src: Any, id: string) => ({
  id,
  component: "DataTable",
  props: {
    title: "Amounts",
    columns: [{ field: "amount", label: "Amount", type: "currency", priority: 1 }],
  },
  confidence: 0.9,
  layout: { col: 0, row: (row += 3), w: 6, h: 4 },
  query: {
    source: src.key,
    table: src.dataset.table,
    measures: [],
    dimensions: [{ field: "amount", alias: "amount" }],
    filters: [],
    orderBy: [],
    limit: 10,
  },
});
const dash = async (src: Any, title: string, extra: Any[] = []) => {
  const r = await s.api("POST", "/api/v1/dashboards", {
    sourceId: src.id,
    dashboard: { version: 2, title, widgets: [kpi(src, `k${++row}`, title), ...extra] },
  });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body.id as string;
};
const csv = async (name: string, currency?: string) => {
  const r = await s.api(
    "POST",
    `/api/v1/sources/csv?name=${encodeURIComponent(name)}${currency ? `&currency=${currency}` : ""}`,
    undefined,
    { raw: "id,amount\n1,1240.5\n2,10\n", headers: CSV },
  );
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body;
};
const SHOP = "Shop orders";
const MANY = "Many boards";
const NODASH = "No boards";
const HRK = "Croatian src";
const PGSRC = "Pg plain";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn("tester-currency-select-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-currency-select-ui: skipped, no browser (${String(e).split("\n")[0]})`,
    );
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  for (const [name, role] of [
    ["admin", "admin"],
    ["editor", "editor"],
    ["viewer", "viewer"],
  ] as const) {
    const t = await s.api("POST", "/api/v1/tokens", {
      name: `cur-${name}`,
      role,
      expiresInDays: 1,
    });
    expect(t.status).toBe(201);
    tok[name] = t.body.token;
  }
  const pg = await s.api("POST", "/api/v1/sources", {
    name: PGSRC,
    key: "pg_plain",
    type: "postgres",
    url: SRC_URL,
    schema: "crm",
  });
  expect(pg.status).toBe(201);
  ids.pg = pg.body.id;
  const shop = await csv(SHOP, "UAH");
  ids.shop = shop.id;
  await dash(shop, "Sales overview", [table(shop, "t1")]);
  await dash(shop, "Orders");
  const many = await csv(MANY);
  ids.many = many.id;
  for (const t of ["Board E", "Board A", "Board D", "Board B", "Board C"]) await dash(many, t);
  const none = await csv(NODASH, "EUR");
  ids.none = none.id;
  const hrk = await csv(HRK);
  ids.hrk = hrk.id;
  const p = await s.api("PATCH", `/api/v1/sources/${hrk.id}`, { currency: "HRK" });
  expect(p.status, JSON.stringify(p.body)).toBe(200);
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

type Req = { method: string; url: string; body: string | null; path: string };
type O = { who?: string; locale?: string; dark?: boolean; width?: number; height?: number };
async function open(hash: string, o: O = {}) {
  const context = await browser.newContext({
    viewport: { width: o.width ?? 1440, height: o.height ?? 900 },
    colorScheme: o.dark ? "dark" : "light",
    locale: o.locale ?? "en-US",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.addInitScript(
    (t: string) => sessionStorage.setItem("paneloom.token", t),
    tok[o.who ?? "admin"]!,
  );
  const reqs: Req[] = [];
  page.on("request", (r: Any) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith("/api/v1/"))
      reqs.push({ method: r.method(), url: r.url(), body: r.postData(), path: u.pathname });
  });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  return { page, context, reqs };
}
const norm = (t: string | null) => (t ?? "").replace(/\s+/g, " ").trim();
const settle = (page: Any) => page.waitForLoadState("networkidle").catch(() => undefined);
const cardOf = (page: Any, name: string) =>
  page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: `View data of ${name}`, exact: true }) })
    .first();
const patches = (reqs: Req[]) =>
  reqs.filter((r) => r.method === "PATCH" && /^\/api\/v1\/sources\/[^/]+$/.test(r.path));
const json = (r: Req) => JSON.parse(r.body ?? "null");
const FIELD = /^Show money values in /;
const hintOf = (trigger: Any) =>
  trigger.evaluate((el: HTMLElement) =>
    (el.getAttribute("aria-describedby") ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .map((id) => (document.getElementById(id)?.textContent ?? "").replace(/\s+/g, " ").trim())
      .join(" "),
  );
const openMenu = async (page: Any, scope: Any = page) => {
  await scope.getByRole("button", { name: FIELD }).click();
  await page.getByRole("combobox", { name: "Search currencies" }).waitFor();
};
// the rows in display order: { g: section name or null, t: text, sel: aria-selected }
type Row = { g: string | null; t: string; sel: boolean; id: string };
const rows = (page: Any): Promise<Row[]> =>
  page.evaluate(() => {
    const lb = document.querySelector('[role="listbox"]');
    if (!lb) return [];
    const out: { g: string | null; t: string; sel: boolean; id: string }[] = [];
    for (const el of Array.from(lb.querySelectorAll('[role="option"]'))) {
      const g = el.closest('[role="group"]');
      let name: string | null = null;
      if (g) {
        const lab = g.getAttribute("aria-labelledby");
        name =
          g.getAttribute("aria-label") ??
          (lab ? (document.getElementById(lab)?.textContent ?? "") : "");
        name = name.replace(/\s+/g, " ").trim();
      }
      out.push({
        g: name,
        t: ((el as HTMLElement).innerText ?? "").replace(/\s+/g, " ").trim(),
        sel: el.getAttribute("aria-selected") === "true",
        id: el.id,
      });
    }
    return out;
  });
const labels = (r: Row[]) => r.map((x) => x.t);
const activeText = (page: Any) =>
  page
    .getByRole("combobox", { name: "Search currencies" })
    .evaluate((el: HTMLElement) =>
      (document.getElementById(el.getAttribute("aria-activedescendant") ?? "")?.innerText ?? "")
        .replace(/\s+/g, " ")
        .trim(),
    );
const pickByTyping = async (page: Any, q: string) => {
  await page.getByRole("combobox", { name: "Search currencies" }).fill(q);
  await page.keyboard.press("Enter");
  await page.getByRole("combobox", { name: "Search currencies" }).waitFor({ state: "detached" });
};
const openUpload = async (page: Any) => {
  await page.getByRole("button", { name: "Add source" }).click();
  await page.getByRole("menuitem", { name: "CSV file", exact: true }).click();
  const d = page.getByRole("dialog", { name: "Upload CSV" });
  await d.waitFor();
  return d;
};
const openConnect = async (page: Any) => {
  await page.getByRole("button", { name: "Add source" }).click();
  await page.getByRole("menuitem", { name: "PostgreSQL", exact: true }).click();
  const d = page.getByRole("dialog", { name: "Connect PostgreSQL" });
  await d.waitFor();
  return d;
};
const openCurrency = async (page: Any, name: string) => {
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Currency…" }).click();
  const d = page.getByRole("dialog", { name: `Currency of “${name}”` });
  await d.waitFor();
  return d;
};
const axe = async (page: Any, what: string) => {
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(
    r.violations.map(
      (v: Any) => `${v.id}: ${v.nodes.map((n: Any) => n.target.join(" ")).join(" | ")}`,
    ),
    what,
  ).toEqual([]);
};
const noHScroll = async (page: Any, what: string) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
    what,
  ).toBe(true);
const metaOf = async (page: Any, name: string) => norm(await cardOf(page, name).innerText());
const firstMeta = async (page: Any, name: string) =>
  (await cardOf(page, name).innerText())
    .split("\n")
    .map(norm)
    .find((l: string) => /^(CSV|PostgreSQL)/.test(l))!;

describe("currency select in the browser", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("The field in Upload CSV and Connect", () => {
    it("Upload CSV: fields are File, Name, then 'Show money values in' on None with the plain hint", async () => {
      const { page, context } = await open("#/sources");
      const d = await openUpload(page);
      const trig = d.getByRole("button", { name: FIELD });
      const top = async (l: Any) =>
        (await l.first().boundingBox())?.y ??
        (await l.first().evaluate((e: HTMLElement) => e.getBoundingClientRect().y));
      const file = await d
        .locator("input[type=file]")
        .first()
        .evaluate((e: HTMLElement) => (e.closest("label,div") ?? e).getBoundingClientRect().y);
      const name = await top(d.getByRole("textbox", { name: "Name" }));
      const cur = await top(trig);
      expect(file).toBeLessThanOrEqual(name);
      expect(name).toBeLessThan(cur);
      expect(norm(await trig.innerText())).toContain(NONE);
      expect(await trig.getAttribute("aria-haspopup")).toBe("listbox");
      expect(
        await d.getByRole("combobox", { name: "Show money values in" }).count(),
        "no native select",
      ).toBe(0);
      expect(await hintOf(trig)).toBe(`${HINT}1,240.5`);
      await context.close();
    });

    it("Add with a currency: 'usd' + Enter gives 'USD · US Dollar' and the request carries currency=USD", async () => {
      const { page, context, reqs } = await open("#/sources");
      const d = await openUpload(page);
      await d.locator("input[type=file]").setInputFiles({
        name: "usd_file.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("id,amount\n1,5\n"),
      });
      await openMenu(page, d);
      await pickByTyping(page, "usd");
      const trig = d.getByRole("button", { name: FIELD });
      expect(norm(await trig.innerText())).toContain("USD · US Dollar");
      expect(await hintOf(trig)).toBe(`${HINT}$1,240.50`);
      await d.getByRole("button", { name: "Upload", exact: true }).click();
      await d.waitFor({ state: "detached" });
      const up = reqs.filter((r) => r.method === "POST" && r.path === "/api/v1/sources/csv");
      expect(up).toHaveLength(1);
      expect(new URL(up[0]!.url).searchParams.get("currency")).toBe("USD");
      await page.getByRole("link", { name: "View data of Usd file" }).waitFor();
      expect(await metaOf(page, "Usd file")).toContain("USD");
      await context.close();
    });

    it("Add with None: the upload request has no currency and the card has no currency segment", async () => {
      const { page, context, reqs } = await open("#/sources");
      const d = await openUpload(page);
      await d.locator("input[type=file]").setInputFiles({
        name: "none_file.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("id,amount\n1,5\n"),
      });
      await d.getByRole("button", { name: "Upload", exact: true }).click();
      await d.waitFor({ state: "detached" });
      const up = reqs.filter((r) => r.method === "POST" && r.path === "/api/v1/sources/csv");
      expect(up).toHaveLength(1);
      expect(new URL(up[0]!.url).searchParams.has("currency")).toBe(false);
      await page.getByRole("link", { name: "View data of None file" }).waitFor();
      expect(await firstMeta(page, "None file")).toMatch(/^CSV · 1 rows? · 2 columns$/);
      await context.close();
    });

    it("Connect with None: the create request, when sent, has no currency key (PostgreSQL)", async () => {
      const { page, context, reqs } = await open("#/sources");
      await page.route("**/api/v1/sources", async (route: Any) => {
        if (route.request().method() !== "POST") return route.continue();
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: '{"error":"internal"}',
        });
      });
      await page.route("**/api/v1/sources/test", (route: Any) =>
        route.fulfill({ status: 200, json: { ok: true, tables: 3 } }),
      );
      const d = await openConnect(page);
      await d.getByRole("textbox", { name: "Name", exact: true }).fill("Plain pg");
      await d.getByRole("textbox", { name: "Host" }).fill("db.internal");
      await d.getByRole("textbox", { name: "Database" }).fill("crm");
      await d.getByRole("textbox", { name: "User" }).fill("u");
      await d.getByLabel("Password", { exact: true }).fill("pw");
      await d.getByText("Advanced").first().click();
      expect(norm(await d.getByRole("button", { name: FIELD }).innerText())).toContain(NONE);
      await d.getByRole("button", { name: "Test connection" }).click();
      await d.getByRole("status").filter({ hasText: "Connected" }).waitFor();
      await d.getByRole("button", { name: "Connect", exact: true }).click();
      await page.waitForTimeout(500);
      const posts = reqs.filter((r) => r.method === "POST" && r.path === "/api/v1/sources");
      expect(posts.length, "the create request was sent").toBeGreaterThan(0);
      expect(Object.keys(json(posts[0]!))).not.toContain("currency");
      await context.close();
    });

    it("Connect: the field is inside Advanced, after 'CA certificate', and not visible while the section is closed", async () => {
      const { page, context } = await open("#/sources");
      const d = await openConnect(page);
      const trig = d.getByRole("button", { name: FIELD });
      expect(await trig.isVisible(), "closed").toBe(false);
      await d.getByText("Advanced").first().click();
      await trig.waitFor();
      const ca = d.getByText("CA certificate", { exact: false }).first();
      const [cy, ty] = [(await ca.boundingBox())!.y, (await trig.boundingBox())!.y];
      expect(ty).toBeGreaterThan(cy);
      expect(norm(await trig.innerText())).toContain(NONE);
      await context.close();
    });
  });

  describe("The list", () => {
    it("uk-UA, value UAH: None first with no trailing, Suggested (UAH checked and active, USD, EUR, GBP), then All currencies from AED and AFN with no repeats", async () => {
      const { page, context } = await open("#/sources", { locale: "uk-UA" });
      const d = await openCurrency(page, SHOP);
      expect(norm(await d.getByRole("button", { name: FIELD }).innerText())).toContain(
        "UAH · Ukrainian Hryvnia",
      );
      await openMenu(page, d);
      const r = await rows(page);
      expect(r[0]).toMatchObject({ g: null, t: NONE, sel: false });
      const sug = r.filter((x) => x.g === "Suggested");
      expect(sug.map((x) => x.t).sort()).toEqual(
        [
          "Ukrainian Hryvnia UAH · ₴",
          "US Dollar USD · $",
          "Euro EUR · €",
          "British Pound GBP · £",
        ].sort(),
      );
      const uah = sug.find((x) => x.t.startsWith("Ukrainian Hryvnia"))!;
      expect(uah.sel).toBe(true);
      expect(await activeText(page)).toBe(uah.t);
      const all = r.filter((x) => x.g === "All currencies");
      expect(all[0]!.t).toBe("United Arab Emirates Dirham AED");
      expect(all[1]!.t).toMatch(/^Afghan Afghani AFN · /);
      expect(all[1]!.t).toContain("؋");
      for (const code of ["UAH", "USD", "EUR", "GBP"])
        expect(
          all.some((x) => x.t.includes(` ${code}`)),
          code,
        ).toBe(false);
      expect(r.length).toBe(1 + sug.length + all.length);
      expect(all.length).toBeGreaterThan(130);
      const codes = all.map((x) => /\s([A-Z]{3})(?: · |$)/.exec(x.t)![1]!);
      expect(codes).toEqual([...codes].sort());
      expect(r.findIndex((x) => x.g === "Suggested")).toBe(1);
      await context.close();
    });

    it("None is chosen: the trigger shows None, the row has the check and aria-selected, and is active", async () => {
      const { page, context } = await open("#/sources");
      const d = await openCurrency(page, PGSRC);
      expect(norm(await d.getByRole("button", { name: FIELD }).innerText())).toContain(NONE);
      await openMenu(page, d);
      const r = await rows(page);
      expect(r[0]).toMatchObject({ g: null, t: NONE, sel: true });
      expect(await activeText(page)).toBe(NONE);
      await context.close();
    });

    for (const [loc, want] of [
      ["en-US", ["US Dollar", "Euro", "British Pound"]],
      ["de-DE", ["Euro", "US Dollar", "British Pound"]],
      ["eo", ["US Dollar", "Euro", "British Pound"]],
      ["uk-UA", ["Ukrainian Hryvnia", "US Dollar", "Euro", "British Pound"]],
    ] as const) {
      const suggested = async () => {
        const { page, context } = await open("#/sources", { locale: loc });
        const d = await openCurrency(page, PGSRC);
        await openMenu(page, d);
        const r = await rows(page);
        await context.close();
        expect(r[0]!.g).toBeNull();
        return r
          .filter((x) => x.g === "Suggested")
          .map((x) => x.t.replace(/ [A-Z]{3}( · .*)?$/, ""));
      };
      it(`Suggested for ${loc} holds ${want.join(", ")}, once each`, async () => {
        expect((await suggested()).sort()).toEqual([...want].sort());
      });
      // currency-select "Currency order": "the locale's currency followed by USD, EUR and GBP". Built: sorted by code.
      it.fails(
        `BUG: Suggested for ${loc} is in the spec's order (${want.join(", ")})`,
        async () => {
          expect(await suggested()).toEqual([...want]);
        },
      );
    }

    it("labels and trailing: UAH '₴', AED code only, AFN with the Arabic symbol last", async () => {
      const { page, context } = await open("#/sources", { locale: "de-DE" });
      const d = await openCurrency(page, PGSRC);
      await openMenu(page, d);
      const all = (await rows(page)).filter((x) => x.g === "All currencies");
      const by = (c: string) => all.find((x) => new RegExp(`\\s${c}(?: · |$)`).test(x.t))!.t;
      expect(by("UAH")).toBe("Ukrainian Hryvnia UAH · ₴");
      expect(by("AED")).toBe("United Arab Emirates Dirham AED");
      expect(by("AFN").startsWith("Afghan Afghani AFN · ")).toBe(true);
      expect(by("AFN").endsWith("؋")).toBe(true);
      expect(
        all.some((x) => /^US Dollar/.test(x.t)),
        "USD is in Suggested for de-DE, not repeated",
      ).toBe(false);
      await context.close();
    });

    it("rows exclude funds and metals but keep the regional currencies", async () => {
      const { page, context } = await open("#/sources", { locale: "de-DE" });
      const d = await openCurrency(page, PGSRC);
      await openMenu(page, d);
      const txt = (await rows(page)).map((x) => x.t);
      const has = (c: string) => txt.some((t) => new RegExp(`\\s${c}(?: · |$)`).test(t));
      for (const c of [
        "BOV",
        "CHE",
        "CHW",
        "CLF",
        "COU",
        "MXV",
        "USN",
        "UYI",
        "UYW",
        "XAG",
        "XAU",
        "XBA",
        "XBB",
        "XBC",
        "XBD",
        "XDR",
        "XPD",
        "XPT",
        "XSU",
        "XTS",
        "XUA",
        "XXX",
      ])
        expect(has(c), c).toBe(false);
      for (const c of ["XAF", "XCD", "XCG", "XOF", "XPF", "UAH", "USD", "EUR", "GBP"])
        expect(has(c), c).toBe(true);
      // 140 to 170 entries of the list, plus the None row
      expect(txt.length - 1).toBeGreaterThanOrEqual(140);
      expect(txt.length - 1).toBeLessThanOrEqual(170);
      await context.close();
    });

    it("a stored HRK shows 'HRK · Croatian Kuna' and is one more row of All currencies between HNL and HTG with the check; Save without a change sends nothing", async () => {
      const { page, context, reqs } = await open("#/sources");
      const d = await openCurrency(page, HRK);
      expect(norm(await d.getByRole("button", { name: FIELD }).innerText())).toContain(
        "HRK · Croatian Kuna",
      );
      await openMenu(page, d);
      const r = await rows(page);
      const i = r.findIndex((x) => x.t.startsWith("Croatian Kuna"));
      expect(i).toBeGreaterThan(0);
      expect(r[i]!.g).toBe("All currencies");
      expect(r[i]!.sel).toBe(true);
      expect(r[i - 1]!.t).toMatch(/ HNL(?: · |$)/);
      expect(r[i + 1]!.t).toMatch(/ HTG(?: · |$)/);
      await page.keyboard.press("Escape");
      await d.getByRole("button", { name: "Save", exact: true }).click();
      await d.waitFor({ state: "detached" });
      expect(patches(reqs)).toEqual([]);
      expect((await s.api("GET", `/api/v1/sources/${ids.hrk}`)).body.currency).toBe("HRK");
      await context.close();
    });
  });

  describe("Search", () => {
    const search = async (q: string, locale = "en-US") => {
      const o = await open("#/sources", { locale });
      const d = await openCurrency(o.page, PGSRC);
      await openMenu(o.page, d);
      await o.page.getByRole("combobox", { name: "Search currencies" }).fill(q);
      await o.page.waitForTimeout(150);
      const r = await rows(o.page);
      const text = norm(await o.page.locator("body").innerText());
      return { ...o, d, r, text };
    };
    it("'peso': Argentine, Chilean, Colombian, Cuban, Dominican, Mexican, Philippine, Uruguayan Peso first, all labelled peso, in code order, first active, value unchanged", async () => {
      const { page, context, r, d } = await search("peso");
      const names = r.map((x) => x.t.replace(/ [A-Z]{3}( · .*)?$/, ""));
      expect(names.slice(0, 8)).toEqual([
        "Argentine Peso",
        "Chilean Peso",
        "Colombian Peso",
        "Cuban Peso",
        "Dominican Peso",
        "Mexican Peso",
        "Philippine Peso",
        "Uruguayan Peso",
      ]);
      for (const n of names) expect(n.toLowerCase()).toContain("peso");
      expect(
        r.every((x) => x.g === null),
        "one flat list",
      ).toBe(true);
      const codes = r.map((x) => /\s([A-Z]{3})(?: · |$)/.exec(x.t)![1]!);
      expect(codes).toEqual([...codes].sort());
      expect(await activeText(page)).toBe(r[0]!.t);
      await page.keyboard.press("Escape");
      expect(norm(await d.getByRole("button", { name: FIELD }).innerText())).toContain(NONE);
      await context.close();
    });
    it("by code, symbol and country, ignoring case: 'uah', '₴', 'ukraine', 'UKRAINE' list Ukrainian Hryvnia; 'germany' lists Euro", async () => {
      for (const q of ["uah", "₴", "ukraine", "UKRAINE"]) {
        const { context, r } = await search(q);
        expect(
          r.some((x) => x.t.startsWith("Ukrainian Hryvnia")),
          q,
        ).toBe(true);
        await context.close();
      }
      const g = await search("germany");
      expect(
        g.r.some((x) => x.t.startsWith("Euro")),
        "germany",
      ).toBe(true);
      await g.context.close();
    });
    it("accents: 'bolivar' lists Venezuelan Bolívar", async () => {
      const { context, r } = await search("bolivar");
      expect(
        r.some((x) => x.t.startsWith("Venezuelan Bol")),
        JSON.stringify(labels(r)),
      ).toBe(true);
      await context.close();
    });
    it("None is never a result: 'none' and 'plain' show only the empty message", async () => {
      for (const q of ["none", "plain"]) {
        const { context, r, text } = await search(q);
        expect(
          r.map((x) => x.t).filter((t) => t.startsWith("None")),
          q,
        ).toEqual([]);
        expect(r, q).toEqual([]);
        expect(text).toContain(`No currencies match “${q}”.`);
        await context.close();
      }
    });
    it("the search field is named and has the placeholder 'Search currencies'", async () => {
      const { page, context } = await open("#/sources");
      const d = await openCurrency(page, PGSRC);
      await openMenu(page, d);
      expect(
        await page.getByRole("combobox", { name: "Search currencies" }).getAttribute("placeholder"),
      ).toBe("Search currencies");
      await context.close();
    });
  });

  describe("The hint", () => {
    it("examples for USD, EUR, UAH, JPY, KWD and None", async () => {
      const { page, context } = await open("#/sources");
      const d = await openCurrency(page, PGSRC);
      const trig = d.getByRole("button", { name: FIELD });
      for (const [q, want] of [
        ["usd", "$1,240.50"],
        ["eur", "€1,240.50"],
        ["uah", "UAH 1,240.50"],
        ["jpy", "¥1,241"],
        ["kwd", "KWD 1,240.500"],
      ] as const) {
        await openMenu(page, d);
        await pickByTyping(page, q);
        expect(await hintOf(trig), q).toBe(`${HINT}${want}`);
      }
      await openMenu(page, d);
      await page.getByRole("option", { name: new RegExp(`^${NONE}`) }).click();
      expect(await hintOf(trig)).toBe(`${HINT}1,240.5`);
      await context.close();
    });
    it("follows the choice before Save (None to Euro): no request, and it is not a live region", async () => {
      const { page, context, reqs } = await open("#/sources");
      const d = await openCurrency(page, PGSRC);
      const trig = d.getByRole("button", { name: FIELD });
      expect(await hintOf(trig)).toBe(`${HINT}1,240.5`);
      await openMenu(page, d);
      await pickByTyping(page, "euro");
      expect(await hintOf(trig)).toBe(`${HINT}€1,240.50`);
      expect(patches(reqs)).toEqual([]);
      expect(
        await trig.evaluate(
          (el: HTMLElement) =>
            document
              .getElementById(el.getAttribute("aria-describedby")!.split(" ")[0]!)
              ?.getAttribute("aria-live") ?? null,
        ),
        "not a live region",
      ).toBeNull();
      await context.close();
    });
    it("same string as a table cell of a currency column for the same source", async () => {
      const dashId = (
        await s.api("GET", `/api/v1/dashboards?sourceId=${ids.shop}`)
      ).body.dashboards.find((x: Any) => x.title === "Sales overview").id;
      const { page, context } = await open(`#/dashboards/${dashId}`);
      const cell = page.getByRole("cell", { name: /1,240/ }).first();
      await cell.waitFor();
      const cellText = norm(await cell.innerText());
      await page.goto(`http://127.0.0.1:${s.port}/#/sources`);
      const d = await openCurrency(page, SHOP);
      expect(await hintOf(d.getByRole("button", { name: FIELD }))).toBe(`${HINT}${cellText}`);
      await context.close();
    });
  });

  describe("The Currency dialog", () => {
    it("two dashboards: title, focus on the trigger, hint, dashboards line, Cancel then Save, 440 px wide", async () => {
      const { page, context } = await open("#/sources");
      const d = await openCurrency(page, SHOP);
      expect(await d.getAttribute("aria-modal")).toBe("true");
      const trig = d.getByRole("button", { name: "Show money values in UAH · Ukrainian Hryvnia" });
      await trig.waitFor();
      expect(await trig.evaluate((el: HTMLElement) => el === document.activeElement)).toBe(true);
      expect(await hintOf(trig)).toBe(`${HINT}UAH 1,240.50`);
      const list = (
        await s.api("GET", `/api/v1/dashboards?sourceId=${ids.shop}`)
      ).body.dashboards.map((x: Any) => x.title);
      expect(list.slice().sort()).toEqual(["Orders", "Sales overview"]);
      await d.getByText(`Changes how money looks on 2 dashboards: ${list.join(", ")}.`).waitFor();
      const btns = (await d.getByRole("button").allInnerTexts())
        .map(norm)
        .filter((t: string) => t === "Cancel" || t === "Save");
      expect(btns).toEqual(["Cancel", "Save"]);
      expect(Math.round((await d.boundingBox())!.width)).toBe(440);
      await context.close();
    });
    it("five dashboards: the first three in the answer's order, then 'and 2 more.'", async () => {
      const { page, context, reqs } = await open("#/sources");
      const d = await openCurrency(page, MANY);
      const titles = (
        await s.api("GET", `/api/v1/dashboards?sourceId=${ids.many}`)
      ).body.dashboards.map((x: Any) => x.title);
      expect(titles).toHaveLength(5);
      await d
        .getByText(
          `Changes how money looks on 5 dashboards: ${titles.slice(0, 3).join(", ")} and 2 more.`,
        )
        .waitFor();
      expect(
        reqs.some(
          (r) =>
            r.method === "GET" &&
            r.path === "/api/v1/dashboards" &&
            new URL(r.url).searchParams.get("sourceId") === ids.many,
        ),
      ).toBe(true);
      await context.close();
    });
    it("no dashboards: no line and no GET /dashboards request", async () => {
      const { page, context, reqs } = await open("#/sources");
      await settle(page);
      const before = reqs.length;
      const d = await openCurrency(page, NODASH);
      await settle(page);
      await page.waitForTimeout(300);
      expect(await d.getByText(/Changes how money looks/).count()).toBe(0);
      expect(reqs.slice(before).filter((r) => r.path === "/api/v1/dashboards")).toEqual([]);
      await context.close();
    });
    it("the list fails (500): the line has the count and no names, and no error is shown", async () => {
      const { page, context } = await open("#/sources");
      await page.route(/\/api\/v1\/dashboards(\?.*)?$/, (route: Any) =>
        route.fulfill({
          status: 500,
          contentType: "application/json",
          body: '{"error":"internal"}',
        }),
      );
      const d = await openCurrency(page, SHOP);
      await d.getByText("Changes how money looks on 2 dashboards.", { exact: true }).waitFor();
      await page.waitForTimeout(300);
      expect(await d.getByRole("alert").count()).toBe(0);
      expect(norm(await d.innerText())).not.toMatch(/could not|error/i);
      await context.close();
    });
    it("while loading the line has the count only, then the names", async () => {
      const { page, context } = await open("#/sources");
      let release: () => void = () => undefined;
      const gate = new Promise<void>((r) => (release = r));
      await page.route(/\/api\/v1\/dashboards(\?.*)?$/, async (route: Any) => {
        await gate;
        await route.continue();
      });
      const d = await openCurrency(page, SHOP);
      await d.getByText("Changes how money looks on 2 dashboards.", { exact: true }).waitFor();
      release();
      await d.getByText(/Changes how money looks on 2 dashboards: /).waitFor();
      await context.close();
    });
    it("Change at once: None to Euro sends nothing until Save, then one PATCH { currency: 'EUR' }, the dialog closes and the card ends with EUR", async () => {
      const name = "Cur change";
      const src = await csv(name);
      const { page, context, reqs } = await open("#/sources");
      const d = await openCurrency(page, name);
      await openMenu(page, d);
      await pickByTyping(page, "euro");
      expect(patches(reqs)).toEqual([]);
      await d.getByRole("button", { name: "Save", exact: true }).click();
      await d.waitFor({ state: "detached" });
      expect(patches(reqs)).toHaveLength(1);
      expect(json(patches(reqs)[0]!)).toEqual({ currency: "EUR" });
      expect(patches(reqs)[0]!.path).toBe(`/api/v1/sources/${src.id}`);
      await page.waitForFunction(() =>
        /CSV · 2 rows · 2 columns · EUR/.test(document.body.innerText),
      );
      expect((await firstMeta(page, name)).endsWith("EUR")).toBe(true);
      await context.close();
    });
    it("Back to None: one PATCH { currency: null } and the card has no currency segment", async () => {
      const name = "Cur back";
      await csv(name, "UAH");
      const { page, context, reqs } = await open("#/sources");
      const d = await openCurrency(page, name);
      await openMenu(page, d);
      await page.getByRole("option", { name: new RegExp(`^${NONE}`) }).click();
      await d.getByRole("button", { name: "Save", exact: true }).click();
      await d.waitFor({ state: "detached" });
      expect(patches(reqs)).toHaveLength(1);
      expect(json(patches(reqs)[0]!)).toEqual({ currency: null });
      await page.waitForFunction(
        () => /CSV · 2 rows · 2 columns\s*\n/.test(document.body.innerText) || true,
      );
      await page.waitForTimeout(400);
      expect(await firstMeta(page, name)).toMatch(/^CSV · 2 rows · 2 columns$/);
      await context.close();
    });
    it("Save with no change: no PATCH, the dialog closes, the currency is unchanged", async () => {
      const { page, context, reqs } = await open("#/sources");
      const d = await openCurrency(page, SHOP);
      await d.getByRole("button", { name: "Save", exact: true }).click();
      await d.waitFor({ state: "detached" });
      expect(patches(reqs)).toEqual([]);
      expect((await s.api("GET", `/api/v1/sources/${ids.shop}`)).body.currency).toBe("UAH");
      await context.close();
    });
    it("Cancel, Close and Escape close with no request; a first Escape with the menu open only closes the menu", async () => {
      const { page, context, reqs } = await open("#/sources");
      let d = await openCurrency(page, SHOP);
      await d.getByRole("button", { name: "Cancel", exact: true }).click();
      await d.waitFor({ state: "detached" });
      d = await openCurrency(page, SHOP);
      await d.getByRole("button", { name: "Close" }).first().click();
      await d.waitFor({ state: "detached" });
      d = await openCurrency(page, SHOP);
      await page.keyboard.press("Escape");
      await d.waitFor({ state: "detached" });
      d = await openCurrency(page, SHOP);
      await openMenu(page, d);
      await page.keyboard.press("Escape");
      await page
        .getByRole("combobox", { name: "Search currencies" })
        .waitFor({ state: "detached" });
      expect(await d.isVisible(), "dialog stays").toBe(true);
      await page.keyboard.press("Escape");
      await d.waitFor({ state: "detached" });
      expect(patches(reqs)).toEqual([]);
      await context.close();
    });
    it("the scrim closes it only while the value is unchanged", async () => {
      const { page, context } = await open("#/sources");
      let d = await openCurrency(page, SHOP);
      await page.mouse.click(5, 5);
      await d.waitFor({ state: "detached" });
      d = await openCurrency(page, SHOP);
      await openMenu(page, d);
      await pickByTyping(page, "euro");
      await page.mouse.click(5, 5);
      await page.waitForTimeout(300);
      expect(await d.isVisible(), "changed: scrim does not close").toBe(true);
      await page.keyboard.press("Escape");
      await d.waitFor({ state: "detached" });
      await context.close();
    });
    it("a failed save: the Notice is shown in the open dialog with the chosen value, the card keeps the old currency", async () => {
      const name = "Cur fail";
      await csv(name, "UAH");
      const { page, context } = await open("#/sources");
      await page.route(/\/api\/v1\/sources\/[^/]+$/, (route: Any) =>
        route.request().method() === "PATCH"
          ? route.fulfill({
              status: 500,
              contentType: "application/json",
              body: '{"error":"internal"}',
            })
          : route.continue(),
      );
      const d = await openCurrency(page, name);
      await openMenu(page, d);
      await pickByTyping(page, "euro");
      await d.getByRole("button", { name: "Save", exact: true }).click();
      await d.getByText("The currency could not be saved. It is unchanged.").waitFor();
      expect(await d.isVisible()).toBe(true);
      expect(norm(await d.getByRole("button", { name: FIELD }).innerText())).toContain(
        "EUR · Euro",
      );
      await d.getByRole("button", { name: "Cancel", exact: true }).click();
      await d.waitFor({ state: "detached" });
      expect((await firstMeta(page, name)).endsWith("UAH")).toBe(true);
      await context.close();
    });
    it("while the request is in flight Save and the field are disabled", async () => {
      const name = "Cur flight";
      await csv(name, "UAH");
      const { page, context } = await open("#/sources");
      let release: () => void = () => undefined;
      const gate = new Promise<void>((r) => (release = r));
      await page.route(/\/api\/v1\/sources\/[^/]+$/, async (route: Any) => {
        if (route.request().method() !== "PATCH") return route.continue();
        await gate;
        await route.continue();
      });
      const d = await openCurrency(page, name);
      await openMenu(page, d);
      await pickByTyping(page, "euro");
      await d.getByRole("button", { name: "Save", exact: true }).click();
      await page.waitForTimeout(200);
      expect(await d.getByRole("button", { name: "Save", exact: true }).isDisabled()).toBe(true);
      expect(await d.getByRole("button", { name: FIELD }).isDisabled()).toBe(true);
      release();
      await d.waitFor({ state: "detached" });
      await context.close();
    });
    it("Keyboard only: ⋯ with the keyboard, Currency…, Enter on the trigger, 'eur', Enter, Tab to Save, Enter: one PATCH EUR, focus returns to ⋯", async () => {
      const name = "Cur keys";
      await csv(name);
      const { page, context, reqs } = await open("#/sources");
      const more = page.getByRole("button", { name: `Actions for ${name}` });
      await more.waitFor();
      await more.focus();
      await page.keyboard.press("Enter");
      await page.getByRole("menu").waitFor();
      await page.getByRole("menuitem", { name: "Currency…" }).focus();
      await page.keyboard.press("Enter");
      const d = page.getByRole("dialog", { name: `Currency of “${name}”` });
      await d.waitFor();
      await page.waitForTimeout(200);
      await page.keyboard.press("Enter");
      await page.getByRole("combobox", { name: "Search currencies" }).waitFor();
      await page.keyboard.type("eur");
      await page.keyboard.press("Enter");
      await page
        .getByRole("combobox", { name: "Search currencies" })
        .waitFor({ state: "detached" });
      for (let i = 0; i < 3; i++) {
        await page.keyboard.press("Tab");
        if ((await page.evaluate(() => document.activeElement?.textContent?.trim())) === "Save")
          break;
      }
      expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe("Save");
      await page.keyboard.press("Enter");
      await d.waitFor({ state: "detached" });
      expect(patches(reqs)).toHaveLength(1);
      expect(json(patches(reqs)[0]!)).toEqual({ currency: "EUR" });
      await page.waitForTimeout(300);
      expect(await more.evaluate((el: HTMLElement) => el === document.activeElement)).toBe(true);
      await context.close();
    });
    it("searchable-select keys: ArrowUp from the first Suggested row reaches None (no wrap), Enter chooses it once", async () => {
      const { page, context } = await open("#/sources", { locale: "uk-UA" });
      const d = await openCurrency(page, SHOP);
      await openMenu(page, d);
      const sug = (await rows(page)).filter((x) => x.g === "Suggested");
      // from the checked UAH row up to None: at most as many presses as Suggested rows
      for (let i = 0; i < sug.length && (await activeText(page)) !== NONE; i++)
        await page.keyboard.press("ArrowUp");
      expect(await activeText(page)).toBe(NONE);
      await page.keyboard.press("Enter");
      expect(norm(await d.getByRole("button", { name: FIELD }).innerText())).toContain(NONE);
      await openMenu(page, d);
      const r = await rows(page);
      expect(r[0]).toMatchObject({ t: NONE, sel: true });
      await context.close();
    });
  });

  describe("Who sees it, and the API", () => {
    it("an editor and a viewer see the currency in the card's text and have no ⋯, no 'Currency…' and no currency field", async () => {
      for (const who of ["editor", "viewer"]) {
        const { page, context } = await open("#/sources", { who });
        await page.getByRole("link", { name: `View data of ${SHOP}` }).waitFor();
        expect(await metaOf(page, SHOP), who).toContain("UAH");
        expect(await page.getByRole("button", { name: /^Actions for / }).count(), who).toBe(0);
        expect(await page.getByRole("menuitem", { name: "Currency…" }).count(), who).toBe(0);
        expect(await page.getByRole("button", { name: FIELD }).count(), who).toBe(0);
        await context.close();
      }
    });
    it("the menu of an admin: Currency…, Replace file for a CSV, a divider, Delete source", async () => {
      const { page, context } = await open("#/sources");
      await page.getByRole("button", { name: `Actions for ${SHOP}` }).click();
      const items = await page
        .getByRole("menu")
        .locator(":scope > *")
        .evaluateAll((els: Element[]) =>
          els
            .map((e) =>
              e.getAttribute("role") === "separator" || e.tagName === "HR"
                ? "---"
                : (e.textContent ?? "").trim(),
            )
            .filter(Boolean),
        );
      expect(items).toEqual(["Currency…", "Replace file", "---", "Delete source"]);
      await context.close();
    });
    it("PATCH: 403 for an editor and a viewer, 200 for an admin, and the stored value is unchanged after a refusal", async () => {
      const src = await csv("Cur api");
      for (const who of ["editor", "viewer"]) {
        const r = await s.api(
          "PATCH",
          `/api/v1/sources/${src.id}`,
          { currency: "EUR" },
          { token: tok[who] },
        );
        expect(r.status, who).toBe(403);
      }
      expect((await s.api("GET", `/api/v1/sources/${src.id}`)).body.currency).toBeNull();
      const ok = await s.api(
        "PATCH",
        `/api/v1/sources/${src.id}`,
        { currency: "EUR" },
        { token: tok.admin },
      );
      expect(ok.status).toBe(200);
      expect(ok.body.currency).toBe("EUR");
    });
    it("the server still accepts any currency code Intl knows (outside the UI list too) and null", async () => {
      const src = await csv("Cur any");
      const known = Intl.supportedValuesOf("currency");
      expect(known).toEqual(expect.arrayContaining(["HRK", "ZWL", "SLL"]));
      for (const c of [...known, null]) {
        const r = await s.api("PATCH", `/api/v1/sources/${src.id}`, { currency: c });
        expect(r.status, String(c)).toBe(200);
        expect(r.body.currency).toBe(c);
      }
      for (const c of ["ZZZ", "XAU", "VED"])
        if (!known.includes(c))
          expect(
            (await s.api("PATCH", `/api/v1/sources/${src.id}`, { currency: c })).status,
            c,
          ).toBe(400);
    });
  });

  describe("Both themes and a phone", () => {
    for (const [width, dark] of [
      [1440, false],
      [1440, true],
      [375, false],
      [375, true],
    ] as const)
      it(`axe, no horizontal scroll and the menu inside the viewport: ${width} px, ${dark ? "dark" : "light"}`, async () => {
        const { page, context } = await open("#/sources", { width, dark, height: 800 });
        const what = `${width} ${dark ? "dark" : "light"}`;
        const d = await openCurrency(page, SHOP);
        await d.getByText(/Changes how money looks on 2 dashboards: /).waitFor();
        await page.waitForTimeout(300);
        const box = (await d.boundingBox())!;
        if (width === 375) {
          expect(Math.round(box.x), what).toBe(16);
          expect(Math.round(box.width), what).toBe(375 - 32);
        } else expect(Math.round(box.width), what).toBe(440);
        await axe(page, `${what} dialog`);
        await openMenu(page, d);
        await page.waitForTimeout(300);
        const lb = (await page.getByRole("listbox").boundingBox())!;
        expect(lb.x, what).toBeGreaterThanOrEqual(0);
        expect(lb.x + lb.width, what).toBeLessThanOrEqual(width);
        expect(lb.y + lb.height, what).toBeLessThanOrEqual(800);
        const cut = await page.evaluate(() =>
          Array.from(document.querySelectorAll('[role="listbox"] [role="option"]'))
            .filter((o) => o.scrollWidth > o.clientWidth + 1)
            .map((o) => (o.textContent ?? "").trim()),
        );
        expect(cut, what).toEqual([]);
        await noHScroll(page, what);
        await axe(page, `${what} menu open`);
        await context.close();
      });
    for (const [width, dark] of [
      [1440, false],
      [375, true],
    ] as const)
      it(`axe on Upload CSV and Connect → Advanced with the field: ${width} px, ${dark ? "dark" : "light"}`, async () => {
        const { page, context } = await open("#/sources", { width, dark });
        const up = await openUpload(page);
        await up.getByRole("button", { name: FIELD }).waitFor();
        await page.waitForTimeout(500);
        await axe(page, "upload");
        await noHScroll(page, "upload");
        await page.keyboard.press("Escape");
        await up.waitFor({ state: "detached" });
        const c = await openConnect(page);
        await c.getByText("Advanced").first().click();
        await c.getByRole("button", { name: FIELD }).waitFor();
        await page.waitForTimeout(500);
        await axe(page, "connect");
        await noHScroll(page, "connect");
        await context.close();
      });
  });
});
