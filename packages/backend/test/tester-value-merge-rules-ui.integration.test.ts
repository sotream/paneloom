import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { admin, createFixtures, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of openspec/changes/value-merge-rules, the frontend groups (chat-panel, value-merge-chat, merged-value-marker,
 * widget-inspector, source-screens, and the privacy of a column hidden after a merge), in the light and the dark theme. Written from the
 * change's delta specs only, and updated for the delta specs of merged-spelling-fixes. The backend and API scenarios are in tester-value-merge-rules, -compile and -variants. The real backend serves
 * the built app; the model is the harness's scripted fake (no billed call). Source tables are named `pt_vmu*`. Skipped (and says so) with no
 * build or no browser (`A11Y_BROWSER`).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let s: Service;
let ready = false;
let editorToken = "";
let viewerToken = "";
const DROP = "DO $$ DECLARE s text; BEGIN FOR s IN SELECT nspname FROM pg_namespace WHERE nspname ~ '^pt_vmu[0-9]*$' LOOP EXECUTE format('DROP SCHEMA %I CASCADE', s); END LOOP; END $$;";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-value-merge-rules-ui: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-value-merge-rules-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  await admin(DROP, "pa_src");
  s = await startService({ STATIC_DIR: dist });
  editorToken = (await s.api("POST", "/api/v1/tokens", { name: "pt-vmu-ed", role: "editor", expiresInDays: 1 })).body.token;
  viewerToken = (await s.api("POST", "/api/v1/tokens", { name: "pt-vmu-vi", role: "viewer", expiresInDays: 1 })).body.token;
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

/* ---------- data ---------- */
const rep = (v: string, n: number): string[] => Array.from({ length: n }, () => v);
const lit = (x: string | null) => (x === null ? "NULL" : `'${x.replace(/'/g, "''")}'`);
const CITY = [...rep("Kyiv", 5), ...rep("kyiv", 3), ...rep("KYIV", 2), "Kyiv ", ...rep("Kiev", 4), ...rep("Київ", 6), "Lviv", "Odesa", "Kharkiv"];
const STATUS = [...rep("paid", 3), ...rep("Paid", 2), "PAID", "paid ", ...rep("open", 2), "Open", ...rep("refunded", 2), "Refunded"]; // 3 groups, 8 spellings
const pad = (a: string[], n: number, fill: string) => [...a, ...rep(fill, Math.max(0, n - a.length))];
/** N groups `cat<i>` (60 rows) with an upper-case twin of N-i+1 rows: the rows to change of group i are N-i+1, so every group differs in size. */
const manyGroups = (n: number, filler = 0): string[] => [...Array.from({ length: n }, (_, k) => [...rep(`cat${k + 1}`, 60), ...rep(`CAT${k + 1}`, n - k)]).flat(), ...rep("zz", filler)];

let n = 0;
type World = { schema: string; src: string; dash: string; key: string; table: string; widgets: string[]; col: string };
const bar = (key: string, table: string, col: string, i: number, extra: Any = {}) => ({
  id: `by-${col}`, component: "BarChart", props: { title: `By ${col}` }, confidence: 0.9, layout: { col: 0, row: i * 3, w: 6, h: 3 },
  query: { source: key, table, measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: col, alias: col }], filters: [], orderBy: [{ by: "n", dir: "desc" }], limit: 50 }, ...extra,
});
const mk = (key: string, table: string, id: string, component: string, props: Any, query: Any, layout: Any, extra: Any = {}) => ({
  id, component, props, confidence: 0.9, layout, query: { source: key, table, measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...query }, ...extra,
});
/** A table of text columns in the source database, a source "Shop orders" on it and a dashboard: one bar chart per column unless `widgets` builds the list. */
async function world(cols: Record<string, (string | null)[]>, o: { widgets?: (key: string, table: string) => Any[]; name?: string; title?: string } = {}): Promise<World> {
  const table = "t";
  const schema = `pt_vmu${++n}`;
  const key = `pt_vmu_${schema}`;
  const names = Object.keys(cols);
  const len = Math.max(...Object.values(cols).map((c) => c.length));
  const rows = Array.from({ length: len }, (_, i) => `(${i + 1}, ${names.map((c) => lit(cols[c]![i] ?? null)).join(", ")}, ${i})`);
  await admin(`CREATE SCHEMA ${schema}; CREATE TABLE ${schema}.${table} (id integer PRIMARY KEY, ${names.map((c) => `${c} text`).join(", ")}, amount integer);
    INSERT INTO ${schema}.${table} VALUES ${rows.join(",")}; GRANT USAGE ON SCHEMA ${schema} TO pa_reader; GRANT SELECT ON ${schema}.${table} TO pa_reader;`, "pa_src");
  const src = await s.api("POST", "/api/v1/sources", { name: o.name ?? "Shop orders", key, type: "postgres", url: SRC_URL, schema });
  expect(src.status, JSON.stringify(src.body).slice(0, 300)).toBe(201);
  const widgets = o.widgets ? o.widgets(key, table) : names.map((c, i) => bar(key, table, c, i));
  const d = await s.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { version: 2, title: o.title ?? "Merge board", widgets } });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  return { schema, src: src.body.id, dash: d.body.id, key, table, widgets: widgets.map((w: Any) => w.id), col: names[0]! };
}
const version = async (w: World) => (await s.api("GET", `/api/v1/dashboards/${w.dash}`)).body.version as number;
const MSG = [json({ outcome: "message", text: "Fine." })];
/** One chat turn through the API (the model's scripted answer is `message` unless given). */
const turn = async (w: World, message = "sort by amount", script: unknown[] = MSG) => {
  s.script(script as never);
  const r = await s.api("POST", `/api/v1/dashboards/${w.dash}/chat`, { message, baseVersion: await version(w) });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  return r;
};
const thread = async (w: World) => (await s.api("GET", `/api/v1/dashboards/${w.dash}/chat`)).body.messages as Any[];
const lastFinding = async (w: World) => (await thread(w)).filter((m) => m.outcome === "propose_merge").at(-1);
const pick = (w: World, body: Record<string, unknown>) => s.api("POST", `/api/v1/dashboards/${w.dash}/chat/finding`, body);
const rulesOf = async (w: World, token?: string) => (await s.api("GET", `/api/v1/sources/${w.src}/value-rules`, undefined, token ? { token } : {})).body.rules as Any[];
/** A world, one turn and the merge of the first finding by the API (so the browser sees a rule). */
async function mergedWorld(cols: Record<string, (string | null)[]> = { city: CITY }, o: Parameters<typeof world>[1] = {}) {
  const w = await world(cols, o);
  await turn(w);
  const f = await lastFinding(w);
  expect(f, "a finding").toBeDefined();
  const p = await pick(w, { messageId: f.id, action: "merge" });
  expect(p.status, JSON.stringify(p.body).slice(0, 300)).toBe(200);
  return w;
}
/** Drops the variants cache of the source (a change of the settings drops every entry). */
const clean = async () => {
  for (const redactColumns of [["pt_clean_marker"], []]) expect((await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns })).status).toBe(200);
};
/** The dashboard that the marker tests read: a bar chart, a filter, a KPI on `city = Kyiv` (with an assumption) and a table, all on `city`. */
const markerWidgets = (key: string, table: string) => [
  mk(key, table, "flt", "Filter", { label: "City", control: "select", targets: ["tbl", "kpi"] }, { dimensions: [{ field: "city", alias: "city" }] }, { col: 6, row: 0, w: 3, h: 1 }),
  bar(key, table, "city", 0),
  mk(key, table, "kpi", "KpiCard", { title: "Kyiv orders" }, { measures: [{ agg: "count", alias: "n" }], filters: [{ field: "city", op: "eq", value: "Kyiv" }], limit: 1 }, { col: 6, row: 1, w: 3, h: 2 }, { assumptions: ["City names are used as stored"] }),
  mk(key, table, "other", "KpiCard", { title: "Amount total" }, { measures: [{ agg: "sum", field: "amount", alias: "t" }], limit: 1 }, { col: 9, row: 1, w: 3, h: 2 }),
  mk(key, table, "tbl", "DataTable", { title: "Orders", columns: [{ field: "city", label: "City", type: "text", priority: 1 }, { field: "amount", label: "Amt", type: "number", priority: 1 }] }, { dimensions: [{ field: "city", alias: "city" }, { field: "amount", alias: "amount" }], limit: 40 }, { col: 0, row: 3, w: 12, h: 5 }),
];

/* ---------- browser ---------- */
type Req = { method: string; url: string; body: Any };
async function open(hash: string, o: { dark: boolean; token?: string; width?: number; height?: number; reduced?: boolean; init?: string }) {
  const context = await browser.newContext({ viewport: { width: o.width ?? 1440, height: o.height ?? 900 }, colorScheme: o.dark ? "dark" : "light", reducedMotion: o.reduced ? "reduce" : "no-preference" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, o.token ?? TOKEN);
  if (o.init) await page.addInitScript(o.init);
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET") {
      const raw = r.postData();
      let body: Any = raw;
      try {
        body = JSON.parse(raw ?? "null");
      } catch {
        /* raw */
      }
      requests.push({ method: r.method(), url: r.url(), body });
    }
  });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context, requests };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
