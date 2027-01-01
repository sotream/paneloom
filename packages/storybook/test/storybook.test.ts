import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { describe, expect, it } from "vitest";

const pkgDir = resolve(import.meta.dirname, "..");
const root = resolve(pkgDir, "../..");
const read = (p: string) => readFileSync(p, "utf8");
const manifest = JSON.parse(read(join(pkgDir, "package.json"))) as { scripts: Record<string, string>; [k: string]: unknown };

const files = (dir: string) => readdirSync(join(pkgDir, dir)).filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => join(pkgDir, dir, f));

/** Components of the public API: the PascalCase value exports of the design-system index. */
function exportedComponents(): string[] {
  const index = read(join(root, "packages/design-system/src/index.ts"));
  const names: string[] = [];
  for (const m of index.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const part of (m[1] ?? "").split(",")) {
      const item = part.trim();
      if (item === "" || item.startsWith("type ")) continue;
      if (/^[A-Z][a-z][A-Za-z0-9]*$/.test(item)) names.push(item);
    }
  }
  return names;
}

// Small parts shown in the story of the component they belong to, not in a file of their own.
const SHOWN_IN: Record<string, string> = {
  Illustration: "Illustrations",
  SelectMenu: "SearchableSelect",
  ScrollArea: "DataTable",
  MiddleText: "SearchableSelect",
  ChatSourceLine: "Chat",
  ValueCard: "Chat",
  CalendarDay: "DateFilter",
  Calendar: "DateFilter",
  DateFilterPopover: "DateFilter",
  DateRangeFilter: "DateFilter",
  MergeIcon: "Icons",
  ChevronLeftIcon: "Icons",
  ChevronRightIcon: "Icons",
  LoaderCircleIcon: "Button",
  FilterTrigger: "Filter",
  FilterSelect: "Filter",
  FilterMultiSelect: "Filter",
  FilterOption: "Filter",
  FilterBar: "Filter",
  CheckIcon: "Icons",
  ChevronDownIcon: "Icons",
  MixedIcon: "Icons",
  PencilIcon: "Icons",
  // The icon-only stories of Chat, Filter, GrantRow, DateFilter and Combobox are gone: Foundations / Icons shows every icon.
  FunnelIcon: "Icons",
  ArrowUpIcon: "Icons",
  SquareIcon: "Icons",
  PanelCloseIcon: "Icons",
  CloseIcon: "Icons",
  SearchIcon: "Icons",
  UserIcon: "Icons",
  UsersIcon: "Icons",
  KeyRoundIcon: "Icons",
  CopyIcon: "Icons",
  Hint: "WidgetShell",
  ProgressBar: "WidgetShell",
  Skeleton: "WidgetShell",
  BarRow: "BarChart",
  LegendItem: "LineChart",
  ChartTooltip: "LineChart",
  TableCell: "DataTable",
  TableHeaderCell: "DataTable",
  PinIcon: "IconButton",
  PinFilledIcon: "IconButton",
  UndoIcon: "IconButton",
  SortDescIcon: "IconButton",
  SortAscIcon: "IconButton",
  MoonIcon: "IconButton",
  SunIcon: "IconButton",
  TrashIcon: "Menu",
  LinkIcon: "Menu",
  MenuItem: "Menu",
  MenuDivider: "Menu",
  ChatPanel: "Chat",
  ChatLog: "Chat",
  ChatMessage: "Chat",
  ChatSummary: "Chat",
  ChatNote: "Chat",
  ChatActions: "Chat",
  ChatTurn: "Chat",
  ChatOption: "Chat",
  ChatOptions: "Chat",
  ScopeChip: "Chat",
  MessageBox: "Chat",
  ChatWorkingDots: "Chat",
  ChatWorkingMark: "Chat",
  ChatTypeIcon: "Chat",
  ChatWorking: "Chat",
  ChatEnded: "Chat",
  SparklesIcon: "Chat",
  EyeIcon: "PasswordField",
  UploadIcon: "FileDrop",
  FileTextIcon: "FileDrop",
  CircleAlertIcon: "FormField",
  DialogFooter: "Dialog",
  TokenValue: "Dialog",
  TriangleAlertIcon: "Notice",
  PlusIcon: "Button",
  AccountButton: "AppNav",
  DatabaseIcon: "LayoutThumbnail",
  LayoutGridIcon: "LayoutThumbnail",
  BellIcon: "AlertBell",
  BellRingIcon: "Motion",
  PlugZapIcon: "Dialog",
  RotateCcwIcon: "Motion",
  MailIcon: "AlertBell",
  WebhookIcon: "AlertBell",
  PlayIcon: "AlertBell",
  SendIcon: "AlertBell",
  PauseIcon: "AlertBell",
  DayToggle: "DayPicker",
  RecipientChip: "RecipientsField",
  AlertItem: "AlertsPanel",
  ReportRow: "AlertRow",
  ActivityDay: "ActivityRow",
  ActivityTable: "ActivityRow",
  ActivityCode: "ActivityRow",
  RunTag: "RunHistoryPanel",
  RunRow: "RunHistoryPanel",
  RunDetails: "RunHistoryPanel",
  RunDetail: "RunHistoryPanel",
  RunGroup: "RunHistoryPanel",
  WebhookRow: "AlertRow",
  JobTable: "AlertRow",
  DialogBody: "Dialog",
  VersionGroup: "VersionRow",
  RadioOption: "Radio",
  ComboboxMenu: "Combobox",
  IdeasMenu: "Chat",
  LightbulbIcon: "Motion",
  ComboboxOption: "Combobox",
  MenuSection: "Combobox",
  MenuMessage: "Combobox",
  LockIcon: "DashboardCard",
  TableChartIcon: "WidgetShell",
  Table2Icon: "Motion",
  ChartColumnIcon: "Motion",
  ChartLineIcon: "Motion",
  DownloadIcon: "Motion",
  HashIcon: "IdeaCard",
  ChartBarIcon: "IdeaCard",
  TabAction: "Tabs",
  ColumnRow: "SettingsRow",
  TokenRow: "SettingsRow",
  BanIcon: "SettingsRow",
  GripVerticalIcon: "WidgetShell",
  WidgetDragChip: "WidgetShell",
  Popover: "Tooltip",
  MergedMarker: "WidgetShell",
  InfoIcon: "Icons",
  ChatRemoveRow: "Chat",
  FindingCard: "Chat",
  RowFindingCard: "Chat",
  FindingSummary: "Chat",
  FindingActions: "Chat",
  FindingLine: "Chat",
};

