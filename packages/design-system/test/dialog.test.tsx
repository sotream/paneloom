import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { StrictMode, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, Dialog, DialogFooter, FileDrop, FormField, Menu, MenuItem, Notice, PlugZapIcon, TextField, TokenValue, type DialogType } from "../src/index.js";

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
  document.querySelectorAll('.pl-dialog__scrim[data-state="closed"]').forEach((e) => e.remove());
});

const press = (el: Element, up: Element) => {
  fireEvent.mouseDown(el);
  fireEvent.mouseUp(up);
  fireEvent.click(up);
};
const scrimOf = () => document.querySelector(".pl-dialog__scrim") as HTMLElement;
const boxOf = () => document.querySelector(".pl-dialog") as HTMLElement;

/** One dialog of each type with the footer the designer drew. */
function Typed({ type, onClose = () => undefined, dirty }: { type: DialogType; onClose?: () => void; dirty?: boolean }) {
  switch (type) {
    case "confirm":
      return (
        <Dialog type="confirm" title="Send sample values to api.example.test?" describedBy="d" onClose={onClose}>
          <p id="d">Sample values will be sent to api.example.test.</p>
          <DialogFooter>
            <Button>Cancel</Button>
            <Button variant="primary">Turn on</Button>
          </DialogFooter>
        </Dialog>
      );
    case "danger":
      return (
        <Dialog type="danger" title="Delete “Q3 sales”?" describedBy="d" onClose={onClose}>
          <p id="d">This removes <strong>Q3 sales</strong> and its history. This can’t be undone.</p>
          <DialogFooter>
            <Button>Cancel</Button>
            <Button variant="danger">Delete dashboard</Button>
          </DialogFooter>
        </Dialog>
      );
    case "connect":
      return (
        <Dialog type="connect" title="Connect PostgreSQL" onClose={onClose} dirty={dirty}>
          <form>
            <FormField label="Name">{(c) => <TextField {...c} />}</FormField>
            <DialogFooter start={<Button variant="ghost" icon={<PlugZapIcon />}>Test connection</Button>}>
              <Button>Cancel</Button>
              <Button variant="primary" type="submit">Connect</Button>
            </DialogFooter>
          </form>
        </Dialog>
      );
    case "upload":
      return (
        <Dialog type="upload" title="Upload CSV" onClose={onClose} dirty={dirty}>
          <form>
            <FormField label="File">{(c) => <FileDrop {...c} onFiles={() => undefined} />}</FormField>
            <DialogFooter>
              <Button>Cancel</Button>
              <Button variant="primary" type="submit">Upload</Button>
            </DialogFooter>
          </form>
        </Dialog>
      );
    case "token":
      return (
        <Dialog type="token" title="Access token created" describedBy="d">
          <p id="d">Copy it now.</p>
          <TokenValue value="pnl_example0000" copyable meta="Role: editor · expires in 90 days" />
          <DialogFooter>
            <Button variant="primary">Done</Button>
          </DialogFooter>
        </Dialog>
      );
  }
}

