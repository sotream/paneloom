import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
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
  CalendarDay: "DateFilter",
  Calendar: "DateFilter",
  DateFilterPopover: "DateFilter",
  DateRangeFilter: "DateFilter",
  ChevronLeftIcon: "DateFilter",
  ChevronRightIcon: "DateFilter",
  LoaderCircleIcon: "Button",
  FilterTrigger: "Filter",
  FilterSelect: "Filter",
  FilterMultiSelect: "Filter",
  FilterOption: "Filter",
  FilterBar: "Filter",
  CheckIcon: "Filter",
  ChevronDownIcon: "Filter",
  MixedIcon: "Filter",
  PencilIcon: "Filter",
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
  ChatSteps: "Chat",
  ChatSummary: "Chat",
  ChatOptions: "Chat",
  ScopeChip: "Chat",
  MessageBox: "Chat",
  ArrowUpIcon: "Chat",
  SparklesIcon: "Chat",
  PanelCloseIcon: "Chat",
  CloseIcon: "Chat",
  EyeIcon: "PasswordField",
  EyeOffIcon: "PasswordField",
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
  WebhookRow: "AlertRow",
  JobTable: "AlertRow",
  DialogBody: "Dialog",
};

describe("stories", () => {
  it("find the exported components", () => {
    expect(exportedComponents()).toEqual(expect.arrayContaining(["Button", "WidgetShell", "KpiCard"]));
  });

  it("every exported component has a story file", () => {
    const missing = exportedComponents().filter((name) => {
      const host = SHOWN_IN[name] ?? name;
      const file = join(pkgDir, "stories", `${host}.stories.tsx`);
      return !existsSync(file) || (host !== name && !new RegExp(`\\b${name}\\b`).test(read(file)));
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
