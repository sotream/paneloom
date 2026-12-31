import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DashboardCard, SourceCard } from "../src/index.js";
import { readStyle, styleFiles } from "./helpers.js";

/*
 * Black-box tests of dashboard-card-tilt, written by the tester from the spec only (app-navigation "One hover language for
 * cards" and "Dashboard card tilt", source-screens "A source card") and design.md decisions 1 and 2. Assumptions:
 * - The thumbnail is `.pl-thumb` (the class of the existing tests); the element that leans is `.pl-thumb` or one of its
 *   ancestors inside `.pl-dcard`. The scenario names the custom properties `--pl-tilt-x`, `--pl-tilt-y`, `--pl-rim-angle`;
 *   design.md says a pointermove handler writes them on the thumbnail (mouse only). They are read from inline style, as
 *   numbers possibly with a `deg` unit; the sign is not asserted, only the magnitude.
 * - jsdom has no layout: getBoundingClientRect of the thumbnail is mocked to 400 x 250 at (100, 100).
 * - Whether the 7 degrees is split as 7 on each axis at a corner is the spec's "reaches 7 degrees on both axes".
 * The CSS checks use readStyle like the existing tests; the browser checks (grid gaps, computed transforms, rim, reduced
 * motion) are in packages/storybook/test/tester-storybook-checks.test.ts.
 */
const RECT = { left: 100, top: 100, width: 400, height: 250, right: 500, bottom: 350, x: 100, y: 100 };
let original: typeof Element.prototype.getBoundingClientRect;
beforeEach(() => {
  original = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const el = this as HTMLElement;
    const thumbLike = el.classList.contains("pl-thumb") || el.classList.contains("pl-dcard__thumb");
    return (thumbLike ? { ...RECT, toJSON() {} } : { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON() {} }) as DOMRect;
  };
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 0) as unknown as number);
});
afterEach(() => {
  Element.prototype.getBoundingClientRect = original;
  vi.unstubAllGlobals();
});

const dcard = () => render(<DashboardCard name="Sales pipeline" href="#/dashboards/d1" widgets={[{ x: 0, y: 0, w: 12, h: 4, type: "LineChart" }]} widgetCount={1} source="Sales CRM" updated="1 h ago" />);
const scard = () => render(<SourceCard name="Shop orders" href="#/sources/s1" type="csv" linkLabel="View data of Shop orders" meta={["CSV · 3,808 rows", "Uploaded now · Used in 2 dashboards"]} />);
const TILT_PROPS = ["--pl-tilt-x", "--pl-tilt-y", "--pl-rim-angle"];
/** Every element of the container that carries one of the three custom properties inline. */
const withProps = (root: Element) => [...root.querySelectorAll<HTMLElement>("*"), root as HTMLElement].filter((e) => TILT_PROPS.some((p) => e.style.getPropertyValue(p) !== ""));
const num = (e: HTMLElement, p: string) => parseFloat(e.style.getPropertyValue(p));
const move = (target: Element, x: number, y: number, pointerType: string) => fireEvent.pointerMove(target, { pointerType, clientX: x, clientY: y, pointerId: 1, isPrimary: true });
const settle = () => new Promise((r) => setTimeout(r, 30));

describe("DashboardCard tilt (mouse)", () => {
  it("a mouse at the thumbnail's top right corner leans it 7 degrees on both axes; at the centre it does not lean", async () => {
    const { container } = dcard();
    const card = container.querySelector(".pl-dcard")!;
    move(card, 500, 100, "mouse");
    await waitFor(() => expect(withProps(card).length).toBeGreaterThan(0));
    const holders = withProps(card);
    const thumb = container.querySelector(".pl-thumb")!;
    for (const h of holders) expect(h === thumb || h.contains(thumb), "set on the thumbnail or its wrapper").toBe(true);
    const h = holders[0]!;
    expect(Math.abs(num(h, "--pl-tilt-x"))).toBeCloseTo(7, 1);
    expect(Math.abs(num(h, "--pl-tilt-y"))).toBeCloseTo(7, 1);
    move(card, 300, 225, "mouse");
    await waitFor(() => expect(Math.abs(num(withProps(card)[0]!, "--pl-tilt-x"))).toBeLessThan(0.1));
    expect(Math.abs(num(withProps(card)[0]!, "--pl-tilt-y"))).toBeLessThan(0.1);
  });

  it("never more than 7 degrees, also with the pointer far outside the thumbnail (the name row, the meta line): held at the edge", async () => {
    const { container } = dcard();
    const card = container.querySelector(".pl-dcard")!;
    for (const [x, y] of [[900, 900], [-400, -400], [100, 380], [300, 600]] as const) {
      move(card, x, y, "mouse");
      await waitFor(() => expect(withProps(card).length).toBeGreaterThan(0));
      const h = withProps(card)[0]!;
      expect(Math.abs(num(h, "--pl-tilt-x")), `x at ${x},${y}`).toBeLessThanOrEqual(7.001);
      expect(Math.abs(num(h, "--pl-tilt-y")), `y at ${x},${y}`).toBeLessThanOrEqual(7.001);
    }
    move(card, 300, 600, "mouse"); // below the thumbnail, horizontally centred: full lean on one axis only
    await waitFor(() => expect(Math.abs(num(withProps(card)[0]!, "--pl-tilt-x"))).toBeCloseTo(7, 1));
    expect(Math.abs(num(withProps(card)[0]!, "--pl-tilt-y"))).toBeLessThan(0.1);
  });

  it("touch and pen never set a tilt or rim property", async () => {
    for (const type of ["touch", "pen"]) {
      const { container, unmount } = dcard();
      const card = container.querySelector(".pl-dcard")!;
      move(card, 500, 100, type);
      await settle();
      expect(withProps(card), type).toHaveLength(0);
      unmount();
    }
  });

  it("the text never gets a tilt property or an inline transform", async () => {
    const { container } = dcard();
    const card = container.querySelector(".pl-dcard")!;
    move(card, 500, 100, "mouse");
    await waitFor(() => expect(withProps(card).length).toBeGreaterThan(0));
    for (const el of [screen.getByRole("link", { name: "Sales pipeline" }), screen.getByText("1 h ago"), screen.getByText("1 widget"), screen.getByText("Sales CRM", { ignore: "[hidden]" })]) {
      for (let n: Element | null = el; n && n !== card; n = n.parentElement) {
        expect(n.getAttribute("style") ?? "", n.className).not.toMatch(/tilt|rim|transform/);
      }
    }
  });

  it("leaving the card returns the thumbnail to flat: the properties are removed or zero", async () => {
    const { container } = dcard();
    const card = container.querySelector(".pl-dcard")!;
    move(card, 500, 100, "mouse");
    await waitFor(() => expect(withProps(card).length).toBeGreaterThan(0));
    fireEvent.pointerLeave(card, { pointerType: "mouse" });
    fireEvent.pointerOut(card, { pointerType: "mouse", relatedTarget: document.body });
    await waitFor(() => {
      for (const h of withProps(card)) for (const p of ["--pl-tilt-x", "--pl-tilt-y"]) expect(num(h, p) || 0).toBe(0);
    });
  });
});

