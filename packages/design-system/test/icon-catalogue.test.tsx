import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ReactElement } from "react";
// Test files may import lucide-react: the originals are what the icons are compared with (issue #734).
import * as lucide from "lucide-react";
import { ArrowDown, ArrowRight, ArrowUp, CircleDashed, Code, Copy, Ellipsis, RotateCw, TriangleAlert } from "lucide-react";
import { Hint, CopyButton, Delta, Menu, MenuItem, ShowQuery, TableCell, TableHeaderCell, ThresholdMeter, WidgetShell, ICON_CATALOGUE, icons } from "../src/index.js";

const root = resolve(__dirname, "../../..");
const css = readFileSync(resolve(__dirname, "../src/styles/icon-motion.css"), "utf8");
const hover = css.slice(css.indexOf("@media (hover: hover)"), css.indexOf("/* The incoming icon"));
const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));

// ---- one source: no direct lucide-react import outside icons.tsx ----

const SKIP_DIRS = new Set(["node_modules", "dist", "storybook-static", "coverage", ".storybook-cache"]);
const SOURCE = /\.(?:[cm]?[jt]sx?)$/;
const DIRECT = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["']lucide-react(?:\/[^"']*)?["']/;
const isTestFile = (path: string) => /(?:^|\/)test\//.test(path) || /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(path);

/** The files under `dirs` (relative to `base`) that import lucide-react directly, apart from `allowed` and test files. */
function directLucideImports(base: string, dirs: string[], allowed: string[]): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) walk(full);
        continue;
      }
      const rel = relative(base, full).split("\\").join("/");
      if (!SOURCE.test(entry.name) || isTestFile(rel) || allowed.includes(rel)) continue;
      if (DIRECT.test(readFileSync(full, "utf8"))) found.push(rel);
    }
  };
  for (const d of dirs) walk(join(base, d));
  return found.sort();
}

/** The files of `dir` with an inline `<svg`, apart from `allowed`. */
function inlineSvgFiles(base: string, dir: string, allowed: string[]): string[] {
  const found: string[] = [];
  const walk = (d: string) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.tsx$/.test(entry.name) && !allowed.includes(relative(base, full).split("\\").join("/")) && /<svg[\s>]/.test(readFileSync(full, "utf8"))) found.push(relative(base, full).split("\\").join("/"));
    }
  };
  walk(join(base, dir));
  return found.sort();
}

/** Inline SVGs that are not icons of the set, each with its reason. */
const INLINE_SVG_EXCEPTIONS: Record<string, string> = {
  "packages/design-system/src/Logo.tsx": "the Paneloom logo: a brand mark, not an icon",
  "packages/design-system/src/LayoutThumbnail.tsx": "an illustration: the schematic of a dashboard's layout",
  "packages/design-system/src/illustrations.generated.tsx": "the designer's eight empty-state illustrations, generated from src/illustrations/*.svg",
  "packages/design-system/src/Sparkline.tsx": "a chart: the trend line of a KPI",
  "packages/design-system/src/LineChart.tsx": "a chart: the plot of a line chart",
  "packages/frontend/src/screens/sign-in/threads.tsx": "an illustration: the threads behind the sign-in card, drawn from numbers",
  "packages/design-system/src/TableChartIcon.tsx": "one custom SVG that morphs between the table and the chart state (lucide-react icons cannot morph into each other); it is not in the catalogue",
};

const GUARDED = ["packages/design-system/src", "packages/frontend/src", "packages/storybook"];
const ALLOWED = ["packages/design-system/src/icons.tsx"];

