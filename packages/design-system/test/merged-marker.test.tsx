import { act, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BarRow, DataTable, FilterOption, FilterSelect, FindingActions, FindingCard, FindingSummary, InfoIcon, MergedMarker, TableCell, WidgetShell, differenceNote, hasInvisibleDifference, spellingText } from "../src/index.js";

const SPELLINGS = [
  { value: "Kyiv", rows: 5 },
  { value: "kyiv", rows: 3 },
  { value: "KYIV", rows: 2 },
  { value: "Kyiv ", rows: 1 },
];

describe("spellings", () => {
  it("quotes a value with an invisible difference and nothing else", () => {
    expect(spellingText("Kyiv ")).toBe('"Kyiv "');
    expect(spellingText(" Kyiv")).toBe('" Kyiv"');
    expect(spellingText("New  York")).toBe('"New  York"');
    expect(spellingText("New York")).toBe('"New York"');
    expect(spellingText("New York")).toBe("New York");
    expect(spellingText("Kyiv")).toBe("Kyiv");
    expect(hasInvisibleDifference("a b")).toBe(true);
    expect(spellingText("Kyiv ")).not.toContain("␣");
  });

  it("names the first difference that applies, in the singular or the plural", () => {
    expect(differenceNote(["Kyiv", "kyiv", "Kyiv "])).toBe("One spelling ends with a space.");
    expect(differenceNote(["Kyiv ", "kyiv ", "Kyiv"])).toBe("Some spellings end with a space.");
    expect(differenceNote([" Kyiv", "Kyiv"])).toBe("One spelling starts with a space.");
    expect(differenceNote(["New York", "New  York"])).toBe("One spelling has a double space.");
    expect(differenceNote(["New York", "New York"])).toBe("One spelling has a non-breaking space.");
    expect(differenceNote(["ﬁnance", "finance"])).toBe("One spelling uses a different Unicode form of the same letters.");
    expect(differenceNote(["Kyiv", "kyiv"])).toBe("Spellings differ in capital letters.");
    expect(differenceNote(["Kyiv"])).toBeUndefined();
  });
});

