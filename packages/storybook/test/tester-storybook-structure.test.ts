import { createServer, type Server } from "node:http";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30_000 });

/*
 * Black-box checks of storybook-structure (#903, spec design-system-docs "Story groups", "Foundations pages", "The AI contract story"),
 * written from openspec/changes/storybook-structure only and read off the built Storybook (index.json and the rendered stories).
 * Expected values come from the token export and from @paneloom/catalog (built: `pnpm --filter @paneloom/catalog build`), never retyped.
 * Skipped without a storybook build (index.json) or a browser (the browser parts only).
 * tester-storybook-structure.old-ids.json: [id, title] of every story of main before the change, to prove old ids resolve.
 */

const pkgDir = resolve(import.meta.dirname, "..");
const root = join(pkgDir, "storybook-static");
const exportDir = resolve(pkgDir, "../catalog/tokens/export");
const hasBrowser = Boolean(process.env["A11Y_BROWSER"]) || existsSync(chromium.executablePath());
const hasIndex = existsSync(join(root, "index.json"));
const built = hasIndex && hasBrowser;
const THEMES = ["light", "dark"] as const;

type Entry = { id: string; title: string; name: string; type: string };
const entries: Entry[] = hasIndex
  ? (Object.values(JSON.parse(readFileSync(join(root, "index.json"), "utf8")).entries) as Entry[])
  : [];
const stories = entries.filter((e) => e.type === "story");
const oldIds = () =>
  JSON.parse(
    readFileSync(join(import.meta.dirname, "tester-storybook-structure.old-ids.json"), "utf8"),
  ) as [string, string][];

// The table of the spec "Story groups", in order.
const TABLE: Record<string, string[]> = {
  Foundations: [
    "Colors",
    "Typography",
    "Spacing & sizes",
    "Motion",
    "Icons",
    "Logo",
    "Illustrations",
  ],
  Actions: ["Button", "IconButton", "CopyButton", "ShowQuery", "Menu"],
  Forms: [
    "TextField",
    "SearchField",
    "PasswordField",
    "FormField",
    "SearchableSelect",
    "Combobox",
    "Checkbox",
    "Radio",
    "Switch",
    "SegmentedControl",
    "DayPicker",
    "RecipientsField",
    "FileDrop",
  ],
  Navigation: ["AppNav", "NavItem", "PageHeader", "Tabs"],
  Feedback: ["Dialog", "Notice", "Tooltip", "EmptyState", "JobState", "CountBadge", "Disclosure"],
  Widgets: [
    "WidgetShell",
    "AlertBell",
    "KpiCard",
    "Delta",
    "Sparkline",
    "ThresholdMeter",
    "BarChart",
    "LineChart",
    "DataTable",
    "DataNote",
    "Filter",
    "DateFilter",
  ],
  Product: [
    "Chat",
    "IdeaCard",
    "SourceChoiceCard",
    "InspectorPanel",
    "ChoiceSource",
    "DashboardCard",
    "LayoutThumbnail",
    "SourceCard",
    "AlertsPanel",
    "AlertRow",
    "RunHistoryPanel",
    "ActivityRow",
    "GrantRow",
    "LevelSelect",
    "Share",
    "VersionRow",
    "Version history",
    "SettingsRow",
    "Identifier",
  ],
};
const GROUPS = Object.keys(TABLE);
const firstOrder = (xs: string[]) => [...new Set(xs)];

