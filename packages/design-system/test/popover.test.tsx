import { render } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Popover } from "../src/PopoverPanel.js";

const proto = HTMLElement.prototype as Partial<HTMLElement>;
afterEach(() => {
  delete proto.showPopover;
});

describe("Popover place", () => {
  it("follows an anchor that moves with no scroll or resize", async () => {
    proto.showPopover = () => {};
    const anchor = createRef<HTMLButtonElement>();
    let left = 40;
    const box = () => ({ left, right: left + 10, top: 10, bottom: 20, width: 10, height: 10 }) as DOMRect;
    const ui = (open: boolean) => (
      <>
        <button ref={(el) => void (el && (el.getBoundingClientRect = box), (anchor.current = el))}>a</button>
        <Popover open={open} anchor={anchor} label="p">text</Popover>
      </>
    );
    const view = render(ui(false));
    view.rerender(ui(true));
    const panel = view.getByLabelText("p");
    expect(panel.style.left).toBe("40px");
    left = 200;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    expect(panel.style.left).toBe("200px");
  });
});
