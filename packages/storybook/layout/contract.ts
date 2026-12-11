/**
 * Layout check of the Storybook docs pages (storybook-structure): the Contract story of each widget fits a 390 px phone without the page scrolling sideways (light and dark),
 * and Foundations / Colors shows no alias reference (`{color.text-muted}`) instead of a colour. Needs a built `storybook-static/` and a Chromium (`A11Y_BROWSER`).
 */
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";

const root = resolve(import.meta.dirname, "../storybook-static");
if (!existsSync(join(root, "index.html"))) throw new Error("storybook-static/ is missing: run `pnpm build-storybook` first");
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".ico": "image/x-icon" };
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

const problems: string[] = [];
const CONTRACTS = ["kpicard", "linechart", "barchart", "datatable", "filter"];
const browser = await chromium.launch({ headless: true, ...(process.env["A11Y_BROWSER"] && { executablePath: process.env["A11Y_BROWSER"] }) });
try {
  for (const theme of ["light", "dark"] as const) {
    const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width: 390, height: 900 }, colorScheme: theme });
    const page = await context.newPage();
    for (const id of [...CONTRACTS.map((c) => `${c}--contract`), "foundations-colors--colors"]) {
      await page.goto(`${origin}/iframe.html?id=${id}&viewMode=story&globals=theme:${theme}`, { waitUntil: "load" });
      await page.waitForSelector("#storybook-root > *", { timeout: 15_000 });
      await page.evaluate(() => document.fonts.ready);
      const r = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - window.innerWidth, alias: /\{(color|data)\.[a-z0-9-]+\}/.test(document.body.innerText) }));
      if (r.over > 0) problems.push(`[${theme}] ${id} scrolls sideways at 390 px by ${r.over} px`);
      if (r.alias) problems.push(`[${theme}] ${id} shows an unresolved alias`);
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`contract: ${CONTRACTS.length} Contract stories fit 390 px in both themes; Colors shows no unresolved alias`);