describe.skipIf(!hasIndex)("story groups (index.json)", () => {
  it("top level is Introduction, then the seven groups in order", () => {
    const top = firstOrder(entries.map((e) => e.title.split("/")[0]!));
    expect(top).toEqual(["Introduction", ...GROUPS]);
  });

  for (const g of GROUPS)
    it(`${g}: components in the order of the table, none missing, none extra`, () => {
      const comps = firstOrder(
        entries.filter((e) => e.title.startsWith(`${g}/`)).map((e) => e.title.slice(g.length + 1)),
      );
      expect(comps).toEqual(TABLE[g]);
    });

  it("names unchanged: every title is Group/Component with a table name, nothing nested deeper", () => {
    for (const e of entries) {
      if (e.title === "Introduction") continue;
      const parts = e.title.split("/");
      expect(parts.length, e.title).toBe(2);
      expect(TABLE[parts[0]!], e.title).toBeDefined();
      expect(TABLE[parts[0]!], e.title).toContain(parts[1]);
    }
  });

  it("Dialog is trimmed: no Share and no list story; the moved ones are under Product/Share and Product/Version history", () => {
    const dialog = stories.filter((e) => e.title === "Feedback/Dialog");
    expect(dialog.length).toBeGreaterThan(0);
    for (const e of dialog) expect(e.id, e.id).not.toMatch(/^dialog--(share|list)/);
    expect(dialog.map((e) => e.id)).toEqual(
      expect.arrayContaining([
        "dialog--confirm",
        "dialog--danger",
        "dialog--connect",
        "dialog--phone",
        "dialog--viewport",
      ]),
    );
    const share = stories.filter((e) => e.title === "Product/Share");
    const list = stories.filter((e) => e.title === "Product/Version history");
    expect(share.length).toBeGreaterThan(0);
    expect(list.length).toBeGreaterThan(0);
    for (const e of share) expect(e.id).toMatch(/^dialog--share/);
    for (const e of list) expect(e.id).toMatch(/^dialog--list/);
    for (const e of stories.filter((x) => /^dialog--(share|list)/.test(x.id)))
      expect(["Product/Share", "Product/Version history"]).toContain(e.title);
  });

  it("Checkbox is under Forms/Checkbox (not AlertsPanel) and illustrations under Foundations/Illustrations (not EmptyState)", () => {
    expect(stories.filter((e) => e.title === "Forms/Checkbox").length).toBeGreaterThan(0);
    expect(stories.filter((e) => e.title === "Foundations/Illustrations").length).toBeGreaterThan(
      0,
    );
    expect(
      stories
        .filter((e) => e.title === "Product/AlertsPanel")
        .map((e) => e.name.toLowerCase())
        .join(" "),
    ).not.toMatch(/checkbox/);
    expect(
      stories
        .filter((e) => e.title === "Feedback/EmptyState")
        .map((e) => e.name.toLowerCase())
        .join(" "),
    ).not.toMatch(/illustration/);
  });

  it("old story ids still resolve: every old id is in the index, except icon-only stories of the six components named in the spec", () => {
    const old = oldIds();
    expect(old.length).toBeGreaterThan(300);
    const now = new Set(entries.map((e) => e.id));
    const allowed = new Set(["AlertBell", "Chat", "Filter", "GrantRow", "DateFilter", "Combobox"]);
    // list-page-layout-2: the Tabs action story is gone with the slot ("The tab bar holds the tabs only"), and the SettingsRow story that
    // showed the list on the text line with the -12 px bleed is gone with the bleed ("Framed settings lists")
    const removed = new Set(["tabs--with-an-action", "settingsrow--on-the-text-line"]);
    const bad = old.filter(
      ([id, t]) => !now.has(id) && !removed.has(id) && (!allowed.has(t) || !/icon/i.test(id)),
    );
    expect(bad, `old ids gone (not icon-only stories): ${JSON.stringify(bad)}`).toEqual([]);
  });

  it("an old id's story is the same component as before (only the group is new)", () => {
    const byId = new Map(entries.map((e) => [e.id, e.title]));
    for (const [id, t] of oldIds()) {
      const nt = byId.get(id);
      if (!nt || t === "Introduction") continue;
      const was = t.split("/").pop();
      const moved = id.startsWith("dialog--share")
        ? "Share"
        : id.startsWith("dialog--list")
          ? "Version history"
          : id.startsWith("alertspanel--") && nt === "Forms/Checkbox"
            ? "Checkbox"
            : id.startsWith("emptystate--") && nt === "Foundations/Illustrations"
              ? "Illustrations"
              : was;
      expect(nt.split("/").pop(), id).toBe(moved);
    }
  });

  it("every title is a table row", () => {
    const known = new Set(
      Object.entries(TABLE)
        .flatMap(([g, c]) => c.map((x) => `${g}/${x}`))
        .concat("Introduction"),
    );
    for (const e of entries) expect(known.has(e.title), e.title).toBe(true);
  });
});

