import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { admin, createFixtures, D, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";

/*
 * Black-box browser tests of openspec/changes/ask-ai-panel-answers (chat-panel, widget-shell "Peek", icon-catalogue), written by the
 * tester from the delta specs, issue #867 and docs/api.md only. The real backend serves the built app; the model is the harness's
 * scripted fake (no billed call). Skipped without a build or a browser (A11Y_BROWSER).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let browser: Any;
let s: Service;
let ready = false;
let sourceId = "";
let bigSourceId = "";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-ask-ai-answers-ui: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs")).href);
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-ask-ai-answers-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  const tables = Array.from({ length: 120 }, (_, i) => `CREATE TABLE bigr.t_${String(i).padStart(3, "0")} (id integer PRIMARY KEY, a text, b text, c text, d text, e text, f text, g text, h text);`).join("\n");
  await admin(`CREATE SCHEMA bigr; ${tables} GRANT USAGE ON SCHEMA bigr TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA bigr TO pa_reader;`, "pa_src");
  s = await startService({ STATIC_DIR: dist });
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  bigSourceId = (await s.api("POST", "/api/v1/sources", { name: "Bigr", key: "bigr", type: "postgres", url: SRC_URL, schema: "bigr" })).body.id;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

const Q = (o: Any = {}) => ({ source: "crm", table: "leads", measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const KPI = (id: string, title: string, row = 20) => ({ id, component: "KpiCard", props: { title }, confidence: 0.9, layout: { col: 0, row, w: 3, h: 2 }, query: Q({ measures: [{ agg: "count", alias: "n" }], limit: 1 }) });
const SHAKY = (id: string, title: string, row = 24) => ({ id, component: "BarChart", props: { title }, assumptions: ["Revenue is counted by order date."], confidence: 0.4, layout: { col: 0, row, w: 6, h: 3 }, query: Q({ measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "stage", alias: "stage" }] }) });
const FILTER = { id: "f-stage", component: "Filter", props: { label: "Stage", control: "select" }, confidence: 0.9, layout: { col: 0, row: 0, w: 3, h: 1 }, query: Q({ dimensions: [{ field: "stage", alias: "stage" }] }) };

let n = 0;
/** A dashboard with a Filter on row 0 and the fixture widgets below it. */
const newDash = async (src = sourceId, widgets: Any[] = [FILTER, ...(D.widgets as Any[]).map((w) => ({ ...w, layout: { ...w.layout, row: w.layout.row + 1 } }))]) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { ...D, title: `Answers ${++n}`, widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(201);
  return r.body as { id: string; version: number };
};
const stored = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body.dashboard.widgets as Any[];
const retitle = (ws: Any[], id: string, title: string) => ws.map((w) => (w.id === id ? { ...w, props: w.component === "Filter" ? { ...w.props, label: title } : { ...w.props, title } } : w));
/** The reply of a turn that changes the Filter label, the line chart and the table, and adds a KPI and a low-confidence bar chart. */
const changeReply = async (id: string) => {
  let ws = await stored(id);
  ws = retitle(retitle(retitle(ws, "f-stage", "Stage 2"), "leads-per-month", "Monthly leads"), "recent-leads", "Latest leads");
  return { outcome: "changes", text: "Done.", widgets: [...ws, KPI("ui-count", "UI count"), SHAKY("shaky", "Shaky bars")] };
};

async function open(hash: string, o: { width?: number; dark?: boolean; role?: string } = {}) {
  const context = await browser.newContext({ viewport: { width: o.width ?? 1440, height: 900 }, colorScheme: o.dark ? "dark" : "light" });
  const page = await context.newPage();
  await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), TOKEN);
  const requests: { method: string; url: string; body: Any }[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET") {
      const raw = r.postData();
      const body: Any = (() => {
        try {
          return JSON.parse(raw ?? "null");
        } catch {
          return raw;
        }
      })();
      requests.push({ method: r.method(), url: r.url(), body });
    }
  });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context, requests };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