describe("stories", () => {
  it("find the exported components", () => {
    expect(exportedComponents()).toEqual(expect.arrayContaining(["Button", "WidgetShell", "KpiCard"]));
  });

  it("every exported component has a story file", () => {
    const missing = exportedComponents().filter((name) => {
      const host = SHOWN_IN[name] ?? name;
      const file = join(pkgDir, "stories", `${host}.stories.tsx`);
      // Foundations / Icons lists the exports of icons.tsx by itself, so an icon is shown there, not by name in the file.
      const source = host === "Icons" ? join(root, "packages/design-system/src/icons.tsx") : file;
      return !existsSync(file) || (host !== name && !new RegExp(`\\b${name}\\b`).test(read(source)));
    });
    expect(missing, `components without a story: ${missing.join(", ")}`).toEqual([]);
  });

  it("story files and the Storybook config declare no colour, font or URL of their own", () => {
    const all = [...files("stories"), ...files(".storybook")];
    expect(all.length).toBeGreaterThan(0);
    for (const f of all) {
      const text = read(f);
      expect(text, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(text, f).not.toMatch(/\b(rgba?|hsla?|oklch|lab|lch)\(/i);
      expect(text, f).not.toMatch(/font-family|fontFamily/);
      // the approved credit line links to two sites; nothing else may name a URL
      const own = f.endsWith("Introduction.stories.tsx") ? text.replaceAll("https://dokiart.com", "").replaceAll("https://www.linkedin.com/in/andrii-prisniak/", "") : text;
      expect(own, f).not.toMatch(/https?:\/\//);
    }
  });

  it("the two links of the credit line open in a new tab without giving the page to the target", () => {
    const text = read(join(pkgDir, "stories/Introduction.stories.tsx"));
    for (const url of ["https://dokiart.com", "https://www.linkedin.com/in/andrii-prisniak/"]) {
      expect(text).toMatch(new RegExp(`href="${url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}" target="_blank" rel="noopener noreferrer"`));
    }
  });
});

describe("telemetry and network", () => {
  it("is off in the config and in both scripts", () => {
    const main = read(join(pkgDir, ".storybook/main.ts"));
    expect(main).toMatch(/disableTelemetry:\s*true/);
    expect(main).toMatch(/enableCrashReports:\s*false/);
    expect(main).toMatch(/disableWhatsNewNotifications:\s*true/);
    for (const s of ["storybook", "build-storybook"]) {
      expect(manifest.scripts[s], s).toContain("STORYBOOK_DISABLE_TELEMETRY=1");
      expect(manifest.scripts[s], s).toContain("--disable-telemetry");
    }
  });

  it("serves on loopback without opening a browser", () => {
    expect(manifest.scripts["storybook"]).toContain("--host 127.0.0.1");
    expect(manifest.scripts["storybook"]).toContain("--no-open");
  });

  it("has only development dependencies and no build script", () => {
    expect(manifest["dependencies"]).toBeUndefined();
    expect(manifest.scripts["build"]).toBeUndefined();
    expect(manifest["private"]).toBe(true);
  });

  it("adds no addon", () => {
    expect(read(join(pkgDir, ".storybook/main.ts"))).toMatch(/addons:\s*\[\s*\]/);
  });
});

describe("no leak into the app or the image", () => {
  const packages = readdirSync(join(root, "packages"));
  it("no package depends on @paneloom/storybook", () => {
    for (const p of ["", ...packages.map((n) => `packages/${n}/`)]) {
      const pkg = JSON.parse(read(join(root, p, "package.json"))) as Record<string, Record<string, string> | undefined>;
      for (const field of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
        expect(Object.keys(pkg[field] ?? {}), `${p}${field}`).not.toContain("@paneloom/storybook");
      }
    }
  });

  it("the design system and the frontend have no Storybook dependency", () => {
    for (const n of ["design-system", "frontend"]) {
      const text = read(join(root, "packages", n, "package.json"));
      expect(text, n).not.toMatch(/storybook/i);
    }
  });

  it("the Dockerfile does not name the package", () => {
    expect(read(join(root, "Dockerfile"))).not.toMatch(/storybook/i);
  });
});

describe("motion in the checks", () => {
  it("the layout check and the accessibility check run with reduced motion forced, so no animation changes a measurement or a contrast", () => {
    for (const f of ["layout/run.ts", "a11y/run.ts"]) expect(read(join(pkgDir, f)), f).toMatch(/reducedMotion:\s*"reduce"/);
  });

  it("the motion stories are at rest when they open: nothing plays before the button", () => {
    const text = read(join(pkgDir, "stories/Motion.stories.tsx"));
    expect(text).toMatch(/n > 0/);
    expect(text).not.toMatch(/https?:\/\//);
  });
});

// Skipped without a built storybook-static/ and a Chromium (A11Y_BROWSER), like the browser checks of the other suites.
const built = existsSync(join(pkgDir, "storybook-static/index.json")) && (Boolean(process.env["A11Y_BROWSER"]) || existsSync(chromium.executablePath()));
describe.skipIf(!built)("dark pane", () => {
  it("re-resolves alias colour tokens: the disabled primary Button has the dark background", async () => {
    const dir = join(pkgDir, "storybook-static");
    const server = createServer((req, res) => {
      const file = join(dir, new URL(req.url ?? "/", "http://x").pathname.replace(/\.\.+/g, ""));
      if (!existsSync(file) || !statSync(file).isFile()) return void res.writeHead(404).end();
      res.writeHead(200, { "content-type": { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" }[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const browser = await chromium.launch({ headless: true, ...(process.env["A11Y_BROWSER"] && { executablePath: process.env["A11Y_BROWSER"] }) });
    try {
      const page = await browser.newPage();
      await page.goto(`http://127.0.0.1:${(server.address() as { port: number }).port}/iframe.html?id=button--disabled&viewMode=story&globals=theme:side-by-side`);
      await page.waitForSelector('[data-theme="dark"] button:disabled');
      const bg = await page.$eval('[data-theme="dark"] button:disabled', (el) => getComputedStyle(el).backgroundColor);
      expect(bg).toBe("rgb(74, 75, 80)");
    } finally {
      await browser.close();
      server.close();
    }
  }, 60_000);
});

describe.skipIf(!built)("the source select (ask-ai-source-select)", () => {
  it("draws a long name in two lines in its row and one line in its trigger, cut in the middle, with the end kept", async () => {
    const dir = join(pkgDir, "storybook-static");
    const server = createServer((req, res) => {
      const file = join(dir, new URL(req.url ?? "/", "http://x").pathname.replace(/\.\.+/g, ""));
      if (!existsSync(file) || !statSync(file).isFile()) return void res.writeHead(404).end();
      res.writeHead(200, { "content-type": { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" }[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const browser = await chromium.launch({ headless: true, ...(process.env["A11Y_BROWSER"] && { executablePath: process.env["A11Y_BROWSER"] }) });
    try {
      const page = await browser.newPage({ viewport: { width: 400, height: 700 } });
      await page.goto(`http://127.0.0.1:${(server.address() as { port: number }).port}/iframe.html?id=searchableselect--source-long-chosen&viewMode=story`);
      await page.waitForSelector(".pl-select-menu .pl-option--two");
      const r = await page.evaluate(() => {
        const lines = (el: Element) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));
        const trigger = document.querySelector(".pl-searchable__text .pl-cut") as HTMLElement;
        const row = [...document.querySelectorAll<HTMLElement>(".pl-option--two")].find((o) => o.title.startsWith("quarterly"))!;
        const name = row.querySelector(".pl-option__name") as HTMLElement;
        const menu = document.querySelector(".pl-select-menu")!.getBoundingClientRect();
        return {
          trigger: { color: getComputedStyle(trigger).color, before: getComputedStyle(trigger, "::before").color, content: getComputedStyle(trigger, "::before").content, text: trigger.dataset["shown"], whole: trigger.textContent, lines: lines(trigger), fits: parseFloat(getComputedStyle(trigger, "::before").width) <= trigger.clientWidth },
          row: { text: name.textContent, lines: lines(name), fits: name.scrollHeight <= name.clientHeight, title: row.title },
          inside: menu.top >= 0 && menu.bottom <= window.innerHeight,
        };
      });
      expect(r.trigger.text?.startsWith("quarterly")).toBe(true);
      expect(r.trigger.text?.endsWith("v12.csv")).toBe(true);
      expect(r.trigger.text).toContain("…");
      // only the cut text is seen: the whole text in the DOM is transparent and the ::before text is drawn in a visible colour
      expect(r.trigger.color).toBe("rgba(0, 0, 0, 0)");
      expect(r.trigger.before).not.toBe("rgba(0, 0, 0, 0)");
      expect(r.trigger.content.startsWith(`"${r.trigger.text}"`)).toBe(true);
      expect(r.trigger.whole?.endsWith("v12.csv")).toBe(true); // the DOM keeps the whole text
      expect([r.trigger.lines, r.trigger.fits]).toEqual([1, true]);
      expect(r.row.text?.endsWith("v12.csv")).toBe(true);
      expect(r.row.lines).toBeLessThanOrEqual(2);
      expect(r.row.fits).toBe(true);
      expect(r.row.title.endsWith("v12.csv")).toBe(true);
      expect(r.inside).toBe(true);
    } finally {
      await browser.close();
      server.close();
    }
  }, 60_000);
});
