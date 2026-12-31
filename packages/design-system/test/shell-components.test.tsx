import { createRef } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  AccountButton, AppNav, Button, DashboardCard, DatabaseIcon, EmptyState, Menu, MenuItem, NavItem, PageHeader, PlusIcon, SOURCE_TYPES, SourceCard,
  initialOf, sourceTypeLabel,
} from "../src/index.js";
import { readStyle } from "./helpers.js";

describe("NavItem and AppNav", () => {
  it("a link is current only when selected, and has its own line only with `indicator`", () => {
    const { container, rerender } = render(<NavItem href="#/sources">Sources</NavItem>);
    const a = screen.getByRole("link", { name: "Sources" });
    expect(a.getAttribute("aria-current")).toBeNull();
    rerender(<NavItem href="#/sources" selected>Sources</NavItem>);
    expect(a.getAttribute("aria-current")).toBe("page");
    expect(container.querySelector(".pl-nav-item__line")).toBeNull();
    rerender(<NavItem href="#/sources" selected indicator>Sources</NavItem>);
    expect(container.querySelectorAll(".pl-nav-item__line")).toHaveLength(1);
    rerender(<NavItem href="#/sources" indicator>Sources</NavItem>);
    expect(container.querySelector(".pl-nav-item__line")).toBeNull();
  });

  it("a link's width cannot change between states: no state rule sets weight, padding, border or font", () => {
    const css = readStyle("app-nav.css");
    const stateRules = [...css.matchAll(/(\.pl-nav-item[^{,]*(?::hover|\[aria-current="page"\]|:focus-visible)[^{]*)\{([^}]*)\}/g)];
    expect(stateRules.length).toBeGreaterThanOrEqual(2);
    for (const [, , body] of stateRules) expect(body).not.toMatch(/font|padding|margin|letter-spacing|width|(?<![-\w])border(?!-strong)/);
    expect(css).toMatch(/\.pl-nav-item \{[^}]*min-height: var\(--pl-topbar\)/);
  });

  it("the bar is a banner with the logo, the links in a navigation and the actions; one line, only for the current link", () => {
    const bar = (current: boolean) => (
      <AppNav logo={<span>Paneloom</span>} links={<><NavItem href="#/dashboards" selected={current}>Dashboards</NavItem><NavItem href="#/sources">Sources</NavItem></>} actions={<Button variant="primary">New dashboard</Button>} />
    );
    const { container, rerender } = render(bar(true));
    expect(screen.getByRole("banner")).toBeTruthy();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getAllByRole("link").map((l) => l.textContent)).toEqual(["Dashboards", "Sources"]);
    expect(screen.getByRole("button", { name: "New dashboard" })).toBeTruthy();
    expect(container.querySelectorAll(".pl-appnav__line")).toHaveLength(1);
    expect(container.querySelector(".pl-nav-item__line")).toBeNull();
    expect(container.querySelector(".pl-appnav__line")!.getAttribute("data-on")).toBe("true");
    rerender(bar(false)); // Settings: no current link, no line
    expect(container.querySelectorAll(".pl-appnav__line")).toHaveLength(1);
    expect(container.querySelector(".pl-appnav__line")!.getAttribute("data-on")).toBe("false");
  });

  it("without `links` the bar draws no navigation and no line (the app shows its links elsewhere)", () => {
    const { container } = render(<AppNav logo={<span>Paneloom</span>} actions={<Button>Menu</Button>} />);
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(container.querySelector(".pl-appnav__line")).toBeNull();
    expect(screen.getByRole("button", { name: "Menu" })).toBeTruthy();
  });

  it("the bar is 56 high with a 1 px border-default bottom line and space-6 at its sides", () => {
    const css = readStyle("app-nav.css");
    expect(css).toMatch(/\.pl-appnav \{[^}]*height: var\(--pl-topbar\)[^}]*padding: 0 var\(--layout-page-inset\)[^}]*border-bottom: 1px solid var\(--color-border-default\)/);
    expect(readStyle("chat.css")).toContain("--pl-topbar: 56px");
  });
});