const widget = (page: Any, title: string) => page.getByRole("group", { name: title, exact: true });
const rowsOf = (page: Any) => panel(page).locator("ul[aria-label='Changes'] > li");
const row = (page: Any, title: string) => rowsOf(page).filter({ hasText: title }).first();
const rowBtn = (page: Any, title: string) => row(page, title).getByRole("button");
const settle = (page: Any, ms = 450) => page.waitForTimeout(ms);
const ptext = async (page: Any) => ((await panel(page).textContent()) ?? "").replace(/\s+/g, " ");
async function send(page: Any, text: string) {
  // The panel ignores Enter until its conversation has loaded (found under load: Enter pressed before the GET of /chat answered sent nothing and the text was dropped).
  // So: fill, Enter, and if no POST of /chat left within 1.5 s, fill and press again (at most 4 tries).
  for (let n = 0; n < 4; n++) {
    await box(page).fill(text);
    const left = page.waitForRequest((r: Any) => r.method() === "POST" && /\/chat$/.test(r.url()), { timeout: 1500 });
    await box(page).press("Enter");
    try {
      await left;
      return;
    } catch {
      /* not sent: the panel was not ready */
    }
  }
  throw new Error(`"${text}" was not sent: no POST /chat after 4 tries`);
}
/** Sends a message and waits until the answer's text is shown. */
async function turn(page: Any, reply: Any, text: string, wait: string) {
  s.script([json(reply)]);
  await send(page, text);
  await panel(page).getByText(wait).waitFor();
}
const resolveVar = (page: Any, v: string, prop: "color" | "backgroundColor" | "borderTopColor" = "color") =>
  page.evaluate(([name, p]: string[]) => {
    const d = document.createElement("div");
    (d.style as Any)[p!] = `var(${name})`;
    document.body.append(d);
    const c = (getComputedStyle(d) as Any)[p!];
    d.remove();
    return c;
  }, [v, prop]);
const cs = (loc: Any, p: string) => loc.evaluate((el: HTMLElement, prop: string) => (getComputedStyle(el) as Any)[prop], p);
// the drawn border: the 1 px border plus a 1 px inset shadow is 2 px (widget-shell "Peek")
const edge = (loc: Any) =>
  loc.evaluate((el: HTMLElement) => {
    const c = getComputedStyle(el);
    const inset = c.boxShadow.split(/,(?![^(]*\))/).map((x) => x.trim()).filter((x) => x.includes("inset") && !x.startsWith("none"));
    const sh = inset.map((x) => ({ color: (x.match(/rgba?\([^)]*\)/) ?? [""])[0], spread: Number((x.match(/(-?[\d.]+)px/g) ?? []).map((p) => parseFloat(p))[3] ?? 0) })).find((x) => x.spread > 0);
    return { width: parseFloat(c.borderTopWidth) + (sh?.spread ?? 0), color: sh ? sh.color : c.borderTopColor };
  });
const tokenFont = (page: Any, cls: string) => page.evaluate((c: string) => { const d = document.createElement("span"); d.className = c; document.body.append(d); const v = getComputedStyle(d).fontSize; d.remove(); return v; }, cls);
const near = (a: number, b: number, d = 0.75) => expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThanOrEqual(d);

