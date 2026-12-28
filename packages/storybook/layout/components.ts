/**
 * Layout check of the design-system Dialog and Notice (dialog-notice): the static Storybook build is served from 127.0.0.1 and measured in Chromium in both themes.
 * A dialog is 440 px wide (480 for the forms); at 375 px it is full width with 16 px margins (343 px), is never taller than the viewport and nothing scrolls sideways;
 * a notice takes the width of its container at four widths and nothing sticks out of it. The alerts components (alert-components): the three new dialog widths, the report dialog's scrolling body, the panel and fields at the notice widths, the job tables' row heights and column widths. Needs a built `storybook-static/` (`pnpm layout` builds it) and a Chromium (`A11Y_BROWSER`).
 */
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium, type Page } from "playwright-core";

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

const THEMES = ["light", "dark"] as const;
const NOTICE_WIDTHS = [320, 375, 640, 800, 1024, 1280];
/** The viewport widths of the card grid and the columns each must give (the page's story is 1200 wide at most, minus the story's own 20 px padding): 1280 gives three of 384, 800 two, 600 one, 320 one that fits. */
const GRID_WIDTHS: [number, number][] = [[1280, 3], [800, 2], [600, 1], [320, 1]];
/** The page's grid at five widths: [window, Dashboards columns, card width, Sources columns, card width] (design.md, the arithmetic table). */
const WIDE_WIDTHS: [number, number, number, number, number][] = [[1024, 2, 456, 2, 460], [1280, 3, 378.67, 3, 384], [1440, 3, 432, 4, 322], [1920, 5, 342.4, 5, 348.8], [2560, 5, 470.4, 5, 476.8]];
const problems: string[] = [];

