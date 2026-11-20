import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Logo } from "../src/index.js";

describe("Logo", () => {
  it("is one image named Paneloom, with no id, style element or style attribute", () => {
    const { container } = render(<Logo />);
    expect(screen.getByRole("img", { name: "Paneloom" })).toBeTruthy();
    expect(container.querySelector("[id], style, [style]")).toBeNull();
  });

  it("the dark parts are currentColor and the red part is #D4401A, whatever the theme", () => {
    for (const type of ["full", "mark"] as const) {
      const { container, unmount } = render(<Logo type={type} />);
      const fills = [...container.querySelectorAll("[fill]")].map((e) => e.getAttribute("fill"));
      expect(new Set(fills)).toEqual(new Set(["currentColor", "#D4401A"]));
      expect(fills.filter((f) => f === "#D4401A")).toHaveLength(2);
      unmount();
    }
  });

  it("mark is the P shapes only; full adds the word", () => {
    const mark = render(<Logo type="mark" />).container;
    expect(mark.querySelectorAll("path, rect")).toHaveLength(6);
    const full = render(<Logo type="full" />).container;
    expect(full.querySelectorAll("path").length).toBeGreaterThan(mark.querySelectorAll("path").length);
    expect(full.querySelector("svg")!.getAttribute("viewBox")).toBe("0 0 593.209 112.612");
  });

  it("takes aria-hidden from a parent that carries the name", () => {
    const { container } = render(<Logo aria-hidden="true" />);
    expect(container.querySelector("svg")!.getAttribute("aria-hidden")).toBe("true");
  });
});
