import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { useState } from "react";
import { AlertBell, BellIcon, Button, ChevronDownIcon, BellRingIcon, ChatPanel, PanelCloseIcon, PinIcon, PlugZapIcon, PlusIcon, RotateCcwIcon, SendIcon, SparklesIcon, UndoIcon } from "../src/index.js";

const css = readFileSync(resolve(__dirname, "../src/styles/icon-motion.css"), "utf8");
const hover = css.slice(css.indexOf("@media (hover: hover)"), css.indexOf("/* The incoming icon"));
const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));

describe("icon gestures, second set", () => {
  const names = ["bell", "bell-ring", "rotate", "rotate-ccw", "undo", "plus", "download", "copy", "code", "pin", "send", "panel-close", "chevron"];

  it.each(names)("%s plays on hover or focus and is still under reduced motion", (name) => {
    expect(hover).toContain(`.pl-gesture--${name} `);
    const played = [...hover.matchAll(new RegExp(`\\.pl-gesture--${name} ([^{]+)\\{`, "g"))].map((m) => m[1]!.trim());
    const stilled = [...reduced.matchAll(new RegExp(`\\.pl-gesture--${name} ([^{]+)\\{ animation: none;`, "g"))].map((m) => m[1]!.trim());
    expect(played.length).toBeGreaterThan(0);
    expect(stilled).toEqual(played);
  });

  it("no gesture plays on a disabled or aria-disabled control (the message box's send button is aria-disabled)", () => {
    const hover = css.split("\n").filter((l) => l.includes(":is(:hover, :focus-visible)") && l.includes("animation:"));
    expect(hover.length).toBeGreaterThan(0);
    for (const l of hover) expect(l).toContain(':not(:disabled, [aria-disabled="true"])');
  });

  it("the icons carry their gesture class", () => {
    const { container } = render(<>{[<BellIcon key="1" />, <BellRingIcon key="2" />, <PinIcon key="3" />, <UndoIcon key="4" />, <PlusIcon key="5" />, <SendIcon key="6" />, <PanelCloseIcon key="7" />]}</>);
    const classes = [...container.querySelectorAll("svg")].map((s) => s.getAttribute("class"));
    for (const name of ["bell", "bell-ring", "pin", "undo", "plus", "send", "panel-close"]) expect(classes.some((c) => c?.includes(`pl-gesture--${name}`))).toBe(true);
  });

  it("RotateCcwIcon keeps its gesture with a custom class; the reset turns once the other way", () => {
    expect(css).toMatch(/@keyframes pl-gesture-spin-back \{ from \{ transform: none; \} to \{ transform: rotate\(-360deg\); \} \}/);
    const { container } = render(<RotateCcwIcon className="pl-icon pl-icon--x" />);
    const svg = container.querySelector("svg");
    expect(svg!.getAttribute("class")).toContain("pl-gesture--rotate-ccw");
    expect(svg!.getAttribute("class")).toContain("pl-icon--x");
    expect(svg!.getAttribute("aria-hidden")).toBe("true");
  });

  it("PlugZapIcon has its gesture class since the third set", () => {
    const { container } = render(<PlugZapIcon />);
    expect(container.querySelector("svg")!.getAttribute("class")).toContain("pl-gesture--plug-zap");
    expect(hover).toMatch(/\.pl-gesture--plug-zap /);
  });

  it("a button that opens a menu has one gesture: the chevron dips, the plus stays still", () => {
    expect(hover).toMatch(/\.pl-gesture--chevron path \{ animation: pl-gesture-drop var\(--motion-duration-gesture\)/);
    expect(hover).toMatch(/:has\(> \.pl-gesture--chevron\) \.pl-gesture--plus path \{ animation: none; \}/);
    const { container } = render(<Button icon={<PlusIcon />} trailingIcon={<ChevronDownIcon />}>Add source</Button>);
    const [plus, chevron] = [...container.querySelectorAll("svg")];
    expect(plus!.getAttribute("class")).toContain("pl-gesture--plus");
    expect(chevron!.getAttribute("class")).toContain("pl-gesture--chevron");
    expect(container.querySelector("button > .pl-gesture--chevron")).toBe(chevron);
  });

  it("AlertBell rings only when triggered", () => {
    const { container, rerender } = render(<AlertBell state="ok" label="Alerts: all OK" />);
    expect(container.querySelector(".pl-gesture--bell")).not.toBeNull();
    rerender(<AlertBell state="triggered" label="Alerts: 1 triggered" />);
    expect(container.querySelector(".pl-gesture--bell-ring")).not.toBeNull();
  });
});

describe("Ask AI close ↔ Sparkles", () => {
  function Panel() {
    const [collapsed, setCollapsed] = useState(false);
    return <ChatPanel collapsed={collapsed} onCollapsedChange={setCollapsed} footer={null}><div /></ChatPanel>;
  }

  it("is at rest on load and grows in after a collapse and after an open", async () => {
    const user = userEvent.setup();
    const { container, getByRole } = render(<Panel />);
    expect(container.querySelector(".pl-icon--morph-in")).toBeNull();
    await user.click(getByRole("button", { name: "Collapse Ask AI" }));
    expect(container.querySelector(".pl-chat__strip .pl-icon--morph-in")).not.toBeNull();
    await user.click(getByRole("button", { name: "Open Ask AI" }));
    expect(container.querySelector(".pl-chat__header .pl-icon--morph-in")).not.toBeNull();
  });

  it("morph has a reduced-motion fade", () => {
    expect(reduced).toMatch(/\.pl-icon--morph-in \{ animation: pl-in-fade/);
    expect(<SparklesIcon morph />).toBeTruthy();
  });
});
