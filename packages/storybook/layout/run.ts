/**
 * Layout check of the dashboard canvas: the built frontend (`packages/frontend/dist`) is served from 127.0.0.1 with a fake API, a dashboard of every widget kind is
 * opened in Chromium at seven widths (1800 to 320 px) in the light and the dark theme, and every widget is measured. Offline: any other origin fails the run.
 *
 * What must hold (it did not, three times): in the 12-column grid a widget is exactly `h` row units high (`h * row-unit + (h - 1) * gutter`) whatever it holds, so a long table, a note
 * under a chart or a wide note on a card never makes its row, and the widgets beside it, taller; and at every width nothing inside a widget sticks out past its edges.
 *
 * The Ask AI panel (chat-panel) is checked in the same run: open (340 px) and collapsed (48 px) at every width (a sheet under 1024 px, with a button that opens it), the message box
 * (a 10-line message makes it 160 px high, and the send button stays inside the field), and the inspector opened over it: beside the canvas while the canvas keeps 600 px with it,
 * otherwise floating over it with `shadow-popover` and without making the canvas narrower, and never a horizontal scroll of the page.
 * Needs a built `packages/frontend/dist` (`pnpm layout` builds it) and a Chromium: `A11Y_BROWSER` is its path, otherwise the one Playwright finds.
 */
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { AxeBuilder } from "@axe-core/playwright";
import { WCAG_TAGS } from "../a11y/report.ts";
import { RUNS, WIDGETS } from "./fixture.ts";

const root = resolve(import.meta.dirname, "../../frontend/dist");
if (!existsSync(join(root, "index.html"))) throw new Error("packages/frontend/dist is missing: run `pnpm --filter @paneloom/frontend build` first");
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".ico": "image/x-icon" };
/** The app's own Content-Security-Policy, read from the backend source so this run cannot drift from it: every page below is served with it and a violation fails the run. */
const CSP = /const CSP =\s*"([^"]+)"/.exec(readFileSync(resolve(import.meta.dirname, "../../backend/src/static.ts"), "utf8"))?.[1];
if (!CSP) throw new Error("the CSP constant was not found in packages/backend/src/static.ts");
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = resolve(root, path === "" ? "index.html" : path);
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "content-security-policy": CSP }).end(readFileSync(file));
});
await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
const address = server.address();
const origin = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;

const ID = "layout";
const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const CHAT = {
  version: 1,
  messages: [
    { id: "m1", role: "user", text: "Leads per week and by stage", at: "2026-03-26T00:00:00.000Z" },
    { id: "m2", role: "assistant", text: "I added two widgets.", at: "2026-03-26T00:00:00.000Z", outcome: "changes", version: 1, detail: { changes: [{ id: "line", action: "added", title: "Leads per week" }, { id: "bar", action: "added", title: "Leads by stage" }] } },
  ],
};
const record = { id: ID, sourceId: "src", title: "Layout", version: 1, updatedAt: "2026-03-26T00:00:00.000Z", dashboard: { version: 2, title: "Layout", widgets: WIDGETS } };

const WIDTHS = [3440, 1800, 1440, 1280, 1024, 800, 640, 320];
const STATES = ["open", "collapsed"] as const;
const THEMES = ["light", "dark"] as const;
/** Widths at which the grid has 12 columns: the canvas is at least this wide. The runner reads it from the grid itself, not from this list. */
const problems: string[] = [];

