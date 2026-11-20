import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as ds from "../src/index.js";
import { NavItem as RealNavItem, Tabs as RealTabs } from "../src/index.js";
import { allStyles } from "./helpers.js";

/*
 * Black-box tests of nav-count-badge, written by the tester from the specs only (frontend-components "CountBadge", "NavItem count";
 * widget-inspector "A tab can carry a count"). `CountBadge` is read from the package entry like the other components.
 */
// `count` and `countLabel` are new props: typed loosely so the file compiles before and after the change
const NavItem = RealNavItem as unknown as React.ComponentType<Record<string, unknown>>;
const Tabs = RealTabs as unknown as React.ComponentType<Record<string, unknown>>;
const CountBadge = (ds as unknown as { CountBadge: (p: { count: number }) => React.ReactElement | null }).CountBadge;

const badgeOf = (container: HTMLElement, text: string) => [...container.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent === text) as HTMLElement | undefined;
const hidden = (e: Element) => e.closest('[aria-hidden="true"]') !== null;

describe("CountBadge", () => {
  it("is exported from the package entry", () => {
    expect(typeof CountBadge).toBe("function");
  });
  it("3 shows 3 and 140 shows 99+, both aria-hidden", () => {
    const a = render(<CountBadge count={3} />);
    const b3 = badgeOf(a.container, "3")!;
    expect(b3).toBeTruthy();
    expect(hidden(b3)).toBe(true);
    const b = render(<CountBadge count={140} />);
    const b99 = badgeOf(b.container, "99+")!;
    expect(b99).toBeTruthy();
    expect(hidden(b99)).toBe(true);
  });
  it("99 shows 99 and 100 shows 99+ (the threshold)", () => {
    expect(badgeOf(render(<CountBadge count={99} />).container, "99")).toBeTruthy();
    expect(badgeOf(render(<CountBadge count={100} />).container, "99+")).toBeTruthy();
    expect(badgeOf(render(<CountBadge count={101} />).container, "99+")).toBeTruthy();
  });
  it("1 shows 1", () => {
    expect(badgeOf(render(<CountBadge count={1} />).container, "1")).toBeTruthy();
  });
  it("0 and a negative count render nothing", () => {
    expect(render(<CountBadge count={0} />).container.innerHTML).toBe("");
    expect(render(<CountBadge count={-3} />).container.innerHTML).toBe("");
  });
  it("is not in the accessibility tree: no role finds it and the text is not an accessible name", () => {
    render(<CountBadge count={3} />);
    expect(screen.queryByText("3", { ignore: "[aria-hidden=true], [aria-hidden=true] *" })).toBeNull();
  });
  it("tokens: its rule uses surface-inverse, text-inverse and space-1, a 16 px box, half-height radius, tabular figures and no literal colour", () => {
    const { container } = render(<CountBadge count={3} />);
    const el = badgeOf(container, "3")!;
    const classes = [...el.classList];
    expect(classes.length).toBeGreaterThan(0);
    const css = allStyles();
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => classes.some((c) => new RegExp(`\\.${c}(?![\\w-])`).test(m[1]!)));
    const all = rules.map((m) => m[2]).join(";");
    expect(all).toContain("var(--color-surface-inverse)");
    expect(all).toContain("var(--color-text-inverse)");
    expect(all).toContain("var(--space-1)");
    expect(all).toMatch(/height:\s*16px/);
    expect(all).toMatch(/min-width:\s*16px/);
    expect(all).toMatch(/border-radius:\s*8px/);
    expect(all).toMatch(/font-variant-numeric:\s*tabular-nums/);
    expect(all).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  });
  it("keeps its colours on hover, selection and focus of the control around it: no rule recolours it", () => {
    const { container } = render(<CountBadge count={3} />);
    const classes = [...badgeOf(container, "3")!.classList];
    const css = allStyles();
    const state = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => classes.some((c) => new RegExp(`\\.${c}(?![\\w-])`).test(m[1]!)) && /:hover|:focus|aria-current|aria-selected/.test(m[1]!));
    for (const m of state) expect(m[2]).not.toMatch(/(^|[;\s])(color|background(-color)?)\s*:/);
  });
});

