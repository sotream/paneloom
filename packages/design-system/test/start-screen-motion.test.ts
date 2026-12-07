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

  it("the draw-in is a 400% mask of a gradient from opaque at 25% to transparent at 75%, and the stylesheet holds no draw animation of its own", () => {
    const css = readStyle("motion.css");
    const body = /\.pl-draw \{([^}]*)\}/.exec(css)?.[1] ?? "";
    const decl = Object.fromEntries(body.split(";").map((d) => d.split(/:(.*)/s).map((x) => x?.trim())).filter(([k]) => k));
    expect(decl["mask-size"]).toBe("400% 100%");
    expect(decl["mask-repeat"]).toBe("no-repeat");
    const stops = [...(decl["mask-image"] ?? "").matchAll(/(var\([^)]*\)|transparent)\s+(\d+)%/g)].map((m) => [m[1]?.startsWith("var") ? "opaque" : m[1], Number(m[2])]);
    expect(stops).toEqual([["opaque", 25], ["transparent", 75]]);
    // the code runs the position with the Web Animations API over the tokens; no keyframes or class animation of the draw is left here
    expect(css).not.toMatch(/pl-draw-in|pl-draw--in/);
  });
});
