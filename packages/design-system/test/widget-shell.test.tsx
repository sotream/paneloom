import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { widgetStates } from "@paneloom/catalog";
import { describe, expect, it, vi } from "vitest";
import { WidgetShell, type ShellState, type WidgetShellProps } from "../src/index.js";
import { readStyle } from "./helpers.js";

const STATES: ShellState[] = ["ready", "loading", "assembling", "error", "slow", "empty", "low_confidence"];
const css = readStyle("widget-shell.css");
const BODY = <div data-testid="body">chart</div>;
const base: WidgetShellProps = { title: "Sample widget", period: "Jan – Dec", body: BODY, canEdit: true };
const shell = (props: Partial<WidgetShellProps> = {}) => <WidgetShell {...base} {...props} />;
const root = () => screen.getByRole("group", { name: "Sample widget" });
const footer = () => root().querySelector(".pl-shell__footer");
const buttons = () => within(root()).queryAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent);

describe("state list", () => {
  it("is the same list as widgetStates in the catalog, in the same order", () => {
    expect(STATES).toEqual(Object.keys(widgetStates));
  });
});

describe("emptyCentred", () => {
  it("centres the empty message in the body; the footer action is unchanged; without it the message starts at the left", () => {
    const { rerender } = render(shell({ state: "empty", emptyTitle: "This period is outside the data", emptyDetail: "Data covers 3 Jan – 25 Mar 2026.", emptyCentred: true, emptyAction: { label: "Change period", onClick: () => undefined } }));
    expect(root().querySelector(".pl-shell__body--centred")).not.toBeNull();
    expect(root().querySelector(".pl-state--centred")).not.toBeNull();
    expect(footer()!.textContent).toContain("Change period");
    rerender(shell({ state: "empty", emptyTitle: "No leads", emptyAction: { label: "Change period", onClick: () => undefined } }));
    expect(root().querySelector(".pl-shell__body--centred")).toBeNull();
    expect(root().querySelector(".pl-state--start")).not.toBeNull();
  });
});

