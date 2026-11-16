/**
 * Layout check of the dashboard canvas: the built frontend (`packages/frontend/dist`) is served from 127.0.0.1 with a fake API, a dashboard of every widget kind is
 * opened in Chromium at four widths in the light and the dark theme, and every widget is measured. Offline: any other origin fails the run.
 *
 * What must hold (it did not, three times): in the 12-column grid a widget is exactly `h` row units high (`h * row-unit + (h - 1) * gutter`) whatever it holds, so a long table, a note
 * under a chart or a wide note on a card never makes its row, and the widgets beside it, taller; and at every width nothing inside a widget sticks out past its edges.
 * Needs a built `packages/frontend/dist` (`pnpm layout` builds it) and a Chromium: `A11Y_BROWSER` is its path, otherwise the one Playwright finds.
 */
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { RUNS, WIDGETS } from "./fixture.ts";

const root = resolve(import.meta.dirname, "../../frontend/dist");
if (!existsSync(join(root, "index.html"))) throw new Error("packages/frontend/dist is missing: run `pnpm --filter @paneloom/frontend build` first");
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".ico": "image/x-icon" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = resolve(root, path === "" ? "index.html" : path);
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
});
await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
const address = server.address();
const origin = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;

const ID = "layout";
const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const record = { id: ID, sourceId: "src", title: "Layout", version: 1, updatedAt: "2026-03-26T00:00:00.000Z", dashboard: { version: 2, title: "Layout", widgets: WIDGETS } };

const WIDTHS = [1440, 1280, 1024, 800];
const THEMES = ["light", "dark"] as const;
/** Widths at which the grid has 12 columns: the canvas is at least this wide. The runner reads it from the grid itself, not from this list. */
const problems: string[] = [];
const browser = await chromium.launch({ headless: true, ...(process.env["A11Y_BROWSER"] && { executablePath: process.env["A11Y_BROWSER"] }) });
try {
  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width, height: 1400 }, colorScheme: theme });
      await context.addInitScript(() => window.sessionStorage.setItem("paneloom.token", "layout"));
      await context.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        const path = url.pathname;
        if (path === "/api/v1/session") return route.fulfill(json({ version: "layout", actor: { kind: "static", role: "admin", label: "layout" } }));
        if (path === "/auth/config") return route.fulfill(json({ mode: "token" }));
        if (path === "/api/v1/sources") return route.fulfill(json({ sources: [{ id: "src", key: "crm", name: "CRM", type: "postgres", currency: null }] }));
        if (path === `/api/v1/dashboards/${ID}`) return route.fulfill(json(record));
        const run = /^\/api\/v1\/dashboards\/layout\/widgets\/([^/]+)\/run$/.exec(path);
        if (run) return route.fulfill(json({ widgetId: run[1], currency: null, ...(RUNS[run[1]!] ?? { columns: [], rows: [], rowCount: 0, truncated: false, durationMs: 1, sql: "", params: [] }) }));
        if (path.startsWith("/api/")) return route.fulfill(json({ error: "not_found" }, 404));
        return route.continue();
      });
      const page = await context.newPage();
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
            if (clipped) { /* the box that clips it is itself measured against the widget below */ }
            if (r.right > wr.right + 1 || r.left < wr.left - 1 || r.bottom > wr.bottom + 1) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]} right ${Math.round(r.right - wr.right)} bottom ${Math.round(r.bottom - wr.bottom)}`);
          }
          return { id: w.dataset["widgetId"]!, height: wr.height, out: out.slice(0, 3) };
        });
        return { cols, unit, gutter, widgets };
      });
      const where = `[${theme}, ${width} px, ${m.cols} columns]`;
      const debug = process.env["LAYOUT_DEBUG"]; // LAYOUT_DEBUG=<widget id>: the heights of the boxes inside that widget, for finding what stretches it
      if (debug && theme === "light" && width === 1440) {
        console.log(await page.evaluate((id) => {
          const lines: string[] = [];
          const walk = (el: Element, depth: number) => {
            if (depth > 7) return;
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
        if (m.cols === 12) {
          const want = spec.layout.h * m.unit + (spec.layout.h - 1) * m.gutter;
          if (Math.abs(w.height - want) > 1) problems.push(`${where} ${w.id} is ${Math.round(w.height)} px high, a ${spec.layout.h}-row widget is ${Math.round(want)} px (row unit ${m.unit}, gutter ${m.gutter})`);
        }
        if (w.out.length > 0) problems.push(`${where} ${w.id} has content past its edges: ${w.out.join("; ")}`);
      }
      if (m.widgets.length < WIDGETS.length) problems.push(`${where} only ${m.widgets.length} of ${WIDGETS.length} widgets were drawn`);
      await context.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}

if (problems.length > 0) {
  console.error(`layout: ${problems.length} problem${problems.length === 1 ? "" : "s"}`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`layout: ${WIDTHS.length} widths x ${THEMES.length} themes, ${WIDGETS.length} widgets, no widget taller or wider than its grid cell`);
