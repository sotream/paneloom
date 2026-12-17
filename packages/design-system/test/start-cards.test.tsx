import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DatabaseIcon, IconButton, IdeaCard, PageHeader, PencilIcon, SearchableSelect, SourceChoiceCard, type IdeaType } from "../src/index.js";

afterEach(cleanup);

describe("IdeaCard", () => {
  it("is one button named by its text, with the whole text as title", () => {
    const text = "Top 10 customers by revenue";
    render(<IdeaCard text={text} type="BarChart" onSelect={() => {}} />);
    const b = screen.getByRole("button", { name: text });
    expect(b.getAttribute("title")).toBe(text);
  });

  it.each<[IdeaType, string]>([
    ["KpiCard", "lucide-hash"],
    ["LineChart", "lucide-chart-line"],
    ["BarChart", "lucide-chart-bar"],
    ["DataTable", "lucide-table-2"],
  ])("draws the %s glyph, hidden from assistive tech", (type, cls) => {
    const { container } = render(<IdeaCard text="x" type={type} onSelect={() => {}} />);
    const glyph = container.querySelector(".pl-idea__glyph");
    expect(glyph?.getAttribute("aria-hidden")).toBe("true");
    expect(glyph?.querySelector(`svg.${cls}`)).not.toBeNull();
  });

  it("calls onSelect once for a click, Enter and Space", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(<IdeaCard text="Orders per day" type="LineChart" onSelect={onSelect} />);
    const b = screen.getByRole("button", { name: "Orders per day" });
    await user.click(b);
    expect(onSelect).toHaveBeenCalledTimes(1);
    b.focus();
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledTimes(2);
    await user.keyboard(" ");
    expect(onSelect).toHaveBeenCalledTimes(3);
  });
});

describe("start cards: the icon gestures", () => {
  it.each<[IdeaType, string]>([
    ["KpiCard", "hash"],
    ["LineChart", "chart-line"],
    ["BarChart", "chart-bar"],
    ["DataTable", "table-2"],
  ])("the glyph of an IdeaCard %s carries pl-gesture--%s", (type, gesture) => {
    const { container } = render(<IdeaCard text="Top" type={type} onSelect={() => {}} />);
    expect(container.querySelector(".pl-idea__glyph svg")!.getAttribute("class")).toContain(`pl-gesture--${gesture}`);
  });

  it("the icon of a SourceChoiceCard carries its gesture class", () => {
    const { container } = render(<SourceChoiceCard title="Database" description="Connect" icon={<DatabaseIcon />} onSelect={() => {}} />);
    expect(container.querySelector(".pl-choice-card__tile svg")!.getAttribute("class")).toContain("pl-gesture--database");
  });
});

describe("SourceChoiceCard", () => {
  it("is a button named by its title and then its line", async () => {
    const onSelect = vi.fn();
    render(<SourceChoiceCard icon={<DatabaseIcon />} title="Connect a database" description="PostgreSQL or MySQL, read-only. Paneloom never writes to it." onSelect={onSelect} />);
    const b = screen.getByRole("button", { name: "Connect a database PostgreSQL or MySQL, read-only. Paneloom never writes to it." });
    expect(b.querySelector(".pl-choice-card__tile")?.getAttribute("aria-hidden")).toBe("true");
    await userEvent.click(b);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});

describe("SearchableSelect ghost trigger", () => {
  const options = [{ value: "crm", label: "CRM" }, { value: "shop", label: "Shop" }];
  const select = (extra: object = {}) => <SearchableSelect label="Data source" options={options} value="crm" onChange={() => {}} searchLabel="Search" noMatch={() => "none"} {...extra} />;

  it("is a ghost s button named label and value, with the leading icon", () => {
    const { container } = render(select({ trigger: "ghost", leadingIcon: <DatabaseIcon /> }));
    const b = screen.getByRole("button", { name: "Data source CRM" });
    expect(b.getAttribute("aria-haspopup")).toBe("listbox");
    expect(b.classList.contains("pl-button")).toBe(true);
    expect(b.classList.contains("pl-button--ghost")).toBe(true);
    expect(b.classList.contains("pl-button--s")).toBe(true);
    expect(b.classList.contains("pl-field-native")).toBe(false);
    expect(b.querySelector("svg.lucide-database")).not.toBeNull();
    expect(container.querySelector(".pl-searchable--ghost")).not.toBeNull();
  });

  it("opens the same menu", async () => {
    render(select({ trigger: "ghost", leadingIcon: <DatabaseIcon /> }));
    await userEvent.click(screen.getByRole("button", { name: "Data source CRM" }));
    expect(screen.getByRole("combobox")).toBeTruthy();
    expect(screen.getByRole("option", { name: /Shop/ })).toBeTruthy();
  });

  it("keeps the framed trigger without `trigger`", () => {
    const { container } = render(select({ leadingIcon: <DatabaseIcon /> }));
    const b = screen.getByRole("button", { name: "Data source CRM" });
    expect(b.classList.contains("pl-field-native")).toBe(true);
    expect(b.classList.contains("pl-button")).toBe(false);
    expect(b.querySelector("svg.lucide-database")).toBeNull();
    expect(container.querySelector(".pl-searchable--ghost")).toBeNull();
  });
});

describe("PageHeader titleAction", () => {
  const action = <IconButton aria-label="Rename dashboard" icon={<PencilIcon />} />;
  const parent = { label: "Dashboards", href: "#/d" };

  it("is drawn right after the h1 on a nested header", () => {
    render(<PageHeader level="nested" title="Sales" titleAction={action} parent={parent} />);
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.nextElementSibling?.contains(screen.getByRole("button", { name: "Rename dashboard" }))).toBe(true);
  });

  it("is hidden while the title is edited", () => {
    render(<PageHeader level="nested" title="Sales" titleAction={action} titleEditor={<input aria-label="Dashboard title" />} parent={parent} />);
    expect(screen.queryByRole("button", { name: "Rename dashboard" })).toBeNull();
  });

  it("is ignored on a top header", () => {
    render(<PageHeader title="Dashboards" titleAction={action} />);
    expect(screen.queryByRole("button", { name: "Rename dashboard" })).toBeNull();
  });
});
