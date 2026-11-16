/**
 * Accessibility check of the design system: axe-core over every story of the static Storybook build, in the light and the dark theme.
 * Offline: the build is served from 127.0.0.1 and a request to any other origin fails the run. Needs a built `storybook-static/`
 * (`pnpm a11y` builds it) and a Chromium: `A11Y_BROWSER` is its path, otherwise the one Playwright finds (the CI image has it).
 */
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { AxeBuilder } from "@axe-core/playwright";
import { chromium } from "playwright-core";
import { OFF_RULES, THEMES, WCAG_TAGS, allowlistProblems, compare, report, storyIds, type AllowEntry, type Violation } from "./report.ts";

const dir = resolve(import.meta.dirname, "..");
const root = join(dir, "storybook-static");
if (!existsSync(join(root, "index.json"))) throw new Error("storybook-static/ is missing: run `pnpm build-storybook` first");

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".ico": "image/x-icon", ".map": "application/json",
};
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

const allow = JSON.parse(readFileSync(join(import.meta.dirname, "allowlist.json"), "utf8")) as AllowEntry[];
const ids = storyIds(JSON.parse(readFileSync(join(root, "index.json"), "utf8")));

const browser = await chromium.launch({ headless: true, ...(process.env["A11Y_BROWSER"] && { executablePath: process.env["A11Y_BROWSER"] }) });
const violations: Violation[] = [];
const offOrigin = new Set<string>();
try {
  for (const theme of THEMES) {
    const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width: 1280, height: 900 }, colorScheme: theme });
    await context.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith(origin) || url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
      offOrigin.add(url.slice(0, 120));
      return route.abort();
    });
    for (const id of ids) {
      const page = await context.newPage();
      await page.goto(`${origin}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story&globals=theme:${theme}`, { waitUntil: "load" });
      await page.waitForSelector("#storybook-root > *", { timeout: 15_000 });
      await page.evaluate(() => document.fonts.ready);
      // an entering menu or dialog is mid-fade for a moment, and axe would measure the blended colours: wait for the animations
      await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
      const failed = await page.evaluate(() => document.body.classList.contains("sb-show-errordisplay"));
      if (failed) throw new Error(`story ${id} [${theme}] did not render`);
      const result = await new AxeBuilder({ page }).withTags([...WCAG_TAGS]).disableRules([...OFF_RULES]).analyze();
      for (const v of result.violations) {
        violations.push({ story: id, theme, rule: v.id, impact: v.impact ?? "unknown", help: v.help, helpUrl: v.helpUrl, targets: v.nodes.map((n) => n.target.join(" ")) });
      }
      await page.close();
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}

const { unexpected, stale } = compare(violations, allow);
const problems = allowlistProblems(allow);
const text = report(unexpected, stale, problems, [...offOrigin]);
console.log(`a11y: ${ids.length} stories x ${THEMES.length} themes, ${violations.length} violations, ${allow.length} allowed`);
if (text) {
  console.error(text);
  process.exit(1);
}
console.log("a11y: no new violations");
