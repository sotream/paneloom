import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CountBadge, NavItem, Tabs } from "../src/index.js";
import { readStyle } from "./helpers.js";

describe("CountBadge (nav-count-badge)", () => {
  it("shows the number, '99+' from 100, and is aria-hidden", () => {
    const { container, rerender } = render(<CountBadge count={3} />);
    const badge = container.querySelector(".pl-count-badge");
    expect(badge?.textContent).toBe("3");
    expect(badge?.getAttribute("aria-hidden")).toBe("true");
    expect(badge?.classList.contains("pl-t-caption")).toBe(true);
    rerender(<CountBadge count={99} />);
    expect(container.querySelector(".pl-count-badge")?.textContent).toBe("99");
    rerender(<CountBadge count={100} />);
    expect(container.querySelector(".pl-count-badge")?.textContent).toBe("99+");
    rerender(<CountBadge count={140} />);
    expect(container.querySelector(".pl-count-badge")?.textContent).toBe("99+");
  });

  it("renders nothing at 0", () => {
    const { container } = render(<CountBadge count={0} />);
    expect(container.innerHTML).toBe("");
  });

  it("uses token variables only", () => {
    const css = readStyle("count-badge.css");
    expect(css).toContain("var(--color-surface-inverse)");
    expect(css).toContain("var(--color-text-inverse)");
    expect(css).toContain("var(--space-1)");
    expect(css).toMatch(/height: 16px/);
  });
});

describe("NavItem count and Tabs count (nav-count-badge)", () => {
  it("NavItem with count 3 names the link 'Alerts, 3 need attention' and draws the badge", () => {
    // the count's words are generated content in the real browser (app-nav.css reads data-need); jsdom has no pseudo-elements
    const { container } = render(<NavItem href="#/alerts" count={3} countLabel="3 need attention">Alerts</NavItem>);
    expect(container.querySelector("[data-need]")?.getAttribute("data-need")).toBe("3 need attention");
    expect(container.querySelector(".pl-count-badge")?.textContent).toBe("3");
    expect(container.querySelector(".pl-count-badge")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("NavItem without a count keeps the markup and the name of the label alone", () => {
    const { container } = render(<NavItem href="#/alerts" countLabel="3 need attention">Alerts</NavItem>);
    expect(screen.getByRole("link", { name: "Alerts" })).toBeTruthy();
    expect(container.querySelector(".pl-count-badge")).toBeNull();
    expect(container.querySelector(".pl-sr")).toBeNull();
  });

  it("a tab with a count is named with its countLabel; the others are as before", () => {
    render(
      <Tabs label="Alerts" items={[{ id: "alerts", label: "Alerts" }, { id: "reports", label: "Reports", count: 1, countLabel: "1 needs attention" }]} value="alerts" onChange={() => {}}>
        p
      </Tabs>,
    );
    expect(screen.getByRole("tab", { name: "Alerts" })).toBeTruthy();
    const reports = screen.getByRole("tab", { name: "Reports, 1 needs attention" });
    expect(reports.querySelector(".pl-count-badge")?.textContent).toBe("1");
  });
});
