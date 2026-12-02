import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Illustration, type IllustrationName } from "../src/index.js";

const names = Array.from({ length: 8 }, (_, i) => `paneloom-0${i + 1}` as IllustrationName);

describe("Illustration", () => {
  it("is decoration: aria-hidden svg, not focusable, no title, no img", () => {
    const { container } = render(<Illustration name="paneloom-04" />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
    expect(svg.querySelector("title")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });

  it("draws every name at its size with no duplicate id when all are on one page", () => {
    const { container } = render(<>{names.map((n) => <Illustration key={n} name={n} />)}</>);
    const svgs = [...container.querySelectorAll("svg")];
    expect(svgs.map((s) => s.getAttribute("width"))).toEqual(["440", "440", "440", "440", "440", "440", "720", "240"]);
    const ids = [...container.querySelectorAll("[id]")].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
