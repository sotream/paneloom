import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cutMiddle } from "../src/MiddleText.js";
import { SearchableSelect, type SelectAction, type SelectOption } from "../src/index.js";

afterEach(cleanup);

describe("cutMiddle", () => {
  const LONG = "quarterly_revenue_export_all_regions_final_reviewed_by_finance_2024-Q3_v12.csv";
  const within_ = (n: number) => (s: string) => [...s].length <= n;

  it("keeps a text that fits", () => {
    expect(cutMiddle("orders.csv", within_(20))).toBe("orders.csv");
  });

  it("cuts in the middle: the start and the end stay, about as many characters of each", () => {
    const out = cutMiddle(LONG, within_(30));
    expect([...out]).toHaveLength(30);
    expect(out.startsWith("quarterly_rev")).toBe(true);
    expect(out.endsWith("-Q3_v12.csv")).toBe(true);
    expect(out).toContain("…");
    const [head, tail] = out.split("…") as [string, string];
    expect(Math.abs(head.length - tail.length)).toBeLessThanOrEqual(1);
  });

  it("takes the longest cut that fits, and the bare ellipsis when nothing fits", () => {
    expect(cutMiddle("abcdefghij", within_(5))).toBe("ab…ij");
    expect(cutMiddle("abcdefghij", within_(1))).toBe("…");
  });

  it("is measured again with a new width", () => {
    const wide = cutMiddle(LONG, within_(50));
    const narrow = cutMiddle(LONG, within_(20));
    expect(wide.length).toBeGreaterThan(narrow.length);
    expect(narrow.endsWith("v12.csv")).toBe(true);
  });
});

const SOURCES: SelectOption[] = [
  { value: "crm", label: "CRM", description: "PostgreSQL · 12 tables", terms: ["postgres", "PostgreSQL"] },
  { value: "s2", label: "Sales 2024 v2.csv", description: "CSV · 1,204 rows", terms: ["csv"] },
  { value: "s10", label: "Sales 2024 v10.csv", description: "CSV · 30,534 rows", terms: ["csv"], title: "Sales 2024 v10.csv" },
];

function Box({ value = "", actions, onChange = () => undefined }: { value?: string; actions?: SelectAction[]; onChange?: (v: string) => void }) {
  const [v, setV] = useState(value);
  return (
    <SearchableSelect
      label="Data source"
      options={SOURCES}
      value={v}
      onChange={(x) => (setV(x), onChange(x))}
      searchLabel="Search sources"
      noMatch={(q) => `No sources match “${q}”.`}
      placeholder="Choose a source"
      truncate="middle"
      {...(actions ? { actions } : {})}
    />
  );
}
const actions = (onSelect = () => undefined): SelectAction[] => [
  { key: "csv", label: "Upload CSV…", icon: <i />, onSelect },
  { key: "pg", label: "Connect Postgres…", icon: <i />, onSelect },
];
const trigger = () => screen.getByRole("button", { name: /^Data source/ });
const search = () => screen.getByRole("combobox", { name: "Search sources" });

