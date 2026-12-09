import { fireEvent, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { KpiCard, WidgetDragChip, WidgetShell, type WidgetShellProps } from "../src/index.js";
import { readStyle } from "./helpers.js";

const shellCss = readStyle("widget-shell.css");
const kpiCss = readStyle("kpi-card.css");
const base: WidgetShellProps = { title: "Revenue", period: "Jan – Dec", body: <div>chart</div>, canEdit: true };
const root = () => screen.getByRole("group", { name: "Revenue" });
const header = () => root().querySelector(".pl-shell__header")!;
const lucideClass = (name: string) => `lucide-${name}`;

describe("WidgetShell move grip (#922)", () => {
  it("no grip, no resize handle and no drag without canMove and canResize: the markup is the one of before", () => {
    const onMoveStart = vi.fn();
    const { container, rerender } = render(<WidgetShell {...base} />);
    const before = container.innerHTML;
    rerender(<WidgetShell {...base} canMove={false} canResize={false} onMoveStart={onMoveStart} />);
    expect(container.innerHTML).toBe(before);
    expect(root().querySelector(".pl-shell__grip, .pl-shell__handle")).toBeNull();
    fireEvent.pointerDown(header());
    expect(onMoveStart).not.toHaveBeenCalled();
  });

  it("canMove: a grip button named by moveLabel, first in the tab order, before the header's buttons", async () => {
    render(<WidgetShell {...base} canMove moveLabel="Move Revenue" tableToggle={{ table: false, chart: "LineChart", onClick: () => undefined }} />);
    const names = within(root()).getAllByRole("button").map((b) => b.getAttribute("aria-label"));
    expect(names).toEqual(["Move Revenue", "Show as table", "Show query", "Edit"]);
    expect(screen.getByRole("button", { name: "Move Revenue" }).querySelector(`svg.${lucideClass("grip-vertical")}`)).not.toBeNull();
    await userEvent.setup().tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Move Revenue" }));
  });

  it("the grip's name defaults to Move <title>", () => {
    render(<WidgetShell {...base} canMove />);
    expect(screen.getByRole("button", { name: "Move Revenue" })).toBeTruthy();
  });

  it("a pointer down on the header or the grip calls onMoveStart; on Show query, Edit, the table toggle or the filter note it does not; the grip's click does nothing", () => {
    const onMoveStart = vi.fn();
    render(<WidgetShell {...base} canMove onMoveStart={onMoveStart} filterNote={{ text: "Not filtered by Stage", reasons: ["No stage column"] }} tableToggle={{ table: false, chart: "BarChart", onClick: () => undefined }} />);
    for (const name of ["Show query", "Edit", "Show as table"]) fireEvent.pointerDown(screen.getByRole("button", { name }));
    fireEvent.pointerDown(within(root()).getByTestId("filter-note"));
    expect(onMoveStart).not.toHaveBeenCalled();
    fireEvent.pointerDown(root().querySelector(".pl-shell__title")!);
    expect(onMoveStart).toHaveBeenCalledTimes(1);
    const grip = screen.getByRole("button", { name: "Move Revenue" });
    fireEvent.pointerDown(grip);
    expect(onMoveStart).toHaveBeenCalledTimes(2);
    fireEvent.click(grip);
    expect(onMoveStart).toHaveBeenCalledTimes(2);
  });

  it("keys on the grip go to onMoveKeyDown and moveRef is the grip", () => {
    const onMoveKeyDown = vi.fn();
    const ref = createRef<HTMLButtonElement>();
    render(<WidgetShell {...base} canMove moveRef={ref} onMoveKeyDown={onMoveKeyDown} />);
    fireEvent.keyDown(ref.current!, { key: "ArrowRight" });
    expect(onMoveKeyDown).toHaveBeenCalledTimes(1);
    expect(ref.current?.getAttribute("aria-label")).toBe("Move Revenue");
  });

  it("dragging sets pl-shell--dragging; the grip is invisible when idle and shows on header hover (hover devices), focus and while dragged; it stays in the tab order; none on a touch screen", () => {
    render(<WidgetShell {...base} canMove dragging />);
    expect(root().classList.contains("pl-shell--dragging")).toBe(true);
    expect(shellCss).toMatch(/\.pl-shell__grip \{[^}]*opacity: 0;/);
    expect(shellCss).toMatch(/\.pl-shell__grip:focus-visible \{[^}]*opacity: 1;[^}]*box-shadow: var\(--pl-ring\)/);
    expect(shellCss).toMatch(/\.pl-shell--dragging \.pl-shell__grip \{ opacity: 1; \}/);
    expect(shellCss).toMatch(/@media \(hover: hover\) \{[^@]*\.pl-shell__header--movable:hover \.pl-shell__grip \{ opacity: 1; \}/);
    // visibility would take it out of the tab order; only a touch screen (no hover) drops it
    expect(shellCss).not.toMatch(/\.pl-shell__grip[^{]*\{[^}]*visibility/);
    expect(shellCss).toMatch(/@media \(hover: none\) \{[^@]*\.pl-shell__grip, \.pl-shell--selected > \.pl-shell__handle--resize \{ display: none; \}/);
    // absolutely placed in the left padding: the title does not move
    expect(shellCss).toMatch(/\.pl-shell__grip \{[^}]*position: absolute/);
  });
});

describe("WidgetShell resize handle (#922)", () => {
  it("canResize: the corner square is drawn unselected, aria-hidden, not focusable, and a pointer down calls onResizeStart", () => {
    const onResizeStart = vi.fn();
    render(<WidgetShell {...base} canResize onResizeStart={onResizeStart} />);
    const handle = root().querySelector<HTMLElement>(".pl-shell__handle")!;
    expect(handle.classList.contains("pl-shell__handle--resize")).toBe(true);
    expect(handle.getAttribute("aria-hidden")).toBe("true");
    expect(handle.hasAttribute("tabindex")).toBe(false);
    expect(handle.style.cursor).toBe("nwse-resize");
    fireEvent.pointerDown(handle);
    expect(onResizeStart).toHaveBeenCalledTimes(1);
  });

  it("resizeCursor sets the cursor; the hit area is 16 x 16 px; shown on hover for fine pointers and when selected", () => {
    render(<WidgetShell {...base} canResize resizeCursor="ns-resize" />);
    expect(root().querySelector<HTMLElement>(".pl-shell__handle")!.style.cursor).toBe("ns-resize");
    // the square is 8 px with a 1 px border (padding box 6 px): 6 + 9 + 1 = 16
    expect(shellCss).toMatch(/\.pl-shell__handle--resize::before \{[^}]*top: -9px; left: -9px; right: -1px; bottom: -1px/);
    expect(shellCss).toMatch(/\.pl-shell__handle--resize \{ display: none/);
    expect(shellCss).toMatch(/@media \(hover: hover\) and \(pointer: fine\) \{\s*\.pl-shell:hover > \.pl-shell__handle--resize \{ display: block/);
    expect(shellCss).toMatch(/\.pl-shell--selected > \.pl-shell__handle--resize \{ display: block/);
  });
});

describe("WidgetDragChip (#922)", () => {
  it("is hidden from assistive technology and shows the title in the title style", () => {
    const title = "Monthly recurring revenue by plan and region over the last year";
    const { container } = render(<WidgetDragChip title={title} component="LineChart" />);
    const chip = container.firstElementChild!;
    expect(chip.getAttribute("aria-hidden")).toBe("true");
    expect(chip.querySelector(".pl-drag-chip__title.pl-t-title")?.textContent).toBe(title);
    expect(shellCss).toMatch(/\.pl-drag-chip__title \{ max-width: 240px; overflow: hidden; text-overflow: ellipsis; \}/);
    expect(shellCss).toMatch(/\.pl-drag-chip \{[^}]*background: var\(--color-surface-popover\); border: 1px solid var\(--color-border-strong\); border-radius: var\(--radius-control\); box-shadow: var\(--effect-shadow-popover\)/);
  });

  it.each([
    ["KpiCard", "hash"],
    ["LineChart", "chart-line"],
    ["BarChart", "chart-bar"],
    ["DataTable", "table-2"],
  ] as const)("%s: its type icon, never the grip", (component, icon) => {
    const { container } = render(<WidgetDragChip title="Revenue" component={component} />);
    const svgs = container.querySelectorAll("svg");
    expect(svgs).toHaveLength(1);
    expect(svgs[0]!.classList.contains(lucideClass(icon))).toBe(true);
    expect(container.querySelector(`.${lucideClass("grip-vertical")}`)).toBeNull();
  });
});

describe("KpiCard inline (#922)", () => {
  const props = { value: "1,284", current: 61, previous: 52, comparison: "vs Sep" } as const;

  it("the value in kpi-m with the change under it and the sparkline beside them", () => {
    const { container } = render(<KpiCard {...props} variant="inline" series={[1, 2, 3]} />);
    const inline = container.querySelector(".pl-kpi--inline > .pl-kpi__inline")!;
    expect(inline.querySelector(".pl-kpi__main > .pl-kpi__value.pl-t-kpi-m")).not.toBeNull();
    expect(inline.querySelector(".pl-kpi__main > .pl-kpi__row")).not.toBeNull();
    expect(inline.querySelector(":scope > .pl-spark")).not.toBeNull();
    expect(container.querySelectorAll(".pl-spark")).toHaveLength(1);
  });

  it("without a series it is the markup of compact, under its own class", () => {
    const a = render(<KpiCard {...props} variant="inline" />).container.innerHTML;
    const b = render(<KpiCard {...props} variant="compact" />).container.innerHTML;
    expect(a.replace("pl-kpi--inline", "pl-kpi--compact")).toBe(b);
  });

  it("the sparkline shows only from a card width of 240 px (a 198 px content box, container query); compact is unchanged", () => {
    expect(kpiCss).toMatch(/\.pl-kpi__inline > \.pl-spark \{ display: none; \}/);
    expect(kpiCss).toMatch(/@container kpi \(min-width: 198px\) \{[^@]*\.pl-kpi__inline > \.pl-spark \{ display: block; flex: 1 1 0/);
    const { container } = render(<KpiCard {...props} variant="compact" series={[1, 2, 3]} />);
    expect(container.querySelector(".pl-spark")).toBeNull();
  });

  it("the threshold meter takes the place of the change row", () => {
    const { container } = render(<KpiCard value="91%" current={91} threshold={{ limit: 80 }} variant="inline" series={[1, 2]} />);
    expect(container.querySelector(".pl-kpi__main > .pl-meter")).not.toBeNull();
  });
});
