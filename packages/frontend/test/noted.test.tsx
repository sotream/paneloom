import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Noted } from "../src/canvas/noted.js";

const css = readFileSync(join(__dirname, "../src/canvas/canvas.css"), "utf8");
const NOTES = ["Last month is partial", "9 of 3,436 rows have no MRR, $"];

// jsdom has no layout: the body's height is faked, the pixel checks are the Storybook layout check's
const boxHeight = (h: number) => vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 400, height: h, top: 0, left: 0, right: 400, bottom: h, x: 0, y: 0, toJSON: () => ({}) });
afterEach(() => vi.restoreAllMocks());

describe("the shell takes the widget's height, not its content's", () => {
  it("the shell fills the box (height: 100%), and the notes block has no padding under it", () => {
    expect(css).toMatch(/\.widget > \.pl-shell \{[^}]*flex: 1[^}]*min-height: 0[^}]*height: 100%/);
    expect(css).not.toMatch(/\.widget > \.pl-shell \{[^}]*height: auto/);
    expect(css).toMatch(/\.data-notes \{[^}]*flex: none[^}]*padding: var\(--space-2\) 0 0/);
  });
});

describe("Noted", () => {
  it("shows each note on its own line when the room is enough (252 px, two notes, a 96 px plot)", () => {
    boxHeight(252);
    const { container } = render(<Noted notes={NOTES} min={96}><div /></Noted>);
    expect(container.querySelectorAll(".data-notes > .pl-note")).toHaveLength(2);
  });
  it("collapses two notes into one joined line with a tooltip under the minimum (120 px)", () => {
    boxHeight(120);
    const { container } = render(<Noted notes={NOTES} min={96}><div /></Noted>);
    expect(container.querySelectorAll(".data-notes > .pl-note")).toHaveLength(1);
    expect(screen.getByText(NOTES.join(" · ")).getAttribute("tabindex")).toBe("0");
  });
  it("does not collapse one note, and shows all notes when the height is unknown", () => {
    boxHeight(40);
    expect(render(<Noted notes={[NOTES[0]!]} min={96}><div /></Noted>).container.querySelectorAll(".pl-note")).toHaveLength(1);
    expect(screen.getByText(NOTES[0]!).getAttribute("tabindex")).toBeNull();
  });
  it("draws no notes block without notes", () => {
    boxHeight(252);
    expect(render(<Noted notes={[]} min={96}><div /></Noted>).container.querySelector(".data-notes")).toBeNull();
  });
  it("two notes with the same text are both shown", () => {
    boxHeight(252);
    expect(render(<Noted notes={["same", "same"]} min={96}><div /></Noted>).container.querySelectorAll(".data-notes > .pl-note")).toHaveLength(2);
  });
});
