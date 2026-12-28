import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  admin,
  createFixtures,
  json,
  SRC_URL,
  startService,
  TOKEN,
  type Service,
} from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of value-rules-in-prompt, widget-inspector "The Query tab lists Choices" (an assumption with a `spellings` entry is hidden
 * while a rule exists for its column and returns when the rule is removed; an assumption with no entry stays), in the light and the dark theme.
 * Written from the change's delta specs only. The real backend serves the built app; the model is the harness's scripted fake (no billed call).
 * Source tables are named `pt_vru*`. Skipped (and says so) with no build or no browser (`A11Y_BROWSER`).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) =>
  pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let s: Service;
let ready = false;
let viewerToken = "";
const DROP =
  "DO $$ DECLARE s text; BEGIN FOR s IN SELECT nspname FROM pg_namespace WHERE nspname ~ '^pt_vru[0-9]*$' LOOP EXECUTE format('DROP SCHEMA %I CASCADE', s); END LOOP; END $$;";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn(
      "tester-value-rules-in-prompt-ui: skipped, packages/frontend/dist is not built",
    );
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-value-rules-in-prompt-ui: skipped, no browser (${String(e).split("\n")[0]})`,
    );
  }
  await createFixtures();
  await admin(DROP, "pa_src");
  s = await startService({ STATIC_DIR: dist });
  viewerToken = (
    await s.api("POST", "/api/v1/tokens", { name: "pt-vru-vi", role: "viewer", expiresInDays: 1 })
  ).body.token;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  if (ready) await admin(DROP, "pa_src");
});
beforeEach((ctx) => {
  if (!ready) ctx.skip();
});

const rep = (v: string, n: number): string[] => Array.from({ length: n }, () => v);
const lit = (x: string) => `'${x.replace(/'/g, "''")}'`;
const CITY = [
  ...rep("Kyiv", 5),
  ...rep("kyiv", 3),
  ...rep("KYIV", 2),
  "Kyiv ",
  ...rep("Kiev", 4),
  ...rep("Київ", 6),
  "Lviv",
  "Odesa",
  "Kharkiv",
];
const STATUS = [...rep("paid", 3), ...rep("Paid", 2), "PAID", ...rep("open", 2)];
const pad = (a: string[], n: number, fill: string) => [
  ...a,
  ...rep(fill, Math.max(0, n - a.length)),
];
const COUNTS = "Counts orders per city";
const STORED = "City names are used as stored";

let n = 0;
const widget = (
  key: string,
  table: string,
  id: string,
  title: string,
  col: string,
  extra: Any = {},
) => ({
  id,
  component: "BarChart",
  props: { title },
  confidence: 0.9,
  layout: { col: 0, row: 0, w: 6, h: 3 },
  ...extra,
  query: {
    source: key,
    table,
    measures: [{ agg: "count", alias: "n" }],
    dimensions: [{ field: col, alias: col }],
    filters: [],
    orderBy: [{ by: "n", dir: "desc" }],
    limit: 50,
  },
});
type World = { src: string; dash: string; key: string; table: string };
/**
 * A source with `city` and `status`, and a dashboard: "Orders by city" (assumptions COUNTS and STORED; `spellings` as given) and, first in the order,
 * "Orders by status" when `statusFirst` (so the first finding is about `status`).
 */
async function world(
  o: { spellings?: Any; statusFirst?: boolean; assumptions?: string[] } = {},
): Promise<World> {
  const table = "t";
  const schema = `pt_vru${++n}`;
  const key = `pt_vru_${schema}`;
  const rows = CITY.map(
    (c, i) => `(${i + 1}, ${lit(c)}, ${lit(pad(STATUS, CITY.length, "closed")[i]!)})`,
  );
  await admin(
    `CREATE SCHEMA ${schema}; CREATE TABLE ${schema}.${table} (id integer PRIMARY KEY, city text, status text);
    INSERT INTO ${schema}.${table} VALUES ${rows.join(",")}; GRANT USAGE ON SCHEMA ${schema} TO pa_reader; GRANT SELECT ON ${schema}.${table} TO pa_reader;`,
    "pa_src",
  );
  const src = await s.api("POST", "/api/v1/sources", {
    name: `Rules UI ${n}`,
    key,
    type: "postgres",
    url: SRC_URL,
    schema,
  });
  expect(src.status, JSON.stringify(src.body).slice(0, 300)).toBe(201);
  const city = widget(key, table, "by-city", "Orders by city", "city", {
    assumptions: o.assumptions ?? [COUNTS, STORED],
    ...(o.spellings ? { spellings: o.spellings } : {}),
  });
  const status = widget(key, table, "by-status", "Orders by status", "status", {
    layout: { col: 6, row: 0, w: 6, h: 3 },
  });
  const widgets = o.statusFirst ? [status, city] : [city];
  const d = await s.api("POST", "/api/v1/dashboards", {
    sourceId: src.body.id,
    dashboard: { version: 2, title: "Rules board", widgets },
  });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  return { src: src.body.id, dash: d.body.id, key, table };
}
const MSG = [json({ outcome: "message", text: "Fine." })];
const turn = async (w: World) => {
  s.script(MSG as never);
  const v = (await s.api("GET", `/api/v1/dashboards/${w.dash}`)).body.version as number;
  const r = await s.api("POST", `/api/v1/dashboards/${w.dash}/chat`, {
    message: "sort by amount",
    baseVersion: v,
  });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
};
const rulesOf = async (w: World) =>
  (await s.api("GET", `/api/v1/sources/${w.src}/value-rules`)).body.rules as Any[];