describe("AccountButton", () => {
  it("the initial: the first letter, upper case; none gives a question mark", () => {
    expect([initialOf("Ariel"), initialOf("  ada lovelace"), initialOf("élan"), initialOf("")]).toEqual(["A", "A", "É", "?"]);
  });

  it("shows the initial, is named Account menu, says the name in its tooltip and in the menu's header, and keeps the menu keys", async () => {
    const user = userEvent.setup();
    render(
      <AccountButton name="Ariel" header={<strong>Ariel</strong>}>
        <MenuItem>Sign out</MenuItem>
      </AccountButton>,
    );
    const button = screen.getByRole("button", { name: "Account menu" });
    expect(button.textContent).toBe("A");
    await user.tab();
    expect(screen.getByRole("tooltip").textContent).toBe("Ariel");
    await user.keyboard("{Enter}");
    expect(screen.getByRole("menu", { name: "Account menu" })).toBeTruthy();
    expect(document.activeElement?.textContent).toBe("Sign out");
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(button);
  });
});

describe("Menu trigger button", () => {
  it("is a secondary m button with the icon before the label and a chevron after it, named by its label, that opens the list", async () => {
    const user = userEvent.setup();
    render(
      <Menu label="Add source" trigger="button" text="Add source" icon={<PlusIcon />}>
        <MenuItem>Upload CSV</MenuItem>
      </Menu>,
    );
    const b = screen.getByRole("button", { name: "Add source" });
    expect(b.className).toContain("pl-button--secondary");
    expect(b.className).toContain("pl-button--m");
    expect(b.firstElementChild!.tagName.toLowerCase()).toBe("svg");
    expect(b.lastElementChild!.getAttribute("class")).toContain("lucide-chevron-down");
    expect(b.lastElementChild!.getAttribute("aria-hidden")).toBe("true");
    expect(b.getAttribute("aria-haspopup")).toBe("menu");
    await user.click(b);
    expect(screen.getByRole("menuitem", { name: "Upload CSV" })).toBeTruthy();
  });
});