describe("a SearchableSelect with description rows, actions and a placeholder", () => {
  it("shows the placeholder as the trigger text and its name; it is no option", async () => {
    const u = userEvent.setup();
    render(<Box />);
    expect(trigger().textContent).toBe("Choose a source");
    expect(screen.getByRole("button", { name: "Data source Choose a source" })).toBe(trigger());
    await u.click(trigger());
    expect(screen.getAllByRole("option").map((o) => o.getAttribute("aria-label"))).toEqual(["CRM PostgreSQL · 12 tables", "Sales 2024 v2.csv CSV · 1,204 rows", "Sales 2024 v10.csv CSV · 30,534 rows"]);
    expect(screen.getAllByRole("option").every((o) => o.getAttribute("aria-selected") === "false")).toBe(true);
  });

  it("names a chosen trigger by the whole value and gives it the option's title", () => {
    render(<Box value="s10" />);
    expect(screen.getByRole("button", { name: "Data source Sales 2024 v10.csv" })).toBe(trigger());
    expect(trigger().getAttribute("title")).toBe("Sales 2024 v10.csv");
  });

  it("puts the actions in one group under a divider, after the options, with no check slot", async () => {
    const u = userEvent.setup();
    render(<Box actions={actions()} />);
    await u.click(trigger());
    const list = screen.getByRole("listbox");
    const group = within(list).getByRole("group");
    expect(within(group).getAllByRole("option").map((o) => o.textContent)).toEqual(["Upload CSV…", "Connect Postgres…"]);
    expect(group.querySelector(".pl-option__check")).toBeNull();
    expect(within(group).getAllByRole("option").every((o) => o.getAttribute("aria-selected") === "false")).toBe(true);
    expect(group.previousElementSibling?.className).toContain("pl-menu-divider");
  });

  it("has no group and no divider without actions", async () => {
    const u = userEvent.setup();
    render(<Box />);
    await u.click(trigger());
    expect(screen.queryByRole("group")).toBeNull();
    expect(document.querySelector(".pl-select-menu__list .pl-menu-divider")).toBeNull();
  });

  it("starts on no action, and ArrowDown then Enter runs the first action without onChange", async () => {
    const u = userEvent.setup();
    const onSelect = vi.fn();
    const onChange = vi.fn();
    render(<Box value="crm" actions={actions(onSelect)} onChange={onChange} />);
    await u.click(trigger());
    await u.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{Enter}"); // CRM is active: Sales v2, Sales v10, then Upload CSV…
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole("combobox")).toBeNull(); // the menu is closed
    expect(trigger().textContent).toBe("CRM");
  });

  it("keeps the actions while searching and when nothing matches; no row is active, Enter does nothing, ArrowDown reaches the first action", async () => {
    const u = userEvent.setup();
    const onSelect = vi.fn();
    render(<Box actions={actions(onSelect)} />);
    await u.click(trigger());
    await u.keyboard("csv");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Sales 2024 v2.csv CSV · 1,204 rows", "Sales 2024 v10.csv CSV · 30,534 rows", "Upload CSV…", "Connect Postgres…"]);
    expect(search().getAttribute("aria-activedescendant")).toBe(screen.getAllByRole("option")[0]!.id);
    await u.clear(search());
    await u.keyboard("invoices");
    expect(screen.getByText("No sources match “invoices”.")).toBeTruthy();
    expect(screen.getByRole("listbox")).toBeTruthy();
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Upload CSV…", "Connect Postgres…"]);
    expect(search().getAttribute("aria-activedescendant")).toBeNull();
    await u.keyboard("{Enter}");
    expect(onSelect).not.toHaveBeenCalled();
    await u.keyboard("{ArrowDown}");
    expect(search().getAttribute("aria-activedescendant")).toBe(screen.getAllByRole("option")[0]!.id);
  });

  it("matches the type through the terms, case-insensitively, and shows only the message with no actions", async () => {
    const u = userEvent.setup();
    render(<Box />);
    await u.click(trigger());
    await u.keyboard("POSTGRES");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await u.clear(search());
    await u.keyboard("zzz");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.queryAllByRole("option")).toHaveLength(0);
  });

  it("clicking an action closes the menu and calls onSelect once, not onChange", async () => {
    const u = userEvent.setup();
    const onSelect = vi.fn();
    const onChange = vi.fn();
    render(<Box actions={actions(onSelect)} onChange={onChange} />);
    await u.click(trigger());
    await u.click(screen.getByRole("option", { name: "Connect Postgres…" }));
    expect([onSelect.mock.calls.length, onChange.mock.calls.length]).toEqual([1, 0]);
    expect(document.activeElement).toBe(trigger());
  });
});

describe("the default select is unchanged", () => {
  it("shows no description, no group and no placeholder, and a trigger named by its text", async () => {
    const u = userEvent.setup();
    render(
      <SearchableSelect label="Currency" options={[{ value: "USD", label: "USD", trailing: "$" }]} value="USD" onChange={() => undefined} searchLabel="Search currencies" noMatch="none" />,
    );
    const t = screen.getByRole("button", { name: "Currency USD" });
    expect(t.hasAttribute("title")).toBe(false);
    await u.click(t);
    expect(document.querySelector(".pl-option--two, .pl-select-menu__actions")).toBeNull();
  });
});

describe("SearchableSelect note and pinned actions", () => {
  const NOTE = "Only dashboards with a KPI card.";
  const withNote = (q = "") => <SearchableSelect label="Dashboard" options={SOURCES} value="" onChange={() => undefined} searchLabel="Search sources" noMatch="None" note={NOTE} actions={actions()} defaultOpen defaultQuery={q} />;

  it("describes the combobox by the note, which is no option", () => {
    render(withNote());
    const note = screen.getByText(NOTE);
    expect(search().getAttribute("aria-describedby")).toBe(note.id);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).not.toContain(NOTE);
  });

  it("keeps the note when nothing matches", () => {
    render(withNote("zzz"));
    expect(screen.getByText(NOTE)).toBeTruthy();
    expect(search().getAttribute("aria-describedby")).toBe(screen.getByText(NOTE).id);
  });

  it("pins the actions in the scrolling list with position: sticky", () => {
    render(withNote());
    const list = screen.getByRole("listbox");
    expect(list.querySelector(".pl-select-menu__pinned [role='group']")).toBeTruthy();
    const css = readFileSync(resolve(import.meta.dirname, "../src/styles/combobox.css"), "utf8");
    expect(css).toMatch(/\.pl-select-menu__list\s*\{[^}]*overflow-y:\s*auto/);
    expect(css).toMatch(/\.pl-select-menu__pinned\s*\{[^}]*position:\s*sticky[^}]*bottom:\s*0/);
  });
});
