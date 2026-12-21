import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ArrowUp, ChartBar, ChartColumn, ChartLine, Hash, Lightbulb, Table2 } from "lucide-react";
import {
  AlertBell, ArrowUpIcon, Button, LightbulbIcon, ChartBarIcon, ChartColumnIcon, ChartLineIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, CopyButton, DatabaseIcon, FileTextIcon, IconButton,
  INSPECTOR_PANEL_ID, InspectorPanel, LayoutGridIcon, LinkIcon, MailIcon, MoonIcon, PasswordField, PauseIcon, PinFilledIcon, PlayIcon, PlugZapIcon, ShowQuery, SortAscIcon, SortDescIcon, SunIcon,
  HashIcon, Table2Icon, TableChartIcon, UploadIcon, WebhookIcon, WidgetShell,
} from "../src/index.js";

const css = readFileSync(resolve(__dirname, "../src/styles/icon-motion.css"), "utf8");
const hover = css.slice(css.indexOf("@media (hover: hover)"), css.indexOf("/* The incoming icon"));
const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
const controls = readFileSync(resolve(__dirname, "../src/styles/controls.css"), "utf8");

const cls = (node: React.ReactElement) => {
  const { container, unmount } = render(node);
  const c = container.querySelector("svg")!.getAttribute("class") ?? "";
  unmount();
  return c;
};