describe.skipIf(!hasIndex)("Contract is first (index.json)", () => {
  for (const c of ["KpiCard", "LineChart", "BarChart", "DataTable", "Filter"])
    it(`Widgets/${c}: the first story is Contract, once`, () => {
      const s = stories.filter((e) => e.title === `Widgets/${c}`);
      expect(s[0]?.name).toBe("Contract");
      expect(s.filter((e) => e.name === "Contract").length).toBe(1);
    });
});

describe.skipIf(!hasIndex)("Motion on top (index.json)", () => {
  it("the token story is first in Foundations/Motion, the existing motion stories follow in their old order", () => {
    const m = stories.filter((e) => e.title === "Foundations/Motion");
    expect(m.length).toBeGreaterThan(1);
    expect(m[0]!.id).toBe("motion--tokens");
    const old = oldIds()
      .filter(([, t]) => t === "Motion")
      .map(([id]) => id);
    expect(old.length).toBeGreaterThan(0);
    expect(m.slice(1).map((e) => e.id)).toEqual(old);
  });
});

describe("no list by hand (story files)", () => {
  const dir = join(pkgDir, "stories");
  const read = (f: string) => readFileSync(join(dir, f), "utf8");
  const all = readdirSync(dir).filter((f) => /\.tsx?$/.test(f));
  const pageFile = (title: string) =>
    all.filter(
      (f) => f.endsWith(".stories.tsx") && read(f).includes(`"${title}"`) && /title:/.test(read(f)),
    );
  const exported = [...leaves("dimension.json").values(), ...leaves("motion.json").values()]
    .map((l) => l.value)
    .filter((v): v is string => typeof v === "string");
  const valueRe = new RegExp(`(^|[^\\w.-])(${[...new Set(exported)].join("|")})($|[^\\w.-])`);
  const PAGES = ["Foundations/Colors", "Foundations/Typography", "Foundations/Spacing & sizes"];

  for (const t of PAGES)
    it(`${t}: no hex colour, rgb( or token value in its file, reads through a local module`, () => {
      const files = pageFile(t);
      expect(files.length, `one story file with title ${t}`).toBe(1);
      const src = read(files[0]!);
      expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src).not.toMatch(/rgba?\(/);
      expect(src, "a token value written in the file").not.toMatch(valueRe);
      expect(src).toMatch(/from\s+["']\.\/[^"']+["']/);
    });

  it("the three pages import one shared module for the tokens", () => {
    const imp = PAGES.map((t) =>
      [...read(pageFile(t)[0]!).matchAll(/from\s+["'](\.\/[^"']+)["']/g)].map((m) => m[1]!),
    );
    const common = imp[0]!.filter((m) => imp[1]!.includes(m) && imp[2]!.includes(m));
    expect(common.length, `local imports ${JSON.stringify(imp)}`).toBeGreaterThan(0);
  });

  it("no story file holds a copy of a catalog usage text", async () => {
    const { catalog } = await import("@paneloom/catalog");
    const text = all.map(read).join("\n");
    for (const c of ["KpiCard", "LineChart", "BarChart", "DataTable", "Filter"] as const)
      expect(text, c).not.toContain(catalog[c].usage);
  });
});

// ---------------------------------------------------------------- browser

let server: Server;
let origin = "";
let browser: Browser;
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".png": "image/png",
};

beforeAll(async () => {
  if (!built) return;
  server = createServer((req, res) => {
    const path = normalize(
      decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname),
    ).replace(/^([/\\])+/, "");
    const file = resolve(root, path === "" ? "index.html" : path);
    if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile())
      return void res.writeHead(404).end();
    res
      .writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" })
      .end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const a = server.address();
  origin = `http://127.0.0.1:${typeof a === "object" && a ? a.port : 0}`;
  browser = await chromium.launch({
    headless: true,
    ...(process.env["A11Y_BROWSER"] && { executablePath: process.env["A11Y_BROWSER"] }),
  });
}, 60_000);
afterAll(async () => {
  await browser?.close();
  server?.close();
});

