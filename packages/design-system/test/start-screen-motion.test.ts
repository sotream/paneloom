import { describe, expect, it } from "vitest";
import { exportCss, readStyle } from "./helpers.js";

// openspec start-screen-motion: the exported tokens of a change of mode, the conversation anchored to the composer, the draw-in mask
describe("start-screen-motion", () => {
  it("the five exported tokens have the designer's values and the design system defines none of them", () => {
    const css = exportCss();
    const value = (n: string) => new RegExp(`${n}:\\s*([^;]+);`).exec(css)?.[1]?.trim();
    expect(value("--motion-duration-transition")).toBe("800ms");
    expect(value("--motion-ease-emphasized")).toBe("cubic-bezier(0.22, 1, 0.36, 1)");
    expect(value("--motion-duration-reveal")).toBe("620ms");
    expect(value("--motion-ease-reveal")).toBe("cubic-bezier(0.4, 0, 0.2, 1)");
    expect(value("--motion-stagger")).toBe("60ms");
    for (const f of ["chat.css", "motion.css"]) expect(readStyle(f)).not.toMatch(/--motion-(duration-transition|ease-emphasized|duration-reveal|ease-reveal|stagger)\s*:/);
  });

  it("the message list is anchored to the bottom without making a long history unreachable", () => {
    expect(readStyle("chat.css")).toMatch(/\.pl-chat__log > :first-child \{ margin-top: auto; \}/);
  });

  it("the draw-in is a 400% mask of a 25% to 75% gradient, with no literal duration or curve", () => {
    const css = readStyle("motion.css");
    const draw = /\.pl-draw \{[^}]*\}/.exec(css)?.[0] ?? "";
    expect(draw).toContain("linear-gradient(to right");
    expect(draw).toContain("25%");
    expect(draw).toContain("75%");
    expect(draw).toContain("mask-size: 400% 100%");
    expect(css).toMatch(/\.pl-draw--in \{ animation: pl-draw-in var\(--motion-duration-reveal\) var\(--motion-ease-reveal\)/);
  });
});