/** The first finding of the dashboard is merged: a rule on the column of its first widget. */
async function merged(o: Parameters<typeof world>[0]) {
  const w = await world(o);
  await turn(w);
  const f = ((await s.api("GET", `/api/v1/dashboards/${w.dash}/chat`)).body.messages as Any[])
    .filter((m) => m.outcome === "propose_merge")
    .at(-1);
  expect(f, "a finding").toBeDefined();
  const p = await s.api("POST", `/api/v1/dashboards/${w.dash}/chat/finding`, {
    messageId: f.id,
    action: "merge",
  });
  expect(p.status, JSON.stringify(p.body).slice(0, 300)).toBe(200);
  return { w, column: f.detail.column as string };
}

const flat = (t: string | null) => (t ?? "").replace(/\s+/g, " ").trim();
async function openDash(w: World, dark: boolean, token = TOKEN) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: dark ? "dark" : "light",
  });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, token);
  await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${w.dash}`);
  await page.locator("main h1").first().waitFor();
  await page.getByRole("complementary", { name: "Ask AI" }).waitFor();
  await page.waitForTimeout(900);
  return { page, context };
}
const choices = (page: Any, title: string) =>
  page.getByRole("complementary", { name: title }).locator("ul.choices__list > li");
const openQuery = async (page: Any, title: string) => {
  await page.getByRole("button", { name: `Show query for ${title}`, exact: true }).click();
  await page.getByRole("complementary", { name: title }).waitFor();
  await page.waitForTimeout(600);
};
const texts = async (page: Any, title: string) =>
  (await choices(page, title).allInnerTexts()).map(flat);
const has = (rows: string[], t: string) => rows.some((r) => r.includes(t));

for (const dark of [false, true]) {
  const T = dark ? "dark" : "light";
  describe(`[${T}] Choices hides an assumption that has a spellings entry while a rule exists`, () => {
    it("the rule row is first, the other assumption follows, the spelling assumption is not listed", async () => {
      const { w, column } = await merged({ spellings: [{ assumption: 1, column: "city" }] });
      expect(column).toBe("city");
      const { page, context } = await openDash(w, dark);
      await openQuery(page, "Orders by city");
      const rows = await texts(page, "Orders by city");
      expect(rows[0], rows.join(" | ")).toContain("“city”: 4 spellings merged as “Kyiv”.");
      expect(rows[1]).toContain(COUNTS);
      expect(has(rows, STORED), rows.join(" | ")).toBe(false);
      await context.close();
    });

    it("the assumption stays stored and is in Copy for AI while it is hidden", async () => {
      const { w } = await merged({ spellings: [{ assumption: 1, column: "city" }] });
      const g = await s.api("GET", `/api/v1/dashboards/${w.dash}`);
      expect(JSON.stringify(g.body)).toContain(STORED);
      expect(JSON.stringify(g.body)).toContain('"spellings":[{"assumption":1,"column":"city"}]');
      const c = await s.api("POST", `/api/v1/dashboards/${w.dash}/widgets/by-city/copy`, {});
      expect(c.status).toBe(200);
      expect(c.body.forAi).toContain(STORED);
    });

    it("Undo of the rule row lists the assumption again, at once", async () => {
      const { w } = await merged({ spellings: [{ assumption: 1, column: "city" }] });
      const { page, context } = await openDash(w, dark);
      await openQuery(page, "Orders by city");
      expect(has(await texts(page, "Orders by city"), STORED)).toBe(false);
      await choices(page, "Orders by city").first().getByRole("button", { name: /^Undo/ }).click();
      // merged-spelling-fixes: Undo asks first
      const dlg = page.getByRole("alertdialog", { name: "Remove the rule “Kyiv”?" });
      await dlg.waitFor();
      expect(await rulesOf(w)).toHaveLength(1);
      await dlg.getByRole("button", { name: "Remove rule", exact: true }).click();
      await page.waitForTimeout(1000);
      expect(await rulesOf(w)).toEqual([]);
      const rows = await texts(page, "Orders by city");
      expect(has(rows, STORED), rows.join(" | ")).toBe(true);
      expect(has(rows, "spellings merged")).toBe(false);
      await context.close();
    });

    it("a rule removed through the API is listed again after a reload", async () => {
      const { w } = await merged({ spellings: [{ assumption: 1, column: "city" }] });
      const [r] = await rulesOf(w);
      expect((await s.api("DELETE", `/api/v1/sources/${w.src}/value-rules/${r.id}`)).status).toBe(
        204,
      );
      const { page, context } = await openDash(w, dark);
      await openQuery(page, "Orders by city");
      expect(has(await texts(page, "Orders by city"), STORED)).toBe(true);
      await context.close();
    });

    it("an assumption with no spellings entry (stored before this change) is not hidden: it stays below the rule row, not struck out", async () => {
      const { w } = await merged({});
      const { page, context } = await openDash(w, dark);
      await openQuery(page, "Orders by city");
      const rows = await texts(page, "Orders by city");
      expect(rows[0]).toContain("spellings merged");
      expect(has(rows, STORED)).toBe(true);
      const li = choices(page, "Orders by city").filter({ hasText: STORED });
      const deco = await li
        .first()
        .evaluate(
          (e: HTMLElement) =>
            getComputedStyle(e).textDecorationLine +
            " " +
            getComputedStyle(e.querySelector("span") ?? e).textDecorationLine,
        );
      expect(deco).not.toContain("line-through");
      await context.close();
    });

    it("an entry for another column than the rule's: the assumption is listed (the rule is on status, the entry names city)", async () => {
      const { w, column } = await merged({
        statusFirst: true,
        spellings: [{ assumption: 1, column: "city" }],
      });
      expect(column).toBe("status");
      const { page, context } = await openDash(w, dark);
      await openQuery(page, "Orders by city");
      const rows = await texts(page, "Orders by city");
      expect(has(rows, STORED), rows.join(" | ")).toBe(true);
      expect(has(rows, "spellings merged")).toBe(false); // the city widget does not read status
      await context.close();
    });

    it("an entry for a column that has no rule at all: the assumption is listed", async () => {
      const w = await world({ spellings: [{ assumption: 1, column: "city" }] });
      const { page, context } = await openDash(w, dark);
      await openQuery(page, "Orders by city");
      const rows = await texts(page, "Orders by city");
      expect(has(rows, STORED)).toBe(true);
      expect(has(rows, COUNTS)).toBe(true);
      await context.close();
    });

    it("only the assumption of the entry is hidden: an entry for index 0 hides the first and keeps the second", async () => {
      const { w } = await merged({ spellings: [{ assumption: 0, column: "city" }] });
      const { page, context } = await openDash(w, dark);
      await openQuery(page, "Orders by city");
      const rows = await texts(page, "Orders by city");
      expect(has(rows, COUNTS)).toBe(false);
      expect(has(rows, STORED)).toBe(true);
      await context.close();
    });

    it("a viewer sees the same list: rule row with Show alone, the spelling assumption hidden", async () => {
      const { w } = await merged({ spellings: [{ assumption: 1, column: "city" }] });
      const { page, context } = await openDash(w, dark, viewerToken);
      await openQuery(page, "Orders by city");
      const rows = await texts(page, "Orders by city");
      expect(rows[0]).toContain("spellings merged");
      expect(has(rows, STORED)).toBe(false);
      expect((await choices(page, "Orders by city").first().getByRole("button").allInnerTexts()).map(flat)).toEqual(["Show"]);
      await context.close();
    });

    it("with every assumption hidden and no other row the list is the rule row alone (never empty text)", async () => {
      const { w } = await merged({
        assumptions: [STORED],
        spellings: [{ assumption: 0, column: "city" }],
      });
      const { page, context } = await openDash(w, dark);
      await openQuery(page, "Orders by city");
      const rows = await texts(page, "Orders by city");
      expect(rows.length).toBeGreaterThanOrEqual(1);
      expect(rows[0]).toContain("spellings merged");
      expect(has(rows, STORED)).toBe(false);
      expect(
        flat(await page.getByRole("complementary", { name: "Orders by city" }).innerText()),
      ).not.toContain("Nothing to check here.");
      await context.close();
    });
  });
}