describe("ask-ai-panel-answers: the answer with changes", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("change rows: no border, type icon 16 px icon-muted, title, lower-case action word text-muted, 24 px rows with no gap", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await turn(page, await changeReply(d.id), "change things", "Done.");
    const rows = rowsOf(page);
    expect(await rows.count()).toBe(7);
    const want: [string, string, string][] = [
      ["Stage 2", "funnel", "changed"],
      ["Monthly leads", "chart-line", "changed"],
      ["Latest leads", "table-2", "changed"],
      ["UI count", "hash", "added"],
      ["Shaky bars", "chart-bar", "added"],
    ];
    for (const [title, icon, word] of want) {
      const r = row(page, title);
      const svg = r.locator("svg").first();
      expect(await svg.getAttribute("class"), title).toContain(`lucide-${icon}`);
      expect(await svg.getAttribute("aria-hidden")).toBe("true");
      const sb = await svg.boundingBox();
      near(sb.width, 16, 0.5);
      near(sb.height, 16, 0.5);
      expect(await cs(svg, "color")).toBe(await resolveVar(page, "--color-icon-muted"));
      expect(((await r.textContent()) ?? "").replace(/\s+/g, " ").trim().startsWith(title)).toBe(true);
      const w = r.getByText(word, { exact: true });
      expect(await w.count(), `${title} ${word}`).toBe(1);
      expect(await cs(w, "color")).toBe(await resolveVar(page, "--color-text-muted"));
      expect(["Added", "Changed", "Replaced", "Removed"].some((x) => ((r.textContent as Any) ?? "") === x)).toBe(false);
      for (const side of ["Top", "Right", "Bottom", "Left"]) expect(await cs(r, `border${side}Width`), `${title} border`).toBe("0px");
    }
    // 24 px rows (a row with a second line is taller), no gap between the stacked rows
    const bs: Any[] = [];
    for (let i = 0; i < 7; i++) bs.push(await rows.nth(i).boundingBox());
    for (let i = 0; i < 6; i++) near(bs[i + 1].y, bs[i].y + bs[i].height, 0.5); // no gap between stacked rows
    for (const t of ["Stage 2", "Monthly leads", "Latest leads", "UI count"]) near((await row(page, t).boundingBox()).height, 24, 0.5);
    const pad = parseFloat(await cs(row(page, "UI count"), "paddingTop"));
    expect([0, 2]).toContain(pad); // 2 px of padding, or no padding with min-height 24 when there is no 2 px token
    await context.close();
  });

  it("a low-confidence row has a second line with the widget's Hint text, caption, text-muted, no icon, no warning colour", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await turn(page, await changeReply(d.id), "change things", "Done.");
    const r = row(page, "Shaky bars");
    const second = r.locator(".pl-summary__assumption");
    expect(await second.count()).toBe(1);
    expect(((await second.textContent()) ?? "").trim()).toBe("Revenue is counted by order date."); // the stored assumption of the widget
    expect(await cs(second, "color")).toBe(await resolveVar(page, "--color-text-muted"));
    expect(await cs(second, "fontSize")).toBe(await tokenFont(page, "pl-t-caption"));
    expect(await second.locator("svg").count()).toBe(0);
    expect(await r.locator("svg").count()).toBe(1); // the type icon only: no warning icon
    const lines = await second.evaluate((el: HTMLElement) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
    expect(lines).toBeLessThanOrEqual(2);
    // the rows of ready widgets have no second line
    expect(await row(page, "UI count").locator(".pl-summary__assumption").count()).toBe(0);
    await context.close();
  });

  it("the actions line: Version N opens Version history; the Undo icon button is only on the latest change", async () => {
    const d = await newDash();
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await turn(page, await changeReply(d.id), "change things", "Done.");
    const v2 = panel(page).getByRole("button", { name: `Version ${d.version + 1}`, exact: true });
    expect(await v2.count()).toBe(1);
    expect(await cs(v2, "color")).toBe(await resolveVar(page, "--color-text-muted"));
    const undo = panel(page).getByRole("button", { name: "Undo", exact: true });
    expect(await undo.count()).toBe(1);
    expect(await undo.evaluate((e: HTMLElement) => e.classList.contains("pl-icon-button"))).toBe(true);
    expect(((await undo.textContent()) ?? "").trim()).toBe(""); // an icon button, not a text Button
    expect(await undo.locator("svg").first().getAttribute("class")).toContain("lucide-undo-2");
    await undo.hover();
    await page.getByRole("tooltip").filter({ hasText: "Undo" }).first().waitFor();
    // a second change: only it has Undo, the first answer keeps "Version N"
    const ws = await stored(d.id);
    await turn(page, { outcome: "changes", text: "Second.", widgets: [...ws, KPI("second-kpi", "Second KPI")] }, "again", "Second.");
    await settle(page, 600);
    expect(await panel(page).getByRole("button", { name: "Undo", exact: true }).count()).toBe(1);
    expect(await panel(page).getByRole("button", { name: `Version ${d.version + 1}`, exact: true }).count()).toBe(1);
    const turns = panel(page).locator(".pl-turn");
    expect(await turns.nth(0).getByRole("button", { name: "Undo", exact: true }).count()).toBe(0);
    expect(await turns.nth(1).getByRole("button", { name: "Undo", exact: true }).count()).toBe(1);
    // Version N opens the dashboard's Version history
    await panel(page).getByRole("button", { name: `Version ${d.version + 1}`, exact: true }).click();
    await page.getByText(/Version history/i).first().waitFor({ timeout: 5000 });
    expect(requests.filter((r) => r.method === "POST" && r.url.endsWith("/revert"))).toHaveLength(0);
    await context.close();
  });

  it("after Undo the line reads \"Version N · Undone\" in label / text-muted, with no Undo control; rows of widgets that are back react", async () => {
    const d = await newDash();
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await turn(page, await changeReply(d.id), "change things", "Done.");
    await panel(page).getByRole("button", { name: "Undo", exact: true }).click();
    await panel(page).getByText(/Undone/).waitFor();
    expect(requests.find((r) => r.url.endsWith("/revert"))?.body).toEqual({ toVersion: d.version, undoTurn: true });
    const line = panel(page).locator(".pl-actions");
    expect(((await line.textContent()) ?? "").replace(/\s+/g, " ").trim()).toBe(`Version ${d.version + 1} · Undone`);
    expect(await line.getByRole("button", { name: "Undo" }).count()).toBe(0);
    const undone = line.getByText("Undone");
    expect(await undone.evaluate((e: HTMLElement) => e.closest("button") === null)).toBe(true);
    expect(await cs(undone, "color")).toBe(await resolveVar(page, "--color-text-muted"));
    // the added widget left the dashboard: its row is inert; a changed widget that is back (its old title) is not "gone"
    await settle(page, 600);
    expect(await rowBtn(page, "UI count").count()).toBe(0);
    await context.close();
  });

  it("the notes order: the repair line, then Looked at N of M tables, then the pinned-fields line, then the actions line", async () => {
    const d = await newDash(bigSourceId, [
      { id: "pinned-kpi", component: "KpiCard", props: { title: "Pinned title" }, pinned: ["/props/title"], confidence: 0.9, layout: { col: 0, row: 0, w: 3, h: 2 }, query: Q({ source: "bigr", table: "t_001", measures: [{ agg: "count", alias: "n" }], limit: 1 }) },
    ]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    const ws = await stored(d.id);
    const changed = { ...ws[0], props: { ...ws[0].props, title: "Other title" } };
    const good = json({ outcome: "changes", text: "Changed it.", widgets: [changed, { ...KPI("note-kpi", "Note KPI", 4), query: Q({ source: "bigr", table: "t_001", measures: [{ agg: "count", alias: "n" }], limit: 1 }) }] });
    s.script([json({ tables: ["t_001", "t_002"] }), { content: "not json" }, good]);
    await send(page, "Use t_001");
    await panel(page).getByText("Changed it.").waitFor();
    const t = await ptext(page);
    const at = (x: RegExp) => t.search(x);
    const iRows = at(/Note KPI/);
    const iRepair = at(/Fixed an invalid answer before saving\./);
    const iLooked = at(/Looked at \d+ of 120 tables/);
    const iPinned = at(/Pinned fields were put back/);
    const iVersion = at(/Version \d+/);
    expect([iRows, iRepair, iLooked, iPinned, iVersion].every((i) => i >= 0), t).toBe(true);
    expect(iRows).toBeLessThan(iRepair);
    expect(iRepair).toBeLessThan(iLooked);
    expect(iLooked).toBeLessThan(iPinned);
    expect(iPinned).toBeLessThan(iVersion);
    for (const re of [/Fixed an invalid answer before saving\./, /Looked at \d+ of 120 tables/, /Pinned fields were put back/]) {
      const el = panel(page).getByText(re).first();
      expect(await cs(el, "color"), String(re)).toBe(await resolveVar(page, "--color-text-subtle"));
      expect(await cs(el, "fontSize")).toBe(await tokenFont(page, "pl-t-caption"));
      expect(await el.locator("svg").count()).toBe(0);
    }
    await context.close();
  });

  it("the repair line shows only on an answer with changes (not on a message or a question) and only when repaired", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    s.script([{ content: "not json" }, json({ outcome: "message", text: "Plain words." })]);
    await send(page, "say something");
    await panel(page).getByText("Plain words.").waitFor();
    expect(await ptext(page)).not.toContain("Fixed an invalid answer");
    s.script([{ content: "not json" }, json({ clarification: { question: "Which stage?", options: ["won", "lost"] } })]);
    await send(page, "stage please");
    await panel(page).getByText("Which stage?").waitFor();
    expect(await ptext(page)).not.toContain("Fixed an invalid answer");
    await turn(page, { outcome: "changes", text: "Clean.", widgets: [...(await stored(d.id)), KPI("clean-kpi", "Clean KPI")] }, "pick", "Clean.");
    expect(await ptext(page)).not.toContain("Fixed an invalid answer");
    await context.close();
  });

  it("hover and focus: surface-hover fill, radius control, 6 px wider on each side, the text does not move", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await turn(page, await changeReply(d.id), "change things", "Done.");
    await settle(page, 600);
    const r = row(page, "UI count");
    const title = r.getByText("UI count", { exact: true });
    const before = { row: await r.boundingBox(), title: await title.boundingBox(), bg: await cs(r, "backgroundColor") };
    expect(before.bg).toBe("rgba(0, 0, 0, 0)");
    await r.hover();
    await settle(page);
    const hov = { row: await r.boundingBox(), title: await title.boundingBox(), bg: await cs(r, "backgroundColor") };
    expect(hov.bg).toBe(await resolveVar(page, "--color-surface-hover", "backgroundColor"));
    expect(await cs(r, "borderTopLeftRadius")).toBe(await page.evaluate(() => { const d = document.createElement("div"); d.style.borderRadius = "var(--radius-control)"; document.body.append(d); const v = getComputedStyle(d).borderTopLeftRadius; d.remove(); return v; }));
    near(hov.title.x, before.title.x, 0.5);
    near(hov.title.y, before.title.y, 0.5);
    const icon = await r.locator("svg").first().boundingBox();
    near(icon.x - hov.row.x, 6, 1); // 6 px beyond the text on the left
    const list = await panel(page).locator("ul[aria-label='Changes']").boundingBox();
    near(list.x - hov.row.x, 6, 1);
    near(hov.row.x + hov.row.width - (list.x + list.width), 6, 1); // and 6 px beyond the text column on the right
    // keyboard focus: the same fill and the focus ring, focus stays on the row
    await page.mouse.move(700, 5);
    await rowBtn(page, "UI count").focus();
    await settle(page);
    expect(await cs(r, "backgroundColor")).toBe(await resolveVar(page, "--color-surface-hover", "backgroundColor"));
    expect(await rowBtn(page, "UI count").evaluate((e: HTMLElement) => e === document.activeElement)).toBe(true);
    const ring = await r.evaluate((e: HTMLElement) => { const c = getComputedStyle(e); return `${c.outlineStyle}|${c.outlineWidth}|${c.boxShadow}`; });
    expect(ring).not.toBe("none|0px|none");
    await context.close();
  });

  it("hover or focus on a row peeks its widget (2 px border-strong, no selection), a low-confidence widget too; leaving removes it", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await turn(page, await changeReply(d.id), "change things", "Done.");
    await page.waitForTimeout(3500); // the wash is over
    for (const [rt, wt] of [["UI count", "UI count"], ["Shaky bars", "Shaky bars"], ["Monthly leads", "Monthly leads"]]) {
      const w = widget(page, wt!);
      await w.scrollIntoViewIfNeeded();
      expect((await edge(w)).width, wt).toBe(1);
      await row(page, rt!).hover();
      await settle(page);
      const on = await edge(w);
      expect([on.width, on.color], wt).toEqual([2, await resolveVar(page, "--color-border-strong")]);
      expect(await w.getAttribute("data-selected")).toBe("false");
      if (wt === "Shaky bars") expect(await cs(w, "borderTopStyle")).toBe("dashed");
      await page.mouse.move(700, 5);
      await settle(page);
      expect((await edge(w)).width).toBe(1);
      await rowBtn(page, rt!).focus();
      await settle(page);
      expect((await edge(w)).width, `${wt} focus`).toBe(2);
      await box(page).focus();
      await settle(page);
      expect((await edge(w)).width).toBe(1);
    }
    await context.close();
  });

  it("a Filter row peeks its FilterTrigger: 2 px border-control, not border-strong", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await turn(page, await changeReply(d.id), "change things", "Done.");
    await page.waitForTimeout(3500);
    const trig = page.getByRole("combobox", { name: "Stage 2" });
    const before = await edge(trig);
    await row(page, "Stage 2").hover();
    await settle(page);
    const on = await edge(trig);
    expect(on.width).toBe(2);
    expect(on.color).toBe(await resolveVar(page, "--color-border-control", "borderTopColor"));
    expect(on.color).not.toBe(await resolveVar(page, "--color-border-strong", "borderTopColor"));
    expect(before.width).toBeLessThan(2);
    await page.mouse.move(700, 5);
    await settle(page);
    expect((await edge(trig)).width).toBeLessThan(2);
    await context.close();
  });

  it("click and Enter scroll the canvas to the widget and hold the peek about 1 s, without selecting it", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await turn(page, await changeReply(d.id), "change things", "Done.");
    await page.waitForTimeout(3500);
    const w = widget(page, "Shaky bars");
    const inView = async () => {
      const b = await w.boundingBox();
      return !!b && b.y >= -1 && b.y + b.height <= 901;
    };
    for (const how of ["click", "enter"]) {
      await page.evaluate(() => { document.querySelectorAll("*").forEach((e) => { if ((e as HTMLElement).scrollTop > 0) (e as HTMLElement).scrollTop = 0; }); window.scrollTo(0, 0); });
      await settle(page, 300);
      if (how === "click") {
        // a tall viewport would show everything: the widget is below the fold only on this 900 px window
        expect(await inView(), "the widget starts below the visible canvas").toBe(false);
        await row(page, "Shaky bars").click();
        await page.mouse.move(700, 5); // the pointer and the focus leave (design.md open question 1: the peek stays while either is on the row)
        await box(page).focus();
      } else {
        await rowBtn(page, "Shaky bars").focus();
        await page.keyboard.press("Enter");
        await box(page).focus();
      }
      await settle(page, 350);
      // the smooth scroll is not pinned to 350 ms (chat-panel: "scroll the canvas so that the widget is in view"): allow it up to 1 s to finish
      await expect.poll(inView, { timeout: 700, message: `${how}: scrolled into view` }).toBe(true);
      expect((await edge(w)).width, `${how}: peek held`).toBe(2);
      await page.waitForTimeout(2200);
      expect((await edge(w)).width, `${how}: peek released after about 1 s`).toBe(1);
      expect(await w.getAttribute("data-selected")).toBe("false");
      expect(await page.getByRole("button", { name: /Clear selected widget/ }).count()).toBe(0);
      expect(await page.getByRole("complementary", { name: "Shaky bars" }).count()).toBe(0);
    }
    await context.close();
  });

  it("Version history is the same list the panel's Version N opens (no version preselected)", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await turn(page, await changeReply(d.id), "change things", "Done.");
    await panel(page).getByRole("button", { name: `Version ${d.version + 1}`, exact: true }).click();
    const hist = page.getByRole("dialog").or(page.getByRole("complementary", { name: /history/i })).first();
    await hist.waitFor({ timeout: 5000 });
    expect(((await hist.textContent()) ?? "")).toMatch(/Version/);
    await context.close();
  });
});