async function open(id: string, o: { width?: number; height?: number } = {}): Promise<Page> {
  const context = await browser.newContext({
    reducedMotion: "reduce",
    serviceWorkers: "block",
    viewport: { width: o.width ?? 1280, height: o.height ?? 900 },
  });
  await context.route("**/*", (route) =>
    route.request().url().startsWith(origin) || /^(data|blob):/.test(route.request().url())
      ? route.continue()
      : route.abort(),
  );
  const page = await context.newPage();
  await page.goto(`${origin}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`, {
    waitUntil: "load",
  });
  await page.waitForSelector("#storybook-root > *", { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const close = (p: Page) => p.context().close();
const lines = (p: Page, sel = "#storybook-root") =>
  p.evaluate(
    (s) =>
      (document.querySelector(s) as HTMLElement).innerText
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
    sel,
  );
/** The line after the first line equal to `name`. */
const after = (ls: string[], name: string) => {
  const i = ls.indexOf(name);
  return i < 0 ? undefined : ls[i + 1];
};
const norm = (s: string) => s.replace(/\s+/g, "");

type Tree = Record<string, unknown>;
const readJson = (f: string) => JSON.parse(readFileSync(join(exportDir, f), "utf8")) as Tree;
/** Leaf tokens ({$value}) of a DTCG file, by the last key of their path. */
function leaves(f: string): Map<string, { type: string; value: unknown }> {
  const out = new Map<string, { type: string; value: unknown }>();
  const walk = (n: Tree, path: string[]) => {
    if ("$value" in n)
      return void out.set(path[path.length - 1]!, { type: String(n["$type"]), value: n["$value"] });
    for (const [k, v] of Object.entries(n))
      if (!k.startsWith("$") && v && typeof v === "object") walk(v as Tree, [...path, k]);
  };
  for (const [k, v] of Object.entries(readJson(f))) walk(v as Tree, [k]);
  return out;
}
const hexToRgb = (h: string) => {
  const m = /^#([0-9a-f]{6})$/i.exec(h);
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
};

/** Tokens of one theme's colour and data files, keyed by their dotted path with dots as dashes (the CSS name: color.text-default -> color-text-default). */
function tokenValues(theme: string): Map<string, unknown> {
  const out = new Map<string, unknown>();
  const walk = (n: Tree, path: string) => {
    if ("$value" in n) return void out.set(path.replace(/\./g, "-"), n["$value"]);
    for (const [k, v] of Object.entries(n))
      if (!k.startsWith("$") && v && typeof v === "object") walk(v as Tree, `${path}.${k}`);
  };
  for (const f of [`color.${theme}.json`, `data.${theme}.json`])
    for (const [k, v] of Object.entries(readJson(f))) walk(v as Tree, k);
  return out;
}
/** What a colour token shows in a theme: its value, an alias (`{color.x}`) followed to the colour it resolves to, `alias` = the CSS name it points to. Dark falls back to light for a token the dark file does not set. */
function shownValue(theme: "light" | "dark", name: string): { value: unknown; alias?: string } {
  const own = tokenValues(theme);
  const light = tokenValues("light");
  const get = (key: string) => (own.has(key) ? own.get(key) : light.get(key));
  let value: unknown = get(name);
  let alias: string | undefined;
  for (let hops = 0; typeof value === "string" && /^\{.+\}$/.test(value) && hops < 10; hops++) {
    const key = value.slice(1, -1).replace(/\./g, "-");
    const next = get(key);
    if (next === undefined) break;
    alias ??= key;
    value = next;
  }
  return { value, alias };
}

describe.skipIf(!built)("old ids open", () => {
  for (const id of [
    "dialog--confirm",
    "dialog--share-restricted",
    "dialog--list-many-days",
    "button--disabled",
  ])
    it(`${id} renders`, async () => {
      const p = await open(id);
      expect(
        await p
          .locator("#storybook-root")
          .evaluate((e) => (e as HTMLElement).innerText.length + e.querySelectorAll("*").length),
      ).toBeGreaterThan(3);
      expect(await p.locator(".sb-errordisplay:visible").count()).toBe(0);
      await close(p);
    });
});

describe.skipIf(!built)("Foundations / Colors", () => {
  it("both themes side by side; every colour token once per theme with its name and value; the swatch paints the value", async () => {
    const p = await open("foundations-colors--colors");
    const sections = await p.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("#storybook-root section[data-theme]")].map(
        (e) => {
          const r = e.getBoundingClientRect();
          return {
            theme: e.getAttribute("data-theme"),
            x: r.x,
            y: r.y,
            w: r.width,
            headings: [...e.querySelectorAll("h3,h4")].map((h) =>
              (h as HTMLElement).innerText.trim(),
            ),
          };
        },
      ),
    );
    expect(sections.map((s) => s.theme).sort()).toEqual(["dark", "light"]);
    const [a, b] = [...sections].sort((x, y) => x.x - y.x);
    expect(Math.abs(a!.y - b!.y), "same top: side by side").toBeLessThan(4);
    expect(b!.x, "no overlap").toBeGreaterThanOrEqual(a!.x + a!.w - 1);
    for (const s of sections)
      expect(s.headings.join("|").toLowerCase(), s.theme!).toMatch(/colou?r[\s\S]*data/);

    for (const theme of THEMES) {
      const groups: [string, Map<string, { type: string; value: unknown }>][] = [
        ["color", leaves(`color.${theme}.json`)],
        ["data", leaves(`data.${theme}.json`)],
      ];
      const sel = `#storybook-root section[data-theme="${theme}"]`;
      const ls = await lines(p, sel);
      const swatches = await p.evaluate((s) => {
        const out: Record<string, string> = {};
        for (const code of document.querySelectorAll(`${s} code`)) {
          const sw = code.parentElement?.parentElement?.querySelector("span");
          if (sw)
            out[(code as HTMLElement).innerText.trim()] = getComputedStyle(sw).backgroundColor;
        }
        return out;
      }, sel);
      let total = 0;
      for (const [prefix, g] of groups)
        for (const [name] of g) {
          total++;
          const full = name.startsWith(`${prefix}-`) ? name : `${prefix}-${name}`;
          expect(ls.filter((l) => l === full).length, `${theme} ${full} listed once`).toBe(1);
          const shown_ = shownValue(theme, full);
          const text = `${String(shown_.value)}${shown_.alias !== undefined ? ` (alias of ${shown_.alias})` : ""}`;
          expect(after(ls, full), `${theme} ${full} value`).toBe(text);
          const rgb = typeof shown_.value === "string" ? hexToRgb(shown_.value) : null;
          if (rgb) expect(swatches[full], `${theme} ${full} swatch`).toContain(rgb);
        }
      expect(
        ls.filter((l) => l.includes("{color.")),
        `${theme} raw alias reference shown`,
      ).toEqual([]);
      expect(total).toBeGreaterThan(40);
    }
    await close(p);
  });
});

describe.skipIf(!built)("Foundations / Typography", () => {
  it("every text style with name, size, line height, weight and a sample line set in that style", async () => {
    const p = await open("foundations-typography--typography");
    const ls = await lines(p);
    const toks = leaves("typography.json");
    expect(toks.size).toBeGreaterThan(10);
    for (const [name, t] of toks) {
      const v = t.value as { fontWeight: number; fontSize: string; lineHeight: number };
      expect(ls.filter((l) => l === name).length, `${name} once`).toBe(1);
      const spec = after(ls, name)!;
      for (const part of [String(v.fontWeight), v.fontSize, String(v.lineHeight)])
        expect(spec, `${name} spec line "${spec}"`).toContain(part);
      const sample = ls[ls.indexOf(name) + 2];
      expect(sample, `${name} sample line`).toBeTruthy();
      expect(toks.has(sample!), `${name} sample is not the next name`).toBe(false);
    }
    const painted = await p.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("#storybook-root *")]
        .filter((e) => e.children.length === 0 && (e.textContent ?? "").trim() !== "")
        .map((e) => {
          const c = getComputedStyle(e);
          return `${c.fontSize}/${c.fontWeight}`;
        }),
    );
    for (const [name, t] of toks) {
      const v = t.value as { fontWeight: number; fontSize: string };
      expect(painted, `${name} sample painted`).toContain(`${v.fontSize}/${v.fontWeight}`);
    }
    await close(p);
  });
});