describe("tableToggle", () => {
  const toggle = (table: boolean, chart: "BarChart" | "LineChart" = "LineChart", onClick = vi.fn()) => ({ table, chart, onClick });
  const glyph = () => document.querySelector(".pl-shell__actions .pl-morph");

  it("an icon button before Show query (then a divider); absent without the prop", async () => {
    const onClick = vi.fn();
    const { rerender } = render(shell({ tableToggle: toggle(false, "LineChart", onClick) }));
    expect(buttons()).toEqual(["Show as table", "Show query", "Edit"]);
    await userEvent.setup().click(screen.getByRole("button", { name: "Show as table" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(shell());
    expect(buttons()).toEqual(["Show query", "Edit"]);
  });

  it("shows the action: the table icon and 'Show as table' with the chart, the chart icon and 'Show as chart' with the table, by chart type", () => {
    const { rerender } = render(shell({ tableToggle: toggle(false, "LineChart") }));
    expect(screen.getByRole("button", { name: "Show as table" })).toBeTruthy();
    expect(glyph()?.getAttribute("data-glyph")).toBe("table");
    rerender(shell({ tableToggle: toggle(true, "LineChart") }));
    expect(screen.getByRole("button", { name: "Show as chart" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Show as table" })).toBeNull();
    expect(glyph()?.getAttribute("data-glyph")).toBe("chart");
    expect(glyph()?.getAttribute("data-chart")).toBe("line");
    expect(glyph()?.querySelector(".pl-morph__line")).not.toBeNull();
    expect(glyph()?.querySelector(".pl-morph__bar")).toBeNull();
    rerender(shell({ tableToggle: toggle(true, "BarChart") }));
    expect(glyph()?.getAttribute("data-chart")).toBe("bar");
    expect(glyph()?.querySelectorAll(".pl-morph__bar")).toHaveLength(3);
    expect(glyph()?.querySelector(".pl-morph__line")).toBeNull();
  });

  it("is a plain button: no aria-pressed, no aria-expanded, in either state", () => {
    const { rerender } = render(shell({ tableToggle: toggle(false) }));
    for (const table of [false, true]) {
      rerender(shell({ tableToggle: toggle(table) }));
      const b = screen.getByRole("button", { name: table ? "Show as chart" : "Show as table" });
      expect(b.hasAttribute("aria-pressed")).toBe(false);
      expect(b.hasAttribute("aria-expanded")).toBe(false);
    }
  });

  it("its tooltip reads like its name, in both states", () => {
    vi.useFakeTimers();
    try {
      const { rerender } = render(shell({ tableToggle: toggle(false) }));
      fireEvent.pointerEnter(screen.getByRole("button", { name: "Show as table" }).parentElement as HTMLElement);
      act(() => void vi.advanceTimersByTime(600));
      expect(screen.getByRole("tooltip").textContent).toBe("Show as table");
      fireEvent.pointerLeave(screen.getByRole("button", { name: "Show as table" }).parentElement as HTMLElement);
      rerender(shell({ tableToggle: toggle(true) }));
      fireEvent.pointerEnter(screen.getByRole("button", { name: "Show as chart" }).parentElement as HTMLElement);
      act(() => void vi.advanceTimersByTime(600));
      expect(screen.getByRole("tooltip").textContent).toBe("Show as chart");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("filterNote", () => {
  const note = { text: "Not filtered by Stage, Owner", reasons: ["No Stage column in this table", "Owner isn’t in this widget’s data"] };
  it("is shown after the period, focusable, and is not dimmed", () => {
    render(shell({ filterNote: note }));
    const el = screen.getByTestId("filter-note");
    expect(el.textContent).toBe("· Not filtered by Stage, Owner");
    expect(el.getAttribute("tabindex")).toBe("0");
    expect(el.closest(".pl-tooltip-anchor")!.previousElementSibling?.textContent).toBe("Jan – Dec");
    expect(document.getElementById(el.getAttribute("aria-describedby")!)!.textContent).toBe("No Stage column in this table. Owner isn’t in this widget’s data");
    expect(root().className).not.toContain("dimmed");
  });
  it("without a period it is the note alone, no dot", () => {
    render(shell({ period: undefined, filterNote: { text: "Not filtered by Stage", reasons: ["No Stage column in this table"] } }));
    expect(screen.getByTestId("filter-note").textContent).toBe("Not filtered by Stage");
  });
  it("keyboard focus shows one reason per line", async () => {
    const user = userEvent.setup();
    render(shell({ filterNote: note }));
    await user.tab();
    const el = screen.getByTestId("filter-note");
    el.focus();
    const tip = await screen.findByRole("tooltip");
    expect([...tip.children].map((c) => c.textContent)).toEqual(note.reasons);
  });
  it("not given: no note", () => {
    render(shell());
    expect(screen.queryByTestId("filter-note")).toBeNull();
  });
});

describe("WidgetShell frame", () => {
  it("ready: header, exactly the given body, no footer, no progress bar", () => {
    render(shell());
    expect(screen.getByText("Sample widget")).toBeTruthy();
    expect(screen.getByText("Jan – Dec")).toBeTruthy();
    expect(within(root()).getAllByTestId("body")).toHaveLength(1);
    expect(footer()).toBeNull();
    expect(root().querySelector(".pl-progress")).toBeNull();
    expect(root().getAttribute("aria-busy")).toBeNull();
    expect(buttons()).toEqual(["Show query", "Edit"]);
  });

  it("defaults to ready and not selected", () => {
    render(<WidgetShell title="Sample widget" body={BODY} />);
    expect(root().getAttribute("data-state")).toBe("ready");
    expect(root().getAttribute("data-selected")).toBe("false");
  });

  it("shows Edit only for the owner and Show query only when there is a query", () => {
    render(shell({ canEdit: false, hasQuery: false }));
    expect(buttons()).toEqual([]);
  });

  it("the stylesheet uses the frame tokens and sets the ring offset for the controls inside", () => {
    const frame = css.slice(css.indexOf(".pl-shell {"), css.indexOf("}", css.indexOf(".pl-shell {")));
    for (const v of ["--color-surface-default", "--color-border-default", "--radius-widget"]) expect(frame).toContain(v);
    expect(frame).toContain("--ring-offset: var(--color-surface-default)");
    expect(css).not.toContain("--focus-ring");
    expect(frame).toContain("overflow: clip");
    expect(css).toContain("padding: var(--space-2) var(--layout-widget-padding) var(--layout-widget-padding)");
  });
});

describe("header", () => {
  it("Show query is icon-only at every width, and the label names the widget", () => {
    const { rerender } = render(shell({ columns: 4 }));
    expect(screen.getByRole("button", { name: "Show query" }).textContent).toBe("");
    for (const columns of [5, 6, 12]) {
      rerender(shell({ columns, showQueryLabel: "Show query of Sample widget" }));
      expect(screen.getByRole("button", { name: "Show query of Sample widget" }).textContent).toBe("");
    }
  });

  it("assembling: the title stays, the period is a skeleton bar, no buttons", () => {
    render(shell({ state: "assembling", progress: { status: "Query done" } }));
    expect(screen.getByText("Sample widget")).toBeTruthy();
    expect(screen.queryByText("Jan – Dec")).toBeNull();
    expect(root().querySelector(".pl-shell__period-slot .pl-skeleton--bar")).not.toBeNull();
    expect(buttons()).toEqual([]);
  });

  it("calls the handlers", async () => {
    const user = userEvent.setup();
    const onShowQuery = vi.fn();
    const onEdit = vi.fn();
    render(shell({ onShowQuery, onEdit }));
    await user.click(screen.getByRole("button", { name: "Show query" }));
    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(onShowQuery).toHaveBeenCalledOnce();
    expect(onEdit).toHaveBeenCalledOnce();
  });
});

describe("states", () => {
  it("loading: progress bar, centred Running query with the elapsed time, no footer", () => {
    render(shell({ state: "loading", elapsed: "0.8 s", body: undefined }));
    expect(root().querySelector(".pl-progress")).not.toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Running query");
    expect(screen.getByText("0.8 s")).toBeTruthy();
    expect(footer()).toBeNull();
    expect(root().getAttribute("aria-busy")).toBe("true");
  });

  it("assembling: skeleton block as the body, footer with status, current step and count", () => {
    render(shell({ state: "assembling", progress: { status: "Query done", current: "choosing chart", step: "2 / 3" } }));
    expect(root().querySelector(".pl-shell__body .pl-skeleton--block")).not.toBeNull();
    expect(screen.queryByTestId("body")).toBeNull();
    expect(footer()?.textContent).toContain("Query done · choosing chart");
    expect(footer()?.textContent).toContain("2 / 3");
    expect(footer()?.className).toContain("pl-shell__footer--progress");
  });

  it("the error action is a ghost s Button with an icon, the others are secondary; there is no primary button in a shell", () => {
    const { container, rerender } = render(shell({ state: "error", errorCode: "E_SAMPLE", errorMessage: "x", onRetry: vi.fn() }));
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(retry.className).toContain("pl-button--ghost");
    expect(retry.className).toContain("pl-button--s");
    expect(retry.querySelector("svg.lucide-rotate-cw")).not.toBeNull();
    rerender(shell({ state: "error", errorAction: { label: "Ask AI to fix", onClick: vi.fn() } }));
    expect(screen.getByRole("button", { name: "Ask AI to fix" }).querySelector("svg.lucide-sparkles")).not.toBeNull();
    rerender(shell({ state: "slow", onCancel: vi.fn() }));
    expect(screen.getByRole("button", { name: "Cancel query" }).className).toContain("pl-button--secondary");
    expect(container.querySelector(".pl-button--primary")).toBeNull();
  });

  it("error: the reason is always in the alert, whole; it is focusable only when it is cut", () => {
    render(shell({ state: "error", errorMessage: "A short reason." }));
    const reason = screen.getByText("A short reason.");
    expect(reason.className).toContain("pl-state__reason");
    expect(reason.hasAttribute("tabindex")).toBe(false);
    expect(screen.getByRole("alert").textContent).toContain("A short reason.");
  });

  it("error: title, the given code and message as given, one Retry action, no body", () => {
    const onRetry = vi.fn();
    render(shell({ state: "error", errorCode: "E_SAMPLE", errorMessage: "Nothing else is affected.", onRetry }));
    expect(screen.getByText("Query failed")).toBeTruthy();
    expect(screen.getByText("E_SAMPLE").className).toContain("pl-t-code");
    expect(screen.getByText("Nothing else is affected.")).toBeTruthy();
    expect(screen.queryByTestId("body")).toBeNull();
    expect(within(footer() as HTMLElement).getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });

  it("error with its own title replaces 'Query failed'", () => {
    render(shell({ state: "error", errorTitle: "This column is missing", errorMessage: "The source has no “x” column." }));
    expect(screen.getByText("This column is missing")).toBeTruthy();
    expect(screen.queryByText("Query failed")).toBeNull();
    expect(root().querySelector(".pl-state__code")).toBeNull();
  });

  it("error without a code prints no code line and derives nothing", () => {
    render(shell({ state: "error" }));
    expect(root().querySelector(".pl-state__code")).toBeNull();
    expect(root().querySelector(".pl-state__detail")).toBeNull();
  });

  it("error: errorAction replaces Retry; null leaves the footer out", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { rerender } = render(shell({ state: "error", errorAction: { label: "Ask AI to fix", onClick }, onRetry: vi.fn() }));
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Ask AI to fix" }));
    expect(onClick).toHaveBeenCalledOnce();
    rerender(shell({ state: "error", errorAction: null, onRetry: vi.fn() }));
    expect(screen.queryByRole("button", { name: /Ask AI to fix|Retry/ })).toBeNull();
    expect(document.querySelector(".pl-shell__footer")).toBeNull();
  });

  it("error: the Retry button calls onRetry", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(shell({ state: "error", onRetry }));
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("slow: progress bar, Still running with the elapsed time, one Cancel query action", async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(shell({ state: "slow", elapsed: "14.2 s", onCancel }));
    expect(root().querySelector(".pl-progress")).not.toBeNull();
    expect(screen.getByText("Still running")).toBeTruthy();
    expect(screen.getByText("14.2 s")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancel query" }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("empty: the message, the detail and one Widen action", async () => {
    const user = userEvent.setup();
    const onWiden = vi.fn();
    render(shell({ state: "empty", emptyDetail: "Nothing matched. Try a longer period.", onWiden }));
    expect(screen.getByText("No rows for this period")).toBeTruthy();
    expect(screen.getByText("Nothing matched. Try a longer period.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Widen to last 90 days" }));
    expect(onWiden).toHaveBeenCalledOnce();
  });

  it("low_confidence: the body, a dashed frame and the hint in the footer", () => {
    render(shell({ state: "low_confidence", hint: "Read active as paid accounts." }));
    expect(screen.getByTestId("body")).toBeTruthy();
    expect(root().className).toContain("pl-shell--low-confidence");
    expect(footer()?.textContent).toContain("Read active as paid accounts.");
    expect(css).toMatch(/\.pl-shell--low-confidence \{[^}]*border-style: dashed;[^}]*var\(--color-border-strong\)/);
  });

  it("Show query is never in the footer, in any state", () => {
    for (const state of STATES) {
      const { unmount } = render(shell({ state, hint: "h", progress: { status: "s" }, errorCode: "E" }));
      const f = footer();
      if (f) expect(within(f as HTMLElement).queryByRole("button", { name: "Show query" })).toBeNull();
      unmount();
    }
  });

  it("empty with a title, a subline and an action of its own: those three texts, and the button calls the action", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const onWiden = vi.fn();
    render(shell({ state: "empty", emptyTitle: "No leads from 1 to 28 Feb 2025", emptyDetail: "Data covers Jan–Mar 2026", emptyAction: { label: "Change period", onClick }, onWiden }));
    expect(screen.getByText("No leads from 1 to 28 Feb 2025")).toBeTruthy();
    expect(screen.queryByText("No rows for this period")).toBeNull();
    expect(screen.getByText("Data covers Jan–Mar 2026")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Widen to last 90 days" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Change period" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onWiden).not.toHaveBeenCalled();
  });

  it("empty with none of the new props is as before: the default title and Widen", () => {
    render(shell({ state: "empty", onWiden: () => undefined }));
    expect(screen.getByText("No rows for this period")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Widen to last 90 days" })).toBeTruthy();
  });

  it("emptyAction null leaves the footer out: no Widen, no action (a period that is not the widget's to change)", () => {
    const { container } = render(shell({ state: "empty", emptyTitle: "This period is outside the data", onWiden: () => undefined, emptyAction: null }));
    expect(screen.getByText("This period is outside the data")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Widen to last 90 days" })).toBeNull();
    expect(container.querySelector(".pl-shell__footer")).toBeNull();
  });

  it("only error, slow and empty have a footer action, and exactly one", () => {
    for (const state of STATES) {
      const { unmount } = render(shell({ state }));
      const f = footer();
      const n = f ? within(f as HTMLElement).queryAllByRole("button").length : 0;
      expect(n, state).toBe(["error", "slow", "empty"].includes(state) ? 1 : 0);
      unmount();
    }
  });
});

describe("hover (editors only)", () => {
  it("only a widget with canEdit is marked editable; a viewer's has no mark", () => {
    const { unmount } = render(shell({ canEdit: true }));
    expect(root().getAttribute("data-editable")).toBe("true");
    unmount();
    render(shell({ canEdit: false }));
    expect(root().hasAttribute("data-editable")).toBe(false);
  });

  it("hover is border-strong, colour only, default cursor, in a hover-capable media query, and never over selected", () => {
    const block = css.match(/@media \(hover: hover\) \{[^@]*?\n\}/)![0];
    expect(block).toContain('.pl-shell[data-editable="true"]:not(.pl-shell--selected, .pl-shell--peek):hover');
    expect(block).toContain("border-color: var(--color-border-strong)");
    expect(block).toContain("cursor: default");
    expect(block).not.toMatch(/border(-width)?: |box-shadow|outline/);
    // the rest of the ladder: 1 px border-default, 2 px text-default selected
    expect(css).toMatch(/\.pl-shell \{[^}]*border: 1px solid var\(--color-border-default\)/);
    expect(css).toMatch(/\.pl-shell--selected \{[^}]*border-color: var\(--color-text-default\)/);
  });

  it("the border colour changes over the hover motion token", () => {
    const motion = readStyle("motion.css");
    const rule = motion.match(/[^{}]*\.pl-shell[,\s][^{}]*\{[^}]*\}/)![0];
    expect(rule).toContain("border-color var(--motion-duration-hover)");
  });
});

describe("selected", () => {
  it("ready: 2 px ink border (1 px border plus an inset shadow, no open ring), Edit expanded, resize handle", () => {
    render(shell({ selected: true }));
    expect(root().className).toContain("pl-shell--selected");
    expect(screen.getByRole("button", { name: "Edit" }).getAttribute("aria-expanded")).toBe("true");
    expect(root().querySelector(".pl-shell__handle")).not.toBeNull();
    const selected = css.match(/\.pl-shell--selected \{[^}]*\}/)![0];
    expect(selected).toContain("border-color: var(--color-text-default)");
    expect(selected).toContain("box-shadow: inset 0 0 0 1px var(--color-text-default)");
    expect(selected).not.toContain("accent");
    expect(selected).not.toContain("open-ring");
    expect(selected).not.toMatch(/(?<!-)border(-width)?: [^;]*2px/);
    expect(css).toMatch(/\.pl-shell__handle \{[^}]*border: 1px solid var\(--color-text-default\)/);
  });

  it("not selected: none of these, Edit not expanded", () => {
    render(shell());
    expect(root().className).not.toContain("pl-shell--selected");
    expect(screen.getByRole("button", { name: "Edit" }).getAttribute("aria-expanded")).toBe("false");
    expect(root().querySelector(".pl-shell__handle")).toBeNull();
  });

  it("combines with every state: the handle is drawn in all of them", () => {
    for (const state of STATES) {
      const { unmount } = render(shell({ state, selected: true }));
      expect(root().getAttribute("data-selected"), state).toBe("true");
      expect(root().querySelector(".pl-shell__handle"), state).not.toBeNull();
      unmount();
    }
  });

  it("assembling and selected keeps the skeleton header: nothing to show or edit yet", () => {
    render(shell({ state: "assembling", selected: true }));
    expect(buttons()).toEqual([]);
    expect(root().querySelector(".pl-shell__period-slot .pl-skeleton--bar")).not.toBeNull();
  });

  it("low_confidence and selected keeps the dashed frame (both classes, accent border comes later in the sheet)", () => {
    render(shell({ state: "low_confidence", selected: true }));
    expect(root().className).toContain("pl-shell--low-confidence");
    expect(root().className).toContain("pl-shell--selected");
    expect(css.indexOf(".pl-shell--selected {")).toBeGreaterThan(css.indexOf(".pl-shell--low-confidence {"));
    expect(css).not.toMatch(/\.pl-shell--selected \{[^}]*border-style: solid/);
  });
});

describe("peek", () => {
  it("sets pl-shell--peek; selected wins over it (both classes, selected later in the sheet); no Edit press, handle or ARIA of its own", () => {
    const { rerender } = render(shell({ peek: true }));
    expect(root().className).toContain("pl-shell--peek");
    expect(screen.getByRole("button", { name: "Edit" }).getAttribute("aria-expanded")).toBe("false");
    expect(root().querySelector(".pl-shell__handle")).toBeNull();
    expect([...root().attributes].map((a) => a.name).filter((n) => n.startsWith("aria-"))).toEqual(["aria-label"]);
    rerender(shell({ peek: true, selected: true }));
    expect(root().className).toContain("pl-shell--peek");
    expect(root().className).toContain("pl-shell--selected");
    expect(css.indexOf(".pl-shell--selected {")).toBeGreaterThan(css.indexOf(".pl-shell--peek {"));
    rerender(shell());
    expect(root().className).not.toContain("pl-shell--peek");
  });

  it("combines with every state and keeps the dashed style in low_confidence", () => {
    for (const state of STATES) {
      const { unmount } = render(shell({ state, peek: true }));
      expect(root().className, state).toContain("pl-shell--peek");
      unmount();
    }
    expect(css).not.toMatch(/\.pl-shell--peek \{[^}]*border-style/);
  });

  it("the rule is 1 px border-default plus a 1 px inset border-default shadow, token variables only, over the fast transition, with no transform", () => {
    const rule = css.match(/\.pl-shell--peek \{([^}]*)\}/)![1]!;
    expect(rule).toContain("border-color: var(--color-border-default)");
    expect(rule).toContain("box-shadow: inset 0 0 0 1px var(--color-border-default)");
    expect(rule.match(/var\(--[a-z-]+\)/g)!.every((v) => v === "var(--color-border-default)")).toBe(true);
    expect(rule).not.toMatch(/#|rgb|transform|(?<!-)border(-width)?: /);
    const motion = readStyle("motion.css");
    const shellRule = motion.match(/[^{}]*\.pl-shell[,\s][^{}]*\{[^}]*\}/)![0];
    expect(shellRule).toContain("box-shadow var(--motion-duration-fast) var(--motion-ease-standard)");
    expect(shellRule).toContain("border-color var(--motion-duration-hover) var(--motion-ease-standard)");
    // reduced motion keeps it: no reduced rule switches the shell's transition off
    const reduced = motion.slice(motion.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).not.toMatch(/\.pl-shell[\s,{][^}]*transition/);
    expect(css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"))).not.toContain("pl-shell--peek");
  });
});

describe("motion", () => {
  it("progress bar: 2 px, 1.2 s ease-in-out infinite; skeleton shimmer: 1.5 s linear infinite", () => {
    expect(css).toMatch(/\.pl-progress \{[^}]*height: 2px/);
    expect(css).toContain("animation: pl-progress 1.2s ease-in-out infinite");
    expect(css).toContain("animation: pl-shimmer 1.5s linear infinite");
    expect(css).toContain("background-attachment: fixed");
  });

  it("under prefers-reduced-motion the indicator spans the bar and pulses, and the shimmer is off", () => {
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(block).toMatch(/\.pl-skeleton::after \{[^}]*animation: none/);
    const bar = /\.pl-progress__indicator \{([^}]*)\}/.exec(block)?.[1] ?? "";
    expect(bar).toContain("width: 100%");
    expect(bar).toContain("transform: none");
    expect(bar).toMatch(/animation: pl-progress-pulse 2s /);
    expect(block).not.toMatch(/translateX/);
    expect(css).toMatch(/@keyframes pl-progress-pulse \{[^}]*opacity/);
  });
});

describe("accessible header parts", () => {
  it("two widgets: distinct button names and level 2 headings", () => {
    render(
      <>
        <WidgetShell {...base} title="Leads" showQueryLabel="Show query of Leads" editLabel="Edit Leads with AI" />
        <WidgetShell {...base} title="Revenue" showQueryLabel="Show query of Revenue" />
      </>,
    );
    expect(screen.getByRole("button", { name: "Show query of Leads" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Show query of Revenue" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit Leads with AI" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Leads" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Revenue" })).toBeTruthy();
  });

  it("the title heading keeps its classes and takes titleLevel 3 and 4", () => {
    const { rerender } = render(shell());
    const h = screen.getByRole("heading", { level: 2, name: "Sample widget" });
    expect(h.className).toBe("pl-shell__title pl-t-title");
    rerender(shell({ titleLevel: 3 }));
    expect(screen.getByRole("heading", { level: 3 })).toBeTruthy();
    rerender(shell({ titleLevel: 4 }));
    expect(screen.getByRole("heading", { level: 4 })).toBeTruthy();
  });

  it("editExpanded overrides the expanded state of Edit; it follows selected without it; Edit is never aria-pressed", () => {
    const edit = () => screen.getByRole("button", { name: "Edit" });
    const { rerender } = render(<WidgetShell title="T" canEdit selected />);
    expect(edit().getAttribute("aria-expanded")).toBe("true");
    rerender(<WidgetShell title="T" canEdit selected editExpanded={false} />);
    expect(edit().getAttribute("aria-expanded")).toBe("false");
    expect(edit().hasAttribute("aria-pressed")).toBe(false);
  });

  it("queryOpen sets aria-expanded; absent without the prop", () => {
    const { rerender } = render(shell({ queryOpen: true }));
    const q = () => screen.getByRole("button", { name: "Show query" });
    expect(q().getAttribute("aria-expanded")).toBe("true");
    rerender(shell({ queryOpen: false }));
    expect(q().getAttribute("aria-expanded")).toBe("false");
    rerender(shell());
    expect(q().hasAttribute("aria-expanded")).toBe(false);
  });

  it("queryDisabled renders a disabled Show query; hasQuery false has none", () => {
    const { rerender } = render(shell({ queryDisabled: true }));
    expect((screen.getByRole("button", { name: "Show query" }) as HTMLButtonElement).disabled).toBe(true);
    rerender(shell({ queryDisabled: true, hasQuery: false }));
    expect(screen.queryByRole("button", { name: "Show query" })).toBeNull();
  });

  it("only the error state has an alert, and it holds the message", () => {
    const { rerender } = render(shell({ state: "error", errorCode: "E1", errorMessage: "It broke." }));
    expect(within(screen.getByRole("alert")).getByText("It broke.")).toBeTruthy();
    for (const state of STATES.filter((s) => s !== "error")) {
      rerender(shell({ state }));
      expect(screen.queryByRole("alert")).toBeNull();
    }
  });
});

describe("header icon order", () => {
  const props = { title: "Leads", canEdit: true, hasQuery: true } as const;
  const names = () => [...document.querySelectorAll<HTMLElement>(".pl-shell__actions button, .pl-shell__actions [role=separator]")].map((e) => (e.getAttribute("role") === "separator" ? "|" : (e.getAttribute("aria-label") ?? e.textContent)));
  const toggle = { table: false, chart: "LineChart", onClick: () => undefined } as const;

  it("view icons, a divider, then the inspector icons", () => {
    render(<WidgetShell {...props} tableToggle={toggle} />);
    expect(names()).toEqual(["Show as table", "|", "Show query", "Edit"]);
    expect(document.querySelector("[role=separator]")?.getAttribute("aria-orientation")).toBe("vertical");
  });

  it("no divider when one group is empty", () => {
    const { unmount } = render(<WidgetShell {...props} />);
    expect(names()).toEqual(["Show query", "Edit"]);
    unmount();
    render(<WidgetShell title="x" hasQuery={false} tableToggle={toggle} />);
    expect(names()).toEqual(["Show as table"]);
  });
});