describe("SourceCard does not tilt", () => {
  it("a mouse over it sets no tilt or rim property and no inline transform anywhere in the card", async () => {
    const { container } = scard();
    const card = container.querySelector(".pl-scard")!;
    move(card, 500, 100, "mouse");
    fireEvent.pointerEnter(card, { pointerType: "mouse" });
    await settle();
    expect(withProps(card)).toHaveLength(0);
    for (const el of [card, ...card.querySelectorAll("*")]) expect(el.getAttribute("style") ?? "").not.toMatch(/transform|tilt|rim/);
  });
});

describe("cards.css (the rules of the two requirements)", () => {
  it("no 2 px card lift in any stylesheet: translateY(-2px) is allowed only inside an @keyframes of icon-motion.css (the icon gestures rise by that much, the mirror of Download)", () => {
    const lift = /translateY\(\s*-2px\s*\)/;
    // Blank out the @keyframes blocks (brace-matched) of icon-motion.css; everything else must be free of the lift.
    const withoutKeyframes = (css: string) => {
      let out = "";
      for (let i = 0; i < css.length; ) {
        const at = css.indexOf("@keyframes", i);
        if (at < 0) return out + css.slice(i);
        out += css.slice(i, at);
        let depth = 0;
        let j = css.indexOf("{", at);
        do depth += css[j] === "{" ? 1 : css[j] === "}" ? -1 : 0;
        while (depth > 0 && ++j < css.length);
        i = j + 1;
      }
      return out;
    };
    for (const f of styleFiles) {
      const css = f === "icon-motion.css" ? withoutKeyframes(readStyle(f)) : readStyle(f);
      expect(css, f).not.toMatch(lift);
    }
  });

  it("the source card hover is border-strong and shadow-popover with no transform, in a rule of its own selector", () => {
    const css = readStyle("cards.css");
    const rules = [...css.matchAll(/([^{}]*\.pl-scard:hover[^{}]*)\{([^}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(0);
    const body = rules.map((r) => r[2]).join(";");
    expect(body).toContain("var(--color-border-strong)");
    expect(body).toContain("var(--effect-shadow-popover)");
    expect(body).not.toMatch(/transform|scale|translate|rotate/);
  });

  it("the framed cards (dashboard-card-frame: the whole card) share the hover transition tokens: --motion-duration-hover with --motion-ease-standard on both", () => {
    const css = readStyle("cards.css");
    expect(css).toMatch(/\.pl-scard[^{}]*\{[^}]*transition:[^;}]*box-shadow var\(--motion-duration-hover\) var\(--motion-ease-standard\)/);
    expect(css).toMatch(/\.pl-dcard[^{}]*\{[^}]*transition:[^;}]*box-shadow var\(--motion-duration-hover\) var\(--motion-ease-standard\)/);
  });

  it("keyboard focus shows focus-ring-canvas on the source card as on the dashboard card", () => {
    expect(readStyle("cards.css")).toMatch(/:focus-visible[^{}]*\{[^}]*box-shadow: var\(--effect-focus-ring-canvas\)/);
  });

  it("the tilt and the rim are behind (hover: hover) and prefers-reduced-motion: no-preference, with motion tokens only", () => {
    const css = readStyle("cards.css");
    expect(css, "a rule that sets the tilt transform").toMatch(/rotateX\(/);
    expect(css).toMatch(/rotateY\(/);
    expect(css).toMatch(/@media[^{]*prefers-reduced-motion: no-preference[^{]*\{[\s\S]*rotateX\(/);
    for (const t of ["--motion-duration-fast", "--motion-duration-slow", "--motion-duration-base"]) expect(css, t).toContain(t);
    expect(css).toContain("conic-gradient");
  });

  it("the rim is drawn from colour tokens only: text-default and surface-default mixed, no literal colour", () => {
    const css = readStyle("cards.css");
    const rim = [...css.matchAll(/[^{}]*\{[^}]*(?:conic-gradient|color-mix)[^}]*\}/g)].map((m) => m[0]);
    expect(rim.length).toBeGreaterThan(0);
    const all = rim.join("\n");
    expect(all).toContain("var(--color-text-default)");
    expect(all).toContain("var(--color-surface-default)");
    expect(all).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(|\bwhite\b|\bblack\b/);
  });
});
