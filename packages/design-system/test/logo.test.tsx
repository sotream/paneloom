import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Logo } from "../src/index.js";

describe("Logo", () => {
  it("is one image named Paneloom, with no id, style element or style attribute", () => {
    const { container } = render(<Logo />);
    expect(screen.getByRole("img", { name: "Paneloom" })).toBeTruthy();
    expect(container.querySelector("[id], style, [style]")).toBeNull();
  });

  it("the word is currentColor and the orange is #FA6006, whatever the theme", () => {
    for (const type of ["full", "mark"] as const) {
      const { container, unmount } = render(<Logo type={type} />);
      const fills = [...container.querySelectorAll("[fill]")].map((e) => e.getAttribute("fill"));
      expect(new Set(fills)).toEqual(new Set(type === "full" ? ["currentColor", "#FA6006"] : ["#FA6006"]));
      expect(fills.filter((f) => f === "#FA6006")).toHaveLength(type === "full" ? 2 : 1);
      unmount();
    }
  });

  it("mark is one path and the viewBox is 0 0 27 28; full is 0 0 104 28 with the word and two tips", () => {
    const mark = render(<Logo type="mark" />).container;
    expect(mark.querySelectorAll("path")).toHaveLength(1);
    expect(mark.querySelector("svg")!.getAttribute("viewBox")).toBe("0 0 27 28");
    const full = render(<Logo type="full" />).container;
    expect(full.querySelectorAll("path")).toHaveLength(3);
    expect(full.querySelector("svg")!.getAttribute("viewBox")).toBe("0 0 104 28");
  });

  it("takes aria-hidden from a parent that carries the name", () => {
    const { container } = render(<Logo aria-hidden="true" />);
    expect(container.querySelector("svg")!.getAttribute("aria-hidden")).toBe("true");
  });
});