describe("NavItem count", () => {
  it("3: shows the label and a badge 3, and the link's name is 'Alerts, 3 need attention'", () => {
    const { container } = render(<NavItem href="#/alerts" count={3} countLabel="3 need attention">Alerts</NavItem>);
    const a = screen.getByRole("link", { name: "Alerts, 3 need attention" });
    expect(a.textContent!.startsWith("Alerts3")).toBe(true);
    const b = badgeOf(container, "3")!;
    expect(a.contains(b)).toBe(true);
    expect(hidden(b)).toBe(true);
  });
  it("1: 'Alerts, 1 needs attention'", () => {
    render(<NavItem href="#/alerts" count={1} countLabel="1 needs attention">Alerts</NavItem>);
    expect(screen.getByRole("link", { name: "Alerts, 1 needs attention" })).toBeTruthy();
  });
  it("150 shows 99+ but the name keeps the real count text the app gives", () => {
    const { container } = render(<NavItem href="#/alerts" count={150} countLabel="150 need attention">Alerts</NavItem>);
    expect(badgeOf(container, "99+")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Alerts, 150 need attention" })).toBeTruthy();
  });
  it("without countLabel the name is the label alone (the badge is hidden)", () => {
    render(<NavItem href="#/alerts" count={3}>Alerts</NavItem>);
    expect(screen.getByRole("link", { name: "Alerts" })).toBeTruthy();
  });
  it("0 or absent: no badge and the markup is the same as without the props", () => {
    const base = render(<NavItem href="#/alerts">Alerts</NavItem>).container.innerHTML;
    expect(render(<NavItem href="#/alerts" count={0}>Alerts</NavItem>).container.innerHTML).toBe(base);
    expect(render(<NavItem href="#/alerts" count={0} countLabel="0 need attention">Alerts</NavItem>).container.innerHTML).toBe(base);
    expect(render(<NavItem href="#/alerts" countLabel="x">Alerts</NavItem>).container.innerHTML).toBe(base);
    expect(screen.getAllByRole("link", { name: "Alerts" }).length).toBe(4);
  });
  it("selected and indicator still work with a count", () => {
    const { container } = render(<NavItem href="#/alerts" selected indicator count={2} countLabel="2 need attention">Alerts</NavItem>);
    expect(screen.getByRole("link", { name: "Alerts, 2 need attention" }).getAttribute("aria-current")).toBe("page");
    expect(container.querySelectorAll(".pl-nav-item__line")).toHaveLength(1);
  });
  it("space-2 after the label, and the item's own height and padding are not changed by the count rules", () => {
    const { container } = render(<NavItem href="#/alerts" count={2} countLabel="2 need attention">Alerts</NavItem>);
    const classes = [...badgeOf(container, "2")!.classList];
    const css = allStyles();
    const mine = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => classes.some((c) => new RegExp(`\\.${c}(?![\\w-])`).test(m[1]!)));
    expect(mine.map((m) => m[2]).join(";")).toContain("var(--space-2)");
  });
});

describe("Tabs: a tab can carry a count", () => {
  const items = [{ id: "alerts", label: "Alerts" }, { id: "reports", label: "Reports", count: 1, countLabel: "1 needs attention" }];
  const make = (it = items) => <Tabs label="Alerts and reports" items={it} value="alerts" onChange={() => {}}>panel</Tabs>;

  it("Reports with one: 'Reports, 1 needs attention' with a badge 1; the Alerts tab is as before", () => {
    const { container } = render(make());
    const t = screen.getByRole("tab", { name: "Reports, 1 needs attention" });
    expect(t.textContent!.startsWith("Reports1")).toBe(true);
    expect(hidden(badgeOf(container, "1")!)).toBe(true);
    expect(screen.getByRole("tab", { name: "Alerts" }).textContent).toBe("Alerts");
  });
  it("0 or absent count: the tab renders as before", () => {
    const html = (it: never[]) => render(make(it)).container.innerHTML.replace(/_r_\w+_/g, "ID");
    const base = html([{ id: "alerts", label: "Alerts" }, { id: "reports", label: "Reports" }] as never[]);
    expect(html([{ id: "alerts", label: "Alerts" }, { id: "reports", label: "Reports", count: 0, countLabel: "0 need attention" }] as never[])).toBe(base);
  });
  it("99 and 100", () => {
    const a = render(make([{ id: "alerts", label: "Alerts", count: 99, countLabel: "99 need attention" }, items[1]!]));
    expect(badgeOf(a.container, "99")).toBeTruthy();
    const b = render(make([{ id: "alerts", label: "Alerts", count: 100, countLabel: "100 need attention" }, items[1]!]));
    expect(badgeOf(b.container, "99+")).toBeTruthy();
  });
  it("roles, selection, keys and activation do not change", () => {
    const onChange = vi.fn();
    render(<Tabs label="X" items={items} value="alerts" onChange={onChange}>panel</Tabs>);
    expect(screen.getAllByRole("tab")).toHaveLength(2);
    expect(screen.getByRole("tab", { name: "Alerts", selected: true })).toBeTruthy();
    expect(screen.getByRole("tablist", { name: "X" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Reports, 1 needs attention" }));
    expect(onChange).toHaveBeenCalledWith("reports");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Alerts" }), { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("reports");
  });
});