/** The Ask AI panel and the inspector at this width, as the owner described them (chat-panel): measured in the browser, the expectations written out here and not read from the app. */
async function panelProblems(page: import("playwright-core").Page, where: string, width: number, state: "open" | "collapsed"): Promise<string[]> {
  const out: string[] = [];
  const sheet = width < 1024;
  const aside = page.getByRole("complementary", { name: "Ask AI" });
  const panelWidth = sheet ? 0 : state === "collapsed" ? 48 : 340;
  if (sheet) {
    // under 1024 px the panel is a sheet: closed, with a button that opens it
    if (await aside.count()) out.push(`${where} the panel is open under 1024 px, it should be a sheet that a button opens`);
    const open = page.getByRole("button", { name: "Ask AI" });
    if ((await open.count()) !== 1) out.push(`${where} there is no "Ask AI" button under 1024 px`);
    else {
      await open.click();
      const sheetBox = await aside.boundingBox();
      if (!sheetBox || Math.abs(sheetBox.width - width) > 1) out.push(`${where} the sheet is ${Math.round(sheetBox?.width ?? 0)} px wide, the window is ${width}`);
      await page.getByRole("button", { name: "Close Ask AI" }).click();
    }
  } else {
    const box = await aside.boundingBox();
    if (!box) return [...out, `${where} there is no complementary region named "Ask AI"`];
    if (Math.abs(box.width - panelWidth) > 1) out.push(`${where} the panel is ${Math.round(box.width)} px wide, it should be ${panelWidth}`);
    if (state === "collapsed" && (await page.getByRole("button", { name: "Open Ask AI" }).getAttribute("aria-expanded")) !== "false") out.push(`${where} the strip button is not aria-expanded="false"`);
    const canvas = await page.locator(".canvas").boundingBox();
    if (canvas && canvas.x < box.x + box.width - 1) out.push(`${where} the canvas starts at ${Math.round(canvas.x)} px, under the panel that ends at ${Math.round(box.x + box.width)}`);
    if (state === "open") {
      // the box grows to 8 lines (160 px) and the send button stays inside the field
      const field = page.getByLabel("Message to Ask AI");
      await field.fill(Array.from({ length: 10 }, (_, i) => `line ${i + 1}`).join("\n"));
      const t = await field.boundingBox();
      const wrap = await page.locator(".pl-msgbox__field").boundingBox();
      const send = await page.getByRole("button", { name: "Send" }).boundingBox();
      if (!t || Math.abs(t.height - 160) > 1) out.push(`${where} a 10-line message makes the box ${Math.round(t?.height ?? 0)} px high, it should be 160`);
      if (!wrap || !send || send.x < wrap.x || send.x + send.width > wrap.x + wrap.width || send.y < wrap.y || send.y + send.height > wrap.y + wrap.height) out.push(`${where} the send button is not inside the field`);
      const overflowing = await field.evaluate((el) => el.scrollHeight > el.clientHeight);
      if (!overflowing) out.push(`${where} the 10-line message does not scroll inside the box`);
      await field.fill("");
    }
  }
  // the inspector: beside the canvas while it keeps 600 px (the six-column grid), else over it
  const before = (await page.locator(".canvas").boundingBox())?.width ?? 0;
  await page.getByRole("button", { name: "Show query for Leads per week", exact: true }).click();
  // below 640 px the inspector is a modal dialog (sheet), from 640 px a complementary region (widget-inspector spec)
  const inspector = page.getByRole(width < 640 ? "dialog" : "complementary", { name: "Leads per week", exact: true });
  await inspector.waitFor();
  await page.waitForTimeout(100);
  const canvasAfter = (await page.locator(".canvas").boundingBox())?.width ?? 0;
  const room = Math.min(1920, width - panelWidth) - 32;
  const expected = width < 640 ? "sheet" : room - 400 >= 600 ? "push" : "overlay";
  const cls = (await inspector.getAttribute("class")) ?? "";
  if (!cls.includes(`pl-inspector--${expected}`)) out.push(`${where} the inspector is ${cls.replace("pl-inspector ", "")}, with a canvas of ${room} px it should be ${expected}`);
  // beside the canvas the page gives up only what the inspector covers: at 3440 px nothing, at 1440 px with the panel open 400 (1052 to 652)
  if (expected === "push") {
    const want = Math.min(1920, width - panelWidth - 400) - 48;
    if (Math.abs(canvasAfter - want) > 1) out.push(`${where} the canvas is ${Math.round(canvasAfter)} px with the inspector beside it, it should be ${want}`);
  }
  if (expected === "overlay") {
    if (Math.abs(canvasAfter - before) > 1) out.push(`${where} the canvas went from ${Math.round(before)} to ${Math.round(canvasAfter)} px for a floating inspector`);
    const shadow = await inspector.evaluate((el) => getComputedStyle(el).boxShadow);
    if (shadow === "none") out.push(`${where} the floating inspector has no shadow`);
  }
  if (expected === "push" && canvasAfter < 600 - 1) out.push(`${where} the canvas is ${Math.round(canvasAfter)} px with the inspector beside it, at least 600 is the rule`);
  const scrolls = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (scrolls > 1) out.push(`${where} the page scrolls sideways by ${scrolls} px`);
  return out;
}
/** The fake API of the dashboard `layout`; any other origin fails. */
const route = (context: import("playwright-core").BrowserContext) =>
  context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const path = url.pathname;
    if (path === "/api/v1/session") return route.fulfill(json({ version: "layout", actor: { kind: "static", role: "admin", label: "layout" } }));
    if (path === "/auth/config") return route.fulfill(json({ mode: "token" }));
    if (path === "/api/v1/sources") return route.fulfill(json({ sources: [{ id: "src", key: "crm", name: "CRM", type: "postgres", currency: null }] }));
    if (path === `/api/v1/dashboards/${ID}`) return route.fulfill(json(record));
    if (path === `/api/v1/dashboards/${ID}/chat`) return route.fulfill(json(CHAT));
    const run = /^\/api\/v1\/dashboards\/layout\/widgets\/([^/]+)\/run$/.exec(path);
    if (run) return route.fulfill(json({ widgetId: run[1], currency: null, ...(RUNS[run[1]!] ?? { columns: [], rows: [], rowCount: 0, truncated: false, durationMs: 1, sql: "", params: [] }) }));
    if (path.startsWith("/api/")) return route.fulfill(json({ error: "not_found" }, 404));
    return route.continue();
  });