describe("one source for icons (#734)", () => {
  it("no file of the design system, the frontend or the stories imports lucide-react, except icons.tsx", () => {
    const files = directLucideImports(root, GUARDED, ALLOWED);
    expect(files, `direct "lucide-react" import outside icons.tsx in: ${files.join(", ")}. Use an icon from packages/design-system/src/icons.tsx (add it there if it is missing).`).toEqual([]);
  });

  it("the guard fails and names the file for a static, a side-effect, a dynamic and a require import, and skips test files and icons.tsx", () => {
    const base = mkdtempSync(join(tmpdir(), "pl-guard-"));
    try {
      const put = (rel: string, text: string) => {
        mkdirSync(join(base, rel, ".."), { recursive: true });
        writeFileSync(join(base, rel), text);
      };
      put("src/A.tsx", 'import { Copy } from "lucide-react";\n');
      put("src/B.tsx", 'import {\n  Copy,\n} from \'lucide-react\';\n');
      put("src/C.ts", 'const x = await import("lucide-react");\n');
      put("src/D.js", 'const x = require("lucide-react");\n');
      put("src/E.tsx", 'import "lucide-react";\n');
      put("src/F.tsx", 'import { CopyIcon } from "./icons.js"; // lucide-react is only named in this comment\n');
      put("src/icons.tsx", 'import { Copy } from "lucide-react";\n');
      put("src/G.test.tsx", 'import { Copy } from "lucide-react";\n');
      put("test/H.tsx", 'import { Copy } from "lucide-react";\n');
      put("src/node_modules/x/I.js", 'import { Copy } from "lucide-react";\n');
      expect(directLucideImports(base, ["src", "test"], ["src/icons.tsx"])).toEqual(["src/A.tsx", "src/B.tsx", "src/C.ts", "src/D.js", "src/E.tsx"]);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  it("no icon is drawn as an inline <svg> in packages/design-system/src or packages/frontend/src outside icons.tsx, except the listed ones", () => {
    const found = ["packages/design-system/src", "packages/frontend/src"].flatMap((d) => inlineSvgFiles(root, d, ["packages/design-system/src/icons.tsx", ...Object.keys(INLINE_SVG_EXCEPTIONS)]));
    expect(found, `inline <svg> outside icons.tsx in: ${found.join(", ")}. An icon is an export of packages/design-system/src/icons.tsx; an illustration or a chart is listed with its reason in INLINE_SVG_EXCEPTIONS.`).toEqual([]);
    for (const file of Object.keys(INLINE_SVG_EXCEPTIONS)) expect(readFileSync(join(root, file), "utf8"), `${file} is listed but has no inline <svg>: remove it from the list`).toContain("<svg");
  });

  it("the inline svg guard names a file that draws an icon by hand", () => {
    const base = mkdtempSync(join(tmpdir(), "pl-svg-"));
    try {
      mkdirSync(join(base, "src"), { recursive: true });
      writeFileSync(join(base, "src/Hand.tsx"), "export const X = () => <svg viewBox=\"0 0 24 24\"><path d=\"m2 2 20 20\" /></svg>;\n");
      writeFileSync(join(base, "src/Plain.tsx"), "export const Y = () => <span />;\n");
      expect(inlineSvgFiles(base, "src", [])).toEqual(["src/Hand.tsx"]);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  it("scans the three folders: they exist and have sources", () => {
    for (const d of GUARDED) expect(readdirSync(join(root, d)).length, d).toBeGreaterThan(0);
  });
});

// ---- the catalogue ----

const exported = Object.entries(icons).filter(([, value]) => typeof value === "function") as [string, (props: Record<string, unknown>) => ReactElement][];
const names = exported.map(([name]) => name).sort();
const rendered = (Icon: (props: Record<string, unknown>) => ReactElement) => {
  const { container, unmount } = render(<Icon />);
  const svg = container.querySelector("svg")!;
  const out = { svg, html: svg.outerHTML, inner: svg.innerHTML, cls: svg.getAttribute("class") ?? "" };
  unmount();
  return out;
};
/** The classes the design system gives an icon: Lucide's own `lucide`, `lucide-<name>` and alias classes are not ours. */
const own = (cls: string) => cls.split(/\s+/).filter((c) => c !== "" && !c.startsWith("lucide")).join(" ");
/** Icons of `icons.tsx` that are Lucide plus parts of their own, with the reason. */
const CUSTOM_DRAWN: Record<string, string> = { EyeIcon: "the eye in a <g> with a separate slash and mask (Lucide eye-off has a broken outline)" };
const pascal = (kebab: string) => kebab.split("-").map((p) => p[0]!.toUpperCase() + p.slice(1)).join("");
const lucideInner = (kebab: string) => {
  const Original = (lucide as unknown as Record<string, (props: Record<string, unknown>) => ReactElement>)[pascal(kebab)];
  expect(Original, `lucide-react has no icon "${kebab}"`).toBeTypeOf("object");
  return Original;
};

describe("the icon catalogue (#734)", () => {
  it("every export of icons.tsx is an icon whose name ends in Icon and has an entry; every entry has an export", () => {
    const noEntry = names.filter((n) => !(n in ICON_CATALOGUE));
    expect(noEntry, `icons without an entry in icon-catalogue.ts: ${noEntry.join(", ")}`).toEqual([]);
    const noIcon = Object.keys(ICON_CATALOGUE).filter((n) => !names.includes(n));
    expect(noIcon, `entries in icon-catalogue.ts without an icon in icons.tsx: ${noIcon.join(", ")}`).toEqual([]);
    expect(names.filter((n) => !n.endsWith("Icon")), "a function export of icons.tsx whose name does not end in Icon").toEqual([]);
    expect(names.length).toBeGreaterThan(50);
  });

  it.each(names)("%s has a Lucide name, a kind and a gesture line", (name) => {
    const info = ICON_CATALOGUE[name]!;
    expect(info.lucide, `${name}: lucide`).toMatch(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/);
    expect(["action", "toggle", "status"], `${name}: kind`).toContain(info.kind);
    expect(info.gesture.trim().length, `${name}: gesture`).toBeGreaterThan(10);
    expect(info.gesture, `${name}: gesture is one line`).not.toMatch(/\n/);
  });

  it.each(names)("%s is drawn from the Lucide icon its entry names", (name) => {
    const Original = lucideInner(ICON_CATALOGUE[name]!.lucide) as unknown as (props: Record<string, unknown>) => ReactElement;
    const { container } = render(<Original />);
    const drawn = rendered(icons[name as keyof typeof icons] as never).inner;
    const original = container.querySelector("svg")!.innerHTML;
    // EyeIcon is the Lucide eye inside a `<g>` with its own slash and mask; every other icon is the Lucide markup as it is
    if (name in CUSTOM_DRAWN) expect(drawn, `${name}: ${CUSTOM_DRAWN[name]}`).toContain(original);
    else expect(drawn, name).toBe(original);
  });

  it.each(names)("%s: the kind agrees with what it renders", (name) => {
    const { kind } = ICON_CATALOGUE[name]!;
    const { cls } = rendered(icons[name as keyof typeof icons] as never);
    const gesture = /pl-gesture--([a-z0-9-]+)/.exec(cls)?.[1];
    if (kind === "status") {
      expect(gesture, `${name} is a status icon and must stay still, but it renders pl-gesture--${gesture}`).toBeUndefined();
      return;
    }
    expect(gesture, `${name} is ${kind === "toggle" ? "a toggle" : "an action"} and must render a pl-gesture--* class`).toBeDefined();
    expect(hover, `${name}: no hover rule for pl-gesture--${gesture} in icon-motion.css`).toContain(`.pl-gesture--${gesture} `);
    expect(reduced, `${name}: no reduced-motion rule for pl-gesture--${gesture} in icon-motion.css`).toContain(`.pl-gesture--${gesture} `);
  });

  it("HashIcon and ChartBarIcon are action icons with their own gesture class", () => {
    for (const [n, gesture] of [["HashIcon", "hash"], ["ChartBarIcon", "chart-bar"]] as const) {
      expect(ICON_CATALOGUE[n]!.kind, n).toBe("action");
      expect(rendered(icons[n] as never).cls, n).toContain(`pl-gesture--${gesture}`);
    }
  });

  it("the status icons for Delta, the sorted column and the hint have no gesture class, in any place", () => {
    for (const n of ["TrendUpIcon", "TrendDownIcon", "TrendFlatIcon", "SortedAscIcon", "SortedDescIcon", "CircleDashedIcon", "TriangleAlertIcon"]) {
      expect(ICON_CATALOGUE[n]!.kind, n).toBe("status");
      expect(rendered(icons[n as keyof typeof icons] as never).cls, n).not.toContain("pl-gesture");
    }
  });

  it("the new gesture icons carry the class their caller spelled by hand", () => {
    expect(own(rendered(icons.EllipsisIcon).cls)).toBe("pl-icon pl-gesture--ellipsis");
    expect(own(rendered(icons.CodeIcon).cls)).toBe("pl-icon pl-gesture--code");
    expect(own(rendered(icons.RotateCwIcon).cls)).toBe("pl-icon pl-gesture--rotate");
    expect(own(rendered(icons.CopyIcon).cls)).toBe("pl-icon pl-gesture--copy");
  });

  it("a caller's own class and size stay next to the icon's", () => {
    const { container } = render(<icons.CopyIcon size={12} className="mine" />);
    const svg = container.querySelector("svg")!;
    expect(own(svg.getAttribute("class") ?? "")).toBe("mine pl-gesture--copy");
    expect(svg.getAttribute("width")).toBe("12");
  });
});

// ---- the places that drew Lucide directly are as they were ----

const markup = (node: ReactElement, pick: (container: HTMLElement) => Element | null) => {
  const { container, unmount } = render(node);
  const el = pick(container);
  const html = el?.outerHTML ?? "";
  unmount();
  return html;
};
const same = (node: ReactElement, pick: (container: HTMLElement) => Element | null, original: ReactElement) => {
  const before = markup(original, (c) => c.querySelector("svg"));
  expect(before).not.toBe("");
  expect(markup(node, pick)).toBe(before);
};

describe("the seven components and the IconButton story draw the same icons as before (#734)", () => {
  it("CopyButton: copy, 16 px, with its gesture", () => {
    same(<CopyButton label="Copy" getText={() => "x"} />, (c) => c.querySelector("button svg"), <Copy size={16} aria-hidden="true" className="pl-icon pl-gesture--copy" />);
  });

  it("Menu: the dots of an icon menu", () => {
    same(<Menu label="Actions"><MenuItem>One</MenuItem></Menu>, (c) => c.querySelector(".pl-menu__button svg"), <Ellipsis className="pl-icon pl-gesture--ellipsis" size={16} aria-hidden="true" />);
  });

  it("ShowQuery: the code icon, in the labelled and the icon form", () => {
    const original = <Code className="pl-icon pl-gesture--code" size={16} aria-hidden="true" />;
    same(<ShowQuery />, (c) => c.querySelector("button svg"), original);
    same(<ShowQuery label={false} />, (c) => c.querySelector("button svg"), original);
  });

  it("Delta: up, down and flat arrows are 24 px with no gesture class", () => {
    same(<Delta current={61} previous={52} />, (c) => c.querySelector(".pl-delta__value svg"), <ArrowUp className="pl-icon" aria-hidden="true" />);
    same(<Delta current={40} previous={52} />, (c) => c.querySelector(".pl-delta__value svg"), <ArrowDown className="pl-icon" aria-hidden="true" />);
    same(<Delta current={52} previous={52} />, (c) => c.querySelector(".pl-delta__value svg"), <ArrowRight className="pl-icon" aria-hidden="true" />);
  });

  it("DataTable: the sort arrow of a column header and the alert of a threshold cell", () => {
    const head = (sorted: "asc" | "desc") => (
      <table><thead><tr><TableHeaderCell label="Name" sorted={sorted} /></tr></thead></table>
    );
    same(head("asc"), (c) => c.querySelector("th svg"), <ArrowUp className="pl-icon pl-th__sort" aria-hidden="true" />);
    same(head("desc"), (c) => c.querySelector("th svg"), <ArrowDown className="pl-icon pl-th__sort" aria-hidden="true" />);
    same(<table><tbody><tr><TableCell type="threshold">97.4</TableCell></tr></tbody></table>, (c) => c.querySelector("td svg"), <TriangleAlert className="pl-icon pl-td__icon" aria-hidden="true" />);
  });

  it("ThresholdMeter: the alert above the threshold", () => {
    same(<ThresholdMeter current={120} limit={100} />, (c) => c.querySelector(".pl-meter__status svg"), <TriangleAlert className="pl-icon" aria-hidden="true" />);
  });

  it("WidgetShell: the hint line and the Retry button", () => {
    same(<Hint>Nothing yet</Hint>, (c) => c.querySelector("svg"), <CircleDashed className="pl-icon" size={16} aria-hidden="true" />);
    same(
      <WidgetShell title="Revenue" state="error" errorCode="E_SAMPLE" errorMessage="x" onRetry={() => {}} />,
      (c) => c.querySelector("button.pl-button svg"),
      <RotateCw className="pl-icon pl-gesture--rotate" size={16} aria-hidden="true" />,
    );
  });
});