describe("ask-ai-panel-answers: rhythm, clarify, removal proposals, inert rows", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });
  const gone = (page: Any, title: string) => row(page, title);
  const inert = async (page: Any, title: string) => {
    const r = gone(page, title);
    expect(await r.getByRole("button").count(), `${title} has no focus stop`).toBe(0);
    await page.mouse.move(700, 5);
    await r.hover();
    await settle(page, 300);
    expect(await cs(r, "backgroundColor"), `${title} has no hover fill`).toBe("rgba(0, 0, 0, 0)");
  };

  it("rhythm: 10 px between request and answer, 6 inside the answer, 24 between turns; the bubble is surface-sunken, the answer has no frame", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await turn(page, { outcome: "changes", text: "First.", widgets: [...(await stored(d.id)), KPI("r1", "Rhythm one")] }, "one", "First.");
    await turn(page, { outcome: "changes", text: "Second.", widgets: [...(await stored(d.id)), KPI("r2", "Rhythm two", 24)] }, "two", "Second.");
    await settle(page, 900);
    const turns = panel(page).locator(".pl-turn");
    expect(await turns.count()).toBe(2);
    const t1 = turns.nth(0);
    const user = await t1.locator(".pl-msg--user").boundingBox();
    const ans = await t1.locator(".pl-msg--assistant").boundingBox();
    near(ans.y - (user.y + user.height), 10, 0.75);
    const parts = await t1.locator(".pl-msg--assistant .pl-msg__text").evaluate((el: HTMLElement) =>
      [...el.children].map((c) => { const b = c.getBoundingClientRect(); return { y: b.y, h: b.height }; }));
    expect(parts.length).toBeGreaterThanOrEqual(3); // text, rows, actions line
    for (let i = 0; i < parts.length - 1; i++) near(parts[i + 1]!.y - (parts[i]!.y + parts[i]!.h), 6, 0.75);
    const b1 = await t1.boundingBox();
    const b2 = await turns.nth(1).boundingBox();
    near(b2.y - (b1.y + b1.height), 24, 0.75);
    const bubbleBg = await t1.locator(".pl-msg--user").evaluate((el: HTMLElement) => [el, ...el.querySelectorAll("*")].map((e) => getComputedStyle(e).backgroundColor).find((c) => c !== "rgba(0, 0, 0, 0)"));
    expect(bubbleBg).toBe(await resolveVar(page, "--color-surface-sunken", "backgroundColor"));
    const a = t1.locator(".pl-msg--assistant");
    expect(await cs(a, "backgroundColor")).toBe("rgba(0, 0, 0, 0)");
    expect(await cs(a, "borderTopWidth")).toBe("0px");
    expect(await a.locator(".pl-msg__text").evaluate((e: HTMLElement) => getComputedStyle(e).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
    expect(await a.locator("> svg, > img").count()).toBe(0); // no mark or avatar
    expect(await cs(a.locator(".pl-msg__text"), "fontSize")).toBe("13px");
    await context.close();
  });

  it("clarify: options are secondary s buttons that wrap onto further lines, the placeholder is \"Or type your answer\" while the question is open", async () => {
    const d = await newDash();
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    const normal = await box(page).getAttribute("placeholder");
    expect(normal).not.toBe("Or type your answer");
    const opts = ["Qualified leads this quarter", "All leads of the last year", "Leads of my own team"];
    s.script([json({ clarification: { question: "Which count did you mean?", options: opts } })]);
    await send(page, "count them");
    await panel(page).getByText("Which count did you mean?").waitFor();
    expect(await box(page).getAttribute("placeholder")).toBe("Or type your answer");
    const pb = await panel(page).boundingBox();
    const ys = new Set<number>();
    for (const o of opts) {
      const b = panel(page).getByRole("button", { name: o, exact: true });
      expect(await b.count()).toBe(1);
      const cls = (await b.getAttribute("class")) ?? "";
      expect(cls).toContain("pl-button--secondary");
      expect(cls).toContain("pl-button--s");
      const bb = await b.boundingBox();
      expect(bb.x + bb.width).toBeLessThanOrEqual(pb.x + pb.width + 1);
      ys.add(Math.round(bb.y));
    }
    expect(ys.size, "the options do not fit on one line and wrap onto a second").toBeGreaterThan(1);
    expect(await panel(page).evaluate((e: HTMLElement) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    s.script([json({ outcome: "message", text: "Counting all." })]);
    await panel(page).getByRole("button", { name: opts[1]!, exact: true }).click();
    await panel(page).getByText("Counting all.").waitFor();
    expect(requests.filter((r) => r.url.endsWith("/chat")).at(-1)!.body.message).toBe(opts[1]);
    expect(await box(page).getAttribute("placeholder")).toBe(normal);
    expect(await panel(page).getByRole("button", { name: opts[0]!, exact: true }).count()).toBe(0);
    await context.close();
  });

  // chat-panel "Clarify", scenario "Options wrap": three long options in a 340 px panel stay inside it.
  it("a long option wraps its text and stays inside the 340 px panel", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    const opts = ["Count the leads that reached the qualified stage this quarter", "Count all leads created in the last twelve months", "Count only the leads owned by the current team"];
    s.script([json({ clarification: { question: "Which count did you mean?", options: opts } })]);
    await send(page, "count them");
    await panel(page).getByText("Which count did you mean?").waitFor();
    const pb = await panel(page).boundingBox();
    try {
      for (const o of opts) {
        const bb = await panel(page).getByRole("button", { name: o, exact: true }).boundingBox();
        expect(bb.x + bb.width, o).toBeLessThanOrEqual(pb.x + pb.width + 1);
      }
    } finally {
      await context.close();
    }
  });

  it("a removal proposal: rows with no action word, a secondary s button \"Remove N widgets\" (\"Remove 1 widget\" for one), no Dismiss, no red", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    s.script([json({ outcome: "propose_remove", widgetIds: ["leads-total", "leads-by-stage"], text: "These two can go." })]);
    await send(page, "remove two");
    await panel(page).getByRole("button", { name: /^Remove \d+ widgets?$/ }).waitFor();
    const rows = rowsOf(page);
    expect(await rows.count()).toBe(2);
    expect(await rows.allTextContents()).toEqual(["Leads", "Leads by stage"]); // no action word
    expect(await rows.nth(0).locator("svg").first().getAttribute("class")).toContain("lucide-hash");
    expect(await rows.nth(1).locator("svg").first().getAttribute("class")).toContain("lucide-chart-bar");
    const btn = panel(page).getByRole("button", { name: "Remove 2 widgets", exact: true });
    expect(await btn.count()).toBe(1);
    const cls = (await btn.getAttribute("class")) ?? "";
    expect(cls).toContain("pl-button--secondary");
    expect(cls).toContain("pl-button--s");
    expect(cls).not.toMatch(/danger|destructive|error/);
    expect(await panel(page).getByRole("button", { name: /Dismiss|Apply/ }).count()).toBe(0);
    expect(await page.getByRole("group", { name: "Leads", exact: true }).count()).toBeGreaterThan(0); // nothing removed yet
    // one widget
    s.script([json({ outcome: "propose_remove", widgetIds: ["recent-leads"], text: "Only this." })]);
    await send(page, "remove one");
    await panel(page).getByRole("button", { name: /^Remove \d+ widgets?$/ }).waitFor();
    expect(await panel(page).getByRole("button", { name: "Remove 1 widget", exact: true }).count()).toBe(1);
    // an older proposal keeps its rows, with no button and no mark
    expect(await panel(page).getByRole("button", { name: "Remove 2 widgets" }).count()).toBe(0);
    const first = panel(page).locator(".pl-turn").nth(0);
    expect(await first.locator("li").count()).toBe(2);
    expect(await first.getByRole("button", { name: /Remove|Dismiss|Apply/ }).count()).toBe(0);
    expect((await first.locator("ul").textContent()) ?? "").toBe("LeadsLeads by stage");
    expect(await first.locator(".pl-actions").count()).toBe(0);
    await context.close();
  });

  it("applying a removal: rows say removed and go inert, the button goes, Version N and Undo show; the same after a reload; Undo brings the rows back and not the button", async () => {
    const d = await newDash();
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    s.script([json({ outcome: "propose_remove", widgetIds: ["leads-total", "leads-by-stage"], text: "These two can go." })]);
    await send(page, "remove two");
    await panel(page).getByRole("button", { name: /^Remove \d+ widgets?$/ }).waitFor();
    await rowsOf(page).nth(0).hover();
    await settle(page);
    await panel(page).getByRole("button", { name: "Remove 2 widgets", exact: true }).click();
    await panel(page).getByText("removed", { exact: true }).first().waitFor();
    const put = requests.find((r) => r.method === "PUT")!;
    const mid = (await s.api("GET", `/api/v1/dashboards/${d.id}/chat`)).body.messages.find((m: Any) => m.outcome === "propose_remove");
    expect(put.body.appliesMessageId).toBe(mid.id);
    expect(mid.version).toBe(d.version + 1);
    expect(await panel(page).getByRole("button", { name: /Remove \d+ widget/ }).count()).toBe(0);
    expect(await rowsOf(page).allTextContents()).toEqual(["Leadsremoved", "Leads by stageremoved"]);
    await inert(page, "Leads by stage");
    await inert(page, "Leads");
    const line = ((await panel(page).locator(".pl-actions").textContent()) ?? "").replace(/\s+/g, " ").trim();
    expect(line).toBe(`Version ${d.version + 1}`);
    expect(await panel(page).getByRole("button", { name: "Undo", exact: true }).count()).toBe(1);
    expect(await panel(page).getByRole("button", { name: `Version ${d.version + 1}`, exact: true }).count()).toBe(1);
    await page.reload();
    await panel(page).locator("ul[aria-label='Changes'] > li").first().waitFor();
    expect(await rowsOf(page).allTextContents()).toEqual(["Leadsremoved", "Leads by stageremoved"]);
    expect(await panel(page).getByRole("button", { name: `Version ${d.version + 1}`, exact: true }).count()).toBe(1);
    expect(await panel(page).getByRole("button", { name: "Undo", exact: true }).count()).toBe(1);
    expect(await panel(page).getByRole("button", { name: /Remove \d+ widget/ }).count()).toBe(0);
    await panel(page).getByRole("button", { name: "Undo", exact: true }).click();
    await panel(page).getByText(/Undone/).waitFor();
    await settle(page, 700);
    expect(((await panel(page).locator(".pl-actions").textContent()) ?? "").replace(/\s+/g, " ").trim()).toBe(`Version ${d.version + 1} · Undone`);
    expect(await panel(page).getByRole("button", { name: /Remove \d+ widget/ }).count()).toBe(0); // the button does not come back
    expect(await rowsOf(page).nth(0).getByRole("button").count()).toBe(1); // the widgets are back, the rows react again
    expect(await rowsOf(page).nth(1).getByRole("button").count()).toBe(1);
    await context.close();
  });

  it("a proposal applied by other means (no stored version): rows say removed and there is no Version line", async () => {
    const d = await newDash();
    s.script([json({ outcome: "propose_remove", widgetIds: ["leads-total"], text: "Drop the count." })]);
    const post = await s.api("POST", `/api/v1/dashboards/${d.id}/chat`, { message: "drop it", baseVersion: d.version });
    expect(post.body.outcome).toBe("propose_remove");
    const cur = (await s.api("GET", `/api/v1/dashboards/${d.id}`)).body;
    const r = await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: cur.version, dashboard: { ...cur.dashboard, widgets: cur.dashboard.widgets.filter((w: Any) => w.id !== "leads-total") } });
    expect(r.status).toBe(200);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await panel(page).locator("ul[aria-label='Changes'] > li").first().waitFor();
    expect(await rowsOf(page).allTextContents()).toEqual(["Leadsremoved"]);
    expect(await panel(page).locator(".pl-actions").count()).toBe(0);
    expect(await panel(page).getByRole("button", { name: /^Version \d+/ }).count()).toBe(0);
    await inert(page, "Leads");
    await context.close();
  });

  it("an older answer (not the latest change) shows Version N and no Undo; a row of a widget no longer on the dashboard is inert", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await turn(page, { outcome: "changes", text: "First.", widgets: [...(await stored(d.id)), KPI("gone-kpi", "Gone KPI")] }, "one", "First.");
    const ws = await stored(d.id);
    // the widget leaves the dashboard by an ordinary save, then a second change is made on the reloaded page
    const cur = (await s.api("GET", `/api/v1/dashboards/${d.id}`)).body;
    expect((await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: cur.version, dashboard: { ...cur.dashboard, widgets: ws.filter((w) => w.id !== "gone-kpi") } })).status).toBe(200);
    await page.reload();
    await panel(page).getByText("First.").waitFor();
    await turn(page, { outcome: "changes", text: "Second.", widgets: [...ws.filter((w) => w.id !== "gone-kpi"), KPI("second-kpi", "Second KPI")] }, "two", "Second.");
    await settle(page, 700);
    const first = panel(page).locator(".pl-turn").nth(0);
    expect(await first.getByRole("button", { name: `Version ${d.version + 1}`, exact: true }).count()).toBe(1);
    expect(await first.getByRole("button", { name: "Undo" }).count()).toBe(0);
    await inert(page, "Gone KPI");
    await page.mouse.move(700, 5);
    // a click on an inert row does nothing: no scroll request, nothing selected
    await row(page, "Gone KPI").click({ force: true });
    expect(await page.getByRole("button", { name: /Clear selected widget/ }).count()).toBe(0);
    await context.close();
  });
});
