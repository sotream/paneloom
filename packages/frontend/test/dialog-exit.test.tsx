import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Dialog itself (roles, Escape, scrim, focus, the exit clone) is tested in the design system (packages/design-system/test/dialog.test.tsx); what stays here is the app's layer list.
describe("stacking: the modal is above the top bar", () => {
  const dir = join(import.meta.dirname, "../src");
  const css = readFileSync(join(dir, "ui/ui.css"), "utf8") + readFileSync(join(dir, "canvas/canvas.css"), "utf8");
  const layers = Object.fromEntries([...css.matchAll(/--z-([a-z-]+):\s*(\d+)/g)].map((m) => [m[1], Number(m[2])]));
  const zOf = (selector: string) => {
    const rule = new RegExp(`(?:^|\\n)${selector.replace(/[.]/g, "\\.")}\\s*\\{[^}]*z-index:\\s*([^;}]+)`).exec(css);
    const v = rule?.[1]?.trim() ?? "";
    const named = /^var\(--z-([a-z-]+)\)$/.exec(v);
    return named ? layers[named[1]!] : Number(v);
  };
  it("the modal layer is above the top bar, the chat button, the inspector and its sheet", () => {
    const scrim = readFileSync(join(import.meta.dirname, "../../design-system/src/styles/dialog.css"), "utf8");
    expect(/\.pl-dialog__scrim\s*\{[^}]*z-index:\s*var\(--z-modal,/.exec(scrim)).not.toBeNull(); // the scrim reads the app's layer
    const modal = layers["modal"]!;
    for (const other of [".topbar", ".skip", ".chat-open", ".inspector-slot", ".inspector-slot--sheet"]) expect(modal, other).toBeGreaterThan(zOf(other));
    expect(zOf(".topbar")).toBeGreaterThan(zOf(".inspector-slot"));
  });
  it("there is no other literal z-index in the app's stylesheets than the layers and the card's menu button", () => {
    const literals = [...css.matchAll(/z-index:\s*(\d+)/g)].map((m) => m[1]);
    expect(literals).toEqual(["1"]); // .dcard__menu, inside its own card
  });
});
