import { createServer, type Server } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { AxeBuilder } from "@axe-core/playwright";
import { chromium, type Browser, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OFF_RULES, THEMES, WCAG_TAGS, type Theme } from "../a11y/report.ts";

/*
 * Black-box tests of alerts-ui group 5.2, written by the tester from openspec/changes/alerts-ui alert-components (and the
 * design's keyboard notes), over the stories of a static Storybook build, in the light and the dark theme, with axe-core.
 * The stories are the interface: the components are read through their rendered roles, names and keys, never their
 * source. Needs `storybook-static/` (`pnpm build-storybook`) and a Chromium (`A11Y_BROWSER`, or the one Playwright
 * finds); without the build it is skipped.
 *
 * Assumed:
 * - The stories named below render the spec's examples (JobState/Variants, AlertBell/States and In Widget Header,
 *   RecipientsField/States, DayPicker/States, Disclosure/States, AlertsPanel/Items, AlertRow/Alerts|Reports|Webhooks,
 *   Dialog/Webhook Secret, EmptyState/Alerts) and their inputs keep state as a person uses them.
 * - "Selected" after the first Backspace is observable as a change of the chip (focus, an aria state or its markup).
 */

const root = resolve(import.meta.dirname, "../storybook-static");
// Skipped too when no browser can be launched: A11Y_BROWSER unset and Playwright's own Chromium not installed.
const hasBrowser = Boolean(process.env["A11Y_BROWSER"]) || existsSync(chromium.executablePath());
const built = existsSync(join(root, "index.json")) && hasBrowser;
const STORIES = [
  "jobstate--variants", "alertbell--states", "alertbell--in-widget-header", "alertbell--icons", "recipientsfield--states", "recipientsfield--messages",
  "daypicker--states", "disclosure--states", "alertspanel--items", "alertrow--alerts", "alertrow--reports", "alertrow--webhooks",
  "dialog--webhook-secret", "dialog--webhook", "dialog--report", "emptystate--alerts",
];

let server: Server;
let origin = "";
let browser: Browser;
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff" };

beforeAll(async () => {
  if (!built) return;
  server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname)).replace(/^([/\\])+/, "");
    const file = resolve(root, path === "" ? "index.html" : path);
    if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return void res.writeHead(404).end();
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const a = server.address();
  origin = `http://127.0.0.1:${typeof a === "object" && a ? a.port : 0}`;
  browser = await chromium.launch({ headless: true, ...(process.env["A11Y_BROWSER"] && { executablePath: process.env["A11Y_BROWSER"] }) });
}, 60_000);
afterAll(async () => {
  await browser?.close();
  server?.close();
});