const btn = (scope: Any, name: string) => scope.getByRole("button", { name, exact: true });
const flat = (t: string | null) => (t ?? "").replace(/\s+/g, " ").trim();
const send = async (page: Any, text: string) => {
  // While the conversation loads the send button is aria-disabled and Enter sends nothing (chat-panel spec, "Message box"): wait until it is ready, then send once.
  await box(page).fill(text);
  await page.waitForFunction(() => {
    const b = document.querySelector(".pl-msgbox button");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  });
  const left = page.waitForRequest((r: Any) => r.method() === "POST" && /\/chat$/.test(r.url()), { timeout: 10_000 });
  await box(page).press("Enter");
  await left;
};
const settle = (page: Any, ms = 700) => page.waitForTimeout(ms);
const dialog = (page: Any) => page.getByRole("dialog").or(page.getByRole("alertdialog"));
const deletes = (reqs: Req[]) => reqs.filter((r) => r.method === "DELETE" && /value-rules/.test(r.url));
const logText = async (page: Any) => flat(await panel(page).getByRole("log").innerText());
const cards = (page: Any) => panel(page).locator(".pl-finding");
const picks = (reqs: Req[]) => reqs.filter((r) => r.method === "POST" && r.url.endsWith("/chat/finding"));
const rect = (loc: Any) => loc.evaluate((e: HTMLElement) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; });
const cls = async (loc: Any) => (await loc.getAttribute("class")) ?? "";
const luminance = async (page: Any) => page.evaluate(() => { const m = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g)!.map(Number); return (0.2126 * m[0]! + 0.7152 * m[1]! + 0.0722 * m[2]!) / 255; });
/** Opens the dashboard of a world and waits for its chat panel. */
const openDash = async (w: World, dark: boolean, o: { token?: string; width?: number; height?: number; reduced?: boolean; init?: string } = {}) => {
  const r = await open(`#/dashboards/${w.dash}`, { dark, ...o });
  await panel(r.page).waitFor();
  await settle(r.page, 900);
  return r;
};

