import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DataNote, MIN_BAR_ROWS_HEIGHT, MIN_LINE_PLOT, MIN_TABLE_SCROLL, NOTE_STEP, noteRoom, noteStackHeight, notesBlockHeight } from "../src/index.js";
import { readStyle } from "./helpers.js";

const css = readStyle("data-note.css");

describe("DataNote", () => {
  it("shows the summary and an action; a click on the action calls the handler", () => {
    const onClick = vi.fn();
    render(<DataNote summary="Top 7 of 16 countries; the rest summed as Other" action={{ label: "Show all", onClick }} />);
    expect(screen.getByText("Top 7 of 16 countries; the rest summed as Other")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show all" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("the action is a ghost Button of size s", () => {
    render(<DataNote summary="x" action={{ label: "Show all", onClick: () => {} }} />);
    const b = screen.getByRole("button", { name: "Show all" });
    expect(b.className).toContain("pl-button--ghost");
    expect(b.className).toContain("pl-button--s");
  });

  it("the action has the chevron-down icon before its label", () => {
    render(<DataNote summary="x" action={{ label: "Show all", onClick: () => {} }} />);
    const b = screen.getByRole("button", { name: "Show all" });
    expect(b.firstElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(b.firstElementChild?.getAttribute("class")).toContain("pl-gesture--chevron");
  });

  it("shows only the summary without an action", () => {
    render(<DataNote summary="5 of 5" />);
    expect(screen.getByText("5 of 5")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("is plain text, not a live region", () => {
    const { container } = render(<DataNote summary="5 of 5" />);
    expect(container.querySelector("[aria-live], [role=status], [role=alert]")).toBeNull();
  });

  it("is 28 px high, has no border, and the summary truncates on one line while the action keeps its size", () => {
    expect(css).toMatch(/\.pl-note \{[^}]*height: 28px/);
    expect(css).not.toMatch(/border(-top)?\s*:/);
    expect(css).toMatch(/\.pl-note__summary \{[^}]*text-overflow: ellipsis[^}]*white-space: nowrap/);
    expect(css).toMatch(/\.pl-note__summary \{[^}]*min-width: 0/);
    expect(css).toMatch(/\.pl-note \.pl-button \{[^}]*flex: none/);
  });

  it("uses the subtle text colour", () => {
    expect(css).toMatch(/\.pl-note__summary \{[^}]*color: var\(--color-text-subtle\)/);
  });
});

describe("noteStackHeight", () => {
  it("is 28 for one note and 20 more for each next", () => {
    expect(NOTE_STEP).toBe(20);
    expect([0, 1, 2, 3, -1, 1.5, Number.NaN].map(noteStackHeight)).toEqual([0, 28, 48, 68, 0, 0, 0]);
  });
});

describe("notesBlockHeight and noteRoom", () => {
  it("the block is the 8 px gap and the stack: 0, 36, 56, 76", () => {
    expect([0, 1, 2, 3].map(notesBlockHeight)).toEqual([0, 36, 56, 76]);
    expect([MIN_LINE_PLOT, MIN_TABLE_SCROLL, MIN_BAR_ROWS_HEIGHT]).toEqual([96, 64, 56]);
  });
  it("a line chart: 252 px with two notes leaves 196, 164 leaves 108, 120 collapses to 84", () => {
    expect(noteRoom(252, 2, MIN_LINE_PLOT)).toEqual({ collapsed: false, block: 56, room: 196 });
    expect(noteRoom(252, 1, MIN_LINE_PLOT).room).toBe(216);
    expect(noteRoom(164, 2, MIN_LINE_PLOT)).toEqual({ collapsed: false, block: 56, room: 108 });
    expect(noteRoom(120, 2, MIN_LINE_PLOT)).toEqual({ collapsed: true, block: 36, room: 84 });
  });
  it("the collapse point is the minimum, exactly", () => {
    expect(noteRoom(56 + 96, 2, MIN_LINE_PLOT).collapsed).toBe(false);
    expect(noteRoom(56 + 95, 2, MIN_LINE_PLOT).collapsed).toBe(true);
    expect(noteRoom(340, 2, MIN_TABLE_SCROLL)).toEqual({ collapsed: false, block: 56, room: 284 });
    expect(noteRoom(120, 3, MIN_TABLE_SCROLL)).toEqual({ collapsed: true, block: 36, room: 84 });
    expect(noteRoom(76 + 56, 3, MIN_BAR_ROWS_HEIGHT).collapsed).toBe(false);
    expect(noteRoom(76 + 55, 3, MIN_BAR_ROWS_HEIGHT).collapsed).toBe(true);
  });
  it("one note and no note never collapse; no height measured is not a collapse", () => {
    expect(noteRoom(60, 1, MIN_LINE_PLOT)).toEqual({ collapsed: false, block: 36, room: 24 });
    expect(noteRoom(60, 0, MIN_LINE_PLOT)).toEqual({ collapsed: false, block: 0, room: 60 });
    expect(noteRoom(Number.NaN, 2, MIN_LINE_PLOT).collapsed).toBe(false);
  });
});

describe("DataNote cut", () => {
  it("a summary that does not fit takes the focus and its tooltip has it whole", async () => {
    const { userEvent } = await import("@testing-library/user-event");
    const width = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(500);
    render(<DataNote summary="948 of 3,044 rows are not counted" />);
    await userEvent.setup().tab();
    expect((await screen.findByRole("tooltip")).textContent).toBe("948 of 3,044 rows are not counted");
    width.mockRestore();
  });
});

describe("DataNote detail", () => {
  it("a collapsed line is focusable and its tooltip lists each note", async () => {
    const { userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    const { screen } = await import("@testing-library/react");
    render(<DataNote summary="a · b" detail={"a\nb"} />);
    await user.tab();
    const tip = await screen.findByRole("tooltip");
    expect([...tip.children].map((c) => c.textContent)).toEqual(["a", "b"]);
    expect(screen.getByText("a · b").getAttribute("tabindex")).toBe("0");
  });
});
