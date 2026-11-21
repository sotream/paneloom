/**
 * Top bar check (nav-count-badge-narrow): the built frontend (`packages/frontend/dist`) is served from 127.0.0.1 with the app's own CSP and a fake API, and opened in
 * Chromium at 639 to 720 px with "99+" on the Alerts item (and with none, at 639 px). What must hold: at 640, 680 and 719 px New dashboard is the plus icon alone, named
 * "New dashboard", and the page has no horizontal scroll; at 720 px it has its text; at 639 px the Menu button has the dot (centred on its top-right corner) and the name
 * "Menu, <countLabel>", and with no attention it is "Menu" with no dot. Offline: any other origin fails the run.
 * Needs a built `packages/frontend/dist` (`pnpm layout` builds it) and a Chromium: `A11Y_BROWSER` is its path, otherwise the one Playwright finds.
 */
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium, type BrowserContext } from "playwright-core";

const root = resolve(import.meta.dirname, "../../frontend/dist");
if (!existsSync(join(root, "index.html"))) throw new Error("packages/frontend/dist is missing: run `pnpm --filter @paneloom/frontend build` first");
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".ico": "image/x-icon" };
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

const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
/** An editor, with `triggered` alerts in the triggered state (the count is their number; 100 or more shows "99+"). */
const route = (context: BrowserContext, triggered: number) =>
  context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const path = url.pathname;
    if (path === "/api/v1/session") return route.fulfill(json({ version: "layout", actor: { kind: "static", role: "editor", label: "layout" } }));
    if (path === "/auth/config") return route.fulfill(json({ mode: "token" }));
    if (path === "/api/v1/sources") return route.fulfill(json({ sources: [{ id: "src", key: "crm", name: "CRM", type: "postgres", currency: null }] }));
    if (path === "/api/v1/dashboards") return route.fulfill(json({ dashboards: [], next: null }));
    if (path === "/api/v1/alerts") {
      const state = url.searchParams.get("state");
      const n = state === "triggered" ? triggered : 0;
      return route.fulfill(json({ alerts: Array.from({ length: n }, (_, i) => ({ id: `a${i}` })), next: null }));
    }
    if (path === "/api/v1/reports") return route.fulfill(json({ reports: [], next: null }));
    if (path.startsWith("/api/")) return route.fulfill({ status: 404, contentType: "application/json", body: '{"error":"not_found"}' });
    return route.continue();
  });

type Case = { width: number; triggered: number };
const CASES: Case[] = [
  { width: 640, triggered: 100 },
  { width: 680, triggered: 100 },
  { width: 719, triggered: 100 },
  { width: 720, triggered: 100 },
  { width: 639, triggered: 100 },
  { width: 639, triggered: 0 },
];

const browser = await chromium.launch({ headless: true, ...(process.env["A11Y_BROWSER"] && { executablePath: process.env["A11Y_BROWSER"] }) });
const problems: string[] = [];
try {
  for (const { width, triggered } of CASES) {
    const where = `[${width} px, ${triggered} alerts]`;
    const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width, height: 800 } });
    await context.addInitScript(() => window.sessionStorage.setItem("paneloom.token", "layout"));
    await route(context, triggered);
    const page = await context.newPage();
    await page.goto(`${origin}/#/dashboards`, { waitUntil: "load" });
    await page.waitForSelector(".topbar", { timeout: 20_000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);

    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (sideways > 0) problems.push(`${where} the page scrolls sideways by ${sideways} px`);

    if (width >= 640) {
      const badge = await page.evaluate(() => document.querySelector(".topbar .pl-count-badge")?.textContent ?? "");
      if (badge !== "99+") problems.push(`${where} the Alerts badge reads "${badge}", it should be 99+`);
      const newDashboard = page.locator(".topbar").getByRole("link", { name: "New dashboard" });
      if ((await newDashboard.count()) !== 1) problems.push(`${where} there is no single "New dashboard" link`);
      const text = ((await newDashboard.textContent()) ?? "").trim();
      const iconOnly = width < 720;
      if (iconOnly && text !== "") problems.push(`${where} New dashboard shows "${text}", it should be the icon alone`);
      if (!iconOnly && text !== "New dashboard") problems.push(`${where} New dashboard shows "${text}", it should show its text`);
    } else {
      const menu = page.getByRole("button", { name: /^Menu/ });
      const name = await menu.getAttribute("aria-label");
      const want = triggered > 0 ? "Menu, 100 need attention" : undefined;
      const dots = await menu.locator(".pl-appnav__dot").count();
      if (want === undefined && (name !== null || dots !== 0)) problems.push(`${where} the Menu button is "${name}" with ${dots} dot(s), it should be "Menu" with no dot`);
      if (want !== undefined) {
        if (name !== want) problems.push(`${where} the Menu button is named "${name}", it should be "${want}"`);
        const box = await menu.boundingBox();
        const dot = await menu.locator(".pl-appnav__dot").boundingBox();
        if (!box || !dot || dots !== 1) problems.push(`${where} the Menu button has no dot`);
        else {
          const cx = dot.x + dot.width / 2;
          const cy = dot.y + dot.height / 2;
          if (Math.abs(cx - (box.x + box.width)) > 1.5 || Math.abs(cy - box.y) > 1.5) problems.push(`${where} the dot is centred at ${Math.round(cx)},${Math.round(cy)}, not on the top-right corner ${Math.round(box.x + box.width)},${Math.round(box.y)}`);
        }
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}

if (problems.length > 0) {
  console.error(`layout topbar: ${problems.length} problem${problems.length === 1 ? "" : "s"}`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`layout topbar: ${CASES.length} cases (640, 680, 719, 720 and 639 px with 99+, 639 px with none): no horizontal scroll, New dashboard icon-only below 720 px and with its text from 720 px, the Menu dot on the top-right corner with its name when attention is above 0, plain "Menu" without it`);