for (const dark of [false, true]) {
  const T = dark ? "dark" : "light";

  describe(`[${T}] the theme is applied`, () => {
    it("the page background matches the theme", async () => {
      const w = await world({ city: CITY });
      await turn(w);
      const { page, context } = await openDash(w, dark);
      const l = await luminance(page);
      if (dark) expect(l, "a dark background").toBeLessThan(0.35);
      else expect(l, "a light background").toBeGreaterThan(0.65);
      await context.close();
    });
  });

  /* ======================= chat-panel ======================= */
  describe(`[${T}] chat-panel: the finding cards and their buttons`, () => {
    it("Button order: Keep separate and Edit name are ghost buttons on the left, Merge is a secondary button at the right end, all size s", async () => {
      const w = await world({ city: CITY });
      await turn(w);
      const { page, context } = await openDash(w, dark);
      const actions = cards(page).locator(".pl-finding__actions");
      expect(await actions.count()).toBe(1);
      const names = (await actions.getByRole("button").allInnerTexts()).map(flat);
      expect(names).toEqual(["Keep separate", "Edit name", "Merge"]);
      const [keep, edit, merge] = ["Keep separate", "Edit name", "Merge"].map((x) => btn(actions, x));
      for (const b of [keep!, edit!, merge!]) expect(await cls(b)).toMatch(/pl-button--s\b/);
      expect(await cls(keep!)).toMatch(/pl-button--ghost/);
      expect(await cls(edit!)).toMatch(/pl-button--ghost/);
      expect(await cls(merge!)).toMatch(/pl-button--secondary/);
      const [rk, re, rm, ra, rp] = [await rect(keep!), await rect(edit!), await rect(merge!), await rect(actions), await rect(panel(page))];
      expect(rk.left).toBeLessThan(re.left);
      expect(re.left).toBeLessThan(rm.left);
      // aligned to the right of the panel: Merge sits at the right edge of the row, which is near the right edge of the panel
      expect(rp.right - rm.right, "Merge is at the panel's right edge").toBeLessThan(40);
      expect(rm.right).toBeGreaterThan(ra.right - 4);
      // the main action is bordered, the others are not
      const edge = (l: Any) => l.evaluate((e: HTMLElement) => { const c = getComputedStyle(e); const a = c.borderTopColor.match(/[\d.]+/g)!; return parseFloat(c.borderTopWidth) > 0 && (a.length < 4 || parseFloat(a[3]!) > 0.05); });
      expect(await edge(merge!), "Merge is bordered").toBe(true);
      expect(await edge(keep!), "Keep separate has no visible border").toBe(false);
      expect(await edge(edit!), "Edit name has no visible border").toBe(false);
      await context.close();
    });

    it("A viewer sees the cards and no button; an older finding keeps its card with no buttons", async () => {
      const w = await world({ city: CITY });
      await turn(w);
      const v = await openDash(w, dark, { token: viewerToken });
      expect(await cards(v.page).count()).toBe(1);
      expect(await cards(v.page).locator("button").count()).toBe(0);
      expect(await logText(v.page)).toContain("In “city” I found 4 spellings of one value. Merge them?");
      await v.context.close();
      // an editor sends another message: the first finding loses its buttons
      const { page, context } = await openDash(w, dark);
      s.script(MSG as never);
      await send(page, "sort by revenue");
      await page.waitForFunction(() => document.querySelectorAll(".pl-msg--user").length >= 2);
      await settle(page, 1200);
      const all = cards(page);
      const count = await all.count();
      expect(count).toBeGreaterThanOrEqual(1);
      for (let i = 0; i < count - 1; i++) expect(await all.nth(i).locator("button").count(), `older finding ${i} has no buttons`).toBe(0);
      expect(await panel(page).locator(".pl-finding__actions").count(), "only the latest finding has buttons").toBeLessThanOrEqual(1);
      await context.close();
    });

    it("Remove N widgets is aligned to the right of the panel (secondary s button, no Dismiss)", async () => {
      const w = await world({ city: CITY, kind: pad(["a"], CITY.length, "a") }, { widgets: (key, table) => [bar(key, table, "city", 0), bar(key, table, "kind", 1)] });
      const { page, context } = await openDash(w, dark);
      s.script([json({ outcome: "propose_remove", widgetIds: ["by-city", "by-kind"], text: "Both." })] as never);
      await send(page, "remove both");
      const rm = btn(panel(page), "Remove 2 widgets");
      await rm.waitFor();
      expect(await cls(rm)).toMatch(/pl-button--secondary/);
      expect(await cls(rm)).toMatch(/pl-button--s\b/);
      expect(await btn(panel(page), "Dismiss").count()).toBe(0);
      const [r, p] = [await rect(rm), await rect(panel(page))];
      expect(p.right - r.right, "at the right edge").toBeLessThan(40);
      expect(r.left - p.left, "not at the left edge").toBeGreaterThan(p.width / 3);
      await context.close();
    });

    it("The last card or button row is 16 px above the composer divider", async () => {
      const w = await world({ city: CITY });
      await turn(w);
      const { page, context } = await openDash(w, dark);
      const gap = async (sel: string) => {
        await panel(page).getByRole("log").evaluate((e: HTMLElement) => { e.scrollTop = e.scrollHeight; });
        await settle(page, 200);
        const last = await rect(panel(page).locator(sel).last());
        const foot = await rect(panel(page).locator(".pl-chat__footer"));
        return foot.top - last.bottom;
      };
      const g = await gap(".pl-finding");
      expect(g, `gap above the composer divider ${g}`).toBeGreaterThanOrEqual(15);
      expect(g).toBeLessThanOrEqual(17.5);
      // a row of buttons last: a removal proposal
      s.script([json({ outcome: "propose_remove", widgetIds: ["by-city"], text: "x" })] as never);
      await send(page, "remove it");
      await btn(panel(page), "Remove 1 widget").waitFor();
      await settle(page, 500);
      const rr = await rect(btn(panel(page), "Remove 1 widget"));
      await panel(page).getByRole("log").evaluate((e: HTMLElement) => { e.scrollTop = e.scrollHeight; });
      const foot = await rect(panel(page).locator(".pl-chat__footer"));
      const gap2 = foot.top - rr.bottom;
      expect(gap2, `gap above the divider ${gap2}`).toBeGreaterThanOrEqual(15);
      expect(gap2).toBeLessThanOrEqual(17.5);
      await context.close();
    });
  });

  /* ======================= value-merge-chat ======================= */
  describe(`[${T}] value-merge-chat: the card, the picks and the result lines`, () => {
    it("Four spellings: header, rows, chips with quotes in monospace, one note line", async () => {
      const w = await world({ city: CITY });
      await turn(w);
      const { page, context } = await openDash(w, dark);
      const card = cards(page).first();
      expect(flat(await card.innerText())).toContain("4 spellings → “Kyiv”");
      expect(flat(await card.innerText())).toContain("11 rows");
      const chips = (await card.locator("li").allInnerTexts()).map(flat);
      expect(chips).toEqual(expect.arrayContaining(["Kyiv 5", "kyiv 3", "KYIV 2", "\"Kyiv \" 1"]));
      expect(chips).toHaveLength(4);
      const quoted = card.locator("li", { hasText: "\"Kyiv \"" }).locator("span").first();
      expect(await quoted.evaluate((e: HTMLElement) => getComputedStyle(e).fontFamily)).toMatch(/mono|menlo|consolas|courier/i);
      expect(await card.innerText()).not.toContain("␣");
      expect(flat(await card.innerText())).toContain("One spelling ends with a space.");
      expect(await logText(page)).toContain("In “city” I found 4 spellings of one value. Merge them?");
      await context.close();
    });

    it("A double space, a leading space, a non-breaking space, capital letters only", async () => {
      const cases: [string, string[], string, string | null][] = [
        ["double", [...rep("New York", 3), ...rep("New  York", 2)], "One spelling has a double space.", "\"New  York\""],
        ["leading", [...rep("Lviv", 3), " Lviv"], "One spelling starts with a space.", "\" Lviv\""],
        ["nbsp", [...rep("New York", 3), "New\u00a0York"], "One spelling has a non-breaking space.", "\"New\u00a0York\""],
        ["caps", [...rep("open", 3), ...rep("Open", 2)], "Spellings differ in capital letters.", null],
      ];
      for (const [name, vals, note, chipText] of cases) {
        const w = await world({ col: vals });
        await turn(w);
        const { page, context } = await openDash(w, dark);
        const card = cards(page).first();
        const text = flat(await card.innerText());
        expect(text, name).toContain(note);
        if (chipText) expect((await card.locator("li").allInnerTexts()).map((x: string) => x.replace(/\s+\d+$/, "")), name).toContain(chipText);
        else expect(await card.locator("li", { hasText: "\"" }).count(), "no quote when the difference is visible").toBe(0);
        await context.close();
      }
    });

    it("Merge: the pick, the answer, the change row, Version N with Undo, the rule, the widget shows one Kyiv", async () => {
      const w = await world({ city: CITY });
      await turn(w);
      const { page, context, requests } = await openDash(w, dark);
      await btn(cards(page).first(), "Merge").click();
      await page.getByText("Merged 4 spellings of “city” as “Kyiv”.").waitFor();
      const t = await logText(page);
      expect(t).toContain("Merge");
      expect(t).toContain("city · 4 spellings merged");
      expect(t, "no dash in the change row").not.toContain("—");
      expect(t).toMatch(/Version \d+/);
      expect(await btn(panel(page), "Undo").count()).toBe(1);
      expect(picks(requests)).toHaveLength(1);
      expect(picks(requests)[0]!.body).toMatchObject({ action: "merge" });
      expect((await rulesOf(w))).toHaveLength(1);
      await settle(page, 1200);
      const labels = await page.locator("[data-widget-id=by-city] .pl-bar-row__text").allInnerTexts();
      expect(labels.filter((x: string) => x === "Kyiv")).toHaveLength(1);
      expect(labels).not.toContain("kyiv");
      // the decided card has no buttons left
      expect(await cards(page).locator("button").count()).toBe(0);
      await context.close();
    });

    it("Undo sends { toVersion, undoTurn: true }, removes the rule, reads Version N · Undone, and the finding can come back", async () => {
      const w = await world({ city: CITY });
      await turn(w);
      const before = await version(w);
      const { page, context, requests } = await openDash(w, dark);
      await btn(cards(page).first(), "Merge").click();
      await page.getByText("Merged 4 spellings of “city” as “Kyiv”.").waitFor();
      await btn(panel(page), "Undo").click();
      await page.getByText(/Version \d+ · Undone/).waitFor();
      const undo = requests.find((r) => r.method === "POST" && /revert/.test(r.url));
      expect(undo?.body).toMatchObject({ toVersion: before, undoTurn: true });
      expect(await rulesOf(w)).toEqual([]);
      await settle(page, 900);
      const labels = await page.locator("[data-widget-id=by-city] .pl-bar-row__text").allInnerTexts();
      expect(labels).toContain("kyiv");
      expect(await page.locator("[data-widget-id=by-city] .pl-merged-marker").count()).toBe(0);
      await turn(w, "again");
      expect(((await lastFinding(w)) as Any).text).toContain("spellings of one value");
      await context.close();
    });

    it("Keep separate: a kept record, no version, the line “Kept “city” spellings separate.” and the group is not offered again", async () => {
      const w = await world({ city: CITY });
      await turn(w);
      const v0 = await version(w);
      const { page, context, requests } = await openDash(w, dark);
      await btn(cards(page).first(), "Keep separate").click();
      await page.getByText(/Kept .* separate\./).first().waitFor();
      expect(picks(requests)[0]!.body).toMatchObject({ action: "keep" });
      expect(await version(w)).toBe(v0);
      expect(await rulesOf(w)).toEqual([]);
      const f0 = (await thread(w)).filter((m) => m.outcome === "propose_merge").length;
      await turn(w, "again");
      expect((await thread(w)).filter((m) => m.outcome === "propose_merge").length, "not offered again").toBe(f0);
      await context.close();
    });

    it("Edit name: the field “Name shown on charts” inside the card with Cancel and Merge, no dialog; an empty name disables Merge; the rule gets the typed name", async () => {
      const w = await world({ city: CITY });
      await turn(w);
      const { page, context, requests } = await openDash(w, dark);
      const card = cards(page).first();
      await btn(card, "Edit name").click();
      const field = card.getByRole("textbox", { name: "Name shown on charts" });
      await field.waitFor();
      expect(await page.getByRole("dialog").count()).toBe(0);
      expect(await field.inputValue()).toBe("Kyiv");
      expect(await btn(card, "Cancel").count()).toBe(1);
      expect(await btn(card, "Merge").count()).toBe(1);
      await field.fill("");
      expect(await btn(card, "Merge").isDisabled()).toBe(true);
      expect(flat(await card.locator(".pl-field__line--error").innerText())).toContain("Enter a name");
      expect(await field.getAttribute("aria-invalid")).toBe("true");
      await btn(card, "Cancel").click();
      expect(flat(await card.innerText())).toContain("4 spellings → “Kyiv”");
      await btn(card, "Edit name").click();
      await card.getByRole("textbox", { name: "Name shown on charts" }).fill("Kyiv city");
      await btn(card, "Merge").click();
      await page.getByText("Merged 4 spellings of “city” as “Kyiv city”.").waitFor();
      expect(picks(requests)[0]!.body).toMatchObject({ action: "merge" });
      expect((await rulesOf(w))[0].name).toBe("Kyiv city");
      await context.close();
    });

    it("Edit name leaves the header unchanged until Merge", async () => {
      const w = await world({ city: CITY });
      await turn(w);
      const { page, context } = await openDash(w, dark);
      const card = cards(page).first();
      await btn(card, "Edit name").click();
      await card.getByRole("textbox", { name: "Name shown on charts" }).fill("Kyiv city");
      expect(flat(await card.locator(".pl-finding__title").innerText())).toBe("4 spellings → “Kyiv”");
      await context.close();
    });

    it("Three groups: three full cards each with Keep separate, Edit name and Merge, and Merge all 3; Merge all makes one version and three rules", async () => {
      const w = await world({ status: STATUS });
      await turn(w);
      const v0 = await version(w);
      const { page, context } = await openDash(w, dark);
      expect(await cards(page).count()).toBe(3);
      for (let i = 0; i < 3; i++) for (const b of ["Keep separate", "Edit name", "Merge"]) expect(await btn(cards(page).nth(i), b).count(), `card ${i} ${b}`).toBe(1);
      expect(await btn(panel(page), "Merge all 3").count()).toBe(1);
      expect(await cls(btn(panel(page), "Merge all 3"))).toMatch(/pl-button--secondary/);
      await btn(panel(page), "Merge all 3").click();
      await page.getByText("Merged 3 groups in “status”, 8 spellings in all.").waitFor();
      expect(await logText(page)).toContain("status · 3 groups merged");
      expect(await logText(page)).not.toContain("—");
      expect(await version(w)).toBe(v0 + 1);
      expect(await rulesOf(w)).toHaveLength(3);
      // a pick of several groups leaves no line on the finding, after a reload too
      await page.reload();
      await panel(page).waitFor();
      await page.getByText("Merged 3 groups in “status”, 8 spellings in all.").waitFor();
      await settle(page, 900);
      expect(await logText(page)).not.toMatch(/Merged \d+ spellings as|Kept “status”/);
      expect(await cards(page).count()).toBe(0);
      await context.close();
    });

    it("Twelve groups: compact cards with no per-group buttons, a “more groups” line, and Keep separate, Review each, Merge all 12", async () => {
      const w = await world({ kind: manyGroups(12) });
      await turn(w);
      const { page, context } = await openDash(w, dark);
      const shown = await cards(page).count();
      expect(shown).toBeGreaterThan(0);
      expect(shown).toBeLessThan(12);
      expect(await cards(page).locator("button").count()).toBe(0);
      const t = await logText(page);
      const m = t.match(/(\d+) more groups · (\d+) rows to change/);
      expect(m, t).not.toBeNull();
      const k = Number(m![1]);
      expect(k + shown).toBe(12);
      expect(Number(m![2]), "the smallest groups fit last: 1 + ... + k rows").toBe((k * (k + 1)) / 2);
      // sorted by the rows that change, the largest first: cat1 has the most
      expect(flat(await cards(page).first().innerText())).toContain("“cat1”");
      const actions = panel(page).locator(".pl-finding__actions, [role=group][aria-label=Actions]").last();
      expect((await actions.getByRole("button").allInnerTexts()).map(flat)).toEqual(["Keep separate", "Review each", "Merge all 12"]);
      await context.close();
    });

    it("Forty-seven groups: one summary card with the count, rows and share, the three largest, “and 44 more”, a limit line, and Review top 5", async () => {
      const w = await world({ kind: manyGroups(47, 5000) });
      await turn(w);
      const total = 47 * 60 + (47 * 48) / 2;
      const all = total + 5000;
      const { page, context } = await openDash(w, dark);
      expect(await cards(page).count()).toBe(1);
      const t = flat(await cards(page).first().innerText());
      const pct = Math.round((total / all) * 100);
      expect(t).toContain(`47 groups · ${total.toLocaleString("en-US")} rows · ${pct}%`);
      expect(t).toContain("and 44 more");
      for (const name of ["cat1", "cat2", "cat3"]) expect(t).toContain(name);
      expect(t).not.toContain("cat4");
      expect(t.replace(/\s/g, "").length).toBeGreaterThan(80);
      const actions = panel(page).locator(".pl-finding__actions, [role=group][aria-label=Actions]").last();
      expect((await actions.getByRole("button").allInnerTexts()).map(flat)).toEqual(["Keep separate", "Review top 5", "Merge all 47"]);
      await context.close();
    });

    it("Review top 5: one full card at a time, quiet lines, then “42 groups left” with Merge the rest and Keep separate; four versions; a reload keeps it", async () => {
      const w = await world({ kind: manyGroups(47, 5000) });
      await turn(w);
      const v0 = await version(w);
      const { page, context } = await openDash(w, dark);
      await btn(panel(page), "Review top 5").click();
      await settle(page, 900);
      expect(await cards(page).count()).toBe(1);
      const first = cards(page).last();
      expect(flat(await first.innerText())).toContain("“cat1”");
      for (const b of ["Keep separate", "Edit name", "Merge"]) expect(await btn(first, b).count()).toBe(1);
      await btn(first, "Merge").click();
      await page.getByText("Merged 2 spellings as “cat1”.").waitFor();
      await settle(page, 700);
      expect(flat(await cards(page).last().innerText())).toContain("“cat2”");
      await btn(cards(page).last(), "Keep separate").click();
      await page.getByText("“cat2” · 2 spellings · kept separate").waitFor();
      await settle(page, 700);
      // a reload in the middle: the same lines and the same pending card
      await page.reload();
      await panel(page).waitFor();
      await settle(page, 900);
      expect(await logText(page)).toContain("Merged 2 spellings as “cat1”.");
      expect(await logText(page)).toContain("“cat2” · 2 spellings · kept separate");
      expect(flat(await cards(page).last().innerText())).toContain("“cat3”");
      for (const k of [3, 4, 5]) {
        expect(flat(await cards(page).last().innerText())).toContain(`“cat${k}”`);
        await btn(cards(page).last(), "Merge").click();
        await settle(page, 900);
      }
      const left = 47 - 5;
      const rows = (left * (left + 1)) / 2;
      await page.getByText(`${left} groups left, ${rows} rows to change`).waitFor();
      const lastActions = panel(page).locator(".pl-finding__actions, [role=group][aria-label=Actions]").last();
      expect((await lastActions.getByRole("button").allInnerTexts()).map(flat)).toEqual(["Keep separate", "Merge the rest"]);
      expect(await version(w)).toBe(v0 + 4);
      expect(await rulesOf(w)).toHaveLength(4);
      // Merge the rest adds no line for the rest; the lines of the groups decided one at a time stay
      await btn(lastActions, "Merge the rest").click();
      await page.getByText(`Merged ${left} groups in “kind”`).waitFor();
      await page.reload();
      await panel(page).waitFor();
      await page.getByText(`Merged ${left} groups in “kind”`).waitFor();
      await settle(page, 900);
      const after = await logText(page);
      expect(after.match(/Merged 2 spellings as “cat\d+”\./g)).toHaveLength(4);
      expect(after.match(/“cat2” · 2 spellings · kept separate/g)).toHaveLength(1);
      await context.close();
    });

    it("Review each ends with the last group", async () => {
      const w = await world({ kind: manyGroups(5) });
      await turn(w);
      const { page, context } = await openDash(w, dark);
      await btn(panel(page), "Review each").click();
      for (let k = 1; k <= 5; k++) {
        await settle(page, 900);
        expect(flat(await cards(page).last().innerText())).toContain(`“cat${k}”`);
        await btn(cards(page).last(), "Merge").click();
      }
      await settle(page, 1200);
      expect(await rulesOf(w)).toHaveLength(5);
      expect(await panel(page).locator(".pl-finding__actions button").count(), "no button after the last group").toBe(0);
      await context.close();
    });

    it("409 finding_decided: the second editor presses Merge after the first and sees the first's result", async () => {
      const w = await world({ city: CITY });
      await turn(w);
      const a = await openDash(w, dark);
      const b = await openDash(w, dark, { token: editorToken });
      await btn(cards(a.page).first(), "Merge").click();
      await a.page.getByText("Merged 4 spellings of “city” as “Kyiv”.").waitFor();
      const resp = b.page.waitForResponse((r: Any) => r.url().endsWith("/chat/finding"));
      await btn(cards(b.page).first(), "Merge").click();
      expect((await resp).status()).toBe(409);
      await b.page.getByText("Merged 4 spellings of “city” as “Kyiv”.").first().waitFor({ timeout: 8000 });
      expect(await rulesOf(w)).toHaveLength(1);
      await a.context.close();
      await b.context.close();
    });

    it("A new spelling of a merged value: the text, Keep separate and Add to “Kyiv”, one added version", async () => {
      const w = await mergedWorld();
      await admin(`INSERT INTO ${w.schema}.t VALUES (900, 'KYIV ', 1), (901, 'KYIV ', 2), (902, 'KYIV ', 3)`, "pa_src");
      await clean();
      await turn(w, "again");
      const f = await lastFinding(w);
      expect(f.text).toBe("Your rule for “city” still applies. 1 new spelling appeared: “KYIV ” (3 rows)");
      const v0 = await version(w);
      const { page, context } = await openDash(w, dark);
      const card = cards(page).last();
      expect((await card.getByRole("button").allInnerTexts()).map(flat)).toEqual(["Keep separate", "Add to “Kyiv”"]);
      expect(flat(await card.innerText())).toContain("1 new spelling → “Kyiv”");
      await btn(card, "Add to “Kyiv”").click();
      await page.getByText("Added 1 spelling to “Kyiv”.").first().waitFor();
      expect(await version(w)).toBe(v0 + 1);
      expect((await rulesOf(w))[0].values).toHaveLength(5);
      await context.close();
    });

    it("A merge by hand: “treat Kiev and Київ as Kyiv” gives a one-group card and no rule until Merge", async () => {
      const w = await world({ city: CITY });
      const { page, context } = await openDash(w, dark);
      s.script(MSG as never);
      await send(page, "treat Kiev and Київ as Kyiv");
      await cards(page).first().waitFor({ timeout: 15000 });
      const card = cards(page).first();
      const t = flat(await card.innerText());
      expect(t).toContain("2 spellings → “Kyiv”");
      expect((await card.locator("li").allInnerTexts()).map(flat).sort()).toEqual(["Kiev 4", "Київ 6"]);
      expect((await card.getByRole("button").allInnerTexts()).map(flat)).toEqual(["Keep separate", "Edit name", "Merge"]);
      expect(await rulesOf(w)).toEqual([]);
      await btn(card, "Merge").click();
      await page.getByText(/Merged 2 spellings of “city” as “Kyiv”\./).waitFor();
      expect(await rulesOf(w)).toHaveLength(1);
      await context.close();
    });

    it("A reply about merging is the code's text, never the model's claim", async () => {
      const w = await world({ city: ["Kyiv", "Lviv", "Odesa", "Kharkiv"] });
      const { page, context } = await openDash(w, dark);
      s.script([json({ outcome: "message", text: "Merged the spelling variants of Kyiv." })] as never);
      await send(page, "remove duplicates");
      await page.getByText(/I can’t merge values like that yet\./).waitFor({ timeout: 15000 });
      expect(await logText(page)).not.toContain("Merged the spelling variants");
      await context.close();
    });
  });

  /* ======================= merged-value-marker ======================= */
  describe(`[${T}] merged-value-marker`, () => {
    const marker = (loc: Any) => loc.locator("button.pl-merged-marker");
    it("a bar chart, a KPI title, table cells and filter options carry the marker; a widget that does not read the column has none", async () => {
      const w = await mergedWorld({ city: CITY }, { widgets: markerWidgets, title: "Marker board" });
      const { page, context } = await openDash(w, dark);
      const sh = (id: string) => page.locator(`[data-widget-id=${id}]`);
      // bar chart: after the category label, none under the chart, no caption of 16 Nov
      const kyivRow = sh("by-city").locator(".pl-bar-row", { hasText: "Kyiv" }).filter({ has: page.locator(".pl-bar-row__text", { hasText: /^Kyiv$/ }) });
      expect(await marker(kyivRow).count()).toBe(1);
      expect(await marker(sh("by-city").locator(".pl-bar-row", { hasText: "Lviv" })).count()).toBe(0);
      expect(await marker(kyivRow).getAttribute("aria-label")).toBe("Merged from 4 spellings");
      expect(await marker(kyivRow).getAttribute("aria-expanded")).toBe("false");
      expect(await page.getByText(/4 spellings of Kyiv merged/).count()).toBe(0);
      const textBox = await rect(kyivRow.locator(".pl-bar-row__text"));
      const mBox = await rect(marker(kyivRow));
      expect(mBox.left, "after the label").toBeGreaterThanOrEqual(textBox.right - 1);
      expect(mBox.width).toBeGreaterThanOrEqual(14);
      expect(mBox.width).toBeLessThanOrEqual(34);
      // KPI: next to the title
      expect(await marker(sh("kpi")).count()).toBe(1);
      expect(await sh("kpi").locator(".pl-shell__title-row h2, .pl-shell__title-row").count()).toBeGreaterThan(0);
      expect(await marker(sh("other")).count()).toBe(0);
      // table: the cells whose text is the rule's name carry it, the others do not
      // canvas-table-windowing (#1204): only the rows in view are in the page (two aria-hidden spacers aside), so walk the drawn rows at the top and again at the end
      const rows = sh("tbl").locator("tbody tr:not([aria-hidden])");
      const reg = sh("tbl").locator('[role="region"][tabindex="0"]').first();
      let seen = 0;
      for (const at of ["top", "end"]) {
        await reg.evaluate((el: HTMLElement, a: string) => { el.scrollTop = a === "end" ? el.scrollHeight : 0; }, at);
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
        const nRows = await rows.count();
        expect(nRows).toBeGreaterThan(5);
        seen += nRows;
        for (let i = 0; i < nRows; i++) {
          const cell = rows.nth(i).locator("td").first();
          const text = flat(await cell.locator(".pl-td__text").innerText());
          expect(await marker(cell).count(), `cell ${i} "${text}" (${at})`).toBe(text === "Kyiv" ? 1 : 0);
        }
      }
      expect(seen).toBeGreaterThan(10);
      await context.close();
    });

    it("a filter's options carry the marker", async () => {
      const w = await mergedWorld({ city: CITY }, { widgets: markerWidgets, title: "Marker board" });
      const { page, context } = await openDash(w, dark);
      const trigger = page.getByRole("combobox", { name: "City" });
      await trigger.click();
      const opt = page.getByRole("option", { name: /Kyiv/ }).first();
      await opt.waitFor();
      expect(await marker(page.getByRole("option", { name: /Lviv/ }).first()).count()).toBe(0);
      expect(await marker(opt).count(), "the option Kyiv carries the marker").toBe(1);
      expect(await page.getByRole("option", { name: /Kyiv.*Merged from 4 spellings/ }).count(), "the option's accessible name has the hidden text").toBe(1);
      await context.close();
    });

    it("a filter's chosen value carries the marker", async () => {
      const w = await mergedWorld({ city: CITY }, { widgets: markerWidgets, title: "Marker board" });
      const { page, context } = await openDash(w, dark);
      await page.getByRole("combobox", { name: "City" }).click();
      await page.getByRole("option", { name: /Kyiv/ }).first().click();
      await settle(page, 800);
      expect(await marker(page.locator(".pl-filter").first()).count(), "the chosen value shows the marker").toBe(1);
      await context.close();
    });

    it("the popover lists the spellings with quotes for an invisible difference, and the note", async () => {
      const w = await mergedWorld({ city: CITY }, { widgets: markerWidgets, title: "Marker board" });
      const { page, context } = await openDash(w, dark);
      await marker(page.locator("[data-widget-id=by-city]")).first().click();
      const pop = page.locator(".pl-popover[popover]").first();
      await pop.waitFor();
      expect(await marker(page.locator("[data-widget-id=by-city]")).first().getAttribute("aria-expanded")).toBe("true");
      const t = flat(await pop.innerText());
      expect(t.startsWith("Merged from 4 spellings")).toBe(true);
      expect((await pop.locator("li").allInnerTexts()).map(flat)).toEqual(["Kyiv 5 rows", "kyiv 3 rows", "KYIV 2 rows", "\"Kyiv \" 1 row"]);
      expect(t.endsWith("Merged by you"), t).toBe(true);
      expect(t).not.toMatch(/Your decision|Up to 5 shown|Full list/);
      expect(await pop.locator("li").first().locator("span").first().evaluate((e: HTMLElement) => getComputedStyle(e).fontFamily)).toMatch(/mono|menlo|consolas|courier/i);
      await context.close();
    });

    it("the popover is in the top layer and not clipped by its widget; it opens above the marker when there is no room below", async () => {
      const w = await mergedWorld({ city: CITY }, { widgets: markerWidgets, title: "Marker board" });
      const { page, context } = await openDash(w, dark, { height: 560 });
      const m = marker(page.locator("[data-widget-id=by-city]")).first();
      await m.scrollIntoViewIfNeeded();
      await m.click();
      const pop = page.locator(".pl-popover[popover]").first();
      await pop.waitFor();
      await settle(page, 300);
      const info = await pop.evaluate((e: HTMLElement) => {
        const r = e.getBoundingClientRect();
        const c = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { open: e.matches(":popover-open"), left: r.left, right: r.right, top: r.top, bottom: r.bottom, hit: !!c && e.contains(c), vh: innerHeight, vw: innerWidth };
      });
      expect(info.open, "placed in the top layer").toBe(true);
      expect(info.hit, "not covered or clipped").toBe(true);
      expect(info.left).toBeGreaterThanOrEqual(7);
      expect(info.top).toBeGreaterThanOrEqual(7);
      expect(info.right).toBeLessThanOrEqual(info.vw - 7);
      expect(info.bottom).toBeLessThanOrEqual(info.vh - 7);
      const mb = await rect(m);
      const pb = await rect(pop);
      const gap = pb.top >= mb.bottom ? pb.top - mb.bottom : mb.top - pb.bottom;
      expect(gap, "space-1 between the marker and the popover").toBeGreaterThanOrEqual(2);
      expect(gap).toBeLessThanOrEqual(8);
      await context.close();
      // a marker low in the window: the popover goes above it
      const low = await openDash(w, dark, { height: 470 });
      const m2 = marker(low.page.locator("[data-widget-id=by-city]")).first();
      await low.page.evaluate(() => { const b = document.querySelector("[data-widget-id=by-city] .pl-merged-marker")!; b.scrollIntoView({ block: "end" }); });
      const mr = await rect(m2);
      await m2.click();
      const p2 = await rect(low.page.locator(".pl-popover[popover]").first());
      if (mr.bottom + p2.height + 12 > 470) expect(p2.bottom, "above the marker").toBeLessThanOrEqual(mr.top + 1);
      expect(p2.top).toBeGreaterThanOrEqual(7);
      await low.context.close();
    });

    it("keyboard: Tab to the marker, Enter opens, Escape closes and returns focus to it; a second press closes; blur closes", async () => {
      const w = await mergedWorld({ city: CITY }, { widgets: markerWidgets, title: "Marker board" });
      const { page, context } = await openDash(w, dark);
      const target = marker(page.locator("[data-widget-id=by-city]")).first();
      let reached = false;
      await page.locator("main h1").first().focus();
      for (let i = 0; i < 120 && !reached; i++) {
        await page.keyboard.press("Tab");
        reached = await page.evaluate(() => document.activeElement?.matches("[data-widget-id=by-city] button.pl-merged-marker") ?? false);
      }
      expect(reached, "the marker is in the tab order").toBe(true);
      await page.keyboard.press("Enter");
      await page.locator(".pl-popover[popover]").first().waitFor();
      expect(await target.getAttribute("aria-expanded")).toBe("true");
      await page.keyboard.press("Escape");
      await page.locator(".pl-popover[popover]").first().waitFor({ state: "detached", timeout: 3000 }).catch(() => undefined);
      expect(await page.locator(".pl-popover[popover]:popover-open").count()).toBe(0);
      expect(await target.getAttribute("aria-expanded")).toBe("false");
      expect(await page.evaluate(() => document.activeElement?.matches("[data-widget-id=by-city] button.pl-merged-marker"))).toBe(true);
      // a second press closes
      await page.keyboard.press("Enter");
      await page.locator(".pl-popover[popover]").first().waitFor();
      await page.keyboard.press("Enter");
      await settle(page, 300);
      expect(await target.getAttribute("aria-expanded")).toBe("false");
      // hover opens
      await page.mouse.move(5, 5);
      await target.hover();
      await page.locator(".pl-popover[popover]").first().waitFor({ timeout: 3000 });
      // blur closes
      await target.focus();
      await page.locator("main h1").first().focus();
      await page.mouse.move(5, 300);
      await settle(page, 400);
      expect(await page.locator(".pl-popover[popover]:popover-open").count()).toBe(0);
      await context.close();
    });

    it("seven spellings: five largest and “and 2 more”, the title reads 7", async () => {
      const seven = [...rep("Kyiv", 9), ...rep("kyiv", 8), ...rep("KYIV", 7), ...rep("Kyiv ", 6), ...rep("kYiv", 5), ...rep(" Kyiv", 4), ...rep("KYiv", 3), "Lviv", "Odesa"];
      const w = await mergedWorld({ city: seven }, { widgets: markerWidgets, title: "Marker board" });
      expect((await rulesOf(w))[0].values).toHaveLength(7);
      const { page, context } = await openDash(w, dark);
      await marker(page.locator("[data-widget-id=by-city]")).first().click();
      const pop = page.locator(".pl-popover[popover]").first();
      await pop.waitFor();
      const t = flat(await pop.innerText());
      expect(t.startsWith("Merged from 7 spellings")).toBe(true);
      expect(await pop.locator("li").count()).toBe(5);
      expect(t).toContain("and 2 more");
      expect(t).toMatch(/Merged by you\. Full list in Value rules\.?$/);
      // "Value rules" is a link to the source's list
      await pop.getByRole("link", { name: "Value rules" }).click();
      await page.waitForFunction(() => location.hash.startsWith("#/sources/"));
      await page.getByRole("heading", { name: "Value rules" }).waitFor();
      await context.close();
    });

    it("Merged by <name> for another person", async () => {
      const w = await world({ city: CITY }, { widgets: markerWidgets, title: "Marker board" });
      await turn(w);
      const f = await lastFinding(w);
      expect((await s.api("POST", `/api/v1/dashboards/${w.dash}/chat/finding`, { messageId: f.id, action: "merge" }, { token: editorToken })).status).toBe(200);
      const actor = (await rulesOf(w))[0].actor.label as string;
      expect(actor).toBeTruthy();
      const { page, context } = await openDash(w, dark);
      await marker(page.locator("[data-widget-id=by-city]")).first().click();
      const pop = page.locator(".pl-popover[popover]").first();
      await pop.waitFor();
      expect(flat(await pop.innerText()).endsWith(`Merged by ${actor}`)).toBe(true);
      await context.close();
    });

    it("a renamed value: “Renamed from <largest spelling>” and “Renamed by you”", async () => {
      const w = await mergedWorld({ city: CITY }, { widgets: markerWidgets, title: "Marker board" });
      const [r] = await rulesOf(w);
      expect((await s.api("PATCH", `/api/v1/sources/${w.src}/value-rules/${r.id}`, { name: "Kyiv city" })).status).toBe(200);
      const { page, context } = await openDash(w, dark);
      await marker(page.locator("[data-widget-id=by-city]")).first().click();
      const pop = page.locator(".pl-popover[popover]").first();
      await pop.waitFor();
      const t = flat(await pop.innerText());
      expect(t.startsWith("Renamed from Kyiv"), t).toBe(true);
      expect(t.endsWith("Renamed by you"), t).toBe(true);
      expect((await pop.locator("li").allInnerTexts()).map(flat)).toEqual(["Kyiv 5 rows", "kyiv 3 rows", "KYIV 2 rows", "\"Kyiv \" 1 row"]);
      await context.close();
    });

    it("reduced motion: the popover appears with no animation", async () => {
      const w = await mergedWorld({ city: CITY }, { widgets: markerWidgets, title: "Marker board" });
      const { page, context } = await openDash(w, dark, { reduced: true });
      await marker(page.locator("[data-widget-id=by-city]")).first().click();
      const pop = page.locator(".pl-popover[popover]").first();
      await pop.waitFor();
      // no movement: the transform stays none through the first frames (a fade is not movement)
      const tr = await pop.evaluate(() => new Promise<string[]>((res) => { const out: string[] = []; const e = document.querySelector(".pl-popover[popover]")!; let i = 0; const f = () => { out.push(getComputedStyle(e).transform); if (++i < 12) requestAnimationFrame(f); else res(out); }; f(); }));
      expect([...new Set(tr)]).toEqual(["none"]);
      await context.close();
    });

    it("markers are present at the first paint of the labels (the bar rows and the table cells)", async () => {
      const w = await mergedWorld({ city: CITY }, { widgets: markerWidgets, title: "Marker board" });
      // a loop that samples at every animation frame (what is painted): a row labelled Kyiv without a marker, a marker on another label
      const init = `window.__bad = []; window.__undo = []; const tick = () => {
        for (const row of document.querySelectorAll('[data-widget-id=by-city] .pl-bar-row')) {
          const t = row.querySelector('.pl-bar-row__text')?.textContent;
          if (t === 'Kyiv' && !row.querySelector('.pl-merged-marker')) window.__bad.push('row without marker');
          if (t !== 'Kyiv' && row.querySelector('.pl-merged-marker')) window.__bad.push('marker on ' + t);
        }
        for (const td of document.querySelectorAll('[data-widget-id=tbl] td.pl-td--text')) {
          const t = td.querySelector('.pl-td__text')?.textContent;
          if (t === 'Kyiv' && !td.querySelector('.pl-merged-marker')) window.__bad.push('cell without marker');
        }
        if (window.__watchUndo) {
          const raw = [...document.querySelectorAll('[data-widget-id=by-city] .pl-bar-row__text')].some((e) => ['kyiv', 'KYIV'].includes(e.textContent));
          const mk = document.querySelectorAll('[data-widget-id=by-city] .pl-merged-marker').length;
          if (raw && mk) window.__undo.push('frame ' + Math.round(performance.now()) + ': ' + [...document.querySelectorAll('[data-widget-id=by-city] .pl-bar-row__text')].map((e) => e.textContent).join('|') + ' markers=' + mk);
        }
        requestAnimationFrame(tick);
      }; requestAnimationFrame(tick);`;
      const { page, context } = await openDash(w, dark, { init });
      expect(await page.locator("[data-widget-id=by-city] .pl-merged-marker").count()).toBe(1);
      expect(await page.locator("[data-widget-id=by-city] .pl-merged-marker").count()).toBe(1);
      expect(await page.evaluate(() => (window as Any).__bad), "no frame with a merged label and no marker").toEqual([]);
      await context.close();
    });

    it("the marker leaves in the same paint as the merged label after Undo", async () => {
      const w = await mergedWorld({ city: CITY }, { widgets: markerWidgets, title: "Marker board" });
      // a loop that samples at every animation frame (what is painted): a row labelled Kyiv without a marker, a marker on another label
      const init = `window.__bad = []; window.__undo = []; const tick = () => {
        for (const row of document.querySelectorAll('[data-widget-id=by-city] .pl-bar-row')) {
          const t = row.querySelector('.pl-bar-row__text')?.textContent;
          if (t === 'Kyiv' && !row.querySelector('.pl-merged-marker')) window.__bad.push('row without marker');
          if (t !== 'Kyiv' && row.querySelector('.pl-merged-marker')) window.__bad.push('marker on ' + t);
        }
        for (const td of document.querySelectorAll('[data-widget-id=tbl] td.pl-td--text')) {
          const t = td.querySelector('.pl-td__text')?.textContent;
          if (t === 'Kyiv' && !td.querySelector('.pl-merged-marker')) window.__bad.push('cell without marker');
        }
        if (window.__watchUndo) {
          const raw = [...document.querySelectorAll('[data-widget-id=by-city] .pl-bar-row__text')].some((e) => ['kyiv', 'KYIV'].includes(e.textContent));
          const mk = document.querySelectorAll('[data-widget-id=by-city] .pl-merged-marker').length;
          if (raw && mk) window.__undo.push('frame ' + Math.round(performance.now()) + ': ' + [...document.querySelectorAll('[data-widget-id=by-city] .pl-bar-row__text')].map((e) => e.textContent).join('|') + ' markers=' + mk);
        }
        requestAnimationFrame(tick);
      }; requestAnimationFrame(tick);`;
      const { page, context } = await openDash(w, dark, { init });
      // Undo in the chat of the same page
      await page.evaluate(() => { (window as Any).__watchUndo = true; });
      await btn(panel(page), "Undo").click();
      await page.getByText(/Version \d+ · Undone/).waitFor();
      await settle(page, 1500);
      expect(await page.locator("[data-widget-id=by-city] .pl-merged-marker").count()).toBe(0);
      expect(await page.evaluate(() => (window as Any).__undo), "the marker never outlives the merged data").toEqual([]);
      expect(await page.locator("[data-widget-id=tbl] .pl-merged-marker, [data-widget-id=kpi] .pl-merged-marker").count()).toBe(0);
      await context.close();
    });

    it("a viewer sees the marker and the popover", async () => {
      const w = await mergedWorld({ city: CITY }, { widgets: markerWidgets, title: "Marker board" });
      const { page, context } = await openDash(w, dark, { token: viewerToken });
      const m = marker(page.locator("[data-widget-id=by-city]")).first();
      await m.click();
      await page.locator(".pl-popover[popover]").first().waitFor();
      expect(await page.locator(".pl-popover[popover] li").count()).toBe(4);
      await context.close();
    });
  });

  /* ======================= widget-inspector ======================= */
  describe(`[${T}] widget-inspector: Choices rule rows`, () => {
    const choices = (page: Any, title: string) => page.getByRole("complementary", { name: title }).locator("ul.choices__list > li");
    const openQuery = async (page: Any, title: string) => {
      await page.getByRole("button", { name: `Show query for ${title}`, exact: true }).click();
      await page.getByRole("complementary", { name: title }).waitFor();
      await settle(page, 600);
    };
    it("the rule row is first: its text, the source You, Undo; the old assumption stays below, not struck out", async () => {
      const w = await mergedWorld({ city: CITY }, { widgets: markerWidgets, title: "Marker board" });
      const { page, context } = await openDash(w, dark);
      await openQuery(page, "Kyiv orders");
      const rows = choices(page, "Kyiv orders");
      expect(await rows.count()).toBeGreaterThanOrEqual(3);
      const first = rows.first();
      expect(flat(await first.innerText())).toContain("“city”: 4 spellings merged as “Kyiv”.");
      expect(await first.locator(".pl-choice-source").innerText()).toContain("You");
      expect(await first.getByRole("button", { name: /^Undo/ }).count()).toBe(1);
      expect(flat(await rows.nth(1).innerText())).toContain("City names are used as stored");
      const deco = await rows.nth(1).evaluate((e: HTMLElement) => { const c = getComputedStyle(e); return c.textDecorationLine + " " + getComputedStyle(e.querySelector("span")!).textDecorationLine; });
      expect(deco).not.toContain("line-through");
      // the look of the list: one sunken box with dividers and no border (designer-answers-1280)
      const ul = page.getByRole("complementary", { name: "Kyiv orders" }).locator("ul.choices__list");
      const look = await ul.evaluate((e: HTMLElement) => { const c = getComputedStyle(e); return { bw: c.borderTopWidth, r: c.borderRadius }; });
      expect(look.bw).toBe("0px");
      expect(await rows.nth(1).evaluate((e: HTMLElement) => getComputedStyle(e).borderTopWidth), "the dividers stay").toBe("1px");
      await context.close();
    });

    it("Undo of a row with one rule asks first (the Remove rule dialog), Cancel focused; confirmed, the rule goes", async () => {
      const w = await mergedWorld({ city: CITY }, { widgets: markerWidgets, title: "Marker board" });
      const { page, context, requests } = await openDash(w, dark);
      await openQuery(page, "Kyiv orders");
      await choices(page, "Kyiv orders").first().getByRole("button", { name: /^Undo/ }).click();
      const dlg = page.getByRole("alertdialog", { name: "Remove the rule “Kyiv”?" });
      await dlg.waitFor();
      await settle(page, 300);
      expect(await btn(dlg, "Cancel").evaluate((e: HTMLElement) => e === document.activeElement), "Cancel is focused").toBe(true);
      expect(deletes(requests)).toHaveLength(0);
      const text = flat(await dlg.innerText());
      for (const v of ["“Kyiv”", "“kyiv”", "“KYIV”", "“Kyiv ”"]) expect(text).toContain(v);
      expect(text).toContain("will show as separate values again. The numbers will change in 1 dashboard. Your database stays as it is.");
      await btn(dlg, "Remove rule").click();
      await settle(page, 1000);
      expect(deletes(requests)).toHaveLength(1);
      expect(await rulesOf(w)).toEqual([]);
      expect(flat(await choices(page, "Kyiv orders").first().innerText())).not.toContain("spellings merged");
      await context.close();
    });

    it("Several groups: “3 groups merged, 8 spellings in all.” with Change and Undo and no Show; Change opens the list with no field open; Undo asks to separate all", async () => {
      const w = await mergedWorld({ status: STATUS }, { widgets: (key, table) => [bar(key, table, "status", 0)], title: "Status board" });
      // merge all three: the helper merged the first group only for a 3-group finding? make sure there are three rules
      if ((await rulesOf(w)).length < 3) {
        await turn(w, "again");
        const f = await lastFinding(w);
        await pick(w, { messageId: f.id, action: "merge" });
      }
      expect((await rulesOf(w)).length).toBe(3);
      const { page, context } = await openDash(w, dark);
      await openQuery(page, "By status");
      const row = choices(page, "By status").first();
      expect(flat(await row.innerText())).toContain("“status”: 3 groups merged, 8 spellings in all.");
      const names = (await row.getByRole("button").allInnerTexts()).map(flat);
      expect(names).toEqual(["Change", "Undo"]);
      await row.getByRole("button", { name: /^Undo/ }).click();
      const dlg = page.getByRole("alertdialog", { name: "Separate all 3 groups in “status”?" });
      await dlg.waitFor();
      expect(flat(await dlg.innerText())).toContain("They will show as separate values again. The numbers will change in 1 dashboard. Your database stays as it is.");
      expect(await btn(dlg, "Separate").count()).toBe(1);
      await btn(dlg, "Cancel").click();
      await dlg.waitFor({ state: "hidden" });
      expect(await rulesOf(w)).toHaveLength(3);
      await row.getByRole("button", { name: /^Change/ }).click();
      await page.waitForFunction(() => location.hash.startsWith("#/sources/"));
      await page.getByRole("heading", { name: "Value rules" }).waitFor();
      await settle(page, 600);
      const head = page.locator("section[aria-labelledby=value-rules] h3").first();
      const hb = await rect(head);
      expect(hb.top, "scrolled into view").toBeGreaterThanOrEqual(0);
      expect(hb.bottom).toBeLessThanOrEqual(900);
      expect(await page.getByRole("textbox", { name: "Name shown on charts" }).count()).toBe(0);
      // one of the three renamed
      const [r] = await rulesOf(w);
      expect((await s.api("PATCH", `/api/v1/sources/${w.src}/value-rules/${r.id}`, { name: "renamed one" })).status).toBe(200);
      await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${w.dash}`);
      await page.reload();
      await panel(page).waitFor();
      await openQuery(page, "By status");
      expect(flat(await choices(page, "By status").first().innerText())).toContain("“status”: 3 groups merged, 1 renamed");
      await choices(page, "By status").first().getByRole("button", { name: /^Undo/ }).click();
      await btn(dialog(page), "Separate").click();
      await settle(page, 1500);
      expect(await rulesOf(w)).toEqual([]);
      await context.close();
    });

    it("a widget that does not read the merged column has no rule row; a viewer sees the row with Show alone, which opens the list", async () => {
      const w = await mergedWorld({ city: CITY }, { widgets: markerWidgets, title: "Marker board" });
      const { page, context } = await openDash(w, dark, { token: viewerToken });
      await openQuery(page, "Amount total");
      expect(await page.getByRole("complementary", { name: "Amount total" }).locator("li[data-choice=value-rule]").count()).toBe(0);
      await page.getByRole("complementary", { name: "Amount total" }).getByRole("button", { name: /^Close/ }).click();
      await openQuery(page, "By city");
      const row = page.getByRole("complementary", { name: "By city" }).locator("li[data-choice=value-rule]");
      expect(flat(await row.innerText())).toContain("“city”: 4 spellings merged as “Kyiv”.");
      expect((await row.getByRole("button").allInnerTexts()).map(flat)).toEqual(["Show"]);
      await row.getByRole("button", { name: /^Show/ }).click();
      await page.waitForFunction(() => location.hash.startsWith("#/sources/"));
      await page.getByRole("heading", { name: "Value rules" }).waitFor();
      await context.close();
    });

    it("Change on a row of one rule opens the list with its name field focused", async () => {
      const w = await mergedWorld({ city: CITY }, { widgets: markerWidgets, title: "Marker board" });
      const { page, context } = await openDash(w, dark);
      await openQuery(page, "By city");
      await page.getByRole("complementary", { name: "By city" }).locator("li[data-choice=value-rule]").getByRole("button", { name: /^Change/ }).click();
      const field = page.getByRole("textbox", { name: "Name shown on charts" });
      await field.waitFor();
      await settle(page, 600);
      expect(await field.evaluate((e: HTMLElement) => e === document.activeElement)).toBe(true);
      await context.close();
    });
  });

  /* ======================= source-screens ======================= */
  describe(`[${T}] source-screens: the Value rules list and Sample values`, () => {
    const section = (page: Any) => page.locator("section[aria-labelledby=value-rules]");
    const ruleRows = (page: Any) => section(page).locator("tbody tr");
    const menu = async (page: Any, row: Any, name: string) => {
      await row.getByRole("button", { name: `Actions for ${name}`, exact: true }).click();
      const item = page.getByRole("menuitem", { name: "Remove rule" });
      await item.waitFor();
      return item;
    };
    it("Two columns: grouped by column, each rule with its spellings, Edit name and a ⋯ menu with Merge with… and Remove rule for an editor", async () => {
      const w = await world({ city: CITY, status: pad(STATUS, CITY.length, "x") }, { title: "Two cols" });
      await turn(w);
      let f = await lastFinding(w);
      expect(f.detail.column).toBe("city");
      await pick(w, { messageId: f.id, action: "merge" });
      await turn(w, "again");
      f = await lastFinding(w);
      expect(f.detail.column).toBe("status");
      await pick(w, { messageId: f.id, action: "merge", groups: [0, 1] });
      expect((await rulesOf(w)).length).toBe(3);
      const { page, context } = await open(`#/sources/${w.src}`, { dark, token: editorToken });
      await section(page).waitFor();
      const heads = (await section(page).locator("h3").allInnerTexts()).map(flat);
      expect(heads).toEqual(["t.city", "t.status"]);
      const tables = section(page).locator("table");
      expect(await tables.count()).toBe(2);
      expect((await tables.nth(0).locator("thead th").allInnerTexts()).map((x: string) => flat(x).toLowerCase()).slice(0, 2)).toEqual(["name", "spellings"]);
      expect(await tables.nth(0).locator("tbody tr").count()).toBe(1);
      expect(await tables.nth(1).locator("tbody tr").count()).toBe(2);
      expect(flat(await tables.nth(0).locator("tbody tr td").nth(1).innerText())).toBe("Kyiv 5 · kyiv 3 · KYIV 2 · \"Kyiv \" 1");
      for (let i = 0; i < 3; i++) {
        const r = ruleRows(page).nth(i);
        expect(await r.getByRole("button", { name: /^Edit name/ }).count()).toBe(1);
        expect(await r.getByRole("button", { name: /^Actions for / }).count()).toBe(1);
        expect(await r.getByRole("button", { name: /^Remove/ }).count(), "no Remove button in the row").toBe(0);
      }
      expect(await section(page).locator(".pl-t-code", { hasText: "\"Kyiv \"" }).count()).toBe(1);
      const item = await menu(page, ruleRows(page).first(), "Kyiv");
      expect((await page.getByRole("menuitem").allInnerTexts()).map(flat)).toEqual(["Merge with…", "Remove rule"]);
      expect(await page.getByRole("menu").getByRole("separator").count()).toBe(1);
      expect(await item.count()).toBe(1);
      expect((await rulesOf(w)).length, "nothing sent").toBe(3);
      // the table is as wide as its content
      const tb = await rect(tables.nth(0));
      const sb2 = await rect(section(page));
      expect(tb.width).toBeLessThan(sb2.width - 40);
      await context.close();
    });

    it("Edit name sends a PATCH with Cancel and Save; Remove rule asks first, then sends a DELETE", async () => {
      const w = await mergedWorld({ city: CITY });
      const { page, context, requests } = await open(`#/sources/${w.src}`, { dark });
      const row = ruleRows(page).first();
      await row.getByRole("button", { name: /^Edit name/ }).click();
      const field = row.getByRole("textbox", { name: "Name shown on charts" });
      await field.waitFor();
      expect(await field.evaluate((e: HTMLElement) => e === document.activeElement && !!e.closest("td") && (e.closest("td") as HTMLTableCellElement).cellIndex === 0), "focused, in the Name cell").toBe(true);
      await field.press("Escape");
      expect(await field.count()).toBe(0);
      await row.getByRole("button", { name: /^Edit name/ }).click();
      expect(await btn(row, "Cancel").count()).toBe(1);
      expect(await btn(row, "Save").count()).toBe(1);
      await btn(row, "Cancel").click();
      expect(await field.count()).toBe(0);
      await row.getByRole("button", { name: /^Edit name/ }).click();
      await row.getByRole("textbox", { name: "Name shown on charts" }).fill("Kyiv city");
      await btn(row, "Save").click();
      await section(page).getByText("Kyiv city").first().waitFor();
      expect(requests.filter((r) => r.method === "PATCH")).toHaveLength(1);
      expect(requests.find((r) => r.method === "PATCH")!.body).toEqual({ name: "Kyiv city" });
      expect((await rulesOf(w))[0].name).toBe("Kyiv city");
      await (await menu(page, ruleRows(page).first(), "Kyiv city")).click();
      const dlg = page.getByRole("alertdialog", { name: "Remove the rule “Kyiv city”?" });
      await dlg.waitFor();
      expect(flat(await dlg.innerText())).toContain("The numbers will change in 1 dashboard. Your database stays as it is.");
      expect(requests.filter((r) => r.method === "DELETE")).toHaveLength(0);
      await btn(dlg, "Cancel").click();
      await dlg.waitFor({ state: "hidden" });
      expect(requests.filter((r) => r.method === "DELETE")).toHaveLength(0);
      await (await menu(page, ruleRows(page).first(), "Kyiv city")).click();
      await btn(dlg, "Remove rule").click();
      await section(page).waitFor({ state: "detached" });
      expect(requests.filter((r) => r.method === "DELETE")).toHaveLength(1);
      expect(await rulesOf(w)).toEqual([]);
      await context.close();
    });

    it("A viewer sees the list with no Edit name and no ⋯ menu; a source with no rule has no section", async () => {
      const w = await mergedWorld({ city: CITY });
      const v = await open(`#/sources/${w.src}`, { dark, token: viewerToken });
      await section(v.page).waitFor();
      expect(flat(await section(v.page).innerText())).toContain("Kyiv");
      expect(await section(v.page).locator("button").count()).toBe(0);
      await v.context.close();
      const w2 = await world({ city: CITY });
      const { page, context } = await open(`#/sources/${w2.src}`, { dark });
      await page.getByRole("heading", { name: /Shop orders/ }).waitFor();
      await settle(page, 800);
      expect(await page.getByRole("heading", { name: "Value rules" }).count()).toBe(0);
      await context.close();
    });

    it("A rule whose column is gone is greyed, reads “column not in the file” (CSV) and has only Remove rule in its menu; the dialog of a CSV source ends with “Your file stays as it is.”", async () => {
      const csv = (body: string) => ({ raw: body, headers: { "content-type": "text/csv" } });
      const rows = CITY.map((c, i) => `${i + 1},"${c}",${i}`).join("\n");
      const up = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(`vmu-csv-${++n}`)}`, undefined, csv(`id,city,amount\n${rows}\n`));
      expect(up.status, JSON.stringify(up.body).slice(0, 200)).toBe(201);
      const src = up.body as Any;
      const d = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { version: 2, title: "Csv board", widgets: [bar(src.key, src.dataset.table, "city", 0)] } });
      expect(d.status, JSON.stringify(d.body).slice(0, 200)).toBe(201);
      const w = { dash: d.body.id, src: src.id, schema: "", key: src.key, table: src.dataset.table, widgets: ["by-city"], col: "city" } as World;
      await turn(w);
      const f = await lastFinding(w);
      expect(f).toBeDefined();
      expect((await pick(w, { messageId: f.id, action: "merge" })).status).toBe(200);
      const rep2 = await s.api("PUT", `/api/v1/sources/${src.id}/csv?affected=1`, undefined, csv("id,amount\n1,5\n2,6\n"));
      expect(rep2.status, JSON.stringify(rep2.body).slice(0, 200)).toBe(200);
      const { page, context } = await open(`#/sources/${src.id}`, { dark });
      await section(page).waitFor();
      const row = ruleRows(page).first();
      expect(flat(await row.innerText())).toContain("column not in the file");
      expect(await row.getByRole("button", { name: /^Edit name/ }).count()).toBe(0);
      const item = await menu(page, row, "Kyiv");
      expect((await page.getByRole("menuitem").allInnerTexts()).map(flat)).toEqual(["Remove rule"]);
      // for a CSV source the heading is the column name only
      expect(flat(await section(page).locator("h3").first().innerText())).toBe("city");
      const colour = await row.locator("td").first().evaluate((e: HTMLElement) => getComputedStyle(e.querySelector("span, div") ?? e).color);
      const normal = await section(page).locator("h3").first().evaluate((e: HTMLElement) => getComputedStyle(e).color);
      expect(colour, "greyed (text-muted)").not.toBe(normal);
      // an inactive rule: only the last sentence
      await item.click();
      const text = flat(await dialog(page).innerText());
      expect(text).toContain("Your file stays as it is.");
      expect(text).not.toMatch(/separate values|numbers will change/);
      await context.close();
    });

    it("Sample values: a spelling with a trailing space is in quotes in the monospace style, the others are plain", async () => {
      const w = await world({ city: ["Kyiv ", "kyiv", "lviv"] }, { widgets: (key, table) => [bar(key, table, "city", 0)] });
      expect((await s.api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: [] })).status).toBe(200);
      try {
        const { page, context } = await open(`#/sources/${w.src}`, { dark });
        await page.getByRole("switch", { name: "Show sample values" }).check();
        const cell = page.locator("tr", { hasText: "city" }).locator("td").nth(3);
        await page.waitForFunction(() => [...document.querySelectorAll("tr")].some((r) => /city/.test(r.textContent ?? "") && (r.querySelectorAll("td")[3]?.textContent ?? "").includes("lviv")));
        const t = flat(await cell.innerText());
        expect(t).toContain("\"Kyiv \"");
        expect(t).not.toMatch(/Kyiv , kyiv/);
        expect(t).toMatch(/kyiv/);
        expect(t).toMatch(/lviv/);
        expect(t).not.toMatch(/"kyiv"|"lviv"/);
        expect(await cell.locator(".pl-t-code", { hasText: "\"Kyiv \"" }).count()).toBe(1);
        expect(await cell.locator(".pl-t-code", { hasText: "lviv" }).count()).toBe(0);
        await context.close();
      } finally {
        expect((await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] })).status).toBe(200);
      }
    });
  });

  /* ======================= privacy ======================= */
  describe(`[${T}] privacy: a column hidden after the merge`, () => {
    it("shows neither its spellings nor the rule's name in the chat text or cards, for an admin, an editor and a viewer", async () => {
      const w = await mergedWorld({ city: CITY });
      const pre = await openDash(w, dark);
      expect(await logText(pre.page), "before hiding, the merge is shown").toContain("Merged 4 spellings of “city” as “Kyiv”.");
      await pre.context.close();
      expect((await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["city"] })).status).toBe(200);
      try {
        for (const [role, token] of [["admin", undefined], ["editor", editorToken], ["viewer", viewerToken]] as const) {
          const { page, context } = await open(`#/dashboards/${w.dash}`, { dark, ...(token ? { token } : {}) });
          await panel(page).waitFor();
          await settle(page, 1500);
          const html = await panel(page).getByRole("log").innerText();
          for (const secret of ["Kyiv", "kyiv", "KYIV", "Kiev", "Київ"]) expect(html, `${role}: the panel shows "${secret}"`).not.toContain(secret);
          expect(await panel(page).locator(".pl-finding li").count(), `${role}: no spelling chips`).toBe(0);
          await context.close();
        }
      } finally {
        await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
      }
    });

    it("the source's Value rules list shows no spelling for a hidden column", async () => {
      const w = await mergedWorld({ city: CITY });
      expect((await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["city"] })).status).toBe(200);
      try {
        for (const token of [undefined, viewerToken]) {
          const { page, context } = await open(`#/sources/${w.src}`, { dark, ...(token ? { token } : {}) });
          await page.getByRole("heading", { name: /Shop orders/ }).waitFor();
          await settle(page, 1000);
          const txt = flat(await page.locator("main").innerText());
          for (const secret of ["kyiv", "KYIV", "Kiev", "Київ", "\"Kyiv \""]) expect(txt).not.toContain(secret);
          await context.close();
        }
      } finally {
        await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
      }
    });
  });
}