/** Securitypolicyviolation events of every page of this run (the CSP above is on every response). */
const violations: string[] = [];
const watchCsp = (page: import("playwright-core").Page, where: string) =>
  page.exposeFunction("__plCsp", (d: string) => violations.push(`${where} ${d}`)).then(() =>
    page.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => (window as unknown as { __plCsp(d: string): void }).__plCsp(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`))));

/**
 * Tooltips are not clipped by the widget frame (the bug: they were children of their trigger inside `overflow: clip`): for every header button of three widgets (one at the right
 * edge of the grid) the bubble is hovered open and its four corners must be the topmost element at their point (elementFromPoint), inside the window with 8 px to spare.
 */
async function tooltipProblems(page: import("playwright-core").Page, where: string): Promise<string[]> {
  const out: string[] = [];
  for (const id of ["line", "bar", "kpi-note"]) {
    const buttons = page.locator(`[data-widget-id='${id}'] .pl-shell__header button.pl-icon-button`);
    const n = await buttons.count();
    if (n < 1) out.push(`${where} ${id}: ${n} icon buttons in the header`);
    for (let i = 0; i < n; i++) {
      const b = buttons.nth(i);
      const name = (await b.getAttribute("aria-label")) ?? (await b.innerText());
      await b.scrollIntoViewIfNeeded();
      const tip = page.getByRole("tooltip");
      await page.mouse.move(0, 0);
      await tip.waitFor({ state: "detached" }); // the previous one finishes its exit first
      await b.hover();
      try {
        await tip.waitFor({ state: "visible", timeout: 2000 });
      } catch {
        out.push(`${where} ${id} "${name}": no tooltip after hovering`);
        continue;
      }
      await page.waitForTimeout(250); // the fade (reduced motion: opacity only)
      const r = await tip.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const hit = (x: number, y: number) => { const e = document.elementFromPoint(x, y); return e === el || !!e && el.contains(e) || e === null; };
        // pointer-events is none on the bubble: elementFromPoint skips it, so ask with it enabled
        (el as HTMLElement).style.pointerEvents = "auto";
        // 4 px in from the box: the corners are rounded
        const corners = [[box.left + 4, box.top + 4], [box.right - 4, box.top + 4], [box.left + 4, box.bottom - 4], [box.right - 4, box.bottom - 4]] as const;
        const seen = corners.filter(([x, y]) => hit(x, y)).length;
        (el as HTMLElement).style.pointerEvents = "";
        return { seen, box: { l: Math.round(box.left), t: Math.round(box.top), r: Math.round(box.right), b: Math.round(box.bottom) }, w: window.innerWidth, h: window.innerHeight, parent: el.parentElement === document.body, text: el.textContent };
      });
      if (r.seen !== 4) out.push(`${where} ${id} "${name}": only ${r.seen} of 4 tooltip corners are visible (box ${JSON.stringify(r.box)})`);
      if (!r.parent) out.push(`${where} ${id} "${name}": the tooltip is not a child of body`);
      if (r.box.l < 8 || r.box.t < 0 || r.box.r > r.w - 8 || r.box.b > r.h) out.push(`${where} ${id} "${name}": the tooltip (${JSON.stringify(r.box)}) is not 8 px inside the ${r.w} x ${r.h} window`);
      tooltipsChecked++;
    }
  }
  return out;
}
let tooltipsChecked = 0;
const browser = await chromium.launch({ headless: true, ...(process.env["A11Y_BROWSER"] && { executablePath: process.env["A11Y_BROWSER"] }) });
try {
  for (const theme of THEMES) {
    for (const width of WIDTHS) for (const state of STATES) {
      const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width, height: 1400 }, colorScheme: theme });
      await context.addInitScript((collapsed) => {
        if (collapsed) window.localStorage.setItem("paneloom.chat.collapsed", "1");
      }, state === "collapsed");
      await route(context);
      const page = await context.newPage();
      await watchCsp(page, `[${theme}, ${width} px]`);
      await page.emulateMedia({ colorScheme: theme });
      await page.addInitScript((t) => { document.documentElement.setAttribute("data-theme", t); }, theme);
      await page.goto(`${origin}/#/dashboards/${ID}`, { waitUntil: "load" });
      await page.waitForSelector("[data-widget-id='table'] .pl-table, [data-widget-id='table'] [role=table], [data-widget-id='table'] table", { timeout: 20_000 });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(600); // the charts and the table measure their box after the first paint

      const m = await page.evaluate(() => {
        const px = (v: string) => { const e = document.createElement("div"); e.style.cssText = `position:absolute;visibility:hidden;height:${v}`; document.body.append(e); const h = e.getBoundingClientRect().height; e.remove(); return h; };
        const grid = document.querySelector<HTMLElement>(".canvas-grid")!;
        const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
        const unit = px("var(--layout-row-unit)");
        const gutter = px("var(--layout-gutter)");
        const widgets = [...document.querySelectorAll<HTMLElement>(".canvas-grid [data-widget-id]")].map((w) => {
          const wr = w.getBoundingClientRect();
          const out: string[] = [];
          const bodyEl = w.querySelector<HTMLElement>(".pl-shell__body");
          const bodyRect = bodyEl?.getBoundingClientRect();
          const room = bodyRect && bodyEl ? bodyRect.bottom - parseFloat(getComputedStyle(bodyEl).paddingBottom) : Infinity;
          let intoPadding = 0;
          let who = "";
          for (const el of w.querySelectorAll<HTMLElement>("*")) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            const cs = getComputedStyle(el);
            if (cs.position === "fixed" || (cs.position === "absolute" && (r.width <= 1 || cs.clip !== "auto" || cs.clipPath !== "none")) || el.closest(".pl-lc__sr")) continue; // fixed, or visually hidden (the screen-reader table of a chart)
            // a scroll container clips what is inside it on purpose
            let clipped = false;
            for (let p: HTMLElement | null = el.parentElement; p && p !== w; p = p.parentElement) {
              const o = getComputedStyle(p);
              if (o.overflowX !== "visible" && o.overflowY !== "visible") { const pr = p.getBoundingClientRect(); if (r.right > pr.right + 1 || r.bottom > pr.bottom + 1) { clipped = true; break; } }
            }
            if (clipped) continue; // the box that clips it is itself measured against the widget (a table narrower than its columns scrolls inside its own box)
            if (bodyEl && el !== bodyEl && bodyEl.contains(el) && r.bottom - room > intoPadding) { intoPadding = r.bottom - room; who = `${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]}`; }
            if (r.right > wr.right + 1 || r.left < wr.left - 1 || r.bottom > wr.bottom + 1) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]} right ${Math.round(r.right - wr.right)} bottom ${Math.round(r.bottom - wr.bottom)}`);
          }
          // widget-content-fit: the body cuts nothing outside a scroll area, the notes are whole inside the box with the padding under them, and the plot or table is not under them
          const notes = [...w.querySelectorAll<HTMLElement>(".data-notes .pl-note")].map((n) => n.getBoundingClientRect());
          const main = w.querySelector<HTMLElement>(".line-chart__box, .table-fill")?.getBoundingClientRect();
          const line = w.querySelector<HTMLElement>(".pl-kpi__line");
          const badge = w.querySelector<HTMLElement>(".pl-kpi__badge");
          return {
            id: w.dataset["widgetId"]!, height: wr.height, out: out.slice(0, 3),
            bodyOver: intoPadding, who,
            notes: notes.length,
            notesGap: notes.length ? wr.bottom - Math.max(...notes.map((n) => n.bottom)) : null,
            mainOverNotes: main && notes.length ? main.bottom - Math.min(...notes.map((n) => n.top)) : null,
            mainHeight: main?.height ?? null,
            badge: badge ? { sw: badge.scrollWidth, cw: badge.clientWidth, line: line ? line.getBoundingClientRect().right - badge.getBoundingClientRect().right : 0 } : null,
            footerHint: !!w.querySelector(".pl-shell__footer--hint"),
            kpiLine: line ? { text: line.textContent, oneLine: line.getBoundingClientRect().height <= 20, h: Math.round(line.getBoundingClientRect().height), cut: line.scrollWidth > line.clientWidth } : null,
          };
        });
        return { cols, unit, gutter, widgets };
      });
      const where = `[${theme}, ${width} px, panel ${state}, ${m.cols} columns]`;
      const debug = process.env["LAYOUT_DEBUG"]; // LAYOUT_DEBUG=<widget id>: the heights of the boxes inside that widget, for finding what stretches it
      if (debug && theme === "light" && width === 1440) {
        console.log(await page.evaluate((id) => {
          const lines: string[] = [];
          const walk = (el: Element, depth: number) => {
            if (depth > 11) return;
            const r = el.getBoundingClientRect();
            if (r.height > 0) lines.push(`${"  ".repeat(depth)}${el.tagName.toLowerCase()}.${String(el.className).split(" ").join(".")} ${Math.round(r.width)}x${Math.round(r.height)} ${getComputedStyle(el).position}`);
            for (const c of el.children) walk(c, depth + 1);
          };
          const w = document.querySelector(`[data-widget-id='${id}']`);
          if (w) walk(w, 0);
          return lines.join("\n");
        }, debug));
      }
      for (const w of m.widgets) {
        const spec = WIDGETS.find((x) => x.id === w.id);
        if (!spec) continue;
        // the widgets of widget-content-fit stand alone in their rows: exactly h rows high at every width (the grid is a flex flow, so `m.cols` is never 12)
        if (m.cols === 12 || ["line-two", "line-low", "kpi-low", "bar-two", "bar-three", "table-two"].includes(w.id)) {
          const want = spec.layout.h * m.unit + (spec.layout.h - 1) * m.gutter;
          if (Math.abs(w.height - want) > 1) problems.push(`${where} ${w.id} is ${Math.round(w.height)} px high, a ${spec.layout.h}-row widget is ${Math.round(want)} px (row unit ${m.unit}, gutter ${m.gutter})`);
        }
        if (w.out.length > 0) problems.push(`${where} ${w.id} has content past its edges: ${w.out.join("; ")}`);
        if (w.bodyOver > 1) problems.push(`${where} ${w.id} has ${w.who} ${Math.round(w.bodyOver)} px into the body's bottom padding`);
        if (w.notesGap !== null && w.notesGap < 20 - 1) problems.push(`${where} ${w.id} the last note ends ${Math.round(w.notesGap)} px above the widget's bottom edge, at least 20`);
        if (w.mainOverNotes !== null && w.mainOverNotes > 1) problems.push(`${where} ${w.id} the plot or table reaches ${Math.round(w.mainOverNotes)} px into the notes`);
        if (spec.component === "KpiCard" && w.footerHint) problems.push(`${where} ${w.id} a KPI draws the footer hint`);
        // the badge is never cut: the notes take the ellipsis (at 800 px the card is the narrowest, about 170 px)
        if (w.id === "kpi-low" && (!w.badge || w.badge.sw > w.badge.cw + 0.5 || w.badge.line < -0.5)) problems.push(`${where} kpi-low badge is cut: ${JSON.stringify(w.badge)}`);
        if (w.id === "kpi-low" && (!w.kpiLine || !w.kpiLine.oneLine || !w.kpiLine.text?.startsWith("Low confidence · "))) problems.push(`${where} kpi-low line is ${JSON.stringify(w.kpiLine)}, it should be one line that starts with the badge`);
        {
          // the collapse appears exactly under the minimums: 6 x 4 (body 252) has room for two notes (plot 196), 4 x 3 in low confidence (body 120) does not (one line, plot 84)
          // the numbers of the spec are of a body without the shell's two 1 px borders: 252 less 56 is 196, here 194
          if (w.id === "line-two" && (w.notes !== 2 || Math.abs((w.mainHeight ?? 0) - 194) > 1)) problems.push(`${where} line-two has ${w.notes} notes and a plot ${Math.round(w.mainHeight ?? 0)} px high, it should be 2 and 194`);
          // low confidence 4 x 3: the footer hint is one or two lines by the width, so the plot is what is left under the one line (82 with a one-line hint, less with two), never more than 96
          if (w.id === "line-low" && (w.notes !== 1 || (w.mainHeight ?? 0) >= 96)) problems.push(`${where} line-low has ${w.notes} notes and a plot ${Math.round(w.mainHeight ?? 0)} px high, it should be 1 and under 96`);
          if (w.id === "table-two" && (w.notes !== 2 || Math.abs((w.mainHeight ?? 0) - 282) > 1)) problems.push(`${where} table-two has ${w.notes} notes and a scroll area ${Math.round(w.mainHeight ?? 0)} px high, it should be 2 and 282`);
        }
      }
      if (m.widgets.length < WIDGETS.length) problems.push(`${where} only ${m.widgets.length} of ${WIDGETS.length} widgets were drawn`);
      problems.push(...(await panelProblems(page, where, width, state)));
      await context.close();
    }
  }
  // tooltips of the widget headers, at a desktop and a phone width
  for (const theme of THEMES) {
    for (const width of [1440, 390]) {
      const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width, height: 900 }, colorScheme: theme });
      await route(context);
      const page = await context.newPage();
      const where = `[tooltips, ${theme}, ${width} px]`;
      await watchCsp(page, where);
      await page.emulateMedia({ colorScheme: theme });
      await page.addInitScript((t) => { document.documentElement.setAttribute("data-theme", t); }, theme);
      await page.goto(`${origin}/#/dashboards/${ID}`, { waitUntil: "load" });
      await page.waitForSelector("[data-widget-id='table'] .pl-table, [data-widget-id='table'] [role=table], [data-widget-id='table'] table", { timeout: 20_000 });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(600);
      problems.push(...(await tooltipProblems(page, where)));
      await context.close();
    }
  }
  // a table of 10,000 rows x 8 columns (QUERY_MAX_ROWS): it renders windowed (#1204), a sort click settles, the header stays and the keyboard scrolls (widget-content-fit)
  {
    const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width: 1440, height: 1400 } });
    await route(context);
    const names = Array.from({ length: 8 }, (_, i) => `c${i + 1}`);
    const wide = WIDGETS.map((w) => w.id !== "table-two" ? w : { ...w, props: { title: "Table, two notes", columns: names.map((n) => ({ field: n, label: n.toUpperCase(), type: n === "c8" ? "number" : "text", priority: 1 })) }, query: { ...w.query, dimensions: names.map((n) => ({ field: n, alias: n })), orderBy: [{ by: "c1", dir: "asc" }], limit: 10000 } });
    await context.route(`**/api/v1/dashboards/${ID}`, (r) => r.fulfill(json({ ...record, dashboard: { ...record.dashboard, widgets: wide } })));
    await context.route("**/widgets/table-two/run", (r) => r.fulfill(json({ widgetId: "table-two", currency: null, durationMs: 1, sql: "SELECT 1", params: [], truncated: false, columns: names.map((n) => ({ alias: n, kind: "dimension", type: n === "c8" ? "number" : "text" })), rows: Array.from({ length: 10_000 }, (_, i) => Object.fromEntries(names.map((n, k) => [n, k === 7 ? i : `${n} row ${String(10_000 - i).padStart(5, "0")}`]))), rowCount: 10_000 })));
    const page = await context.newPage();
    const where = "[10,000 rows x 8 columns, 1440 px]";
    const t0 = Date.now();
    await page.goto(`${origin}/#/dashboards/${ID}`, { waitUntil: "load" });
    try {
      await page.waitForFunction(() => document.querySelector("[data-widget-id='table-two'] table")?.getAttribute("aria-rowcount") === "10001" && document.querySelectorAll("[data-widget-id='table-two'] tbody tr").length <= 60, undefined, { timeout: 60_000 });
      const render = Date.now() - t0;
      const header = page.locator("[data-widget-id='table-two'] th button").first();
      const frames = () => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
      const t1 = Date.now();
      await header.click();
      await frames();
      const sort = Date.now() - t1;
      const t2 = Date.now();
      await header.click();
      await frames();
      const sortBack = Date.now() - t2;
      const region = page.locator("[data-widget-id='table-two'] [role=region][tabindex='0']");
      await region.focus();
      await page.keyboard.press("End");
      await page.waitForTimeout(500);
      const r = await region.evaluate((el) => {
        const th = el.querySelector("th")!.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return { top: (el as HTMLElement).scrollTop, headerOffset: Math.abs(th.top - box.top), max: el.scrollHeight - el.clientHeight };
      });
      console.log(`layout ${where}: rendered in ${render} ms, sort click ${sort} ms and back ${sortBack} ms (two frames), End key scrolled to ${Math.round(r.top)} of ${Math.round(r.max)} px`);
      if (render > 30_000 || sort > 10_000 || sortBack > 10_000) problems.push(`${where} too slow: render ${render} ms, sort ${sort} ms, back ${sortBack} ms`);
      if (r.top < r.max - 2 || r.headerOffset > 1) problems.push(`${where} End key reached ${Math.round(r.top)} of ${Math.round(r.max)} px, the sticky header is ${Math.round(r.headerOffset)} px off the top of the scroll area`);
    } catch (e) {
      problems.push(`${where} did not render: ${String(e).split("\n")[0]}`);
    }
    await context.close();
  }
  // stacking: while a dialog is open, the top bar (and the Ask AI button) is under the scrim, so a click at a link of the bar lands on the scrim
  for (const theme of THEMES) {
    const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width: 1280, height: 800 }, colorScheme: theme });
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/api/v1/session") return route.fulfill(json({ version: "layout", actor: { kind: "static", role: "admin", label: "layout" } }));
      if (url.pathname === "/auth/config") return route.fulfill(json({ mode: "token" }));
      if (url.pathname === "/api/v1/sources") return route.fulfill(json({ sources: [{ id: "src", key: "crm", name: "CRM", type: "postgres", currency: null }] }));
      if (url.pathname.startsWith("/api/")) return route.fulfill(json({ error: "not_found" }, 404));
      return route.continue();
    });
    const page = await context.newPage();
    await page.goto(`${origin}/#/sources`, { waitUntil: "load" });
    const link = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Dashboards" });
    await link.waitFor();
    await page.getByRole("button", { name: "Add source" }).click();
    await page.getByRole("menuitem", { name: "CSV file" }).click();
    const dialog = page.getByRole("dialog", { name: "Upload CSV" });
    await dialog.waitFor();
    await page.waitForTimeout(300); // the dialog's entrance
    const box = await link.boundingBox();
    if (!box) problems.push(`[${theme}] stacking: the top bar link has no box`);
    else {
      const hit = await page.evaluate(({ x, y }) => { const el = document.elementFromPoint(x, y); return el?.closest(".pl-dialog__scrim") ? "backdrop" : `${el?.tagName.toLowerCase()}.${el?.className}`; }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
      if (hit !== "backdrop") problems.push(`[${theme}] stacking: at the top bar link "Dashboards" the element under the pointer is ${hit}, it should be the scrim`);
      const bar = await page.evaluate(() => { const z = (s: string) => Number(getComputedStyle(document.querySelector(s)!).zIndex); return { bar: z(".topbar"), backdrop: z(".pl-dialog__scrim") }; });
      if (!(bar.backdrop > bar.bar)) problems.push(`[${theme}] stacking: the scrim (z-index ${bar.backdrop}) is not above the top bar (${bar.bar})`);
    }
    // a tooltip is above the modal layer: the theme toggle (under the scrim) is focused by script, its tooltip must be the topmost element at its centre
    await page.getByRole("button", { name: /^Switch to (dark|light) theme$/ }).evaluate((el) => (el as HTMLElement).focus());
    const tip = page.getByRole("tooltip");
    await tip.waitFor({ state: "visible", timeout: 2000 }).catch(() => problems.push(`[${theme}] stacking: no tooltip for the focused theme toggle`));
    if (await tip.count()) {
      const top = await tip.evaluate((el) => { el.style.pointerEvents = "auto"; const b = el.getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); el.style.pointerEvents = ""; return e === el || (!!e && el.contains(e)); });
      if (!top) problems.push(`[${theme}] stacking: a tooltip is under the dialog's scrim`);
    }
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await context.close();
  }
  // the confirm dialog of "Replace file" with 130 affected widgets: inside the viewport, the list scrolls in the box, the buttons stay reachable
  const bigPreview = {
    rows: 1200, previousRows: 10, affected: 130,
    columns: { kept: ["a"], retyped: [], added: [], removed: ["b"] },
    dashboards: Array.from({ length: 130 }, (_, i) => ({ id: `d${i}`, title: `Dashboard number ${i + 1} with a rather long title to wrap`, widgets: [{ id: `w${i}`, title: `Widget ${i + 1}`, type: "BarChart", columns: [{ name: "b", problem: "missing" }] }] })),
  };
  for (const theme of THEMES) {
    for (const width of [360, 1280]) {
      const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width, height: 700 }, colorScheme: theme });
      await context.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        if (url.pathname === "/api/v1/session") return route.fulfill(json({ version: "layout", actor: { kind: "static", role: "admin", label: "layout" } }));
        if (url.pathname === "/auth/config") return route.fulfill(json({ mode: "token" }));
        if (url.pathname === "/api/v1/sources") return route.fulfill(json({ sources: [{ id: "csv", key: "shop", name: "Shop orders", type: "csv", currency: null, createdAt: "2026-10-01T10:00:00.000Z", dataset: { table: "shop", rowCount: 10, columns: [] } }] }));
        if (url.pathname === "/api/v1/sources/csv/csv/preview") return route.fulfill(json(bigPreview));
        if (url.pathname.startsWith("/api/")) return route.fulfill(json({ error: "not_found" }, 404));
        return route.continue();
      });
      const page = await context.newPage();
      const where = `[replace file, ${theme}, ${width} px]`;
      await page.addInitScript((t) => { document.documentElement.setAttribute("data-theme", t); }, theme);
      await page.goto(`${origin}/#/sources`, { waitUntil: "load" });
      await page.getByRole("button", { name: "Actions for Shop orders" }).click();
      await page.getByRole("menuitem", { name: "Replace file" }).click();
      await page.locator("input[type=file]").setInputFiles({ name: "orders.csv", mimeType: "text/csv", buffer: Buffer.from("a\n1\n") });
      const alert = page.getByRole("alertdialog", { name: /^Replace the file of/ });
      await alert.waitFor();
      await page.waitForTimeout(300);
      const m = await page.evaluate(() => {
        const box = document.querySelector(".pl-dialog")!.getBoundingClientRect();
        const lists = [...document.querySelectorAll<HTMLElement>(".pl-dialog .replace-rows")].map((l) => ({ scrolls: l.scrollHeight > l.clientHeight, h: l.getBoundingClientRect().height }));
        const btn = (n: string) => [...document.querySelectorAll<HTMLElement>(".pl-dialog button")].find((b) => b.textContent === n)!.getBoundingClientRect();
        const cancel = btn("Cancel"), replace = btn("Replace file anyway");
        return { x: box.x, w: box.width, top: box.top, bottom: box.bottom, vw: window.innerWidth, vh: window.innerHeight, sideways: document.documentElement.scrollWidth - window.innerWidth, lists, buttons: [cancel, replace].map((b) => b.top >= 0 && b.bottom <= window.innerHeight && b.left >= 0 && b.right <= window.innerWidth) };
      });
      if (m.lists.length !== 1 || m.lists.some((l) => !l.scrolls || l.h > 241)) problems.push(`${where} the list of widgets should scroll inside the dialog, at most 240 px high (found ${m.lists.length}, scrolling ${m.lists.filter((l) => l.scrolls).length})`);
      if (m.top < -1 || m.bottom > m.vh + 1) problems.push(`${where} the dialog runs outside the viewport (${Math.round(m.top)} to ${Math.round(m.bottom)} of ${m.vh} px)`);
      if (m.sideways > 0) problems.push(`${where} the page scrolls sideways by ${m.sideways} px`);
      if (m.buttons.some((ok) => !ok)) problems.push(`${where} Cancel or Replace file anyway is not visible without scrolling`);
      if (width === 360 && (Math.abs(m.x - 16) > 1 || Math.abs(m.w - 328) > 1)) problems.push(`${where} the dialog is ${Math.round(m.w)} px wide at x ${Math.round(m.x)}, it should be 328 at 16`);
      await context.close();
    }
  }
  // the Connect dialog on "MySQL or MariaDB" (mysql-adapter 3.5) at 480 and 320 px in both themes, Advanced open and a long failure Notice: no sideways scroll,
  // every control reachable by Tab in document order, and axe finds nothing in the dialog
  for (const theme of THEMES) {
    for (const width of [480, 320]) {
      const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width, height: 800 }, colorScheme: theme });
      await context.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        if (url.pathname === "/api/v1/session") return route.fulfill(json({ version: "layout", actor: { kind: "static", role: "admin", label: "layout" } }));
        if (url.pathname === "/auth/config") return route.fulfill(json({ mode: "token" }));
        if (url.pathname === "/api/v1/sources") return route.fulfill(json({ sources: [] }));
        if (url.pathname === "/api/v1/sources/test") return route.fulfill(json({ error: "source_unreachable", message: "x", reason: "host_unreachable" }, 422));
        if (url.pathname.startsWith("/api/")) return route.fulfill(json({ error: "not_found" }, 404));
        return route.continue();
      });
      const page = await context.newPage();
      const where = `[connect mysql, ${theme}, ${width} px]`;
      await page.addInitScript((t) => { document.documentElement.setAttribute("data-theme", t); }, theme);
      await page.goto(`${origin}/#/sources`, { waitUntil: "load" });
      await page.getByRole("button", { name: "Connect Postgres" }).click();
      await page.getByRole("radio", { name: "MySQL or MariaDB" }).click();
      const dialog = page.getByRole("dialog", { name: "Connect MySQL or MariaDB" });
      await dialog.waitFor();
      for (const [label, value] of [["Host", "localhost"], ["Database", "a_database_with_a_rather_long_name_to_wrap"], ["User", "paneloom_reader"], ["Password", "layout-only"]] as const) await dialog.getByLabel(label, { exact: true }).fill(value);
      await dialog.getByText("Advanced").click();
      await dialog.getByRole("button", { name: "Test connection" }).click();
      await dialog.getByRole("alert").waitFor();
      await page.waitForTimeout(300);
      const m = await page.evaluate(() => {
        const box = document.querySelector<HTMLElement>(".pl-dialog")!;
        const r = box.getBoundingClientRect();
        const inside = [...box.querySelectorAll<HTMLElement>("input, select, textarea, button, summary")].filter((el) => !(el as HTMLButtonElement).disabled && el.tabIndex >= 0 && el.getClientRects().length > 0);
        inside.forEach((el, i) => el.setAttribute("data-layout-tab", String(i)));
        return { sideways: document.documentElement.scrollWidth - window.innerWidth, boxSideways: box.scrollWidth - box.clientWidth, left: r.left, right: r.right, vw: window.innerWidth, count: inside.length, labels: inside.map((el) => el.getAttribute("aria-label") ?? el.getAttribute("name") ?? el.tagName) };
      });
      if (m.sideways > 0) problems.push(`${where} the page scrolls sideways by ${m.sideways} px`);
      if (m.boxSideways > 0) problems.push(`${where} the dialog scrolls sideways by ${m.boxSideways} px`);
      if (m.left < -1 || m.right > m.vw + 1) problems.push(`${where} the dialog runs outside the viewport (${Math.round(m.left)} to ${Math.round(m.right)} of ${m.vw} px)`);
      // Tab from the first control walks every control once, in document order
      await page.locator('[data-layout-tab="0"]').focus();
      const walked: string[] = [];
      for (let i = 1; i < m.count; i++) {
        await page.keyboard.press("Tab");
        walked.push(await page.evaluate(() => document.activeElement?.getAttribute("data-layout-tab") ?? "outside"));
      }
      const want = Array.from({ length: m.count - 1 }, (_, i) => String(i + 1));
      if (walked.join(",") !== want.join(",")) problems.push(`${where} Tab order ${walked.join(",")} is not the document order ${want.join(",")} of ${m.labels.join(", ")}`);
      const axe = await new AxeBuilder({ page }).include(".pl-dialog").withTags([...WCAG_TAGS]).analyze();
      for (const v of axe.violations) problems.push(`${where} axe ${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(" ")).join("; ")})`);
      await context.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}

for (const v of violations) problems.push(`CSP violation ${v}`);
if (problems.length > 0) {
  console.error(`layout: ${problems.length} problem${problems.length === 1 ? "" : "s"}`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`layout: ${WIDTHS.length} widths x ${STATES.length} panel states x ${THEMES.length} themes, ${WIDGETS.length} widgets, no widget taller or wider than its grid cell; the Ask AI panel, its box and the inspector follow the rules; a dialog's scrim covers the top bar and a tooltip is above it; the Replace file confirm with 130 dashboards and 130 widgets fits at 360 and 1280 px in both themes; the Connect dialog on MySQL or MariaDB fits at 480 and 320 px in both themes with Advanced open and a failure, in Tab order, with no axe violation; ${tooltipsChecked} header tooltips (light and dark, 1440 and 390 px) show all four corners; no CSP violation on any page`);