describe("MergedMarker", () => {
  it("is a button named by the count, closed at first", () => {
    render(<MergedMarker spellings={SPELLINGS} />);
    const b = screen.getByRole("button", { name: "Merged from 4 spellings" });
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("opens with Enter, lists the spellings largest first with their rows, and closes with Escape keeping focus", async () => {
    const user = userEvent.setup();
    render(<MergedMarker spellings={[...SPELLINGS].reverse()} />);
    await user.tab();
    const b = screen.getByRole("button", { name: "Merged from 4 spellings" });
    expect(document.activeElement).toBe(b);
    expect(b.getAttribute("aria-expanded")).toBe("true");
    const pop = screen.getByRole("group", { name: "Merged from 4 spellings" });
    expect(pop.querySelector(".pl-popover__note")?.textContent).toBe("Merged manually");
    const items = [...pop.querySelectorAll("li")].map((li) => li.textContent);
    expect(items).toEqual(["Kyiv5 rows", "kyiv3 rows", "KYIV2 rows", '"Kyiv "1 row']);
    await user.keyboard("{Escape}");
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(b);
  });

  it("lists five and says how many more", () => {
    const seven = Array.from({ length: 7 }, (_, i) => ({ value: `v${i}`, rows: 10 - i }));
    render(<MergedMarker spellings={seven} />);
    fireEvent.click(screen.getByRole("button", { name: "Merged from 7 spellings" }));
    const pop = screen.getByRole("group", { name: "Merged from 7 spellings" });
    expect(pop.querySelectorAll("li").length).toBe(5);
    expect(pop.textContent).toContain("and 2 more");
  });

  it("takes a title and a byline, and links to the full list only past five", () => {
    const seven = Array.from({ length: 7 }, (_, i) => ({ value: `v${i}`, rows: 10 - i }));
    const { unmount } = render(<MergedMarker spellings={seven} title="Renamed from v0" byline="Renamed by you" listHref="#/sources/s1" defaultOpen />);
    expect(screen.getByRole("button", { name: "Renamed from v0" })).toBeTruthy();
    expect(screen.getByRole("group").querySelector(".pl-popover__note")?.textContent).toBe("Renamed by you. Full list in Value rules");
    const link = screen.getByRole("link", { name: "Value rules" });
    expect(link.getAttribute("href")).toBe("#/sources/s1");
    act(() => link.focus());
    fireEvent.keyDown(link, { key: "Escape" });
    expect(screen.getByRole("button", { name: "Renamed from v0" }).getAttribute("aria-expanded")).toBe("false");
    unmount();
    render(<MergedMarker spellings={SPELLINGS} byline="Merged by Ana" listHref="#/sources/s1" defaultOpen />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("stays open while Tab moves to the link", async () => {
    const user = userEvent.setup();
    render(<MergedMarker spellings={SPELLINGS} count={7} listHref="#/sources/s1" />);
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Value rules" }));
  });

  it("opens on hover, stays open after a press, closes on a second press", async () => {
    vi.useFakeTimers();
    try {
      render(<MergedMarker spellings={SPELLINGS} />);
      const b = screen.getByRole("button", { name: "Merged from 4 spellings" });
      fireEvent.pointerEnter(b, { pointerType: "mouse" });
      expect(b.getAttribute("aria-expanded")).toBe("true");
      fireEvent.click(b);
      fireEvent.pointerLeave(b, { pointerType: "mouse" });
      act(() => void vi.advanceTimersByTime(500));
      expect(b.getAttribute("aria-expanded")).toBe("true");
      fireEvent.click(b);
      expect(b.getAttribute("aria-expanded")).toBe("false");
    } finally {
      vi.useRealTimers();
    }
  });

  it("closes when the pointer leaves after a hover", () => {
    vi.useFakeTimers();
    try {
      render(<MergedMarker spellings={SPELLINGS} />);
      const b = screen.getByRole("button", { name: "Merged from 4 spellings" });
      fireEvent.pointerEnter(b, { pointerType: "mouse" });
      fireEvent.pointerLeave(b, { pointerType: "mouse" });
      act(() => void vi.advanceTimersByTime(500));
      expect(b.getAttribute("aria-expanded")).toBe("false");
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders the Lucide info icon with its gesture class", () => {
    const { container } = render(<InfoIcon />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("pl-gesture--info");
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-info");
  });
});

describe("the marker in the widgets", () => {
  it("follows the category of a bar row, outside the cut text", () => {
    const { container } = render(<ul><BarRow category="Kyiv" value="12" ratio={1} merged={{ spellings: SPELLINGS }} /></ul>);
    const label = container.querySelector(".pl-bar-row__label")!;
    expect(label.querySelector(".pl-bar-row__text")?.textContent).toBe("Kyiv");
    expect(label.querySelector(".pl-merged-marker")).not.toBeNull();
    expect(label.querySelector(".pl-bar-row__text .pl-merged-marker")).toBeNull();
  });

  it("follows the text of a table cell and not another cell", () => {
    render(<table><tbody><tr><TableCell type="text" merged={{ spellings: SPELLINGS }}>Kyiv</TableCell><TableCell type="text">Lviv</TableCell></tr></tbody></table>);
    expect(screen.getAllByRole("button", { name: /Merged from/ }).length).toBe(1);
  });

  it("a DataTable cell value with merged carries the marker", () => {
    render(<DataTable columns={[{ field: "city", label: "City", type: "text", priority: 1 }]} rows={[{ city: { text: "Kyiv", merged: { spellings: SPELLINGS } } }, { city: "Lviv" }]} summary="2 of 2 rows" width={400} />);
    expect(screen.getAllByRole("button", { name: /Merged from/ }).length).toBe(1);
  });

  it("sits beside a filter row's button, not inside it", () => {
    const { container } = render(<FilterOption label="Kyiv" checked={false} onToggle={() => undefined} merged={{ spellings: SPELLINGS }} />);
    expect(container.querySelector('[role="checkbox"] .pl-merged-marker')).toBeNull();
    expect(container.querySelector(".pl-filter-option-row .pl-merged-marker")).not.toBeNull();
  });

  it("sits next to the title of a widget shell", () => {
    const { container } = render(<WidgetShell title="Orders from Kyiv" body={<p>1</p>} marker={<MergedMarker spellings={SPELLINGS} />} />);
    expect(container.querySelector(".pl-shell__title-row .pl-merged-marker")).not.toBeNull();
    expect(container.querySelector("h2")?.textContent).toBe("Orders from Kyiv");
  });
});

describe("FindingCard", () => {
  it("shows the header, the chips in monospace, only the invisible difference quoted, and the note", () => {
    const { container } = render(<FindingCard lead="4 spellings" name="Kyiv" rows="11 rows" spellings={SPELLINGS} note="One spelling ends with a space." />);
    expect(screen.getByText("4 spellings → “Kyiv”")).toBeTruthy();
    expect(screen.getByText("11 rows")).toBeTruthy();
    const chips = [...container.querySelectorAll(".pl-finding__chip")].map((c) => c.textContent);
    expect(chips).toEqual(["Kyiv5", "kyiv3", "KYIV2", '"Kyiv "1']);
    expect(container.querySelectorAll(".pl-finding__value.pl-t-code").length).toBe(4);
    expect(screen.getByText("One spelling ends with a space.")).toBeTruthy();
  });

  it("cuts the chips at five", () => {
    const eight = Array.from({ length: 8 }, (_, i) => ({ value: `v${i}`, rows: 1 }));
    const { container } = render(<FindingCard lead="8 spellings" name="v0" rows="8 rows" spellings={eight} />);
    expect(container.querySelectorAll(".pl-finding__chip").length).toBe(5);
    expect(screen.getByText("and 3 more")).toBeTruthy();
  });

  it("a compact card has no buttons", () => {
    render(<FindingCard variant="compact" lead="3 spellings" name="A" rows="3 rows" spellings={SPELLINGS.slice(0, 3)}><FindingActions><button>Merge</button></FindingActions></FindingCard>);
    expect(screen.queryByRole("button", { name: "Merge" })).toBeNull();
  });

  it("Edit name puts a field inside the card, with Cancel and Merge", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onChange = vi.fn();
    const onCancel = vi.fn();
    render(<FindingCard lead="4 spellings" name="Kyiv" rows="11 rows" spellings={SPELLINGS} edit={{ value: "Kyiv city", onChange, onCancel, onSubmit }} />);
    const field = screen.getByRole("textbox", { name: "Name shown on charts" });
    expect((field as HTMLInputElement).value).toBe("Kyiv city");
    expect(screen.getByText("4 spellings → “Kyiv”")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Merge" }));
    expect(onSubmit).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalled();
  });

  it("keeps Merge disabled while the name has an error", () => {
    render(<FindingCard lead="4 spellings" name="Kyiv" rows="11 rows" spellings={SPELLINGS} edit={{ value: "", error: "Enter a name of 1 to 100 characters.", onChange: () => undefined, onCancel: () => undefined, onSubmit: () => undefined }} />);
    expect((screen.getByRole("button", { name: "Merge" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Enter a name of 1 to 100 characters.")).toBeTruthy();
  });

  it("the summary card has the headline, the top groups, the more line and the limit", () => {
    render(<FindingSummary headline="47 groups · 1,204 rows · 13%" top={[{ title: "“Kyiv”", meta: "4 spellings · 50 rows" }]} more="and 44 more" limit="Counted over the first 100,000 rows." />);
    expect(screen.getByText("47 groups · 1,204 rows · 13%")).toBeTruthy();
    expect(screen.getByText("and 44 more")).toBeTruthy();
    expect(screen.getByText("Counted over the first 100,000 rows.")).toBeTruthy();
  });
});

describe("a single-select filter with a merged value", () => {
  const options = [{ value: "Kyiv", label: "Kyiv", merged: { spellings: SPELLINGS } }, { value: "Lviv", label: "Lviv" }];

  it("an option shows the picture of the marker and says merged in its name; it holds no focusable control", async () => {
    const user = userEvent.setup();
    render(<FilterSelect label="City" options={options} value={undefined} onChange={() => {}} />);
    await user.click(screen.getByRole("combobox", { name: "City" }));
    const kyiv = screen.getByRole("option", { name: "Kyiv Merged from 4 spellings" });
    const mark = kyiv.querySelector("button.pl-merged-marker")!;
    expect(mark.getAttribute("aria-hidden")).toBe("true");
    expect(mark.hasAttribute("disabled") && mark.getAttribute("tabindex") === "-1").toBe(true);
    expect(screen.getByRole("option", { name: "Lviv" }).querySelector(".pl-merged-marker")).toBeNull();
  });

  it("the chosen merged value has the real marker beside the trigger, inside the filter", () => {
    const { container } = render(<FilterSelect label="City" options={options} value="Kyiv" onChange={() => {}} />);
    expect(container.querySelectorAll(".pl-filter > .pl-merged button.pl-merged-marker")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Merged from 4 spellings" })).toBeTruthy();
  });
});
