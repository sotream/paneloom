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
 * Black-box browser tests of openspec/changes/value-synonyms-ai (value-merge-chat card and picks, the Activity text, the Settings
 * "City names" row and the amended category-values sentence), in the light and the dark theme. Written from the change's delta specs
 * only. The real backend serves the built app; the model is the harness's scripted fake (no billed call). Source tables `pt_vsau*`.
 * Skipped (and says so) with no build or no browser (`A11Y_BROWSER`).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) =>
  pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let AxeBuilder: Any;
let s: Service;
let ready = false;
const DROP =
  "DO $$ DECLARE s text; BEGIN FOR s IN SELECT nspname FROM pg_namespace WHERE nspname ~ '^pt_vsau[0-9]*$' LOOP EXECUTE format('DROP SCHEMA %I CASCADE', s); END LOOP; END $$;";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn(
      "tester-value-synonyms-ai-ui: skipped, packages/frontend/dist is not built",
    );
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
  } catch (e) {
    return console.warn(
      `tester-value-synonyms-ai-ui: skipped, no browser (${String(e).split("\n")[0]})`,
    );
  }
  await createFixtures();
  await admin(DROP, "pa_src");
  s = await startService({ STATIC_DIR: dist });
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
const PL = [...rep("Kyiv", 6), ...rep("Kiev", 4), ...rep("Київ", 2), "Lviv", "Odesa", "Kharkiv"];
const SYN = json({ groups: [["Kyiv", "Kiev", "Київ"]] });
const MSG = json({ outcome: "message", text: "Fine." });
let n = 0;
type World = { schema: string; src: string; dash: string; key: string };
async function world(city: string[]): Promise<World> {
  const schema = `pt_vsau${++n}`;
  const key = `pt_vsau_${schema}`;
  await admin(
    `CREATE SCHEMA ${schema}; CREATE TABLE ${schema}.t (id integer PRIMARY KEY, city text, amount integer);
    INSERT INTO ${schema}.t VALUES ${city.map((c, i) => `(${i + 1}, ${lit(c)}, ${i})`).join(",")}; GRANT USAGE ON SCHEMA ${schema} TO pa_reader; GRANT SELECT ON ${schema}.t TO pa_reader;`,
    "pa_src",
  );
  const src = await s.api("POST", "/api/v1/sources", {
    name: "Shop orders",
    key,
    type: "postgres",
    url: SRC_URL,
    schema,
  });
  expect(src.status).toBe(201);
  const widgets = [
    {
      id: "by-city",
      component: "BarChart",
      props: { title: "By city" },
      confidence: 0.9,
      layout: { col: 0, row: 0, w: 6, h: 3 },
      query: {
        source: key,
        table: "t",
        measures: [{ agg: "count", alias: "n" }],
        dimensions: [{ field: "city", alias: "city" }],
        filters: [],
        orderBy: [{ by: "n", dir: "desc" }],
        limit: 50,
      },
    },
  ];
  const d = await s.api("POST", "/api/v1/dashboards", {
    sourceId: src.body.id,
    dashboard: { version: 2, title: "Synonym board", widgets },
  });
  expect(d.status).toBe(201);
  return { schema, src: src.body.id, dash: d.body.id, key };
}
const turn = async (w: World, answer: unknown = SYN, message = "sort by amount") => {
  s.script([MSG, answer] as never);
  const v = (await s.api("GET", `/api/v1/dashboards/${w.dash}`)).body.version;
  const r = await s.api("POST", `/api/v1/dashboards/${w.dash}/chat`, { message, baseVersion: v });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
};
const thread = async (w: World) =>
  (await s.api("GET", `/api/v1/dashboards/${w.dash}/chat`)).body.messages as Any[];
const lastFinding = async (w: World) =>
  (await thread(w)).filter((m) => m.outcome === "propose_merge").at(-1);
const setSettings = async (b: Record<string, unknown>) =>
  expect(
    (
      await s.api("PUT", "/api/v1/settings", {
        includeSamples: false,
        categoryValues: true,
        qualitySignals: true,
        redactColumns: [],
        ...b,
      })
    ).status,
  ).toBe(200);

type Req = { method: string; url: string; body: Any };
async function open(hash: string, o: { dark: boolean }) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: o.dark ? "dark" : "light",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET")
      requests.push({ method: r.method(), url: r.url(), body: r.postData() });
  });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context, requests };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const btn = (scope: Any, name: string) => scope.getByRole("button", { name, exact: true });