async function open(page: Page, id: string, theme: string) {
  await page.goto(`${origin}/iframe.html?id=${id}&viewMode=story&globals=theme:${theme}`, { waitUntil: "load" });
  await page.waitForSelector("#storybook-root > *", { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
}
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

const browser = await chromium.launch({ headless: true, ...(process.env["A11Y_BROWSER"] && { executablePath: process.env["A11Y_BROWSER"] }) });
try {
  for (const theme of THEMES) {
    // the widths of the five types (a viewport wide enough for the stage)
    const wide = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width: 1280, height: 900 }, colorScheme: theme });
    const page = await wide.newPage();
    for (const [id, want] of [["dialog--confirm", 440], ["dialog--danger", 440], ["dialog--token", 440], ["dialog--connect", 480], ["dialog--upload", 480], ["dialog--report", 480], ["dialog--report-new", 480], ["dialog--webhook", 440], ["dialog--currency", 440], ["dialog--webhook-secret", 440], ["dialog--list-single-version", 480], ["dialog--list-many-days", 480], ["dialog--share-restricted", 480], ["dialog--share-open", 480], ["dialog--share-source-access", 480]] as const) {
      await open(page, id, theme);
      const w = await page.locator(".pl-dialog").evaluate((el) => el.getBoundingClientRect().width);
      if (Math.abs(w - want) > 1) problems.push(`[${theme}] ${id} is ${Math.round(w)} px wide, it should be ${want}`);
    }
    await open(page, "dialog--long-content", theme);
    const long = await page.locator(".pl-dialog").evaluate((el) => ({ box: el.getBoundingClientRect().height, stage: (el.parentElement as HTMLElement).getBoundingClientRect().height, scrolls: el.scrollHeight > el.clientHeight, scrimScrolls: (el.parentElement as HTMLElement).scrollHeight > (el.parentElement as HTMLElement).clientHeight }));
    if (long.box > long.stage + 1 || !long.scrolls || long.scrimScrolls) problems.push(`[${theme}] a tall dialog: box ${Math.round(long.box)} px in a stage of ${Math.round(long.stage)}, scrolls ${long.scrolls}, the scrim scrolls ${long.scrimScrolls}`);
    await wide.close();

    // a phone: the dialog open at 375 px
    const phone = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width: 375, height: 667 }, colorScheme: theme });
    const p = await phone.newPage();
    for (const story of ["dialog--viewport", "dialog--list-viewport", "dialog--share-viewport", "dialog--currency-viewport"]) {
    await open(p, story, theme);
    const box = await p.locator(".pl-dialog").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, w: r.width, h: r.height, vh: window.innerHeight, scrolls: el.scrollHeight > el.clientHeight };
    });
    if (Math.abs(box.w - 343) > 1 || Math.abs(box.x - 16) > 1) problems.push(`[${theme}] 375 px (${story}): the dialog is ${Math.round(box.w)} px wide at x ${Math.round(box.x)}, it should be 343 at 16`);
    if (box.h > box.vh + 1) problems.push(`[${theme}] 375 px: the dialog is ${Math.round(box.h)} px high in a ${box.vh} px viewport`);
    if ((await sideways(p)) > 0) problems.push(`[${theme}] 375 px: the page scrolls sideways with a dialog open`);
    }
    await phone.close();

    // a notice at four widths
    for (const width of NOTICE_WIDTHS) {
      const ctx = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width, height: 900 }, colorScheme: theme });
      const n = await ctx.newPage();
      for (const id of ["notice--with-title", "notice--without-title", "notice--long-message", "notice--widths"]) {
        await open(n, id, theme);
        const out = await n.locator(".pl-notice").evaluateAll((els) =>
          els.flatMap((el, i) => {
            const r = el.getBoundingClientRect();
            const parent = (el.parentElement as HTMLElement).getBoundingClientRect();
            const bad: string[] = [];
            if (r.right > parent.right + 1 || r.left < parent.left - 1) bad.push(`notice ${i} (${Math.round(r.width)} px) is outside its container (${Math.round(parent.width)} px)`);
            if (el.scrollWidth > el.clientWidth + 1) bad.push(`notice ${i} has content past its edge`);
            return bad;
          }),
        );
        for (const o of out) problems.push(`[${theme}] ${width} px ${id}: ${o}`);
        if ((await sideways(n)) > 0) problems.push(`[${theme}] ${width} px ${id}: the page scrolls sideways`);
      }
      await ctx.close();
    }
    // the alerts components (alert-components): the report dialog in a short window keeps its header and footer and scrolls its body
    const short = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width: 1280, height: 520 }, colorScheme: theme });
    const sh = await short.newPage();
    await open(sh, "dialog--report", theme);
    const rep = await sh.locator(".pl-dialog").evaluate((el) => {
      const box = el.getBoundingClientRect();
      const stage = (el.parentElement as HTMLElement).getBoundingClientRect();
      const head = el.querySelector(".pl-dialog__header")!.getBoundingClientRect();
      const foot = el.querySelector(".pl-dialog__footer")!.getBoundingClientRect();
      const body = el.querySelector<HTMLElement>(".pl-dialog__body")!;
      return { fits: box.height <= stage.height + 1, head: head.top >= box.top - 1, foot: foot.bottom <= box.bottom + 1, scrolls: body.scrollHeight > body.clientHeight, boxScrolls: el.scrollHeight > el.clientHeight + 1 };
    });
    if (!rep.fits || !rep.head || !rep.foot || !rep.scrolls || rep.boxScrolls) problems.push(`[${theme}] the report dialog in a short window: ${JSON.stringify(rep)}; the header and the footer stay, only the body scrolls`);
    await short.close();
    // the panel and the fields fit their container at every notice width; the list tables at the page widths (the narrow layouts wait for the designer)
    for (const width of NOTICE_WIDTHS) {
      const ctx = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width, height: 900 }, colorScheme: theme });
      const n = await ctx.newPage();
      const ids = ["alertspanel--items", "alertspanel--form-edit", "alertspanel--form-new", "recipientsfield--states", "recipientsfield--messages", "daypicker--states", "disclosure--states", "jobstate--variants", "emptystate--alerts", ...(width >= 1024 ? ["alertrow--alerts", "alertrow--reports", "alertrow--webhooks"] : [])];
      for (const id of ids) {
        await open(n, id, theme);
        if ((await sideways(n)) > 0) problems.push(`[${theme}] ${width} px ${id}: the page scrolls sideways`);
        const out = await n.locator(".pl-alerts-panel, .pl-recipients, .pl-daypicker__row, .pl-jobs, .pl-disclosure").evaluateAll((els) =>
          els.flatMap((el) => (el.scrollWidth > el.clientWidth + 1 ? [`${el.className} has content past its edge`] : [])),
        );
        for (const o of out) problems.push(`[${theme}] ${width} px ${id}: ${o}`);
      }
      await ctx.close();
    }
    const jobs = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width: 1280, height: 900 }, colorScheme: theme });
    const j = await jobs.newPage();
    await open(j, "alertrow--alerts", theme);
    const rows = await j.locator(".pl-jobs tr").evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
    if (rows[0] !== 32 || rows.slice(1).some((h) => h !== 56)) problems.push(`[${theme}] the alert table's rows are ${rows.join(", ")} px high; the header should be 32 and a row 56`);
    // page-table-widths: no column fills; the table ends at its last column and a name column is at most 280 px
    const cols = await j.locator(".pl-jobs thead th").evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width - parseFloat(getComputedStyle(el).paddingLeft))));
    const table = await j.locator(".pl-jobs").evaluate((el) => ({ table: Math.round(el.getBoundingClientRect().width), wrap: Math.round(el.parentElement!.getBoundingClientRect().width) }));
    if (cols.some((w) => w > 280 + 1)) problems.push(`[${theme}] the alert columns are ${cols.join(", ")} px; none should pass 280`);
    if (table.table >= table.wrap) problems.push(`[${theme}] the alert table is ${table.table} px in a ${table.wrap} px page; with no fill column it should end at its last column`);
    // activity-log "Fixed columns", "A narrow window"; app-navigation "A pinned actions column"
    await j.setViewportSize({ width: 1440, height: 900 });
    await open(j, "activityrow--list", theme);
    const activity = () => j.locator(".pl-activity-wrap").evaluate((w) => {
      const chevron = w.querySelector("tbody .pl-activity__toggle")!.getBoundingClientRect();
      const box = w.getBoundingClientRect();
      return {
        frame: Math.round(box.width), sideways: w.scrollWidth - w.clientWidth, chevronInside: chevron.right <= box.right && chevron.left >= box.left,
        cols: [...w.querySelectorAll("thead tr > *")].map((c) => Math.round(c.getBoundingClientRect().width)),
      };
    });
    const before = await activity();
    await j.locator(".pl-activity__col--dashboard > .pl-activity__text").first().evaluate((el) => (el.textContent = "A source with a very long name ".repeat(3)));
    const after = await activity();
    const [time, event, ...rest] = before.cols;
    if (before.frame !== 960 || before.sideways > 0 || !before.chevronInside || time !== 56 || Math.abs(event! - 370) > 1 || rest.join() !== "128,176,112,64,52" || after.cols.join() !== before.cols.join())
      problems.push(`[${theme}] the Activity table at 1440 px: ${JSON.stringify({ before, after })}; a 960 px frame, columns 56, 370, 128, 176, 112, 64, 52 that a long value does not move`);
    await j.setViewportSize({ width: 700, height: 900 });
    const narrow = await activity();
    if (narrow.sideways <= 0 || !narrow.chevronInside || narrow.cols[1] !== 240 || (await sideways(j)) > 0) problems.push(`[${theme}] the Activity table at 700 px: ${JSON.stringify(narrow)}; Event 240, the frame scrolls, the chevron stays in it`);
    await open(j, "alertrow--reports", theme);
    const pinned = await j.locator(".pl-jobs-wrap").evaluate((w) => {
      const box = w.getBoundingClientRect();
      const menu = w.querySelector("tbody .pl-jobs__menu button")!;
      const m = menu.getBoundingClientRect();
      return { sideways: w.scrollWidth - w.clientWidth, inside: m.right <= box.right && menu.contains(document.elementFromPoint(m.x + m.width / 2, m.y + m.height / 2)) };
    });
    if (pinned.sideways <= 0 || !pinned.inside) problems.push(`[${theme}] the ⋯ of Reports at 700 px: ${JSON.stringify(pinned)}; the frame scrolls and ⋯ stays in it at scroll 0`);
    await j.setViewportSize({ width: 1280, height: 900 });
    await open(j, "jobstate--variants", theme);
    const chipH = await j.locator(".pl-job-state").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    if (chipH.some((h) => Math.abs(h - 20) > 0.5)) problems.push(`[${theme}] a JobState is ${chipH.join(", ")} px high, it should be 20`);
    await open(j, "recipientsfield--states", theme);
    const field = await j.locator(".pl-recipients").first().evaluate((el) => el.getBoundingClientRect().height);
    const chip = await j.locator(".pl-rchip").first().evaluate((el) => el.getBoundingClientRect().height);
    if (Math.abs(field - 32) > 0.5 || Math.abs(chip - 24) > 0.5) problems.push(`[${theme}] the empty recipients field is ${field} px high (32) and a chip ${chip} px (24)`);
    await open(j, "daypicker--states", theme);
    const day = await j.locator(".pl-day").first().evaluate((el) => el.getBoundingClientRect().height);
    if (Math.abs(day - 30) > 0.5) problems.push(`[${theme}] a DayToggle is ${day} px high, it should be 30`);
    await jobs.close();

    // the searchable select (searchable-select): the popup is 280 px under a 240 px trigger, 4 px below it, its list at most 256 px high; the trailing texts line up and are not cut
    const sel = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width: 1280, height: 900 }, colorScheme: theme });
    const sl = await sel.newPage();
    for (const id of ["searchableselect--open", "searchableselect--long-label"]) {
      await open(sl, id, theme);
      const m = await sl.evaluate(() => {
        const menu = document.querySelector<HTMLElement>(".pl-select-menu")!.getBoundingClientRect();
        const trigger = document.querySelector(".pl-searchable__trigger")!.getBoundingClientRect();
        const list = document.querySelector<HTMLElement>(".pl-select-menu__list")!;
        const rights = [...document.querySelectorAll(".pl-option__trailing")].map((el) => Math.round(el.getBoundingClientRect().right));
        const cut = [...document.querySelectorAll<HTMLElement>(".pl-option__trailing")].some((el) => el.scrollWidth > el.clientWidth + 1);
        return { w: menu.width, gap: menu.top - trigger.bottom, list: list.getBoundingClientRect().height, scrolls: list.scrollHeight > list.clientHeight, aligned: new Set(rights).size === 1, cut };
      });
      if (Math.abs(m.w - 280) > 1 || Math.abs(m.gap - 4) > 1 || m.list > 256.5 || !m.scrolls || !m.aligned || m.cut) problems.push(`[${theme}] ${id}: ${JSON.stringify(m)}; it should be 280 wide, 4 px under the trigger, a list of at most 256 px that scrolls, trailing texts in one column and whole`);
    }
    // the plain menu (select-plain-menu): at least 280 px under a 240 px trigger, rows of 32 px, no visible search row, the check on the right, every row (no 8-row cap) in a tall window;
    // in a short one it stays inside the window and its list scrolls with the fade over the bottom edge
    await open(sl, "searchableselect--plain-open", theme);
    const plain = await sl.evaluate(() => {
      const menu = document.querySelector<HTMLElement>(".pl-select-menu")!;
      const m = menu.getBoundingClientRect();
      const trigger = document.querySelector(".pl-searchable__trigger")!.getBoundingClientRect();
      const rows = [...menu.querySelectorAll<HTMLElement>('[role="option"]')];
      const search = menu.querySelector(".pl-select-menu__search")!.getBoundingClientRect();
      const sel = menu.querySelector('[aria-selected="true"]')!;
      const check = sel.querySelector(".pl-option__check svg")?.getBoundingClientRect();
      return { w: m.width, gap: m.top - trigger.bottom, rows: rows.length, heights: [...new Set(rows.map((r) => Math.round(r.getBoundingClientRect().height)))], searchH: search.width * search.height, checkRight: check ? Math.round(sel.getBoundingClientRect().right - check.right) : null, inWindow: m.bottom <= window.innerHeight };
    });
    if (Math.abs(plain.w - 280) > 1 || Math.abs(plain.gap - 4) > 1 || plain.rows !== 14 || plain.heights.join() !== "32" || plain.searchH > 4 || plain.checkRight === null || plain.checkRight > 16 || !plain.inWindow) problems.push(`[${theme}] the plain menu: ${JSON.stringify(plain)}; 280 wide, 4 px under the trigger, 14 rows of 32 px, no search row, the check at the right, inside the window`);
    await sl.setViewportSize({ width: 1280, height: 320 });
    await open(sl, "searchableselect--plain-open", theme);
    const lowWin = await sl.evaluate(() => {
      const menu = document.querySelector<HTMLElement>(".pl-select-menu")!;
      const m = menu.getBoundingClientRect();
      const view = menu.querySelector<HTMLElement>(".pl-scroll__view")!;
      return { top: m.top, bottom: m.bottom, h: window.innerHeight, scrolls: view.scrollHeight > view.clientHeight + 1, fade: getComputedStyle(menu.querySelector(".pl-scroll__fade")!).display };
    });
    if (lowWin.top < 0 || lowWin.bottom > lowWin.h + 0.5 || !lowWin.scrolls || lowWin.fade !== "block") problems.push(`[${theme}] the plain menu in a 320 px window: ${JSON.stringify(lowWin)}; it stays inside the window, scrolls and shows the fade`);
    await sl.setViewportSize({ width: 1280, height: 900 });
    await sel.close();
    const selPhone = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width: 375, height: 667 }, colorScheme: theme });
    const sph = await selPhone.newPage();
    for (const id of ["searchableselect--in-report-dialog", "searchableselect--open"]) {
      await open(sph, id, theme);
      const m = await sph.evaluate(() => {
        const menu = document.querySelector<HTMLElement>(".pl-select-menu")!.getBoundingClientRect();
        const cut = [...document.querySelectorAll<HTMLElement>(".pl-option__trailing")].some((el) => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > menu.right);
        return { left: menu.left, right: window.innerWidth - menu.right, cut };
      });
      if (m.left < 15.5 || m.right < 15.5 || m.cut) problems.push(`[${theme}] 375 px ${id}: ${JSON.stringify(m)}; the menu keeps 16 px at each side and its trailing texts are whole`);
      if ((await sideways(sph)) > 0) problems.push(`[${theme}] 375 px ${id}: the page scrolls sideways with the menu open`);
    }
    await selPhone.close();
    // the shell's components: the card grid at four widths, the cards' size, the bar, the nav item's width, the empty state
    for (const [width, columns] of GRID_WIDTHS) {
      const ctx = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width, height: 900 }, colorScheme: theme });
      const g = await ctx.newPage();
      for (const id of ["dashboardcard--in-the-grid", "sourcecard--in-the-grid"]) {
        await open(g, id, theme);
        const cells = await g.locator(".pl-card-grid > *").evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), w: r.width }; }));
        const cols = new Set(cells.map((c) => c.x)).size;
        if (cols !== columns) problems.push(`[${theme}] ${width} px ${id}: ${cols} columns, it should be ${columns}`);
        const col = id.startsWith("dashboardcard") ? 378.67 : 384; // Dashboards has a 32 px column gap (three of (1200 - 64) / 3), Sources 24 px
        if (width === 1280 && cells.some((c) => Math.abs(c.w - col) > 1)) problems.push(`[${theme}] 1280 px ${id}: a card is ${cells.map((c) => Math.round(c.w)).join(", ")} px wide, it should be ${col}`);
        if ((await sideways(g)) > 0) problems.push(`[${theme}] ${width} px ${id}: the page scrolls sideways`);
      }
      await ctx.close();
    }
    // the page's card grid with ten cards at the five page widths (Card grid columns): the grid gets the page's room, the window minus two 40 px insets; columns = min(5, floor((room + gap) / (320 + gap))), the cards share the room
    for (const [width, dashCols, dashCard, srcCols, srcCard] of WIDE_WIDTHS) {
      const ctx = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width, height: 900 }, colorScheme: theme });
      const g = await ctx.newPage();
      for (const [id, columns, card] of [["dashboardcard--wide-grid", dashCols, dashCard], ["sourcecard--wide-grid", srcCols, srcCard]] as const) {
        await open(g, id, theme);
        await g.locator(".pl-card-grid").evaluate((el) => { (el as HTMLElement).style.width = `${window.innerWidth - 80}px`; });
        const cells = await g.locator(".pl-card-grid > *").evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), w: r.width }; }));
        const cols = new Set(cells.map((c) => c.x)).size;
        if (cols !== columns) problems.push(`[${theme}] ${width} px ${id}: ${cols} columns, it should be ${columns}`);
        if (cells.some((c) => Math.abs(c.w - card) > 0.5)) problems.push(`[${theme}] ${width} px ${id}: a card is ${cells.map((c) => c.w.toFixed(1)).join(", ")} px wide, it should be ${card}`);
        if ((await sideways(g)) > 0) problems.push(`[${theme}] ${width} px ${id}: the page scrolls sideways`);
      }
      await ctx.close();
    }
    const shell = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width: 1280, height: 900 }, colorScheme: theme });
    const sp = await shell.newPage();
    await open(sp, "dashboardcard--states", theme);
    const thumbs = await sp.locator(".pl-thumb").evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return [r.width, r.height]; }));
    if (thumbs.length !== 3 || thumbs.some(([w, h]) => Math.abs(w! - 358) > 1 || Math.abs(h! - 358 / 1.6) > 1)) problems.push(`[${theme}] a dashboard card's thumbnail is ${JSON.stringify(thumbs.map((t) => t.map(Math.round)))}, it should be 358 x 224 (a 384 px card less padding and borders, 16:10) three times`);
    await open(sp, "sourcecard--states", theme);
    const heights = await sp.locator(".pl-scard").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    if (heights.length !== 6 || heights.some((h) => Math.abs(h - 200) > 1)) problems.push(`[${theme}] the six source cards are ${heights.map(Math.round).join(", ")} px high, they should be 200`);
    await open(sp, "appnav--sections", theme);
    const bars = await sp.locator(".pl-appnav").evaluateAll((els) => els.map((el) => {
      const r = el.getBoundingClientRect();
      const link = el.querySelector(".pl-nav-item")!.getBoundingClientRect();
      const logo = el.querySelector(".pl-appnav__logo")!.getBoundingClientRect();
      const line = el.querySelector<HTMLElement>(".pl-appnav__line")!;
      const lr = line.getBoundingClientRect();
      return { h: r.height, link: link.height, centre: Math.abs(link.y + link.height / 2 - (logo.y + logo.height / 2)), on: line.dataset["on"], lineH: lr.height, lineBottom: lr.bottom - r.bottom };
    }));
    if (bars.length !== 3 || bars.some((b) => Math.abs(b.h - 56) > 0.5 || Math.abs(b.link - 56) > 0.5 || b.centre > 1)) problems.push(`[${theme}] the bar: ${JSON.stringify(bars)}; it should be 56 high, its links 56 high and centred on the logo's line`);
    if (bars.map((b) => b.on).join() !== "true,true,false" || bars.some((b) => b.on === "true" && (Math.abs(b.lineH - 2) > 0.5 || Math.abs(b.lineBottom) > 0.5))) problems.push(`[${theme}] the bar's line: ${JSON.stringify(bars)}; it should show under the current link only, 2 px high on the bar's bottom edge`);
    await open(sp, "navitem--states", theme);
    const widths = await sp.locator(".pl-nav-item").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width));
    if (widths.length !== 3 || Math.max(...widths) - Math.min(...widths) > 0.5) problems.push(`[${theme}] a nav item is ${widths.map((w) => w.toFixed(1)).join(", ")} px wide in its three states, the width must not change`);
    for (const id of ["emptystate--dashboards-no-data", "emptystate--dashboards-viewer", "emptystate--sources-no-access"]) {
      await open(sp, id, theme);
      const e = await sp.locator(".pl-empty").evaluate((el) => ({ tile: !!el.querySelector(".pl-empty__tile"), ill: !!el.querySelector(".pl-illustration svg"), actions: !!el.querySelector(".pl-empty__actions"), w: el.getBoundingClientRect().width }));
      if (e.tile || !e.ill || e.actions || e.w > 440.5) problems.push(`[${theme}] ${id}: ${JSON.stringify(e)}; an illustration, no tile, no actions, at most 440 wide`);
    }
    // the summary row's action word ("Added") is text-muted
    await open(sp, "chat--expanded", theme);
    const action = await sp.locator(".pl-summary__action").first().evaluate((el) => {
      const probe = document.createElement("span");
      probe.style.color = "var(--color-text-muted)";
      el.parentElement!.append(probe);
      const want = getComputedStyle(probe).color;
      probe.remove();
      return { got: getComputedStyle(el).color, want, text: el.textContent };
    });
    if (action.got !== action.want) problems.push(`[${theme}] the summary action word "${action.text}" is ${action.got}, it should be --color-text-muted (${action.want})`);
    await open(sp, "emptystate--sources", theme);
    const empties = await sp.locator(".pl-empty").evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); const i = el.querySelector(".pl-illustration")!.getBoundingClientRect(); const h = el.querySelector(".pl-empty__heading")!.getBoundingClientRect(); return { w: r.width, gap: h.top - i.bottom, off: Math.abs(i.x + i.width / 2 - (r.x + r.width / 2)) }; }));
    if (empties.some((e) => e.w > 440.5 || Math.abs(e.gap - 24) > 0.5 || e.off > 0.5)) problems.push(`[${theme}] an empty state: ${JSON.stringify(empties)}; at most 440 wide, centred, 24 px from the illustration to the heading`);
    await shell.close();
    // the account control: 28 px high (size-control-s) with a 24 px circle, at 1440 and 320 px
    for (const width of [1440, 320]) {
      const ctx = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width, height: 900 }, colorScheme: theme });
      const a = await ctx.newPage();
      await open(a, "appnav--account", theme);
      const acc = await a.locator(".pl-account").evaluate((el) => {
        const avatar = el.querySelector(".pl-account__avatar")!.getBoundingClientRect();
        return { h: el.getBoundingClientRect().height, avatar: [avatar.width, avatar.height] };
      });
      if (Math.abs(acc.h - 28) > 0.5 || acc.avatar.some((v) => Math.abs(v - 24) > 0.5)) problems.push(`[${theme}] ${width} px the account control: ${JSON.stringify(acc)}; it should be 28 high with a 24 px circle`);
      await ctx.close();
    }
    // the ideas menu (ask-ai-ideas-menu): as wide as the message field, above it (below only with little room above), inside the viewport at 340 and 320 px, the list at most 256 px, one line per row
    for (const width of [1280, 340, 320]) {
      const ictx = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width, height: 900 }, colorScheme: theme });
      const ip = await ictx.newPage();
      for (const id of ["chat--ideas-menu-sections", "chat--ideas-menu-flat-list", "chat--ideas-menu-no-match", "chat--ideas-menu-loading", "chat--ideas-menu-no-ideas", "chat--ideas-menu-long-row", "chat--ideas-menu-thirty-rows", "chat--ideas-menu-panel-340", "chat--ideas-menu-narrow-320", "chat--ideas-menu-little-room-above"]) {
        await open(ip, id, theme);
        const m = await ip.evaluate(() => {
          const menu = document.querySelector<HTMLElement>(".pl-ideas")?.getBoundingClientRect();
          const list = document.querySelector<HTMLElement>(".pl-ideas");
          const field = document.querySelector(".pl-msgbox__field")?.getBoundingClientRect();
          if (!menu || !field || !list) return undefined;
          const rows = [...list.querySelectorAll<HTMLElement>(".pl-option")].map((o) => o.getBoundingClientRect().height);
          const cut = [...list.querySelectorAll<HTMLElement>(".pl-option__label")].every((l) => getComputedStyle(l).whiteSpace === "nowrap");
          return { menu: { l: menu.left, r: menu.right, t: menu.top, b: menu.bottom, w: menu.width }, field: { l: field.left, t: field.top, b: field.bottom, w: field.width }, content: menu.height, rows, cut, vw: window.innerWidth, vh: window.innerHeight };
        });
        if (!m) {
          problems.push(`[${theme}] ${width} px ${id}: no ideas menu or field`);
          continue;
        }
        const where = `[${theme}] ${width} px ${id}`;
        if (m.menu.l < -0.5 || m.menu.r > m.vw + 0.5 || m.menu.t < -0.5 || m.menu.b > m.vh + 0.5) problems.push(`${where}: the menu is outside the viewport ${JSON.stringify(m.menu)}`);
        if (Math.abs(m.menu.w - m.field.w) > 1 || Math.abs(m.menu.l - m.field.l) > 1) problems.push(`${where}: the menu is ${Math.round(m.menu.w)} px wide at ${Math.round(m.menu.l)}, the field ${Math.round(m.field.w)} at ${Math.round(m.field.l)}`);
        if (m.content > 256 + 1) problems.push(`${where}: the scrolling list is ${m.content} px high, at most 256 px`);
        const below = id.endsWith("ideas-menu-little-room-above");
        if (below ? m.menu.t < m.field.b - 0.5 : m.menu.b > m.field.t + 0.5) problems.push(`${where}: the menu should be ${below ? "below" : "above"} the field ${JSON.stringify({ menu: m.menu, field: m.field })}`);
        if (m.rows.some((h) => h > 33) || !m.cut) problems.push(`${where}: a row is not on one line (${Math.max(0, ...m.rows)} px)`);
        if ((await sideways(ip)) > 0) problems.push(`${where}: the page scrolls sideways`);
      }
      await ictx.close();
    }
    // the table that scrolls (table-scroll-cue): a thin scrollbar in its own track, the fade at the top and no fade at the end, the note "13 rows" at both (bar-ties-labels); a table that fits has neither
    const tp = await (await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width: 1280, height: 900 }, colorScheme: theme })).newPage();
    await open(tp, "datatable--scrolling", theme);
    const scrolls = tp.locator(".pl-table");
    const state = (i: number) => scrolls.nth(i).evaluate((t) => {
      const view = t.querySelector<HTMLElement>(".pl-scroll__view")!;
      const fade = t.querySelector(".pl-scroll__fade")!;
      const cs = getComputedStyle(view);
      return { note: t.querySelector(".pl-note")?.textContent ?? "", fade: getComputedStyle(fade).display, pointer: getComputedStyle(fade).pointerEvents, width: cs.scrollbarWidth, gutter: cs.scrollbarGutter, scrollable: view.scrollHeight > view.clientHeight + 1, view };
    });
    const top = await state(0);
    if (!top.scrollable || top.fade !== "block" || top.pointer !== "none" || top.width !== "thin" || top.gutter !== "stable" || !top.note.startsWith("13 rows")) problems.push(`[${theme}] a scrolling table at the top: ${JSON.stringify({ ...top, view: undefined })}`);
    await scrolls.nth(0).locator(".pl-scroll__view").evaluate((v) => { v.scrollTop = v.scrollHeight; });
    await tp.waitForFunction(() => getComputedStyle(document.querySelector(".pl-table .pl-scroll__fade")!).display === "none");
    const track = await scrolls.nth(0).evaluate((t) => {
      const view = t.querySelector<HTMLElement>(".pl-scroll__view")!;
      const v = view.getBoundingClientRect();
      const f = t.querySelector(".pl-scroll__fade")!.getBoundingClientRect();
      return { track: view.offsetWidth - view.clientWidth, viewRight: v.right, fadeRight: f.right };
    });
    if (track.track > 0 && track.fadeRight > track.viewRight - track.track + 0.5) problems.push(`[${theme}] the fade covers the scrollbar: ${JSON.stringify(track)}`);
    const end = await state(0);
    if (end.fade !== "none" || !end.note.startsWith("13 rows")) problems.push(`[${theme}] a scrolling table at the end: ${JSON.stringify({ ...end, view: undefined })}`);
    const fits = await state(1);
    if (fits.scrollable || fits.fade !== "none" || !fits.note.startsWith("3 rows")) problems.push(`[${theme}] a table that fits: ${JSON.stringify({ ...fits, view: undefined })}`);
    // a two-line label breaks at spaces first: the date of a name stays on one line
    await open(tp, "searchableselect--source-date-name", theme);
    await tp.locator(".pl-option__body").evaluate((el) => { el.style.flex = "none"; el.style.width = "180px"; });
    await tp.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const words = await tp.locator(".pl-option__name .pl-cut__word").evaluateAll((els) => els.map((el) => ({ word: el.textContent, lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)), top: el.getBoundingClientRect().top })));
    if (words.some((w) => w.lines !== 1) || new Set(words.map((w) => w.top)).size !== 2) problems.push(`[${theme}] a name with a date breaks inside a word or is not two lines: ${JSON.stringify(words)}`);
    await tp.context().close();
  }
} finally {
  await browser.close();
  server.close();
}