describe("Dialog: roles and names", () => {
  const roles: [DialogType, string][] = [["confirm", "alertdialog"], ["danger", "alertdialog"], ["connect", "dialog"], ["upload", "dialog"], ["token", "dialog"]];
  for (const [type, role] of roles) {
    it(`${type} is a ${role}, modal, named by its title`, () => {
      render(<Typed type={type} />);
      const d = screen.getByRole(role);
      expect(d.getAttribute("aria-modal")).toBe("true");
      expect(d.getAttribute("tabindex")).toBe("-1");
      const title = screen.getByRole("heading", { level: 2 });
      expect(d.getAttribute("aria-labelledby")).toBe(title.id);
      expect(title.className).toBe("pl-dialog__title pl-t-title");
      expect(screen.getByRole(role, { name: title.textContent ?? "" })).toBe(d);
    });
  }

  it("aria-describedby names the text that explains the dialog, and is absent when not given", () => {
    const { unmount } = render(<Typed type="danger" />);
    expect(boxOf().getAttribute("aria-describedby")).toBe("d");
    expect(document.getElementById("d")?.textContent).toBe("This removes Q3 sales and its history. This can’t be undone.");
    unmount();
    render(<Typed type="connect" />);
    expect(boxOf().hasAttribute("aria-describedby")).toBe(false);
  });

  it('a confirm dialog that asks nothing is role="dialog"', () => {
    render(<Dialog type="confirm" role="dialog" title="Version history" onClose={() => undefined}><p>List</p></Dialog>);
    expect(screen.getByRole("dialog", { name: "Version history" })).toBeTruthy();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("the width class: form types are wide, the others are not; the type is on the box", () => {
    for (const [type, wide] of [["confirm", false], ["danger", false], ["token", false], ["connect", true], ["upload", true]] as const) {
      const { unmount } = render(<Typed type={type} />);
      expect(boxOf().classList.contains("pl-dialog--wide"), type).toBe(wide);
      expect(boxOf().getAttribute("data-type")).toBe(type);
      unmount();
    }
  });

  it("the scrim is the parent of the box", () => {
    render(<Typed type="danger" />);
    expect(boxOf().parentElement).toBe(scrimOf());
  });
});

describe("Dialog: the Close button", () => {
  it("is an IconButton named Close with the x icon, in the header after the title, and calls onClose once", async () => {
    const onClose = vi.fn();
    render(<Typed type="connect" onClose={onClose} />);
    const close = screen.getByRole("button", { name: "Close" });
    expect(close.className).toContain("pl-icon-button");
    expect(close.querySelector("svg")?.getAttribute("class")).toContain("lucide-x");
    expect(close.closest(".pl-dialog__header")?.firstElementChild?.tagName).toBe("H2");
    await userEvent.setup().click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  for (const type of ["confirm", "danger", "connect", "upload"] as const) {
    it(`${type} has one`, () => {
      render(<Typed type={type} />);
      expect(screen.getAllByRole("button", { name: "Close" })).toHaveLength(1);
    });
  }

  it("token has none: no button named Close and no x icon", () => {
    render(<Typed type="token" />);
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    expect(boxOf().querySelector(".lucide-x")).toBeNull();
  });
});

describe("Dialog: initial focus", () => {
  it("danger: Cancel, not Close and not the danger button", () => {
    render(<Typed type="danger" />);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
  });
  it("confirm: Cancel", () => {
    render(<Typed type="confirm" />);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
  });
  it("connect: Test connection is a ghost button with the plug-zap icon before its label", () => {
    render(<Typed type="connect" />);
    const b = screen.getByRole("button", { name: "Test connection" });
    expect(b.className).toContain("pl-button--ghost");
    expect(b.firstElementChild?.tagName.toLowerCase()).toBe("svg");
  });

  it("connect: the first field, not Close", () => {
    render(<Typed type="connect" />);
    expect(document.activeElement).toBe(screen.getByLabelText("Name"));
  });
  it("upload: the file control", () => {
    render(<Typed type="upload" />);
    expect((document.activeElement as HTMLInputElement).type).toBe("file");
  });
  it("token with Copy: Copy", () => {
    render(<Typed type="token" />);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Copy" }));
  });
  it("token with no Copy: Done", () => {
    render(
      <Dialog type="token" title="Access token created">
        <TokenValue value="pnl_example0000" />
        <DialogFooter><Button variant="primary">Done</Button></DialogFooter>
      </Dialog>,
    );
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Done" }));
  });
  it("a confirm dialog with no footer: the Close button", () => {
    render(<Dialog type="confirm" role="dialog" title="Version history" onClose={() => undefined}><p>List</p></Dialog>);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
  });
  it("data-autofocus wins over the rule of the type", () => {
    render(
      <Dialog type="danger" title="Sure?" onClose={() => undefined}>
        <DialogFooter>
          <Button>Cancel</Button>
          <Button variant="danger" data-autofocus>Delete</Button>
        </DialogFooter>
      </Dialog>,
    );
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Delete" }));
  });
  it("a dialog with nothing to focus but Close focuses it; with nothing at all, the box", () => {
    render(<Dialog type="connect" title="Form" onClose={() => undefined}><p>text</p></Dialog>);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
    cleanup();
    render(<Dialog type="token" title="Token"><p>text</p></Dialog>);
    expect(document.activeElement).toBe(boxOf());
  });
});

describe("Dialog: Escape", () => {
  for (const type of ["confirm", "danger", "connect", "upload"] as const) {
    it(`${type}: closes once, with focus inside and with focus on the page`, () => {
      const onClose = vi.fn();
      render(<Typed type={type} onClose={onClose} />);
      fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
      expect(onClose).toHaveBeenCalledTimes(1);
      onClose.mockClear();
      (document.activeElement as HTMLElement).blur();
      expect(document.activeElement).toBe(document.body);
      fireEvent.keyDown(document.body, { key: "Escape" });
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  }

  it("token: Escape does nothing (it stays open)", () => {
    render(<Typed type="token" />);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.getByRole("dialog", { name: "Access token created" })).toBeTruthy();
  });

  it("another key does nothing, and nothing is heard after unmount", () => {
    const onClose = vi.fn();
    const { unmount } = render(<Typed type="danger" onClose={onClose} />);
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(onClose).not.toHaveBeenCalled();
    unmount();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("an Escape that a menu inside took closes the menu only; the next one closes the dialog", () => {
    const onClose = vi.fn();
    render(
      <Dialog type="connect" title="Hello" onClose={onClose}>
        <Menu label="Actions" defaultOpen>
          <MenuItem onSelect={() => undefined}>One</MenuItem>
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
        <Dialog type="danger" title="Below" onClose={below}><p>a</p></Dialog>
        <Dialog type="danger" title="Above" onClose={above}><p>b</p></Dialog>
      </>,
    );
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(above).toHaveBeenCalledTimes(1);
    expect(below).not.toHaveBeenCalled();
  });

  it("a token dialog on top of a confirm one: Escape closes neither the token nor, through it, the one below", () => {
    const below = vi.fn();
    render(
      <>
        <Dialog type="danger" title="Below" onClose={below}><p>a</p></Dialog>
        <Dialog type="token" title="Above"><p>b</p></Dialog>
      </>,
    );
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(below).not.toHaveBeenCalled();
  });
});

describe("Dialog: the scrim", () => {
  for (const type of ["confirm", "danger"] as const) {
    it(`${type} closes on a click on the scrim`, () => {
      const onClose = vi.fn();
      render(<Typed type={type} onClose={onClose} />);
      press(scrimOf(), scrimOf());
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  }

  for (const type of ["connect", "upload"] as const) {
    it(`${type} closes on the scrim while pristine and not once dirty (Escape, Close and Cancel still close)`, () => {
      const onClose = vi.fn();
      const { rerender } = render(<Typed type={type} onClose={onClose} dirty={false} />);
      press(scrimOf(), scrimOf());
      expect(onClose).toHaveBeenCalledTimes(1);
      onClose.mockClear();
      rerender(<Typed type={type} onClose={onClose} dirty />);
      press(scrimOf(), scrimOf());
      expect(onClose).not.toHaveBeenCalled();
      expect(boxOf()).toBeTruthy();
      fireEvent.keyDown(document.body, { key: "Escape" });
      expect(onClose).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(onClose).toHaveBeenCalledTimes(2);
    });
  }

  it("a form with no `dirty` given counts as pristine", () => {
    const onClose = vi.fn();
    render(<Typed type="connect" onClose={onClose} />);
    press(scrimOf(), scrimOf());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("token never closes on the scrim", () => {
    render(<Typed type="token" />);
    press(scrimOf(), scrimOf());
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("only a click closes: a drag from the box to the scrim, and a click inside the box, do not", () => {
    const onClose = vi.fn();
    render(<Typed type="danger" onClose={onClose} />);
    press(boxOf(), scrimOf()); // a drag from inside the box that ends on the scrim
    press(scrimOf(), boxOf()); // a click inside the box
    expect(onClose).not.toHaveBeenCalled();
    press(scrimOf(), scrimOf());
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("Dialog: focus stays and returns", () => {
  function Host({ type = "danger" as DialogType }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Open</Button>
        {open && (type === "danger" ? (
          <Dialog type="danger" title="Sure?" onClose={() => setOpen(false)}>
            <DialogFooter>
              <Button onClick={() => setOpen(false)}>Cancel</Button>
              <Button variant="danger">Delete</Button>
            </DialogFooter>
          </Dialog>
        ) : null)}
      </>
    );
  }

  it("focus returns to the opener at once on close", () => {
    render(<Host />);
    const opener = screen.getByRole("button", { name: "Open" });
    opener.focus();
    fireEvent.click(opener);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(document.activeElement).toBe(opener);
  });

  it("Tab on the last control goes to the first; Shift+Tab on the first goes to the last", async () => {
    const user = userEvent.setup();
    render(<Typed type="danger" />);
    const close = screen.getByRole("button", { name: "Close" });
    const del = screen.getByRole("button", { name: "Delete dashboard" });
    del.focus();
    await user.tab();
    expect(document.activeElement).toBe(close);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(del);
  });

  it("an element behind the dialog is not reachable by Tab", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">behind</button>
        <Typed type="danger" />
      </>,
    );
    for (let i = 0; i < 6; i++) {
      await user.tab();
      expect(screen.getByRole("button", { name: "behind" })).not.toBe(document.activeElement);
    }
  });
});

describe("Dialog: footer", () => {
  it("Cancel is before the main action in the DOM, in one right-aligned row", () => {
    render(<Typed type="danger" />);
    const buttons = [...boxOf().querySelectorAll(".pl-dialog__footer > button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Cancel", "Delete dashboard"]);
    expect(buttons[0]?.className).toContain("pl-button--secondary");
    expect(buttons[1]?.className).toContain("pl-button--danger");
    expect(buttons.every((b) => b.className.includes("pl-button--m"))).toBe(true);
  });

  it("a confirm footer is Cancel then the primary action", () => {
    render(<Typed type="confirm" />);
    const buttons = [...boxOf().querySelectorAll(".pl-dialog__footer > button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Cancel", "Turn on"]);
    expect(buttons[1]?.className).toContain("pl-button--primary");
  });

  it("the start slot is first, in its own element, before the right-hand buttons", () => {
    render(<Typed type="connect" />);
    const footer = boxOf().querySelector(".pl-dialog__footer") as HTMLElement;
    expect([...footer.children].map((c) => c.textContent)).toEqual(["Test connection", "Cancel", "Connect"]);
    expect(footer.firstElementChild?.className).toBe("pl-dialog__start");
    expect(footer.querySelector(".pl-dialog__start button")?.className).toContain("pl-button--ghost");
    expect(screen.getByRole("button", { name: "Connect" }).getAttribute("type")).toBe("submit");
  });

  it("a footer without a start slot has no empty slot element", () => {
    render(<Typed type="danger" />);
    expect(boxOf().querySelector(".pl-dialog__start")).toBeNull();
  });

  it("the token footer has one button, primary", () => {
    render(<Typed type="token" />);
    const buttons = [...boxOf().querySelectorAll(".pl-dialog__footer button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Done"]);
    expect(buttons[0]?.className).toContain("pl-button--primary");
  });

  it("a form that is the child of the box keeps the footer inside it", () => {
    render(<Typed type="connect" />);
    expect(boxOf().querySelector(":scope > form > .pl-dialog__footer")).toBeTruthy();
  });

  it("a Notice in a dialog is a block of the box like any other", () => {
    render(
      <Dialog type="danger" title="Delete" onClose={() => undefined}>
        <p>Text.</p>
        <Notice tone="error">Could not delete.</Notice>
        <DialogFooter><Button>Cancel</Button></DialogFooter>
      </Dialog>,
    );
    expect(screen.getByRole("alert").parentElement).toBe(boxOf());
  });
});

describe("TokenValue", () => {
  it("shows the value once in the DOM, as the text of the row, and in no attribute", () => {
    render(<Typed type="token" />);
    const html = document.body.innerHTML;
    expect(html.split("pnl_example0000")).toHaveLength(2);
    expect(boxOf().querySelector(".pl-token__value")?.textContent).toBe("pnl_example0000");
    expect(boxOf().querySelector(".pl-token__value")?.tagName).toBe("CODE");
    expect(boxOf().querySelector(".pl-token__value")?.className).toContain("pl-t-code");
  });

  it("is gone from the DOM after the dialog is", () => {
    const { unmount } = render(<Typed type="token" />);
    unmount();
    expect(document.body.innerHTML).not.toContain("pnl_example0000");
  });

  it("Copy puts the full value on the clipboard and says Copied", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<Typed type="token" />);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true }); // after setup: user-event installs its own stub
    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(writeText).toHaveBeenCalledWith("pnl_example0000");
    expect((await screen.findAllByRole("status")).some((s) => s.textContent === "Copied")).toBe(true);
    expect(document.body.innerHTML.split("pnl_example0000")).toHaveLength(2);
  });

  it("has no Copy button unless copyable, and shows the meta line under the row", () => {
    const { container, rerender } = render(<TokenValue value="v" meta="Role: editor · expires in 90 days" />);
    expect(container.querySelector("button")).toBeNull();
    expect(container.querySelector(".pl-token__meta")?.textContent).toBe("Role: editor · expires in 90 days");
    expect(container.querySelector(".pl-token__meta")?.className).toContain("pl-t-label");
    rerender(<TokenValue value="v" />);
    expect(container.querySelector(".pl-token__meta")).toBeNull();
  });
});

describe("Dialog: the exit", () => {
  function Host() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Open</Button>
        {open && (
          <Dialog type="connect" title="Hello" onClose={() => setOpen(false)}>
            <input aria-label="Name" defaultValue="x" />
            <DialogFooter><Button onClick={() => setOpen(false)}>Cancel</Button></DialogFooter>
          </Dialog>
        )}
      </>
    );
  }
  const ghosts = () => document.querySelectorAll<HTMLElement>('.pl-dialog__scrim[data-state="closed"]');

  it("a closed, inert, hidden copy stays until its animation ends; the dialog and focus are back at once", () => {
    withAnimations();
    render(<Host />);
    const opener = screen.getByRole("button", { name: "Open" });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "typed" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull(); // not exposed: the copy is hidden
    expect(ghosts()).toHaveLength(1);
    const ghost = ghosts()[0]!;
    expect(ghost.getAttribute("aria-hidden")).toBe("true");
    expect(ghost.hasAttribute("inert")).toBe(true);
    expect(ghost.querySelector("h2")?.textContent).toBe("Hello");
    expect((ghost.querySelector("input") as HTMLInputElement).value).toBe("typed");
    expect(document.activeElement).toBe(opener); // focus returns at once, not after the fade
    animationEnd(ghost.querySelector(".pl-dialog")!); // a child's animation does not count
    expect(ghost.isConnected).toBe(true);
    animationEnd(ghost);
    expect(ghost.isConnected).toBe(false);
  });

  it("goes anyway when animationend never comes", () => {
    vi.useFakeTimers();
    withAnimations();
    render(<Host />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(document.querySelectorAll(".pl-dialog__scrim")).toHaveLength(1);
    act(() => void vi.advanceTimersByTime(400));
    expect(document.querySelectorAll(".pl-dialog__scrim")).toHaveLength(0);
  });

  it("with nothing to animate the dialog is simply gone", () => {
    render(<Host />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(document.querySelectorAll(".pl-dialog__scrim")).toHaveLength(0);
  });

  it("a development remount (StrictMode) leaves no copy behind", () => {
    withAnimations();
    render(
      <StrictMode>
        <Dialog type="danger" title="Hello" onClose={() => undefined}>
          <Button>Ok</Button>
        </Dialog>
      </StrictMode>,
    );
    expect(document.querySelectorAll(".pl-dialog__scrim")).toHaveLength(1);
    expect(ghosts()).toHaveLength(0);
  });

  it("a closed copy is not counted as open: Escape goes to the live dialog, not the copy", () => {
    withAnimations();
    const above = vi.fn();
    const { rerender } = render(
      <>
        <Dialog type="danger" title="Below" onClose={() => undefined}><p>a</p></Dialog>
        <Dialog key="b" type="danger" title="Above" onClose={above}><p>b</p></Dialog>
      </>,
    );
    rerender(<Dialog type="danger" title="Below" onClose={() => undefined}><p>a</p></Dialog>);
    expect(ghosts().length).toBeGreaterThan(0);
    // the dialog that stays is the one under the copy: it is the topmost open one
    const live = vi.fn();
    rerender(<Dialog type="danger" title="Below" onClose={live}><p>a</p></Dialog>);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(live).toHaveBeenCalledTimes(1);
    expect(above).not.toHaveBeenCalled();
  });
});

describe("Dialog: the type of onClose", () => {
  it("token does not accept onClose (a type error), every other type requires it", () => {
    // checked by `tsc` (pnpm check): an unused @ts-expect-error is an error
    const bad = [
      // @ts-expect-error token has no onClose
      <Dialog key="1" type="token" title="t" onClose={() => undefined}>x</Dialog>,
      // @ts-expect-error danger requires onClose
      <Dialog key="2" type="danger" title="t">x</Dialog>,
      // @ts-expect-error only a form has `dirty`
      <Dialog key="3" type="danger" title="t" onClose={() => undefined} dirty>x</Dialog>,
      // @ts-expect-error only confirm takes a role, and only "dialog"
      <Dialog key="4" type="connect" title="t" onClose={() => undefined} role="dialog">x</Dialog>,
    ];
    expect(bad).toHaveLength(4);
  });
});

describe("Dialog type currency", () => {
  it("is a 440 dialog, focus on the data-autofocus trigger, the scrim closes it only while not dirty, Escape closes it", () => {
    const onClose = vi.fn();
    const Box = ({ dirty }: { dirty: boolean }) => (
      <Dialog type="currency" title="Currency of “Orders”" dirty={dirty} onClose={onClose}>
        <form>
          <button type="button" data-autofocus>
            trigger
          </button>
          <input aria-label="other" />
        </form>
      </Dialog>
    );
    const { rerender } = render(<Box dirty={true} />);
    expect(boxOf().getAttribute("role")).toBe("dialog");
    expect(boxOf().getAttribute("aria-modal")).toBe("true");
    expect(boxOf().className).not.toContain("pl-dialog--wide");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "trigger" }));
    press(scrimOf(), scrimOf());
    expect(onClose).not.toHaveBeenCalled();
    rerender(<Box dirty={false} />);
    press(scrimOf(), scrimOf());
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe("Dialog, a button disabled while its request runs", () => {
  it("keeps focus inside the dialog and gives it back to the button", async () => {
    function Refused() {
      const [busy, setBusy] = useState(false);
      return (
        <Dialog type="confirm" title="Remove?" onClose={() => {}}>
          <DialogFooter>
            <Button disabled={busy} onClick={() => setBusy(true)}>Remove</Button>
          </DialogFooter>
          <button onClick={() => setBusy(false)}>refuse</button>
        </Dialog>
      );
    }
    render(<Refused />);
    const remove = screen.getByRole("button", { name: "Remove" });
    await userEvent.click(remove);
    expect(document.activeElement).toBe(screen.getByRole("alertdialog"));
    fireEvent.click(screen.getByRole("button", { name: "refuse" }));
    expect(document.activeElement).toBe(remove);
  });
});