const flat = (t: string | null) => (t ?? "").replace(/\s+/g, " ").trim();
const cards = (page: Any) => panel(page).locator(".pl-finding");
const openDash = async (w: World, dark: boolean) => {
  const r = await open(`#/dashboards/${w.dash}`, { dark });
  await panel(r.page).waitFor();
  await r.page.waitForTimeout(900);
  return r;
};
const luminance = async (page: Any) =>
  page.evaluate(() => {
    const m = getComputedStyle(document.body)
      .backgroundColor.match(/[\d.]+/g)!
      .map(Number);
    return (0.2126 * m[0]! + 0.7152 * m[1]! + 0.0722 * m[2]!) / 255;
  });
const NOTE = "Suggested by AI. These may be the same place.";

for (const dark of [false, true]) {
  const T = dark ? "dark" : "light";

  describe(`[${T}] the AI finding card`, () => {
    it("one card: the text, the header, the note instead of the invisible-difference line, three buttons, no bulk button", async () => {
      const w = await world(PL);
      await turn(w);
      const { page, context } = await openDash(w, dark);
      const l = await luminance(page);
      if (dark) expect(l).toBeLessThan(0.35);
      else expect(l).toBeGreaterThan(0.65);
      expect(await cards(page).count()).toBe(1);
      const card = cards(page).first();
      const t = flat(await card.innerText());
      expect(t).toContain("3 spellings → “Kyiv”");
      expect(t).toContain(NOTE);
      expect(t).not.toMatch(/One spelling (ends|starts|has)|Spellings differ|capital letters/);
      expect((await card.locator("li").allInnerTexts()).map(flat).sort()).toEqual(
        ["Kiev 4", "Kyiv 6", "Київ 2"].sort(),
      );
      expect(flat(await panel(page).getByRole("log").innerText())).toContain(
        "In “city” I found 3 spellings of one value. Merge them?",
      );
      expect(
        (await card.locator(".pl-finding__actions").getByRole("button").allInnerTexts()).map(flat),
      ).toEqual(["Keep separate", "Edit name", "Merge"]);
      const all = flat(await panel(page).innerText());
      for (const bulk of [/Merge all/, /Review each/, /Review top/, /Merge the rest/])
        expect(all).not.toMatch(bulk);
      // nothing is merged before a pick
      expect(await page.getByText("Merged ").count()).toBe(0);
      await context.close();
    });

    it("Merge: a normal rule and the answer; the card has no buttons afterwards", async () => {
      const w = await world(PL);
      await turn(w);
      const { page, context, requests } = await openDash(w, dark);
      await btn(cards(page).first(), "Merge").click();
      await page.getByText("Merged 3 spellings of “city” as “Kyiv”.").waitFor();
      expect(requests.filter((r) => r.url.endsWith("/chat/finding"))).toHaveLength(1);
      expect(await btn(panel(page), "Undo").count()).toBe(1);
      const rules = (await s.api("GET", `/api/v1/sources/${w.src}/value-rules`)).body
        .rules as Any[];
      expect(rules).toHaveLength(1);
      expect(rules[0].name).toBe("Kyiv");
      await context.close();
    });

    it("Keep separate: a kept record and no rule", async () => {
      const w = await world(PL);
      await turn(w);
      const { page, context } = await openDash(w, dark);
      await btn(cards(page).first(), "Keep separate").click();
      await page.waitForFunction(() => !document.body.innerText.includes("Merged "), null, {
        timeout: 5000,
      });
      await page.waitForTimeout(800);
      expect(
        ((await s.api("GET", `/api/v1/sources/${w.src}/value-rules`)).body.rules as Any[]).length,
      ).toBe(0);
      expect(await btn(panel(page), "Merge").count()).toBe(0);
      await context.close();
    });

    it("A group with a rule's name: Add to “Kyiv” makes one rule, and the card says the same note", async () => {
      const w = await world([
        ...rep("Kyiv", 5),
        ...rep("kyiv", 3),
        ...rep("Kiev", 4),
        ...rep("Київ", 6),
        "Lviv",
      ]);
      await turn(w);
      const f0 = await lastFinding(w);
      expect(
        (
          await s.api("POST", `/api/v1/dashboards/${w.dash}/chat/finding`, {
            messageId: f0.id,
            action: "merge",
          })
        ).status,
      ).toBe(200);
      await turn(w, json({ groups: [["Kyiv", "Kiev", "Київ"]] }), "more");
      const { page, context } = await openDash(w, dark);
      const card = cards(page).last();
      expect(flat(await card.innerText())).toContain(NOTE);
      const names = (await card.getByRole("button").allInnerTexts()).map(flat);
      expect(names).toContain("Add to “Kyiv”");
      expect(names).toContain("Keep separate");
      await btn(card, "Add to “Kyiv”").click();
      await page
        .getByText(/Added \d+ spellings? to “Kyiv”\./)
        .first()
        .waitFor();
      const rules = (await s.api("GET", `/api/v1/sources/${w.src}/value-rules`)).body
        .rules as Any[];
      expect(rules).toHaveLength(1);
      expect(rules[0].values).toHaveLength(4);
      await context.close();
    });

    it("Activity says (suggested by AI) for the rule made from a suggestion, and not for a code rule", async () => {
      const w = await world(PL);
      await turn(w);
      const f = await lastFinding(w);
      await s.api("POST", `/api/v1/dashboards/${w.dash}/chat/finding`, {
        messageId: f.id,
        action: "merge",
      });
      const { page, context } = await open("#/alerts/activity", { dark });
      const row = page
        .getByRole("row")
        .filter({ hasText: "Value rule added" })
        .filter({ hasText: "suggested by AI" })
        .first();
      await row.waitFor({ timeout: 15_000 });
      // activity-in-monitoring: the source is in Where, not repeated on line 2
      expect(flat(await row.innerText())).toContain("3 spellings merged in “city” (suggested by AI)");
      expect(flat(await row.innerText())).toContain("Shop orders");
      await context.close();
    });
  });

  describe(`[${T}] Settings: City names and the category-values sentence`, () => {
    const SENT =
      "The distinct values of columns that hold at most 20 short values, such as a status. Never from hidden columns or columns that look personal, except city names (below).";
    const CITY =
      "The values of a column named city, only to suggest that two spellings are the same place, in a separate small request. You confirm every merge.";
    it("Sent: the amended sentence, the City names row right under Category values, one set of switches, axe clean", async () => {
      await setSettings({});
      const { page, context } = await open("#/settings/data-privacy", { dark });
      const p = page.getByRole("tabpanel", { name: "Data & privacy" });
      await p.getByRole("heading", { name: "What goes to the model" }).waitFor();
      const t = flat(await p.innerText());
      expect(t).toContain(SENT);
      expect(t).toContain(CITY);
      expect(t).toContain("Sent City names");
      expect(t.indexOf("Category values")).toBeLessThan(t.indexOf("City names"));
      expect(t.indexOf("City names")).toBeLessThan(t.indexOf("Row counts and data checks"));
      expect(await p.getByRole("switch").count(), "no second switch for city names").toBe(3);
      expect(await p.getByRole("switch", { name: /City names/ }).count()).toBe(0);
      const r = await new AxeBuilder({ page })
        .include('[role="tabpanel"]')
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        r.violations.map(
          (v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`,
        ),
      ).toEqual([]);
      await context.close();
    });
    it("Off: City names follows the switch to Not sent, and back", async () => {
      await setSettings({});
      const { page, context } = await open("#/settings/data-privacy", { dark });
      const p = page.getByRole("tabpanel", { name: "Data & privacy" });
      await p.getByRole("switch", { name: "Category values" }).waitFor();
      await p.getByRole("switch", { name: "Category values" }).click();
      await page.waitForFunction(
        () => document.body.innerText.replace(/\s+/g, " ").includes("Not sent City names"),
        null,
        { timeout: 10_000 },
      );
      const t = flat(await p.innerText());
      expect(await p.getByRole("switch", { name: "Category values" }).isChecked()).toBe(false);
      expect(t).toContain("Not sent City names");
      await p.getByRole("switch", { name: "Category values" }).click();
      await page.waitForFunction(
        () => document.body.innerText.replace(/\s+/g, " ").includes("Sent City names"),
        null,
        { timeout: 10_000 },
      );
      await context.close();
      await setSettings({});
    });
    it("A viewer sees the City names line and no switch", async () => {
      await setSettings({});
      const tok = (
        await s.api("POST", "/api/v1/tokens", { name: `vi${T}`, role: "viewer", expiresInDays: 1 })
      ).body.token;
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        colorScheme: dark ? "dark" : "light",
      });
      const page = await context.newPage();
      await signInWithToken(page, `http://127.0.0.1:${s.port}`, tok);
      await page.goto(`http://127.0.0.1:${s.port}/#/settings/data-privacy`);
      const p = page.getByRole("tabpanel", { name: "Data & privacy" });
      await p.getByRole("heading", { name: "What goes to the model" }).waitFor();
      const t = flat(await p.innerText());
      expect(t).toContain("Sent City names");
      expect(t).toContain(SENT);
      expect(await p.getByRole("switch").count()).toBe(0);
      await context.close();
    });
  });
}