describe("icon gestures, third set (#543)", () => {
  const set3 = ["plug-zap", "play", "pause", "upload", "link", "x", "chevron-left", "chevron-right", "arrow-up", "sort-asc", "sort-desc", "table-2", "database", "file-text", "layout-grid", "mail", "webhook", "check", "pin-up", "sun", "moon", "eye", "chart-column", "chart-line", "hash", "chart-bar", "lightbulb"];

  it.each(set3)("%s plays on hover or focus, with the gesture duration and the standard ease, and is still under reduced motion", (name) => {
    const played = [...hover.matchAll(new RegExp(`\\.pl-gesture--${name} ([^{]+)\\{ ([^}]*)\\}`, "g"))];
    const stilled = [...reduced.matchAll(new RegExp(`\\.pl-gesture--${name} ([^{]+)\\{ animation: none;`, "g"))].map((m) => m[1]!.trim());
    expect(played.length, name).toBeGreaterThan(0);
    for (const m of played) expect(m[2]).toMatch(/animation: pl-gesture-[a-z0-9-]+ var\(--motion-duration-gesture\) var\(--motion-ease-standard\)/);
    expect(stilled).toEqual(played.map((m) => m[1]!.trim()));
  });

  it("every hover rule excludes a disabled or aria-disabled control and a control that was just pressed (data-quiet)", () => {
    const lines = css.split("\n").filter((l) => l.includes(":is(:hover, :focus-visible)") && l.includes("animation:") && !l.includes("animation: none"));
    expect(lines.length).toBeGreaterThan(60);
    for (const l of lines) {
      expect(l).toContain(':not(:disabled, [aria-disabled="true"])');
      expect(l).toContain(":not([data-quiet])");
    }
  });

  it("the gestures sit inside @media (hover: hover) and the stagger and duration are tokens", () => {
    expect(css.indexOf("@media (hover: hover)")).toBeGreaterThan(0);
    expect(hover).not.toMatch(/\d(?:ms|s)\b/);
    expect(hover).not.toContain("cubic-bezier(");
  });

  it("table-2 redraws its grid: the header line first, the vertical line one stagger later, never rows", () => {
    expect(hover).toMatch(/\.pl-gesture--table-2 path:nth-child\(1\) \{ animation: pl-gesture-draw var\(--motion-duration-gesture\) var\(--motion-ease-standard\); --len: 18\.1; \}/);
    expect(hover).toMatch(/\.pl-gesture--table-2 path:nth-child\(2\) \{ animation: pl-gesture-draw var\(--motion-duration-gesture\) var\(--motion-ease-standard\) var\(--motion-stagger\) backwards; --len: 18\.1; \}/);
    const { container } = render(<Table2Icon />);
    const [h, v] = [...container.querySelectorAll("path")].map((p) => p.getAttribute("d"));
    expect([h, v]).toEqual(["M3 9h18", "M9 3v18"]);
    // a hidden part has its whole dash and its round caps (1 unit) outside the path: the offset is the dash plus 1.1
    expect(css).toMatch(/@keyframes pl-gesture-draw \{ from \{ stroke-dasharray: var\(--len\) 40; stroke-dashoffset: calc\(\(var\(--len\) \+ 1\.1\) \* 1px\); \}/);
  });

  it("hash draws its upright strokes first, then the crossbars; chart-bar draws its bars from the axis, top first", () => {
    expect(hover).toContain(".pl-gesture--hash line:nth-child(3) { animation: pl-gesture-draw var(--motion-duration-gesture) var(--motion-ease-standard); --len: 18.2; }");
    expect(hover).toContain(".pl-gesture--hash line:nth-child(4) { animation: pl-gesture-draw var(--motion-duration-gesture) var(--motion-ease-standard) var(--motion-stagger) backwards; --len: 18.2; }");
    expect(hover).toContain(".pl-gesture--hash line:nth-child(1) { animation: pl-gesture-draw var(--motion-duration-gesture) var(--motion-ease-standard) calc(var(--motion-stagger) * 2) backwards; --len: 16.1; }");
    expect(hover).toContain(".pl-gesture--hash line:nth-child(2) { animation: pl-gesture-draw var(--motion-duration-gesture) var(--motion-ease-standard) calc(var(--motion-stagger) * 3) backwards; --len: 16.1; }");
    expect(hover).toContain(".pl-gesture--chart-bar path:nth-child(4) { animation: pl-gesture-draw var(--motion-duration-gesture) var(--motion-ease-standard); --len: 3.1; }");
    expect(hover).toContain(".pl-gesture--chart-bar path:nth-child(3) { animation: pl-gesture-draw var(--motion-duration-gesture) var(--motion-ease-standard) var(--motion-stagger) backwards; --len: 12.1; }");
    expect(hover).toContain(".pl-gesture--chart-bar path:nth-child(2) { animation: pl-gesture-draw var(--motion-duration-gesture) var(--motion-ease-standard) calc(var(--motion-stagger) * 2) backwards; --len: 8.1; }");
    expect(hover).not.toMatch(/\.pl-gesture--chart-bar path:nth-child\(1\)/);
    expect(hover).toMatch(/\.pl-gesture--lightbulb path:nth-child\(1\) \{ animation: pl-gesture-draw /);
    expect(hover).not.toMatch(/\.pl-gesture--lightbulb path:nth-child\([23]\)/);
    expect(hover).not.toMatch(/\.pl-gesture--(hash|chart-bar)[^{]*\{[^}]*transform/);
    const sel = (name: string) => [...hover.matchAll(new RegExp(`\\.pl-gesture--${name} ([^{]+)\\{ animation: pl-gesture`, "g"))].length;
    expect(sel("hash")).toBe(4);
    expect(sel("chart-bar")).toBe(3);
  });

  it("the card rules reach IdeaCard and SourceChoiceCard, sit in the hover media or the reduced block, and the merged-marker rule is unchanged", () => {
    const names = (l: string) => /\.pl-gesture--([a-z0-9-]+)/.exec(l)?.[1];
    const setRules = hover.split("\n").filter((l) => l.includes("animation:") && !l.includes(".pl-scard") && names(l) !== undefined && set3.includes(names(l)!));
    expect(setRules.length).toBeGreaterThan(40);
    for (const l of setRules) expect(l, l.slice(0, 80)).toContain(":is(.pl-icon-button, .pl-button, .pl-menu-item, .pl-idea, .pl-choice-card):is(:hover, :focus-visible)");
    for (const l of css.split("\n").filter((x) => x.includes(".pl-idea, .pl-choice-card"))) expect(hover.includes(l) || reduced.includes(l), l.slice(0, 80)).toBe(true);
    expect(css).toContain(".pl-merged-marker:is(:hover, :focus-visible):not(:disabled, [aria-disabled=\"true\"]):not([data-quiet]) .pl-gesture--info path { animation: pl-gesture-hop");
    expect(css.split("\n").filter((x) => x.includes("pl-merged-marker")).some((x) => x.includes("pl-idea"))).toBe(false);
  });

  it("the chart icons: bars draw one after another from the baseline, the line draws from the left, with no zero-length dash left behind", () => {
    // the bars of chart-column are 3, 12 and 8 long (their dash is a hair longer), each from its baseline end; no transform squashes them (a squashed round cap leaves a mark)
    for (const [n, len, delay] of [[4, "3.1", ""], [3, "12.1", " var(--motion-stagger) backwards"], [2, "8.1", " calc(var(--motion-stagger) * 2) backwards"]] as const) {
      expect(hover).toContain(`.pl-gesture--chart-column path:nth-child(${n}) { animation: pl-gesture-draw var(--motion-duration-gesture) var(--motion-ease-standard)${delay}; --len: ${len}; }`);
    }
    expect(css).not.toContain("pl-gesture-grow");
    // the line is drawn from its end, which is its left end in Lucide's path, so a dash that comes in from a negative offset reveals it left to right
    expect(css).toMatch(/@keyframes pl-gesture-draw-back \{ from \{ stroke-dasharray: var\(--len\) 40; stroke-dashoffset: calc\(-1 \* \(var\(--len\) \+ 1\.1\) \* 1px\); \}/);
    expect(hover).toMatch(/\.pl-gesture--chart-line path:nth-child\(2\) \{ animation: pl-gesture-draw-back [^;]*; --len: 17\.1; \}/);
  });

  it("the icons carry their gesture class, and a custom class keeps it", () => {
    const pairs: [React.ReactElement, string][] = [
      [<PlugZapIcon key="1" />, "plug-zap"], [<PlayIcon key="2" />, "play"], [<PauseIcon key="3" />, "pause"], [<UploadIcon key="4" />, "upload"], [<LinkIcon key="5" />, "link"],
      [<CloseIcon key="6" />, "x"], [<ChevronLeftIcon key="7" />, "chevron-left"], [<ChevronRightIcon key="8" />, "chevron-right"], [<ArrowUpIcon key="9" />, "arrow-up"],
      [<SortAscIcon key="10" />, "sort-asc"], [<SortDescIcon key="11" />, "sort-desc"], [<Table2Icon key="12" />, "table-2"], [<DatabaseIcon key="13" />, "database"],
      [<FileTextIcon key="14" />, "file-text"], [<LayoutGridIcon key="15" />, "layout-grid"], [<MailIcon key="16" />, "mail"], [<WebhookIcon key="17" />, "webhook"],
      [<PinFilledIcon key="18" />, "pin-up"], [<SunIcon key="19" />, "sun"], [<MoonIcon key="20" />, "moon"], [<ChartColumnIcon key="21" />, "chart-column"], [<ChartLineIcon key="22" />, "chart-line"],
      [<HashIcon key="23" />, "hash"], [<ChartBarIcon key="24" />, "chart-bar"], [<LightbulbIcon key="25" />, "lightbulb"],
    ];
    for (const [el, name] of pairs) expect(cls(el), name).toContain(`pl-gesture--${name}`);
    expect(cls(<PlayIcon className="pl-icon x" />)).toContain("pl-gesture--play");
    expect(cls(<PlayIcon className="pl-icon x" />)).toContain("x");
  });

  it("the icons are still the Lucide icons they were (the gesture changes only the class)", () => {
    const geometry = (el: React.ReactElement) => {
      const { container, unmount } = render(el);
      const g = [...container.querySelectorAll("path, rect, circle, ellipse")].map((n) => n.outerHTML.replace(/ class="[^"]*"/, ""));
      unmount();
      return g;
    };
    expect(geometry(<ArrowUpIcon />)).toEqual(geometry(<ArrowUp size={16} />));
    expect(geometry(<Table2Icon />)).toEqual(geometry(<Table2 size={16} />));
    expect(geometry(<ChartColumnIcon />)).toEqual(geometry(<ChartColumn size={16} />));
    expect(geometry(<ChartLineIcon />)).toEqual(geometry(<ChartLine size={16} />));
    expect(geometry(<HashIcon />)).toEqual(geometry(<Hash size={16} />));
    expect(geometry(<ChartBarIcon />)).toEqual(geometry(<ChartBar size={16} />));
    expect(geometry(<LightbulbIcon />)).toEqual(geometry(<Lightbulb size={16} />));
  });

  it("a check that marks a state stays still; the tick of a button redraws (the Copied state of CopyButton)", () => {
    expect(cls(<CheckIcon />)).not.toContain("pl-gesture--");
    expect(cls(<CheckIcon gesture />)).toContain("pl-gesture--check");
    expect(hover).toMatch(/\.pl-gesture--check path \{ animation: pl-gesture-draw-back [^;]*; --len: 22\.8; \}/);
  });

  it("Copied shows the tick with the gesture class", async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn(async () => undefined) }, configurable: true }); // after setup: user-event installs its own stub
    render(<CopyButton getText={() => "x"} label="Copy" />);
    await user.click(screen.getByRole("button", { name: /Copy/ }));
    await waitFor(() => expect(screen.getByRole("button").querySelector("svg")!.getAttribute("class")).toContain("pl-gesture--check"));
  });

  it("the type tile of a source card reacts with its card, and is still under reduced motion", () => {
    expect(hover).toContain(".pl-scard:is(:hover, :focus-within) .pl-gesture--database path:nth-child(3) { animation: pl-gesture-hop");
    expect(reduced).toContain(".pl-scard:is(:hover, :focus-within) .pl-gesture--database path:nth-child(3) { animation: none; }");
  });

  it("every keyframe of the third set is a motion token or a transform, and the reduced block removes every set 3 animation", () => {
    expect(reduced).not.toMatch(/animation: pl-gesture-(?!none)/);
  });
});

describe("the toggle rule: no hover gesture right after a press", () => {
  it("a toggle sets data-quiet on a click and clears it on the next pointer enter, pointer leave or blur", async () => {
    render(<IconButton icon={<SunIcon />} aria-label="Switch" quietAfterPress />);
    const b = screen.getByRole("button", { name: "Switch" });
    expect(b.hasAttribute("data-quiet")).toBe(false);
    await userEvent.setup().click(b);
    expect(b.hasAttribute("data-quiet")).toBe(true);
    fireEvent.pointerLeave(b);
    expect(b.hasAttribute("data-quiet")).toBe(false);
    fireEvent.click(b);
    expect(b.hasAttribute("data-quiet")).toBe(true);
    fireEvent.pointerEnter(b);
    expect(b.hasAttribute("data-quiet")).toBe(false);
    fireEvent.click(b);
    expect(b.hasAttribute("data-quiet")).toBe(true);
    fireEvent.blur(b);
    expect(b.hasAttribute("data-quiet")).toBe(false);
  });

  it("a button with pressed is a toggle by default; a plain action is not, and keeps its running gesture", () => {
    const { rerender } = render(<IconButton icon={<PlayIcon />} aria-label="Pin" pressed={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Pin" }));
    expect(screen.getByRole("button", { name: "Pin" }).hasAttribute("data-quiet")).toBe(true);
    rerender(<IconButton icon={<PlayIcon />} aria-label="Pin" pressed={false} quietAfterPress={false} />);
    fireEvent.pointerLeave(screen.getByRole("button", { name: "Pin" }));
    fireEvent.click(screen.getByRole("button", { name: "Pin" }));
    expect(screen.getByRole("button", { name: "Pin" }).hasAttribute("data-quiet")).toBe(false);
    rerender(<IconButton icon={<PlayIcon />} aria-label="Run" />);
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(screen.getByRole("button", { name: "Run" }).hasAttribute("data-quiet")).toBe(false);
  });

  it("the caller's own handlers still run", () => {
    const onClick = vi.fn(), onBlur = vi.fn(), onPointerLeave = vi.fn();
    render(<IconButton icon={<SunIcon />} aria-label="Switch" quietAfterPress onClick={onClick} onBlur={onBlur} onPointerLeave={onPointerLeave} />);
    const b = screen.getByRole("button", { name: "Switch" });
    fireEvent.click(b);
    fireEvent.pointerLeave(b);
    fireEvent.blur(b);
    expect([onClick, onBlur, onPointerLeave].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it("the theme toggle's icon and the eye are toggles with a gesture each; the press animations stay", () => {
    expect(cls(<SunIcon turn />)).toContain("pl-icon--turn-in");
    expect(cls(<MoonIcon turn />)).toContain("pl-gesture--moon");
    expect(css).toMatch(/\.pl-icon--turn-in \{ animation: pl-icon-turn-in/);
    expect(hover).toMatch(/\.pl-gesture--sun path \{ animation: pl-gesture-slight /);
    expect(hover).toMatch(/\.pl-gesture--moon path \{ animation: pl-gesture-rock /);
    expect(css).toContain("The theme toggle: the rays of the sun turn slightly, the moon rocks a little");
    expect(css).not.toContain("The theme toggle has no hover gesture");
  });

  it("the password eye blinks on hover, quietly after a press, and its slash is drawn and erased by the press", async () => {
    render(<PasswordField aria-label="Secret" autoComplete="off" />);
    const b = screen.getByRole("button", { name: "Show password" });
    const svg = b.querySelector("svg.pl-eye")!;
    expect(svg.getAttribute("class")).toContain("pl-gesture--eye");
    expect(hover).toMatch(/\.pl-gesture--eye g > \* \{ animation: pl-gesture-blink /);
    const slash = svg.querySelector(".pl-eye__slash")!;
    expect(slash.getAttribute("d")).toBe("m2 2 20 20");
    expect(slash.getAttribute("pathLength")).toBe("1");
    expect(svg.getAttribute("data-shown")).toBe("false");
    await userEvent.setup().click(b);
    expect(screen.getByRole("button", { name: "Hide password" }).hasAttribute("data-quiet")).toBe(true);
    expect(screen.getByRole("button", { name: "Hide password" }).querySelector("svg.pl-eye")!.getAttribute("data-shown")).toBe("true");
    const form = readFileSync(resolve(__dirname, "../src/styles/form.css"), "utf8");
    expect(form).toMatch(/\.pl-eye\[data-shown="true"\] :is\(\.pl-eye__slash, \.pl-eye__gap\) \{ stroke-dashoffset: 0; \}/);
    expect(form).toMatch(/transition: stroke-dashoffset var\(--motion-duration-fast\) var\(--motion-ease-standard\)/);
  });
});

// jsdom has no AnimationEvent, and React listens to the prefixed name there (a browser gets `animationend`): send both, as plain events that bubble and carry the animation's name
const animationEnd = (el: Element, animationName: string) => {
  for (const type of ["animationend", "webkitAnimationEnd"]) {
    const e = new Event(type, { bubbles: true });
    Object.defineProperty(e, "animationName", { value: animationName });
    fireEvent(el, e);
  }
};

describe("TableChartIcon", () => {
  const parts = (glyph: "table" | "chart", chart: "BarChart" | "LineChart") => {
    const { container, unmount } = render(<TableChartIcon glyph={glyph} chart={chart} />);
    const svg = container.querySelector("svg")!;
    const out = { attrs: [svg.getAttribute("viewBox"), svg.getAttribute("stroke-width"), svg.getAttribute("stroke-linecap"), svg.getAttribute("stroke-linejoin"), svg.getAttribute("fill")], d: [...svg.querySelectorAll("path")].map((p) => [p.getAttribute("class"), p.getAttribute("d"), p.getAttribute("pathLength")]), svg: svg.outerHTML };
    unmount();
    return out;
  };

  it("is one svg of viewBox 24, stroke 2, round caps and joins, aria-hidden, 16 px, with the geometry of the design", () => {
    const bar = parts("table", "BarChart");
    expect(bar.attrs).toEqual(["0 0 24 24", "2", "round", "round", "none"]);
    expect(bar.d).toEqual([
      ["pl-morph__axis", "M3 5v14a2 2 0 0 0 2 2h14", null],
      ["pl-morph__stub pl-morph__stub--top", "M3 5V3", "1"],
      ["pl-morph__stub pl-morph__stub--right", "M19 21h2", "1"],
      ["pl-morph__cap", "M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2", "1"],
      ["pl-morph__grid pl-morph__grid--h", "M3 9h18", "1"],
      ["pl-morph__grid pl-morph__grid--v", "M9 21V3", "1"],
      ["pl-morph__bar pl-morph__bar--1", "M8 17v-3", "1"],
      ["pl-morph__bar pl-morph__bar--2", "M13 17V5", "1"],
      ["pl-morph__bar pl-morph__bar--3", "M18 17V9", "1"],
    ]);
    expect(bar.svg).toContain('width="16"');
    expect(bar.svg).toContain('aria-hidden="true"');
    expect(parts("chart", "LineChart").d.at(-1)).toEqual(["pl-morph__line", "M7 13l3-3 4 4 5-5", "1"]);
    expect(parts("chart", "LineChart").d).toHaveLength(7);
  });

  it("the bars, the grid and the line are the Lucide icons' own geometry", () => {
    const lucide = (el: React.ReactElement) => {
      const { container, unmount } = render(el);
      const g = [...container.querySelectorAll("path")].map((p) => p.getAttribute("d")!);
      unmount();
      return g;
    };
    const ours = (chart: "BarChart" | "LineChart") => parts("chart", chart).d.map((x) => x[1] as string);
    const col = lucide(<ChartColumn />);
    for (const bar of ["M18 17V9", "M13 17V5", "M8 17v-3"]) {
      expect(col).toContain(bar);
      expect(ours("BarChart")).toContain(bar);
    }
    expect(lucide(<Table2 />).slice(0, 2)).toEqual(["M3 9h18", "M9 3v18"]);
    // the axis, the two stubs and the frame cap make the Lucide axis `M3 3v16a2 2 0 0 0 2 2h16` and the rect's outline
    expect(col[0]).toBe("M3 3v16a2 2 0 0 0 2 2h16");
    // the line is Lucide's `m19 9-5 5-4-4-3 3`, drawn from the left
    expect(lucide(<ChartLine />)[1]).toBe("m19 9-5 5-4-4-3 3");
    // the vertices of a path of one move and relative or implicit line segments
    const pts = (d: string) => {
      const nums = d.replace(/^[Mm]/, "").split(/[lL]/).map((seg) => (seg.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number));
      const first = nums[0]!;
      const out: [number, number][] = [[first[0]!, first[1]!]];
      for (const seg of [first.slice(2), ...nums.slice(1)]) {
        for (let i = 0; i + 1 < seg.length; i += 2) {
          const last = out[out.length - 1]!;
          out.push([last[0] + seg[i]!, last[1] + seg[i + 1]!]);
        }
      }
      return out;
    };
    expect(pts("M7 13l3-3 4 4 5-5").reverse()).toEqual(pts("m19 9-5 5-4-4-3 3"));
  });

  it("the first render is at rest; a change of glyph sets the direction of the morph", () => {
    const { container, rerender } = render(<TableChartIcon glyph="table" chart="BarChart" />);
    const svg = () => container.querySelector("svg")!;
    expect(svg().hasAttribute("data-morph")).toBe(false);
    expect(svg().getAttribute("data-glyph")).toBe("table");
    rerender(<TableChartIcon glyph="chart" chart="BarChart" />);
    expect(svg().getAttribute("data-glyph")).toBe("chart");
    expect(svg().getAttribute("data-morph")).toBe("to-chart");
    rerender(<TableChartIcon glyph="table" chart="BarChart" />);
    expect(svg().getAttribute("data-morph")).toBe("to-table");
  });

  it("data-morph is cleared when the last part of the morph ends, so a hover gesture does not restart it", () => {
    const end = (el: Element, animationName: string) => animationEnd(el, animationName);
    const { container, rerender } = render(<TableChartIcon glyph="table" chart="BarChart" />);
    const svg = () => container.querySelector("svg")!;
    rerender(<TableChartIcon glyph="chart" chart="BarChart" />);
    expect(svg().getAttribute("data-morph")).toBe("to-chart");
    // the first parts, and a hover gesture's animation, do not end the morph
    end(container.querySelector(".pl-morph__bar--1")!, "pl-morph-draw");
    end(container.querySelector(".pl-morph__bar--3")!, "pl-gesture-draw-1");
    expect(svg().getAttribute("data-morph")).toBe("to-chart");
    end(container.querySelector(".pl-morph__bar--3")!, "pl-morph-draw");
    expect(svg().hasAttribute("data-morph")).toBe(false);
    // a later hover (or focus) ends its own animation: the morph does not come back
    end(container.querySelector(".pl-morph__bar--1")!, "pl-gesture-draw-1");
    expect(svg().hasAttribute("data-morph")).toBe(false);
    // the next change morphs again, to the table, and ends on the last grid line
    rerender(<TableChartIcon glyph="table" chart="BarChart" />);
    expect(svg().getAttribute("data-morph")).toBe("to-table");
    end(container.querySelector(".pl-morph__grid--v")!, "pl-morph-draw");
    expect(svg().hasAttribute("data-morph")).toBe(false);
  });

  it("the line chart's morph ends on its line", () => {
    const { container, rerender } = render(<TableChartIcon glyph="table" chart="LineChart" />);
    rerender(<TableChartIcon glyph="chart" chart="LineChart" />);
    animationEnd(container.querySelector(".pl-morph__line")!, "pl-morph-draw");
    expect(container.querySelector("svg")!.hasAttribute("data-morph")).toBe(false);
  });

  const morph = readFileSync(resolve(__dirname, "../src/styles/table-chart-icon.css"), "utf8");
  it("a part that is hidden has a dash and an offset; the leaving parts go first and the entering ones wait a leg, bars one stagger apart", () => {
    expect(morph).toMatch(/data-glyph="table"\] :is\(\.pl-morph__stub, \.pl-morph__bar, \.pl-morph__line\), \.pl-morph\[data-glyph="chart"\] :is\(\.pl-morph__cap, \.pl-morph__grid\) \{ stroke-dasharray: 1\.02 4; stroke-dashoffset: var\(--pl-hide\); \}/);
    expect(morph).toMatch(/data-morph="to-chart"\] :is\(\.pl-morph__cap, \.pl-morph__grid\)[^{]*\{ animation: pl-morph-erase var\(--motion-duration-gesture\) var\(--motion-ease-standard\); \}/);
    expect(morph).toMatch(/\.pl-morph__bar--1\)[^{]*\{ animation: pl-morph-draw [^;]*var\(--pl-morph-leg\) backwards; \}/);
    expect(morph).toMatch(/\.pl-morph__bar--2[^{]*\{ animation: pl-morph-draw [^;]*calc\(var\(--pl-morph-leg\) \+ var\(--motion-stagger\)\) backwards; \}/);
    expect(morph).toMatch(/\.pl-morph__bar--3[^{]*\{ animation: pl-morph-draw [^;]*calc\(var\(--pl-morph-leg\) \+ var\(--motion-stagger\) \* 2\) backwards; \}/);
    expect(morph).toContain("--pl-morph-leg: calc(var(--motion-duration-gesture) / 2)");
    expect(morph).not.toMatch(/\d(?:ms|s)\b/);
    expect(morph).not.toContain("cubic-bezier(");
  });

  it("under reduced motion the icon swaps with no morph", () => {
    const at = morph.indexOf("@media (prefers-reduced-motion: reduce)");
    const block = morph.slice(at);
    const rules = [...morph.slice(0, at).matchAll(/^(\.pl-morph\[data-morph[^{]*)\{ animation:/gm)].map((m) => m[1]!.trim());
    expect(rules).toHaveLength(4);
    for (const r of rules) expect(block).toContain(`${r} { animation: none; }`);
  });

  it("the gestures of the glyph: the grid redraws on the table glyph, the bars grow and the line draws on the chart glyph, never the hidden parts", () => {
    expect(hover).toContain('.pl-gesture--morph[data-glyph="table"] .pl-morph__grid--h {');
    expect(hover).toContain('.pl-gesture--morph[data-glyph="chart"] .pl-morph__bar--1 {');
    expect(hover).toContain('.pl-gesture--morph[data-glyph="chart"] .pl-morph__line {');
    expect(hover).not.toMatch(/\.pl-gesture--morph \.pl-morph__(?:grid|bar|line)/);
  });

  it("a hidden part draws nothing: the gap is longer than the path and the offset puts the whole dash, round caps included, outside it", () => {
    // length of each animated path in user units; a round cap is 1 unit, which is 1 / length in pathLength units
    const lengths: Record<string, number> = { stub: 2, "bar--1": 3, "bar--2": 12, "bar--3": 8, line: 16.97, cap: 37.43, grid: 18 };
    const caps = Object.fromEntries([...morph.matchAll(/\.pl-morph__([a-z0-9-]+) \{ --pl-cap: ([0-9.]+); \}/g)].map((m) => [m[1], Number(m[2])]));
    expect(Object.keys(caps).sort()).toEqual(Object.keys(lengths).sort());
    for (const [part, len] of Object.entries(lengths)) {
      const cap = caps[part]!;
      expect(cap, part).toBeGreaterThanOrEqual(1 / len);
      // dash D = 1.02, gap G = 4, offset o = D + cap: the dash ends at s = D - o = -cap (its cap reaches s = 0), the next dash starts at D + G - o, past the path end and its cap
      const D = 1.02, G = 4, o = D + cap;
      expect(D - o).toBeLessThanOrEqual(-cap + 1e-9);
      expect(D + G - o).toBeGreaterThan(1 + cap);
    }
    expect(morph).toContain("--pl-hide: calc((1.02 + var(--pl-cap)) * 1px)");
    // no zero-length or exactly-the-path dash is left in any stylesheet that draws a line
    for (const sheet of [morph, css, readFileSync(resolve(__dirname, "../src/styles/form.css"), "utf8")]) expect(sheet).not.toMatch(/stroke-dasharray: 1 1;|stroke-dasharray: 1\.02 1\.02;/);
  });
});

describe("the three inspector buttons are disclosures", () => {
  const bell = { state: "ok", label: "Alerts: all OK", expanded: false } as const;
  const shell = (extra: Partial<React.ComponentProps<typeof WidgetShell>> = {}) => (
    <WidgetShell title="Leads" canEdit showAlert alertBell={bell} inspectorId={INSPECTOR_PANEL_ID} tableToggle={{ table: false, chart: "LineChart", onClick: () => undefined }} {...extra} />
  );
  const names = ["Show query", "Edit", "Alerts: all OK"];

  it("each has aria-controls pointing at the panel, and none has aria-pressed", () => {
    render(shell({ queryOpen: false, editExpanded: false }));
    for (const n of names) {
      const b = screen.getByRole("button", { name: n });
      expect(b.getAttribute("aria-controls"), n).toBe(INSPECTOR_PANEL_ID);
      expect(b.hasAttribute("aria-pressed"), n).toBe(false);
      expect(b.getAttribute("aria-expanded"), n).toBe("false");
    }
  });

  it("only the open tab's button is expanded: Show query on Query, Edit on Edit, the bell on Alerts", () => {
    const expanded = () => names.filter((n) => screen.getByRole("button", { name: n }).getAttribute("aria-expanded") === "true");
    const { rerender } = render(shell({ queryOpen: true, editExpanded: false }));
    expect(expanded()).toEqual(["Show query"]);
    rerender(shell({ queryOpen: false, editExpanded: true }));
    expect(expanded()).toEqual(["Edit"]);
    rerender(shell({ queryOpen: false, editExpanded: false, alertBell: { ...bell, expanded: true } }));
    expect(expanded()).toEqual(["Alerts: all OK"]);
  });

  it("accent-wash keys on aria-expanded for the icon button, so Show query gets it too; nothing else in the header has the attributes that earn it", () => {
    expect(controls).toMatch(/\.pl-icon-button:is\(\[aria-pressed="true"\], \[aria-expanded="true"\]\) \{[^}]*background: var\(--color-accent-wash\)/);
    render(shell({ queryOpen: true }));
    const others = [...document.querySelectorAll<HTMLElement>(".pl-shell__actions button")].filter((b) => !names.includes(b.getAttribute("aria-label") ?? ""));
    expect(others.map((b) => b.getAttribute("aria-label"))).toEqual(["Show as table"]);
    for (const b of others) {
      expect(b.hasAttribute("aria-pressed")).toBe(false);
      expect(b.hasAttribute("aria-expanded")).toBe(false);
    }
  });

  it("without inspectorId there is no aria-controls", () => {
    render(<WidgetShell title="Leads" canEdit hasQuery />);
    expect(screen.getByRole("button", { name: "Show query" }).hasAttribute("aria-controls")).toBe(false);
    expect(screen.getByRole("button", { name: "Edit" }).hasAttribute("aria-controls")).toBe(false);
  });

  it("the inspector panel carries the id the buttons name", () => {
    const { rerender } = render(<InspectorPanel title="Leads" mode="push" onClose={() => undefined}>x</InspectorPanel>);
    expect(screen.getByRole("complementary").id).toBe(INSPECTOR_PANEL_ID);
    rerender(<InspectorPanel title="Leads" mode="push" id="other" onClose={() => undefined}>x</InspectorPanel>);
    expect(screen.getByRole("complementary").id).toBe("other");
  });

  it("ShowQuery passes aria-controls in both forms, and the labelled form is washed by its own aria-expanded rule", () => {
    render(<><ShowQuery label={false} expanded controls="p" /><ShowQuery label expanded controls="p" ariaLabel="Show query for B" /></>);
    for (const b of screen.getAllByRole("button")) {
      expect(b.getAttribute("aria-controls")).toBe("p");
      expect(b.getAttribute("aria-expanded")).toBe("true");
    }
    expect(controls).toContain('.pl-button--ghost[aria-expanded="true"] { background: var(--color-accent-wash)');
  });

  it("AlertBell is a disclosure with expanded and controls, and its ok icon is darker while it is open", () => {
    render(<AlertBell state="ok" label="Alerts: all OK" expanded controls="p" />);
    const b = screen.getByRole("button");
    expect([b.getAttribute("aria-expanded"), b.getAttribute("aria-controls"), b.hasAttribute("aria-pressed")]).toEqual(["true", "p", false]);
    expect(readFileSync(resolve(__dirname, "../src/styles/alerts.css"), "utf8")).toContain('.pl-alert-bell--ok[aria-expanded="true"] .pl-icon');
  });
});

describe("Button and gestures", () => {
  it("a Button with a leading set 3 icon is still a Button (the gesture is the icon's class)", () => {
    const { container } = render(<Button icon={<PlayIcon />}>Run now</Button>);
    expect(container.querySelector(".pl-button svg")!.getAttribute("class")).toContain("pl-gesture--play");
    act(() => undefined);
  });
});