async function open(id: string, theme: Theme = "light"): Promise<Page> {
  const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width: 1280, height: 900 }, colorScheme: theme });
  await context.route("**/*", (route) => (route.request().url().startsWith(origin) || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort()));
  const page = await context.newPage();
  await page.goto(`${origin}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story&globals=theme:${theme}`, { waitUntil: "load" });
  await page.waitForSelector("#storybook-root > *", { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const close = (p: Page) => p.context().close();
const story = (p: Page) => p.locator("#storybook-root");

describe.skipIf(!built)("alert-components in the stories", () => {
  it("every story of the alert components is in the build", () => {
    const ids = Object.values((JSON.parse(readFileSync(join(root, "index.json"), "utf8")) as { entries: Record<string, { id: string }> }).entries).map((e) => e.id);
    for (const id of STORIES) expect(ids, id).toContain(id);
  });

  for (const theme of THEMES)
    it(`axe-core (WCAG 2.2 AA) finds nothing in the ${theme} theme`, async () => {
      const found: string[] = [];
      for (const id of STORIES) {
        const p = await open(id, theme);
        await p.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
        const r = await new AxeBuilder({ page: p }).withTags([...WCAG_TAGS]).disableRules([...OFF_RULES]).analyze();
        for (const v of r.violations) found.push(`${id} [${theme}] ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
        await close(p);
      }
      expect(found).toEqual([]);
    }, 120_000);

  for (const theme of THEMES)
    it(`JobState: the word carries the state and the dot is hidden (${theme})`, async () => {
      const p = await open("jobstate--variants", theme);
      const snap = await story(p).ariaSnapshot();
      for (const w of ["OK", "Triggered", "Error", "Paused"]) expect(snap, w).toContain(w);
      // nothing but the four words (and the frame caption) reaches the accessibility tree: the dots are aria-hidden
      expect(snap.replace(/- paragraph: .*Figma frame.*\n?/, "").replace(/\s+/g, " ").trim()).toBe("- text: OK Triggered Error Paused");
      await close(p);
    });

  it("the new icons are aria-hidden svgs in the colour of their parent", async () => {
    const p = await open("alertbell--icons");
    const icons = await story(p).locator("svg").evaluateAll((els) => els.map((e) => ({ hidden: e.getAttribute("aria-hidden"), stroke: getComputedStyle(e).stroke, parent: getComputedStyle(e.parentElement!).color })));
    expect(icons.length, "bell, mail, webhook, play, send, pause").toBeGreaterThanOrEqual(6);
    for (const i of icons) {
      expect(i.hidden).toBe("true");
      expect(i.stroke, "currentColor").toBe(i.parent);
    }
    await close(p);
  });

  for (const theme of THEMES)
    it(`AlertBell: not colour only, the triggered bell is named and has the same tooltip; expanded sets aria-expanded and the wash, no aria-pressed (${theme})`, async () => {
      const p = await open("alertbell--states", theme);
      const bell = p.getByRole("button", { name: "Alerts: 1 triggered", expanded: false });
      await expect(bell.count()).resolves.toBe(1);
      await bell.hover();
      await bell.focus();
      const tip = p.getByRole("tooltip");
      await tip.waitFor({ timeout: 5_000 });
      expect((await tip.textContent())?.trim()).toBe("Alerts: 1 triggered");
      const opened = p.getByRole("button", { name: "Alerts: 1 triggered", expanded: true });
      expect(await opened.count()).toBe(1);
      expect(await opened.getAttribute("aria-pressed"), "a disclosure has no aria-pressed").toBeNull();
      expect(await bell.getAttribute("aria-pressed")).toBeNull();
      const wash = (l: typeof bell) => l.evaluate((e) => getComputedStyle(e).backgroundColor);
      expect(await wash(opened), "the open bell is washed").not.toBe(await wash(bell));
      for (const n of ["Alerts: all OK", "Alerts: 1 can't be checked"]) expect(await p.getByRole("button", { name: n }).count(), n).toBe(2);
      await close(p);
    });

  it("AlertBell in the header: before Show query when the widget has an alert; no bell when showAlert is unset", async () => {
    const p = await open("alertbell--in-widget-header");
    const names = (group: string) => p.getByRole("group", { name: group }).getByRole("button").evaluateAll((b) => b.map((x) => x.getAttribute("aria-label") ?? x.textContent?.trim() ?? ""));
    expect((await names("Orders today")).slice(0, 2)).toEqual(["Alerts: 1 triggered", "Show query"]);
    const revenue = await names("Revenue");
    expect(revenue.some((n) => n.startsWith("Alerts")), "no bell").toBe(false);
    expect(revenue).toContain("Show query");
    await close(p);
  });

  it("RecipientsField: Typing and removing: a comma adds, a case-only duplicate merges, Backspace selects then removes", async () => {
    const p = await open("recipientsfield--states");
    const field = p.getByRole("textbox", { name: "Email" }).first();
    // the first field of the story starts empty; its chips are the Remove buttons in the field's own box
    const own = async () => (await field.evaluate((i) => (i.closest("[class]")?.parentElement ?? i.parentElement)!.querySelectorAll("button[aria-label^='Remove ']").length));
    expect(await own()).toBe(0);
    await field.click();
    await p.keyboard.type("ops@example.test,");
    expect(await own(), "the comma adds a chip").toBe(1);
    await p.keyboard.type("OPS@example.test");
    await p.keyboard.press("Enter");
    expect(await own(), "merged silently").toBe(1);
    expect(await field.evaluate((i) => (i.closest("[class]")?.parentElement ?? i.parentElement)!.textContent)).toContain("ops@example.test");
    const look = () => field.evaluate((i) => {
      const box = (i.closest("[class]")?.parentElement ?? i.parentElement)!;
      const chip = box.querySelector("button[aria-label^='Remove ']")?.parentElement;
      return `${chip?.outerHTML ?? ""}|${document.activeElement?.outerHTML ?? ""}`;
    });
    const before = await look();
    await p.keyboard.press("Backspace");
    expect(await own(), "the first Backspace keeps the chip").toBe(1);
    expect(await look(), "the chip is selected").not.toBe(before);
    await p.keyboard.press("Backspace");
    expect(await own(), "the second removes it").toBe(0);
    await close(p);
  });

  it("RecipientsField: Eleven addresses pasted keep ten chips and say Up to 10 addresses.", async () => {
    const p = await open("recipientsfield--states");
    const field = p.getByRole("textbox", { name: "Email" }).first();
    await field.click();
    const list = Array.from({ length: 11 }, (_, i) => `p${i + 1}@example.test`).join(", ");
    await field.evaluate((i, text) => {
      const dt = new DataTransfer();
      dt.setData("text/plain", text);
      i.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    }, list);
    const box = await field.evaluate((i) => {
      const b = (i.closest("[class]")?.parentElement ?? i.parentElement)!;
      return { chips: b.querySelectorAll("button[aria-label^='Remove ']").length, text: (b.parentElement ?? b).textContent ?? "" };
    });
    expect(box.chips).toBe(10);
    expect(box.text).toContain("Up to 10 addresses.");
    await close(p);
  });

  it("RecipientsField: the messages are FormField messages with the spec's words", async () => {
    const p = await open("recipientsfield--messages");
    const text = await story(p).textContent();
    expect(text).toContain("Enter one plain address, like name@example.com.");
    expect(text).toContain("This server only sends to: example.test.");
    expect(await p.getByRole("textbox", { name: "Email" }).first().getAttribute("placeholder")).toBe("Add email address");
    await close(p);
  });

  it("DayPicker: The last day stays, a group named Days, full day names; another day still toggles", async () => {
    const p = await open("daypicker--states");
    const only = p.getByRole("group", { name: "Days" }).nth(1);
    expect(await only.getByRole("button").count()).toBe(7);
    for (const d of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]) expect(await only.getByRole("button", { name: d, exact: true }).count(), d).toBe(1);
    const mon = only.getByRole("button", { name: "Monday" });
    await mon.click();
    expect(await mon.getAttribute("aria-pressed"), "the last day ignores the press").toBe("true");
    expect(await only.textContent()).not.toContain("Pick at least one day");
    const tue = only.getByRole("button", { name: "Tuesday" });
    await tue.click();
    expect(await tue.getAttribute("aria-pressed"), "the control: a second day toggles on").toBe("true");
    await mon.click();
    expect(await mon.getAttribute("aria-pressed"), "with two days Monday turns off").toBe("false");
    await close(p);
  });

  it("Disclosure: Keyboard: Space expands, aria-expanded is true, and the fields are in the tab order", async () => {
    const p = await open("disclosure--states");
    const row = p.getByRole("button", { name: "Advanced", exact: true });
    expect(await row.getAttribute("aria-expanded")).toBe("false");
    await row.focus();
    await p.keyboard.press("Space");
    expect(await row.getAttribute("aria-expanded")).toBe("true");
    const controls = await row.getAttribute("aria-controls");
    expect(controls, "aria-controls names the fields").toBeTruthy();
    await p.keyboard.press("Tab");
    const inside = await p.evaluate((id) => !!document.getElementById(id!)?.contains(document.activeElement), controls);
    expect(inside, "Tab moves into the opened fields").toBe(true);
    await close(p);
  });

  it("AlertItem: An item in error shows Error, the name, the rule line and Couldn't check: Source unreachable", async () => {
    const p = await open("alertspanel--items");
    const item = p.getByRole("button", { name: /^Error Revenue dropped/ });
    expect(await item.count()).toBe(1);
    const t = (await item.textContent())!;
    for (const part of ["Error", "Revenue dropped", "Below 5,000 · every hour · 3 addresses", "Couldn't check: Source unreachable (3×)"]) expect(t, part).toContain(part);
    expect(await p.getByRole("button", { name: "Alert actions" }).count(), "one ⋯ per item").toBe(7);
    await close(p);
  });

  it("AlertItem: line 3 of an error with one failed check has no (n×); with two it ends with (2×)", async () => {
    const p = await open("alertspanel--items");
    const lines = async (name: RegExp) => (await p.getByRole("button", { name }).first().evaluate((b) => (b as HTMLElement).innerText.split("\n").map((x) => x.trim()).filter(Boolean)));
    const one = await lines(/^Error Orders check/);
    expect(one[3], "line 3").toMatch(/^Couldn't check: .+/);
    expect(one[3], "one failed check: no count").not.toMatch(/\(\d+×\)/);
    const two = await lines(/^Error Refunds check/);
    expect(two[3], "two failed checks").toMatch(/^Couldn't check: .+ \(2×\)$/);
    await close(p);
  });

  it("AlertItem: a manual pause has no third line; a pause with a reason has the reason", async () => {
    const p = await open("alertspanel--items");
    const lines = async (name: RegExp) => (await p.getByRole("button", { name }).first().evaluate((b) => (b as HTMLElement).innerText.split("\n").map((x) => x.trim()).filter(Boolean)));
    expect(await lines(/^Paused Checkout errors/), "no detail: state, name, rule only").toEqual(["Paused", "Checkout errors", "Above 2% · every hour · 1 webhook"]);
    const withReason = await lines(/^Paused Signups slow/);
    expect(withReason.length, "state, name, rule, reason").toBe(4);
    expect(withReason[3]).toBe("Creator's token revoked");
    await close(p);
  });

  it("AlertItem: the rule line says where it goes in words (1 address, 1 webhook / 1 webhook)", async () => {
    const p = await open("alertspanel--items");
    const t = (await story(p).textContent())!;
    expect(t).toContain("Above 3% · every 15 min · 1 address, 1 webhook");
    expect(t).toContain("Above 2% · every hour · 1 webhook");
    await close(p);
  });

  const SENDS: Record<string, string[]> = {
    "alertrow--alerts": ["1 address and 1 webhook", "3 addresses", "2 addresses", "1 address", "2 webhooks"],
    "alertrow--reports": ["2 addresses and 1 webhook", "4 addresses", "1 address", "1 address", "2 webhooks"],
  };
  const NEW_ROW: Record<string, string> = { "alertrow--alerts": "Refunds to webhooks", "alertrow--reports": "Weekly to webhooks" };
  for (const [id, name] of Object.entries(NEW_ROW))
    it(`Sends to in words (${id}): ${name} reads "2 webhooks" with no addresses`, async () => {
      const p = await open(id);
      const row = p.getByRole("table").first().getByRole("row").filter({ hasText: name });
      expect(await row.count()).toBe(1);
      const cells = await row.first().evaluate((r) => { const c = r.querySelectorAll("td"); return (c[c.length - 2]?.textContent ?? "").trim(); });
      expect(cells).toContain("2 webhooks");
      expect(cells).not.toContain("address");
      await close(p);
    });

  for (const [id, words] of Object.entries(SENDS))
    it(`Sends to in words (${id}): the cell's words are singular or plural, addresses first, joined by " and "`, async () => {
      const p = await open(id);
      const sends = await p.getByRole("table").first().getByRole("row").evaluateAll((rows) =>
        rows.slice(1).map((r) => { const c = r.querySelectorAll("td"); return (c[c.length - 2]?.textContent ?? "").trim(); }));
      expect(sends.length).toBe(words.length);
      for (let i = 0; i < words.length; i++) expect(sends[i], `row ${i + 1}`).toContain(words[i]);
      await close(p);
    });

  const HEADERS: Record<string, string[]> = {
    "alertrow--alerts": ["State", "Alert", "Condition", "Last value", "Checks", "Sends to"],
    "alertrow--reports": ["State", "Report", "Schedule", "Last sent", "Next", "Sends to"],
    "alertrow--webhooks": ["Destination", "Used by", "Secret"],
  };
  for (const [id, labels] of Object.entries(HEADERS))
    it(`Table semantics (${id}): a table with the column headers; the name cell holds the link; ⋯ is outside the link`, async () => {
      const p = await open(id);
      const table = p.getByRole("table");
      expect(await table.count()).toBeGreaterThanOrEqual(1);
      const heads = (await table.first().getByRole("columnheader").allTextContents()).map((x) => x.trim()).filter(Boolean);
      expect(heads).toEqual(labels);
      const rows = table.first().getByRole("row");
      const n = await rows.count();
      expect(n, "a header and body rows").toBeGreaterThanOrEqual(3);
      const nameCol = labels[0] === "Destination" ? 0 : 1;
      for (let i = 1; i < n; i++) {
        const row = rows.nth(i);
        const links = await row.getByRole("link").count();
        if (links > 0) expect(await row.getByRole("cell").nth(nameCol).getByRole("link").count(), "every link of the row is in the name cell").toBe(links);
        const menu = row.getByRole("button", { name: /actions/i });
        for (let m = 0; m < (await menu.count()); m++) expect(await menu.nth(m).evaluate((b) => !!b.closest("a")), "⋯ outside the link").toBe(false);
      }
      if (id === "alertrow--alerts") expect(await table.first().getByRole("link").count(), "each alert row has its link").toBe(n - 1);
      await close(p);
    });

  it("webhook-secret: The secret cannot be dismissed by accident: Esc and a scrim click leave it open; it has Done and no Close", async () => {
    const p = await open("dialog--webhook-secret");
    const dialog = p.getByRole("dialog", { name: "Webhook added" });
    expect(await dialog.count()).toBe(1);
    await p.keyboard.press("Escape");
    expect(await dialog.isVisible(), "after Esc").toBe(true);
    await p.mouse.click(4, 4);
    expect(await dialog.isVisible(), "after a click outside the dialog").toBe(true);
    expect(await dialog.getByRole("button", { name: /^close$/i }).count(), "no Close button").toBe(0);
    expect(await dialog.getByRole("button").allTextContents().then((b) => b.map((x) => x.trim()))).toEqual(["Copy", "Done"]);
    expect(await dialog.locator("code").count()).toBe(1);
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(dialog.waitFor({ state: "detached", timeout: 5_000 }).then(() => true), "only Done closes it").resolves.toBe(true);
    await close(p);
    // the control: the story of the plain webhook dialog does close on Esc, so the stories pass a working close
    const c = await open("dialog--webhook");
    expect(await c.getByRole("dialog").count()).toBe(1);
    await c.keyboard.press("Escape");
    await c.getByRole("dialog").waitFor({ state: "detached", timeout: 5_000 });
    await close(c);
  });

  for (const theme of THEMES)
    it(`EmptyState page=alerts: The texts, exactly (${theme})`, async () => {
      const p = await open("emptystate--alerts", theme);
      expect(await p.getByRole("heading").allTextContents()).toEqual(["No alerts or reports yet"]);
      expect(await p.getByText(/^Open a dashboard/).textContent()).toBe("Open a dashboard, select a KPI card or a line chart, and add an alert in its Alerts tab. A report starts from the dashboard menu: ⋯ → Email report.");
      expect(await p.getByRole("button").allTextContents()).toEqual(["Open dashboards"]);
      await close(p);
    });
});