describe.skipIf(!built)("Foundations / Spacing & sizes", () => {
  it("space, size, radius and layout tokens: name and value, and a sample of each length", async () => {
    const p = await open("foundations-spacing-sizes--spacing-and-sizes");
    const ls = await lines(p);
    const toks = leaves("dimension.json");
    for (const n of [
      "layout-gutter",
      "layout-widget-padding",
      "layout-row-unit",
      "layout-columns",
      "layout-max-page",
      "layout-max-readable",
    ])
      expect(toks.has(n), `export has ${n}`).toBe(true);
    const samples = await p.evaluate(
      (names: string[]) => {
        const out: Record<string, string[]> = {};
        const all = [...document.querySelectorAll<HTMLElement>("#storybook-root *")];
        for (const n of names) {
          const el = all.find((e) => e.children.length === 0 && (e.textContent ?? "").trim() === n);
          let row: HTMLElement | null = el ?? null;
          while (
            row &&
            row.parentElement &&
            !row.querySelector("span[aria-hidden], svg, [role=img]")
          )
            row = row.parentElement; // the smallest ancestor that holds a drawn sample: the row
          const boxes: string[] = [];
          for (const d of row
            ? [...row.querySelectorAll<HTMLElement>("span[aria-hidden], svg, [role=img], div")]
            : []) {
            const r = d.getBoundingClientRect();
            const c = getComputedStyle(d);
            boxes.push(
              `w${Math.round(r.width * 10) / 10}`,
              `h${Math.round(r.height * 10) / 10}`,
              `r${c.borderTopLeftRadius}`,
              `b${c.borderTopWidth}`,
            );
          }
          out[n] = boxes;
        }
        return out;
      },
      [...toks.keys()],
    );
    for (const [name, t] of toks) {
      expect(ls.filter((l) => l === name).length, `${name} once`).toBe(1);
      expect(after(ls, name), `${name} value`).toBe(String(t.value));
      if (typeof t.value === "string" && t.value.endsWith("px")) {
        const px = parseFloat(t.value);
        const have = samples[name]!;
        const kind = name.startsWith("radius") ? `r${t.value}` : null;
        const widest = Math.max(
          ...have.filter((h) => h.startsWith("w")).map((h) => parseFloat(h.slice(1))),
        );
        const ok = kind
          ? have.includes(kind)
          : have.includes(`w${px}`) || have.includes(`h${px}`) || (px >= 400 && widest >= 400); // a long length may be clamped to the page width
        expect(ok, `${name} has a sample of ${t.value}: ${have.slice(0, 12).join(",")}`).toBe(true);
      }
    }
    await close(p);
  });
});