describe("PageHeader", () => {
  it("the title is the h1, focusable by code, and a top header has the action and no link back", () => {
    const ref = createRef<HTMLHeadingElement>();
    render(<PageHeader title="Sources" titleRef={ref} action={<Button icon={<PlusIcon />}>Add source</Button>} parent={{ label: "Home", href: "#/" }} menu={<span>menu</span>} meta="meta" />);
    const h1 = screen.getByRole("heading", { level: 1, name: "Sources" });
    expect(ref.current).toBe(h1);
    expect(h1.getAttribute("tabindex")).toBe("-1");
    expect(screen.getByRole("button", { name: "Add source" })).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByText("menu")).toBeNull();
    expect(screen.queryByText("meta")).toBeNull();
  });

  it("a nested header has the link to the parent, the title, the menu and the meta row, in that order", () => {
    const { container } = render(
      <PageHeader level="nested" title="Sales overview" parent={{ label: "Dashboards", href: "#/dashboards" }} menu={<Menu label="Dashboard actions"><MenuItem>Rename</MenuItem></Menu>} meta="Sales CRM · 7 widgets · Updated now" />,
    );
    const link = screen.getByRole("link", { name: "Dashboards" });
    expect(link.getAttribute("href")).toBe("#/dashboards");
    const order = [...container.querySelectorAll(".pl-page-header__back, h1, button, .pl-page-header__meta")].map((e) => (e.tagName === "H1" ? "H1" : e.className));
    expect(order[0]).toContain("pl-page-header__back");
    expect(order[1]).toBe("H1");
    expect(order[2]).toContain("pl-menu__button");
    expect(order[3]).toContain("pl-page-header__meta");
    expect(container.querySelector(".pl-page-header__meta")!.textContent).toBe("Sales CRM · 7 widgets · Updated now");
  });

  it("`titleEditor` takes the place of the h1", () => {
    render(<PageHeader level="nested" title="Sales" titleEditor={<input aria-label="Dashboard title" />} parent={{ label: "Dashboards", href: "#/d" }} />);
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.getByRole("textbox", { name: "Dashboard title" })).toBeTruthy();
  });

  it("the ⋯ is drawn only with a menu", () => {
    render(<PageHeader level="nested" title="Shop orders" parent={{ label: "Sources", href: "#/sources" }} meta="CSV" />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("EmptyState", () => {
  it("is the illustration, an h2, one line and the actions; no actions, no row", () => {
    const { container, rerender } = render(
      <EmptyState illustration="paneloom-01" heading="Build your first dashboard" actions={<Button variant="primary">New dashboard</Button>}>
        Describe what you want to see.
      </EmptyState>,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Build your first dashboard" })).toBeTruthy();
    expect(screen.getByText("Describe what you want to see.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "New dashboard" })).toBeTruthy();
    expect(container.querySelector(".pl-empty > .pl-illustration > svg")).toBeTruthy();
    expect(container.querySelector(".pl-empty__tile")).toBeNull();
    rerender(
      <EmptyState illustration="paneloom-02" heading="No data source yet">
        Ask an admin to connect one.
      </EmptyState>,
    );
    expect(container.querySelector(".pl-empty__actions")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("the illustration is optional, and showIllustration={false} hides it", () => {
    const { container, rerender } = render(<EmptyState heading="Add your data">One line.</EmptyState>);
    expect(container.querySelector(".pl-illustration")).toBeNull();
    rerender(<EmptyState illustration="paneloom-04" showIllustration={false} heading="Add your data">One line.</EmptyState>);
    expect(container.querySelector(".pl-illustration")).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "Add your data" })).toBeTruthy();
    rerender(<EmptyState illustration="paneloom-04" heading="Add your data">One line.</EmptyState>);
    expect(container.querySelector(".pl-illustration")).toBeTruthy();
  });

  it("is centred and at most 440 wide, from the named measure", () => {
    const css = readStyle("empty-state.css");
    expect(css).toMatch(/\.pl-empty \{[^}]*align-items: center[^}]*max-width: var\(--pl-empty-max\)/);
    expect(css).not.toContain("pl-empty-tile");
  });
});

describe("DashboardCard", () => {
  it("is one link named by its title, with the thumbnail and two lines of text; the ⋯ is a sibling of the link, not inside it", () => {
    const { container } = render(
      <DashboardCard name="Sales pipeline" href="#/dashboards/d1" widgets={[{ x: 0, y: 0, w: 12, h: 4, type: "LineChart" }]} widgetCount={1} source="Sales CRM" updated="1 h ago" menu={<Menu label="Actions for Sales pipeline"><MenuItem>Rename</MenuItem></Menu>} />,
    );
    const link = screen.getByRole("link", { name: "Sales pipeline" });
    expect(link.getAttribute("href")).toBe("#/dashboards/d1");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    const button = screen.getByRole("button", { name: "Actions for Sales pipeline" });
    expect(link.contains(button)).toBe(false);
    expect(container.querySelector(".pl-dcard")!.contains(button)).toBe(true);
    expect(container.querySelector(".pl-thumb")!.getAttribute("aria-hidden")).toBe("true");
    expect([...container.querySelectorAll(".pl-dcard__row")].map((r) => r.textContent)).toEqual(["Sales pipeline1 h ago", "Sales CRM1 widget"]);
    expect(container.querySelector(".pl-thumb--empty")).toBeNull();
  });

  it("needsEditing stands in place of the count, with the warning texts; 0 or absent keeps the count; the card stays one link", () => {
    const base = { name: "Sales pipeline", href: "#/dashboards/d1", widgets: [], widgetCount: 4, source: "Sales CRM", updated: "1 h ago" };
    const { container, rerender } = render(<DashboardCard {...base} needsEditing={2} match="KPI: Revenue" />);
    const fix = () => container.querySelector(".pl-dcard__fix");
    expect(fix()!.textContent).toBe("2 of 4 need editing");
    expect(fix()!.querySelector("svg")!.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector(".pl-dcard__count")).toBeNull();
    expect(container.querySelector(".pl-dcard__text")!.lastElementChild!.className).toContain("pl-dcard__match");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    rerender(<DashboardCard {...base} widgetCount={31} needsEditing={1} />);
    expect(fix()!.textContent).toBe("1 of 31 needs editing");
    rerender(<DashboardCard {...base} widgetCount={1} needsEditing={1} />);
    expect(fix()!.textContent).toBe("1 widget needs editing");
    rerender(<DashboardCard {...base} needsEditing={0} />);
    expect(fix()).toBeNull();
    expect(container.querySelector(".pl-dcard__count")!.textContent).toBe("4 widgets");
  });

  it("the lock is named Restricted; a click on the time, lock or source opens the dashboard, with Ctrl or the middle button in a new tab", () => {
    const onClick = vi.fn((e: { preventDefault(): void }) => e.preventDefault());
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render(<DashboardCard name="A" href="#/d" onClick={onClick} widgets={[]} widgetCount={0} source="Sales CRM" updated="1 h ago" restricted />);
    const lock = screen.getByRole("img", { name: "Restricted" });
    expect(lock.getAttribute("title")).toBeNull();
    for (const el of [screen.getByText("1 h ago"), lock, document.querySelector(".pl-dcard__source")!]) fireEvent.click(el);
    expect(onClick).toHaveBeenCalledTimes(3);
    fireEvent.click(screen.getByText("1 h ago"), { ctrlKey: true });
    fireEvent(screen.getByText("1 h ago"), new MouseEvent("auxclick", { bubbles: true, button: 1 }));
    expect(onClick).toHaveBeenCalledTimes(3);
    expect(open.mock.calls).toEqual([["#/d", "_blank", "noopener"], ["#/d", "_blank", "noopener"]]);
    open.mockRestore();
  });

  it("a dashboard with no widget has the dashed thumbnail; Rename in place replaces the link", () => {
    const { container } = render(<DashboardCard name="Untitled" href="#/d" widgets={[]} widgetCount={0} source="Shop orders" updated="just now" renaming={<input aria-label="Dashboard name" defaultValue="Untitled" />} />);
    expect(container.querySelector(".pl-thumb--empty")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Dashboard name" })).toBeTruthy();
  });

  it("one hover language, and the tilt: border-strong and shadow-popover on both cards, focus-ring-canvas, the tilt only with a mouse-capable device and without a reduced-motion preference, no lift", () => {
    const css = readStyle("cards.css");
    expect(css).toMatch(/\.pl-dcard:hover, \.pl-scard:hover \{ border-color: var\(--color-border-strong\); box-shadow: var\(--effect-shadow-popover\)/);
    expect(css).toMatch(/\.pl-dcard, \.pl-scard \{ transition: border-color var\(--motion-duration-hover\)[^;]*, box-shadow var\(--motion-duration-hover\)/);
    expect(css).toMatch(/\.pl-dcard:has\(\.pl-dcard__link:focus-visible\), \.pl-scard:has\(\.pl-scard__link:focus-visible\) \{ box-shadow: var\(--effect-focus-ring-canvas\)/);
    expect(css).toMatch(/@media \(hover: hover\) and \(prefers-reduced-motion: no-preference\) \{[^@]*\.pl-dcard--tilting \.pl-dcard__thumb \{[^}]*transform: rotateX\(var\(--pl-tilt-x\)\) rotateY\(var\(--pl-tilt-y\)\) scale\(var\(--pl-tilt-scale\)\); transition-duration: var\(--motion-duration-fast\)/);
    expect(css).toMatch(/\.pl-dcard__thumb \{ transition: transform var\(--motion-duration-slow\)/);
    expect(css).toMatch(/transition: --pl-rim var\(--motion-duration-base\)/);
    expect(css).toMatch(/@property --pl-rim/);
    expect(css).not.toContain("translateY(-2px)");
    expect(css).not.toMatch(/opacity\s*:/);
    expect(css).not.toMatch(/\.pl-scard[^{]*\{[^}]*transform/);
    // the literals are named properties, written once
    for (const lit of ["800px", "1.02", "1.5px"]) expect(css.split(lit).length - 1).toBe(1);
    expect(css).toContain("--pl-tilt-perspective: 800px");
    expect(css).toMatch(/@media \(hover: hover\) \{[^@]*\.pl-dcard__menu \.pl-menu__button[^}]*color: transparent/);
    expect(css).not.toContain("clip-path");
  });

  it("tilts by up to 7 degrees from a mouse, never from touch or a pen", () => {
    const raf = vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((cb) => (cb(0), 1));
    const { container } = render(<DashboardCard name="A" href="#/d" widgets={[]} widgetCount={0} source="S" updated="now" />);
    const card = container.querySelector(".pl-dcard") as HTMLElement;
    const thumb = container.querySelector(".pl-dcard__thumb") as HTMLElement;
    // jsdom has no layout: the card is at (10, 20), the thumbnail 100 x 100 at offset (0, 0) in it; the rect of the leaning thumbnail is larger and must not be used
    card.getBoundingClientRect = () => ({ left: 10, top: 20, width: 100, height: 160, right: 110, bottom: 180, x: 10, y: 20, toJSON: () => ({}) });
    for (const [k, v] of Object.entries({ offsetLeft: 0, offsetTop: 0, offsetWidth: 100, offsetHeight: 100 })) Object.defineProperty(thumb, k, { value: v, configurable: true });
    thumb.getBoundingClientRect = () => ({ left: 2, top: 12, width: 116, height: 116, right: 118, bottom: 128, x: 2, y: 12, toJSON: () => ({}) });
    fireEvent.pointerMove(card, { pointerType: "touch", clientX: 110, clientY: 20 });
    fireEvent.pointerMove(card, { pointerType: "pen", clientX: 110, clientY: 20 });
    expect(thumb.style.getPropertyValue("--pl-tilt-x")).toBe("");
    expect(card.className).not.toContain("pl-dcard--tilting");
    fireEvent.pointerMove(card, { pointerType: "mouse", clientX: 110, clientY: 20 });
    expect(thumb.style.getPropertyValue("--pl-tilt-x")).toBe("7.00deg");
    expect(thumb.style.getPropertyValue("--pl-tilt-y")).toBe("7.00deg");
    expect(card.className).toContain("pl-dcard--tilting");
    fireEvent.pointerMove(card, { pointerType: "mouse", clientX: 60, clientY: 70 });
    expect(thumb.style.getPropertyValue("--pl-tilt-x")).toBe("0.00deg");
    fireEvent.pointerLeave(card);
    expect(card.className).not.toContain("pl-dcard--tilting");
    raf.mockRestore();
  });
});

describe("card grid", () => {
  it("Dashboards has space-7 between columns and space-8 between rows; Sources keeps the space-6 gap", () => {
    const css = readStyle("app-shell.css");
    expect(css).toMatch(/\.pl-card-grid--dashboards \{ --pl-card-gap: var\(--space-7\); row-gap: var\(--space-8\); \}/);
    expect(css).toMatch(/\.pl-card-grid \{[^}]*--pl-card-gap: var\(--space-6\)/);
  });

  it("the grid has at most five columns, the minimum follows the gap", () => {
    const css = readStyle("app-shell.css");
    expect(css).toMatch(/--pl-card-columns-max: 5;/);
    expect(css).toMatch(/minmax\(min\(100%, max\(var\(--pl-card-min\), calc\(\(100% - \(var\(--pl-card-columns-max\) - 1\) \* var\(--pl-card-gap\)\) \/ var\(--pl-card-columns-max\) - 1px\)\)\), 1fr\)/);
  });
});

describe("SourceCard", () => {
  const props = { name: "Shop orders", href: "#/sources/s1", meta: ["CSV · 3,808 rows · 15 columns · UAH", "Uploaded now · Used in 2 dashboards"] } as const;

  it("is one link named by its label, the type tile, the name and two meta lines; the menu and the action are not inside the link", () => {
    const { container } = render(
      <SourceCard {...props} type="csv" linkLabel="View data of Shop orders" menu={<Menu label="Actions for Shop orders"><MenuItem>Currency</MenuItem></Menu>} action={<Button size="s" icon={<PlusIcon />}>Create dashboard</Button>} />,
    );
    const link = screen.getByRole("link", { name: "View data of Shop orders" });
    expect(link.textContent).toBe("Shop orders");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    for (const name of ["Actions for Shop orders", "Create dashboard"]) expect(link.contains(screen.getByRole("button", { name }))).toBe(false);
    expect([...container.querySelectorAll(".pl-scard__meta")].map((p) => p.textContent)).toEqual(props.meta);
    expect(container.querySelectorAll(".pl-scard__tile svg")).toHaveLength(1);
    expect(container.querySelector(".pl-scard--new")).toBeNull();
  });

  it("renaming takes the place of the link and marks the card; without it the card is as before", () => {
    const { container, rerender } = render(<SourceCard {...props} type="csv" renaming={<input aria-label="Source name" defaultValue="Shop orders" />} menu={<Menu label="Actions for Shop orders"><MenuItem>Rename</MenuItem></Menu>} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Source name" })).toBeTruthy();
    expect(container.querySelector(".pl-scard--renaming")).not.toBeNull();
    rerender(<SourceCard {...props} type="csv" />);
    expect(screen.getByRole("link").textContent).toBe("Shop orders");
    expect(container.querySelector(".pl-scard--renaming")).toBeNull();
  });

  it("the type map gives the label and the icon (csv, postgres, mysql), and an unknown one shows the database icon and its own name", () => {
    expect([sourceTypeLabel("csv"), sourceTypeLabel("postgres"), sourceTypeLabel("duckdb")]).toEqual(["CSV", "PostgreSQL", "duckdb"]);
    const tile = (type: string) => render(<SourceCard {...props} type={type} />).container.querySelector(".pl-scard__tile svg")!.getAttribute("class");
    expect(tile("csv")).toContain("lucide-file-text");
    expect(tile("postgres")).toContain("lucide-database");
    expect(tile("mysql")).toContain("lucide-database");
    expect(sourceTypeLabel("mysql")).toBe("MySQL");
    expect(SOURCE_TYPES["mysql"]).toEqual({ icon: DatabaseIcon, label: "MySQL" });
  });

  it("a new source carries the wash class, the keyframes are the row's: accent-wash to transparent over slow x 5, held under reduced motion", () => {
    const { container } = render(<SourceCard {...props} type="csv" isNew />);
    expect(container.querySelector(".pl-scard--new")).toBeTruthy();
    const css = readStyle("cards.css");
    expect(css).toMatch(/\.pl-scard--new::before \{[^}]*animation: pl-scard-new calc\(var\(--motion-duration-slow\) \* 5\) var\(--motion-ease-exit\) both/);
    expect(css).toMatch(/@keyframes pl-scard-new \{ from \{ background-color: var\(--color-accent-wash\); \} to \{ background-color: transparent; \} \}/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^@]*animation-name: pl-scard-new-still[^@]*@keyframes pl-scard-new-still \{ 0%, 99% \{ background-color: var\(--color-accent-wash\)/);
  });

  it("is at least 200 high with space-5 padding and a border-strong hover", () => {
    const css = readStyle("cards.css");
    expect(css).toMatch(/\.pl-scard \{[^}]*min-height: var\(--pl-source-card-min\)[^}]*padding: var\(--space-5\)/);
    expect(css).toMatch(/\.pl-scard:hover \{ border-color: var\(--color-border-strong\)/);
  });
});
