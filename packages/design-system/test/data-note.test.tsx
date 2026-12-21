import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DataNote, NOTE_STEP, noteStackHeight } from "../src/index.js";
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