describe.skipIf(!built)("Foundations / Motion", () => {
  it("tokens first: durations, easings, stagger with names and values", async () => {
    const p = await open("motion--tokens");
    const ls = await lines(p);
    const toks = leaves("motion.json");
    expect(toks.size).toBeGreaterThan(10);
    for (const [name, t] of toks) {
      expect(ls.filter((l) => l === name).length, `${name} once`).toBe(1);
      const want = Array.isArray(t.value)
        ? `[${(t.value as number[]).join(",")}]`
        : String(t.value);
      expect(norm(after(ls, name)!), `${name} value`).toBe(norm(want));
    }
    await close(p);
  });
});

describe.skipIf(!built)("Contract stories", () => {
  const COMP = ["KpiCard", "LineChart", "BarChart", "DataTable", "Filter"] as const;
  type Cat = Record<
    string,
    {
      usage: string;
      variants: string[];
      size: { min: { w: number; h: number }; max: { w: number; h: number } };
      data: {
        measures: { min: number; max: number };
        dimensions: { min: number; max: number; kind?: string };
        maxTotal: number;
      };
      props: { shape: Record<string, unknown> };
    }
  >;
  let m: {
    catalog: Cat;
    layoutRules: {
      columns: number;
      maxWidgets: number;
      maxRows: number;
      pairings: { description: string }[];
    };
    MAX_TABLE_COLUMNS: number;
  };
  beforeAll(async () => {
    m = (await import("@paneloom/catalog")) as unknown as typeof m;
  });

  for (const c of COMP) {
    it(`${c}: shows the catalog entry (usage word for word, sizes, data, every prop key, variants, limits)`, async () => {
      const p = await open(`${c.toLowerCase()}--contract`);
      const text = await p.evaluate(
        () => (document.querySelector("#storybook-root") as HTMLElement).innerText,
      );
      await close(p);
      const flat = text.replace(/\s+/g, " ");
      const e = m.catalog[c]!;
      expect(flat).toContain(e.usage.replace(/\s+/g, " "));
      expect(flat).toContain(`${e.size.min.w} x ${e.size.min.h}`);
      expect(flat).toContain(`${e.size.max.w} x ${e.size.max.h}`);
      expect(flat).toContain(`${e.data.measures.min} to ${e.data.measures.max}`);
      expect(flat).toContain(`${e.data.dimensions.min} to ${e.data.dimensions.max}`);
      if (e.data.dimensions.kind)
        expect(flat.toLowerCase()).toMatch(
          e.data.dimensions.kind === "time"
            ? /time/
            : e.data.dimensions.kind === "plain"
              ? /no bucket|without a bucket/
              : /bucket/,
        );
      expect(flat).toContain(String(e.data.maxTotal));
      const ls = text.split("\n").map((l) => l.trim());
      for (const k of Object.keys(e.props.shape))
        expect(
          ls.some((l) => l === k || l.startsWith(`${k} (`)),
          `prop key ${k}`,
        ).toBe(true);
      for (const v of e.variants) expect(flat, `variant ${v}`).toContain(v);
      expect(flat, "first variant marked default").toContain(`${e.variants[0]} (default)`);
      const lr = m.layoutRules;
      expect(flat).toContain(`${lr.columns} columns`);
      expect(flat).toContain(String(lr.maxWidgets));
      expect(flat).toContain(String(lr.maxRows));
      for (const pr of lr.pairings) expect(flat).toContain(pr.description.replace(/\s+/g, " "));
      if (c === "DataTable") expect(flat).toContain(String(m.MAX_TABLE_COLUMNS));
      if (c === "Filter")
        expect(
          flat,
          "Filter: targets name other widgets that are not Filters (spec, limits outside the schema)",
        ).toMatch(/targets? (name|must)[^.]*not Filters?|not Filters?[^.]*targets?/i);
    });

    it(`${c}: the component in its default state is beside the text on a wide screen, under it on a narrow one`, async () => {
      const probe = async (w: number) => {
        const p = await open(`${c.toLowerCase()}--contract`, { width: w, height: 900 });
        const r = await p.evaluate((usage) => {
          const root = document.querySelector("#storybook-root") as HTMLElement;
          const holders = [...root.querySelectorAll<HTMLElement>("*")].filter((x) =>
            (x.innerText ?? "").includes(usage.slice(0, 40)),
          );
          const h = holders[holders.length - 1]!; // the innermost element that holds the usage text
          let col: HTMLElement = h; // the text column: the smallest ancestor that also holds the limits section
          while (col.parentElement && !(col.innerText ?? "").includes("Limits the validator"))
            col = col.parentElement;
          const sibs = [...(col.parentElement?.children ?? [])].filter(
            (x): x is HTMLElement =>
              x !== col &&
              x.tagName !== "P" &&
              x.getBoundingClientRect().width > 0 &&
              !x.contains(col),
          );
          const rect = (e: Element) => {
            const r = e.getBoundingClientRect();
            return { x: r.x, y: r.y, w: r.width, h: r.height };
          };
          const comp = sibs.sort(
            (p, q) =>
              q.getBoundingClientRect().width * q.getBoundingClientRect().height -
              p.getBoundingClientRect().width * p.getBoundingClientRect().height,
          )[0];
          return {
            t: rect(col),
            c: comp ? rect(comp) : null,
            textFits: col.getBoundingClientRect().right <= window.innerWidth + 1,
            hasContent: comp ? comp.querySelectorAll("*").length > 3 : false,
          };
        }, m.catalog[c]!.usage);
        await close(p);
        return r;
      };
      const wide = await probe(1440);
      expect(wide.c, "a component is rendered with the contract").not.toBeNull();
      expect(wide.hasContent).toBe(true);
      expect(wide.c!.x, "beside: to the right of the text").toBeGreaterThanOrEqual(
        wide.t.x + wide.t.w - 2,
      );
      const narrow = await probe(390);
      expect(narrow.c).not.toBeNull();
      expect(narrow.c!.y, "under the text").toBeGreaterThanOrEqual(narrow.t.y + narrow.t.h - 2);
      expect(
        narrow.textFits,
        "the text column fits a 390 px screen (the frame itself is the smallest grid size, which may be wider)",
      ).toBe(true);
    });
  }
});
