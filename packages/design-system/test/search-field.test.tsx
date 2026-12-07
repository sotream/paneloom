import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { DashboardCard, FilterSelect, SearchField } from "../src/index.js";
import { readStyle } from "./helpers.js";

function Field({ initial = "" }: { initial?: string }) {
  const [v, setV] = useState(initial);
  return <SearchField value={v} onChange={setV} placeholder="Search dashboards and widgets" />;
}

describe("SearchField", () => {
  it("is a search landmark with an input named by its placeholder and no clear button while empty", () => {
    render(<Field />);
    expect(screen.getByRole("search")).toBeTruthy();
    expect(screen.getByRole("searchbox", { name: "Search dashboards and widgets" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
  });
  it("Escape and the clear button empty the field and keep the focus in it", async () => {
    const user = userEvent.setup();
    render(<Field initial="invoices" />);
    const input = screen.getByRole("searchbox") as HTMLInputElement;
    input.focus();
    await user.keyboard("{Escape}");
    expect(input.value).toBe("");
    expect(document.activeElement).toBe(input);
    await user.type(input, "abc");
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(input.value).toBe("");
    expect(document.activeElement).toBe(input);
  });
  it("Escape in an empty field does nothing", async () => {
    const user = userEvent.setup();
    render(<Field />);
    const input = screen.getByRole("searchbox");
    input.focus();
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(input);
  });
  it("is 32 px, with the browser's own clear mark hidden", () => {
    const css = readStyle("filter.css");
    expect(css).toContain(".pl-search__input::-webkit-search-cancel-button");
    expect(readStyle("form.css")).toContain("height: var(--size-control-m)");
    // the icon must not overlap the text: the left padding is set at a higher specificity than `.pl-textfield` (form.css, imported later)
    expect(css).toMatch(/\.pl-search \.pl-search__input \{[^}]*padding-left: calc\(var\(--space-3\) \+ 16px \+ var\(--space-2\)\)/);
  });
});

describe("quiet FilterSelect", () => {
  it("is named '<label>: <value>' and has no All row with noAll", async () => {
    const user = userEvent.setup();
    render(<FilterSelect quiet noAll label="Sort" options={[{ value: "updated", label: "Last updated" }, { value: "name", label: "Name A–Z" }]} value="updated" onChange={() => undefined} />);
    const t = screen.getByRole("combobox", { name: "Sort: Last updated" });
    expect(t.className).toContain("pl-filter-trigger--quiet");
    await user.click(t);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Last updated", "Name A–Z"]);
  });
  it("draws no fill and no border at rest and surface-hover on hover and while open", () => {
    const css = readStyle("filter.css");
    expect(css).toMatch(/\.pl-filter-trigger--quiet \{[^}]*background: transparent; border-color: transparent/);
    expect(css).toMatch(/\.pl-filter-trigger--quiet:hover:not\(:disabled\)[^{]*\{ background: var\(--color-surface-hover\)/);
  });
});

describe("DashboardCard match line", () => {
  const card = (match?: string) => (
    <DashboardCard name="Sales" href="#/d" widgets={[]} widgetCount={1} source="Shop" updated="today" match={match} />
  );
  it("shows one more line under the meta line, and none without a match", () => {
    const { container, rerender } = render(card("KPI: Revenue, Orders"));
    const p = container.querySelector(".pl-dcard__match");
    expect(p?.textContent).toBe("KPI: Revenue, Orders");
    expect(p?.previousElementSibling?.className).toContain("pl-dcard__meta");
    rerender(card());
    expect(container.querySelector(".pl-dcard__match")).toBeNull();
  });
});