if (problems.length > 0) {
  console.error(`layout (dialog, notice and the shell's components): ${problems.length} problem${problems.length === 1 ? "" : "s"}`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`layout (dialog, notice and the shell's components): the five dialogs are 440 or 480 px wide, a tall one scrolls inside the box, at 375 px the dialog is 343 px wide with 16 px margins and nothing scrolls sideways, and a notice fits at ${NOTICE_WIDTHS.length} widths in ${THEMES.length} themes; the card grid gives three, two and one columns (three of 384 px at 1200 on Sources, 379 on Dashboards) and the page grids 2 to 5 columns at 1024 to 2560 px, the thumbnail is the card less its padding and border at 16:10, a source card 200 px high, the bar 56 px high with one 2 px line, a nav item keeps its width, an empty state is at most 440 px wide (the three role pages with an illustration, no tile and no button; centred, 24 px from the illustration to the heading), the summary action word is text-muted and the account control is 28 px high with a 24 px circle at 1440 and 320 px; the report, webhook and secret dialogs are 480, 440 and 440 px, the report dialog scrolls only its body in a short window, the alerts panel, the recipients field, the day picker and the disclosure fit at every notice width and the job tables at 1024 and 1280 px, the job table rows are 32 and 56 px, no column passes 280 px and the table ends at its last column, a JobState is 20 px, a chip 24 in a 32 px field, a day toggle 30; the searchable select menu is 280 px wide 4 px under its trigger with a list of at most 256 px that scrolls, its trailing texts line up whole, and at 375 px it keeps 16 px at each side with no sideways scroll`);
