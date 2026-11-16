import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { Button, Dialog, Menu, MenuItem } from "../src/ui/index.js";

const animationEnd = (el: Element) => fireEvent(el, new Event("animationend", { bubbles: true }));
/** jsdom has no stylesheet: say that the leaving dialog has an animation attached, as it has in the browser. */
const withAnimations = () => {
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
    const style = real(el, pseudo);
    return new Proxy(style, { get: (t, k) => (k === "animationName" ? "pl-out-fade" : typeof Reflect.get(t, k, t) === "function" ? (Reflect.get(t, k, t) as () => unknown).bind(t) : Reflect.get(t, k, t)) });
  });
};
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  document.querySelectorAll('.backdrop[data-state="closed"]').forEach((e) => e.remove());
});

function Host() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open</Button>
      {open && (
        <Dialog title="Hello" onClose={() => setOpen(false)}>
          <input aria-label="Name" defaultValue="x" />
          <Button onClick={() => setOpen(false)}>Close</Button>
        </Dialog>
      )}
    </>
  );
}

describe("Dialog exit", () => {
  it("fades out: a closed, inert, hidden copy stays until its animation ends; the dialog and focus are back at once", () => {
    withAnimations();
    render(<Host />);
    const opener = screen.getByRole("button", { name: "Open" });
    opener.focus();
    fireEvent.click(opener);
    const input = screen.getByLabelText("Name") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "typed" } });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull(); // not exposed: the copy is hidden
    const ghosts = document.querySelectorAll<HTMLElement>('.backdrop[data-state="closed"]');
    expect(ghosts).toHaveLength(1);
    const ghost = ghosts[0]!;
    expect(ghost.getAttribute("aria-hidden")).toBe("true");
    expect(ghost.hasAttribute("inert")).toBe(true);
    expect(ghost.querySelector("h2")?.textContent).toBe("Hello");
    expect((ghost.querySelector("input") as HTMLInputElement).value).toBe("typed");
    expect(document.activeElement).toBe(opener); // focus returns at once, not after the fade
    animationEnd(ghost.querySelector(".dialog")!); // a child's animation does not count
    expect(ghost.isConnected).toBe(true);
    animationEnd(ghost);
    expect(ghost.isConnected).toBe(false);
  });

  it("goes anyway when animationend never comes", () => {
    vi.useFakeTimers();
    withAnimations();
    render(<Host />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(document.querySelectorAll(".backdrop")).toHaveLength(1);
    act(() => void vi.advanceTimersByTime(400));
    expect(document.querySelectorAll(".backdrop")).toHaveLength(0);
  });

  it("with nothing to animate the dialog is simply gone", () => {
    render(<Host />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(document.querySelectorAll(".backdrop")).toHaveLength(0);
  });

  it("a development remount (StrictMode) leaves no copy behind", async () => {
    withAnimations();
    const { StrictMode } = await import("react");
    render(
      <StrictMode>
        <Dialog title="Hello" onClose={() => undefined}>
          <Button>Ok</Button>
        </Dialog>
      </StrictMode>,
    );
    expect(document.querySelectorAll(".backdrop")).toHaveLength(1);
  });
});

describe("Dialog scrim", () => {
  const press = (el: Element, up: Element) => {
    fireEvent.mouseDown(el);
    fireEvent.mouseUp(up);
    fireEvent.click(up);
  };

  it("a form dialog keeps what was typed when the scrim is clicked", () => {
    const onClose = vi.fn();
    render(<Dialog title="Form" onClose={onClose}><input aria-label="Name" /></Dialog>);
    const scrim = screen.getByRole("dialog").parentElement as Element;
    press(scrim, scrim);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("an alert dialog closes only when the press and the release are both on the scrim", () => {
    const onClose = vi.fn();
    render(<Dialog title="Sure?" role="alertdialog" onClose={onClose}><Button>Cancel</Button></Dialog>);
    const box = screen.getByRole("alertdialog");
    const scrim = box.parentElement as Element;
    press(box, scrim); // a drag from inside the box
    press(scrim, box); // a click inside the box
    expect(onClose).not.toHaveBeenCalled();
    press(scrim, scrim);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("Dialog: Escape at the level of the page", () => {
  it("closes an open dialog with focus on the page, once", () => {
    const onClose = vi.fn();
    render(
      <Dialog title="Hello" onClose={onClose}>
        <input aria-label="Name" />
      </Dialog>,
    );
    (document.activeElement as HTMLElement).blur();
    expect(document.activeElement).toBe(document.body);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    onClose.mockClear();
    fireEvent.keyDown(screen.getByLabelText("Name"), { key: "Escape" }); // from inside: still once
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("stops listening when it is closed, and a key other than Escape does nothing", () => {
    const onClose = vi.fn();
    const { unmount } = render(<Dialog title="Hello" onClose={onClose}><input aria-label="Name" /></Dialog>);
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(onClose).not.toHaveBeenCalled();
    unmount();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("an Escape that a menu inside took closes the menu only; the next one closes the dialog", () => {
    const onClose = vi.fn();
    render(
      <Dialog title="Hello" onClose={onClose}>
        <Menu label="Actions" defaultOpen>
          <MenuItem onSelect={() => {}}>One</MenuItem>
        </Menu>
      </Dialog>,
    );
    const item = screen.getByRole("menuitem", { name: "One" });
    item.focus();
    fireEvent.keyDown(item, { key: "Escape" });
    expect(screen.getByRole("button", { name: "Actions" }).getAttribute("aria-expanded")).toBe("false");
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("with two dialogs open only the topmost closes", () => {
    const below = vi.fn();
    const above = vi.fn();
    render(
      <>
        <Dialog title="Below" onClose={below}><p>a</p></Dialog>
        <Dialog title="Above" onClose={above}><p>b</p></Dialog>
      </>,
    );
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(above).toHaveBeenCalledTimes(1);
    expect(below).not.toHaveBeenCalled();
  });
});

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
  it("the scrim and the dialog sit above the top bar, the chat button, the inspector and its sheet", () => {
    const modal = zOf(".backdrop");
    for (const other of [".topbar", ".skip", ".chat-open", ".inspector-slot", ".inspector-slot--sheet"]) expect(modal, other).toBeGreaterThan(zOf(other));
    expect(zOf(".topbar")).toBeGreaterThan(zOf(".inspector-slot"));
  });
  it("there is no other literal z-index in the app's stylesheets than the layers and the card's menu button", () => {
    const literals = [...css.matchAll(/z-index:\s*(\d+)/g)].map((m) => m[1]);
    expect(literals).toEqual(["1"]); // .dcard__menu, inside its own card
  });
});
