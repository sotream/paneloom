import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Combobox,
  ComboboxMenu,
  ComboboxOption,
  CopyIcon,
  Dialog,
  DialogBody,
  DialogFooter,
  GrantRow,
  KeyRoundIcon,
  LevelSelect,
  LockIcon,
  MenuMessage,
  MenuSection,
  RadioOption,
  SearchIcon,
  UserIcon,
  UsersIcon,
  type Level,
} from "../src/index.js";

afterEach(cleanup);

describe("access icons", () => {
  it("are 16 px, pl-icon, aria-hidden, and take a size", () => {
    for (const I of [SearchIcon, UserIcon, UsersIcon, KeyRoundIcon, LockIcon, CopyIcon]) {
      const { container, unmount } = render(<I />);
      const svg = container.querySelector("svg")!;
      expect(svg.getAttribute("width")).toBe("16");
      expect(svg.getAttribute("class")).toContain("pl-icon");
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      unmount();
    }
    const { container } = render(<LockIcon size={12} />);
    expect(container.querySelector("svg")!.getAttribute("width")).toBe("12");
  });
});

describe("RadioOption", () => {
  function Group({ onChange = () => undefined, disabled = false }: { onChange?: (v: string) => void; disabled?: boolean }) {
    const [v, setV] = useState("a");
    return (
      <fieldset>
        <legend>Who</legend>
        <RadioOption name="g" value="a" checked={v === "a"} onChange={(x) => (setV(x), onChange(x))} label="First" description="About first" />
        <RadioOption name="g" value="b" checked={v === "b"} onChange={(x) => (setV(x), onChange(x))} label="Second" description="About second" disabled={disabled} />
      </fieldset>
    );
  }
  it("is a native radio described by its description", () => {
    render(<Group />);
    const first = screen.getByRole("radio", { name: /First/ });
    expect(first.tagName).toBe("INPUT");
    expect(first.getAttribute("type")).toBe("radio");
    expect(screen.getByRole("radio", { name: /First/ })).toHaveProperty("checked", true);
    expect(first.getAttribute("aria-describedby")).toBe(screen.getByText("About first").id);
  });
  it("a click on an option reports its value once", () => {
    const onChange = vi.fn();
    render(<Group onChange={onChange} />);
    fireEvent.click(screen.getByRole("radio", { name: /Second/ }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("b");
  });
  it("a disabled option does nothing and keeps its description", () => {
    const onChange = vi.fn();
    render(<Group onChange={onChange} disabled />);
    const second = screen.getByRole("radio", { name: /Second/ });
    expect(second).toHaveProperty("disabled", true);
    fireEvent.click(second);
    fireEvent.click(screen.getByText("Second"));
    expect(onChange).not.toHaveBeenCalled();
    expect(second.getAttribute("aria-describedby")).toBe(screen.getByText("About second").id);
  });
});

describe("MenuSection and MenuMessage", () => {
  it("a section is a group named by its label; messages are not options", () => {
    render(
      <div role="listbox" aria-label="x">
        <MenuSection label="People">
          <div role="option" aria-selected="false">Finn</div>
        </MenuSection>
        <MenuMessage kind="empty">No people match “xyz”.</MenuMessage>
        <MenuMessage kind="loading">Searching…</MenuMessage>
      </div>,
    );
    expect(screen.getByRole("group", { name: "People" })).toBeTruthy();
    expect(screen.getAllByRole("option")).toHaveLength(1);
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("Searching…");
    expect(status.querySelector("svg.pl-spinner")).not.toBeNull();
    expect(screen.getByText("No people match “xyz”.").closest("[role=status]")).toBeNull();
  });
});

describe("Combobox", () => {
  function Box({ chosen = () => undefined, onClose = () => undefined }: { chosen?: (s: string) => void; onClose?: () => void }) {
    const [value, setValue] = useState("");
    const [open, setOpen] = useState(true);
    return (
      <Dialog type="share" title="T" onClose={onClose}>
        <DialogBody>
          <Combobox label="Add people or groups" placeholder="Search by name, or type a group" value={value} onValueChange={(v) => (setValue(v), setOpen(true))} open={open} onOpenChange={setOpen}>
            <ComboboxMenu>
              <MenuSection label="People">
                <ComboboxOption onSelect={() => chosen("finn")}>Finn Larsen</ComboboxOption>
                <ComboboxOption onSelect={() => chosen("fiona")}>Fiona Chen</ComboboxOption>
              </MenuSection>
              <MenuSection label="Groups">
                <ComboboxOption onSelect={() => chosen("finance")}>finance</ComboboxOption>
                <ComboboxOption onSelect={() => chosen("add")}>Add group “fin”</ComboboxOption>
              </MenuSection>
            </ComboboxMenu>
          </Combobox>
        </DialogBody>
      </Dialog>
    );
  }
  const field = () => screen.getByRole("combobox", { name: "Add people or groups" });
  it("is a combobox with a listbox of four options in two groups", () => {
    render(<Box />);
    expect(field().getAttribute("aria-expanded")).toBe("true");
    expect(field().getAttribute("aria-autocomplete")).toBe("list");
    const list = screen.getByRole("listbox");
    expect(field().getAttribute("aria-controls")).toBe(list.id);
    expect(within(list).getAllByRole("option")).toHaveLength(4);
    expect(screen.getAllByRole("group")).toHaveLength(2);
  });
  it("ArrowDown twice makes Fiona active through aria-activedescendant while focus stays", () => {
    render(<Box />);
    field().focus();
    fireEvent.keyDown(field(), { key: "ArrowDown" });
    fireEvent.keyDown(field(), { key: "ArrowDown" });
    expect(field().getAttribute("aria-activedescendant")).toBe(screen.getByRole("option", { name: "Fiona Chen" }).id);
    expect(document.activeElement).toBe(field());
    fireEvent.keyDown(field(), { key: "ArrowUp" });
    fireEvent.keyDown(field(), { key: "ArrowUp" });
    expect(field().getAttribute("aria-activedescendant")).toBe(screen.getByRole("option", { name: "Add group “fin”" }).id);
  });
  it("Enter chooses the active option, a click chooses an option, focus stays in the field", () => {
    const chosen = vi.fn();
    render(<Box chosen={chosen} />);
    field().focus();
    fireEvent.keyDown(field(), { key: "ArrowDown" });
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(chosen).toHaveBeenLastCalledWith("finn");
    fireEvent.click(screen.getByRole("option", { name: "finance" }));
    expect(chosen).toHaveBeenLastCalledWith("finance");
    expect(document.activeElement).toBe(field());
  });
  it("the first Escape closes the menu and keeps the dialog, the second is the dialog's", () => {
    const onClose = vi.fn();
    render(<Box onClose={onClose} />);
    field().focus();
    fireEvent.keyDown(field(), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(field().getAttribute("aria-expanded")).toBe("false");
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(field(), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("LevelSelect", () => {
  function Select({ initial = "view", onChange = () => undefined, onClose = () => undefined, disabled = false }: { initial?: Level; onChange?: (v: Level) => void; onClose?: () => void; disabled?: boolean }) {
    const [v, setV] = useState<Level>(initial);
    return (
      <Dialog type="share" title="T" onClose={onClose}>
        <DialogBody>
          <LevelSelect label="Level for Finn Larsen" value={v} onChange={(x) => (setV(x), onChange(x))} disabled={disabled} />
        </DialogBody>
      </Dialog>
    );
  }
  const button = () => screen.getByRole("button", { name: /^Level for Finn Larsen/ });
  it("opens on the current option with a check mark", () => {
    render(<Select initial="edit" />);
    expect(button().textContent).toBe("Can edit");
    expect(button().getAttribute("aria-haspopup")).toBe("listbox");
    fireEvent.click(button());
    const options = screen.getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["Can view", "Can edit", "Can manage"]);
    expect(options[1]!.getAttribute("aria-selected")).toBe("true");
    expect(options[1]!.querySelector("svg")).not.toBeNull();
    expect(options[0]!.querySelector("svg")).toBeNull();
    expect(document.activeElement).toBe(options[1]);
    expect(button().getAttribute("aria-expanded")).toBe("true");
  });
  it("describes Can manage as Can edit and share", () => {
    render(<Select />);
    fireEvent.click(button());
    const manage = screen.getByRole("option", { name: /Can manage/ });
    expect(document.getElementById(manage.getAttribute("aria-describedby")!)!.textContent).toBe("Can edit and share");
    expect(screen.getByRole("option", { name: "Can view" }).getAttribute("aria-describedby")).toBeNull();
  });
  it("ArrowDown, ArrowDown, Enter chooses Can edit once and returns focus to the button", () => {
    const onChange = vi.fn();
    render(<Select onChange={onChange} />);
    button().focus();
    fireEvent.keyDown(button(), { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getByRole("option", { name: "Can view" }));
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    fireEvent.keyDown(document.activeElement!, { key: "Enter" });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("edit");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(button());
  });
  it("Home and End go to the ends, the arrows do not wrap", () => {
    render(<Select initial="edit" />);
    fireEvent.click(button());
    fireEvent.keyDown(document.activeElement!, { key: "End" });
    expect(document.activeElement).toBe(screen.getByRole("option", { name: /Can manage/ }));
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getByRole("option", { name: /Can manage/ }));
    fireEvent.keyDown(document.activeElement!, { key: "Home" });
    fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" });
    expect(document.activeElement).toBe(screen.getByRole("option", { name: "Can view" }));
  });
  it("Escape closes the list without a change and the dialog stays", () => {
    const onChange = vi.fn();
    const onClose = vi.fn();
    render(<Select onChange={onChange} onClose={onClose} />);
    fireEvent.click(button());
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(button());
    expect(onChange).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
  it("choosing the current option calls nothing; a click outside closes; Tab closes", () => {
    const onChange = vi.fn();
    render(<Select onChange={onChange} />);
    fireEvent.click(button());
    fireEvent.click(screen.getByRole("option", { name: "Can view" }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(button());
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("listbox")).toBeNull();
    fireEvent.click(button());
    fireEvent.keyDown(document.activeElement!, { key: "Tab" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
  it("a disabled select opens nothing", () => {
    const onChange = vi.fn();
    render(<Select onChange={onChange} disabled />);
    fireEvent.click(button());
    fireEvent.keyDown(button(), { key: "ArrowDown" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(button().getAttribute("aria-disabled")).toBe("true");
  });
});

describe("GrantRow", () => {
  it("the three variants for a person", () => {
    const { unmount } = render(
      <div role="list">
        <GrantRow kind="user" name="Finn Larsen" variant="owner" />
      </div>,
    );
    expect(screen.getByText("Owner")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    unmount();
    render(<GrantRow kind="user" name="Finn Larsen" variant="grant" level="edit" onLevel={() => undefined} onRevoke={() => undefined} />);
    expect(screen.getByRole("button", { name: /^Level for Finn Larsen/ }).textContent).toBe("Can edit");
    expect(screen.getByRole("button", { name: "Remove Finn Larsen" })).toBeTruthy();
    cleanup();
    render(<GrantRow kind="user" name="Finn Larsen" variant="self" level="manage" />);
    expect(screen.getByText("Can manage")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("a row is a listitem; the kinds have aria-hidden icons; a caption is under the name", () => {
    render(
      <div role="list">
        <GrantRow kind="group" name="finance" caption="Group" variant="grant" level="view" onLevel={() => undefined} onRevoke={() => undefined} />
        <GrantRow kind="token" name="CI exports" caption="API token" variant="self" level="view" onRevoke={() => undefined} />
      </div>,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    for (const svg of document.querySelectorAll(".pl-grant-row__icon svg")) expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText("Group").className).toContain("pl-grant-row__caption");
    // a token for a caller who may not change it: the level as text, with Remove
    expect(document.querySelector(".pl-grant-row__word")!.textContent).toBe("Can view");
    expect(screen.getByRole("button", { name: "Remove CI exports" })).toBeTruthy();
  });
  it("a source row has Remove and no select; busy disables both", () => {
    const onRevoke = vi.fn();
    const { rerender } = render(<GrantRow kind="user" name="Fiona" variant="grant" onRevoke={onRevoke} />);
    expect(screen.queryByRole("button", { name: /Level for/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Remove Fiona" }));
    expect(onRevoke).toHaveBeenCalledTimes(1);
    rerender(<GrantRow kind="user" name="Fiona" variant="grant" level="view" onLevel={() => undefined} onRevoke={onRevoke} busy />);
    expect(screen.getByRole("button", { name: "Remove Fiona" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: /^Level for Fiona/ }).getAttribute("aria-disabled")).toBe("true");
  });
});

describe("Dialog type share", () => {
  const open = (onClose = () => undefined) =>
    render(
      <Dialog type="share" title="Share “Revenue overview”" onClose={onClose}>
        <DialogBody>
          <fieldset>
            <legend>Who can open it</legend>
            <RadioOption name="m" value="open" checked={false} onChange={() => undefined} label="Everyone in Paneloom" />
            <RadioOption name="m" value="restricted" checked onChange={() => undefined} label="Only people on the list" />
          </fieldset>
        </DialogBody>
        <DialogFooter>
          <button type="button">Done</button>
        </DialogFooter>
      </Dialog>,
    );
  it("is a wide modal dialog named by its title, focus on the checked radio", () => {
    open();
    const d = screen.getByRole("dialog", { name: "Share “Revenue overview”" });
    expect(d.getAttribute("aria-modal")).toBe("true");
    expect(d.getAttribute("data-type")).toBe("share");
    expect(d.classList.contains("pl-dialog--wide")).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Only people on the list" }));
  });
  it("Escape and the scrim close it", () => {
    const onClose = vi.fn();
    const { container } = open(onClose);
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    const scrim = container.querySelector(".pl-dialog__scrim")!;
    fireEvent.mouseDown(scrim);
    fireEvent.click(scrim);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe("LevelSelect with Space and a real keyboard", () => {
  it("choosing with Space does not open the list again on keyup", async () => {
    const { userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<LevelSelect label="Level for Finn" value="view" onChange={onChange} />);
    screen.getByRole("button", { name: /^Level for Finn/ }).focus();
    await user.keyboard(" ");
    await user.keyboard("{ArrowDown}");
    await user.keyboard(" ");
    expect(onChange).toHaveBeenCalledWith("edit");
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});

describe("GrantRow tooltip on focus", () => {
  it("the cut name's tooltip opens when focus is inside the row", () => {
    const orig = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollWidth");
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, get: () => 200 });
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 100 });
    render(<GrantRow kind="user" name="A very long name" variant="grant" level="view" onLevel={() => undefined} onRevoke={() => undefined} />);
    expect(screen.queryByRole("tooltip")).toBeNull();
    act(() => screen.getByRole("button", { name: "Remove A very long name" }).focus());
    expect(screen.getAllByRole("tooltip").map((t) => t.textContent)).toContain("A very long name");
    act(() => screen.getByRole("button", { name: "Remove A very long name" }).blur());
    expect(screen.queryAllByRole("tooltip").map((t) => t.textContent)).not.toContain("A very long name");
    if (orig) Object.defineProperty(HTMLElement.prototype, "scrollWidth", orig);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)["scrollWidth"];
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)["clientWidth"];
  });
});
