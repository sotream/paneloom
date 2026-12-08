import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DatabaseIcon, FileTextIcon, Menu, MenuDivider, MenuItem, PencilIcon, TrashIcon } from "../src/index.js";
import { declarations, readStyle } from "./helpers.js";

function setup(onDelete = vi.fn()) {
  const user = userEvent.setup();
  render(
    <>
      <Menu label="Dashboard actions" header={<span>Ada</span>}>
        <MenuItem>Rename</MenuItem>
        <MenuItem onSelect={() => undefined}>Duplicate</MenuItem>
        <MenuItem href="#/x">Settings link</MenuItem>
        <MenuDivider />
        <MenuItem tone="danger" onSelect={onDelete}>Delete dashboard</MenuItem>
      </Menu>
      <button type="button">after</button>
    </>,
  );
  return { user, button: screen.getByRole("button", { name: "Dashboard actions" }) };
}

describe("Menu (menu button pattern)", () => {
  it("is closed, and says it has a menu", () => {
    const { button } = setup();
    expect(button.getAttribute("aria-haspopup")).toBe("menu");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("opens with Enter, Space and ArrowDown on the first item, ArrowUp on the last", async () => {
    const { user, button } = setup();
    button.focus();
    for (const [key, want] of [["{Enter}", "Rename"], [" ", "Rename"], ["{ArrowDown}", "Rename"], ["{ArrowUp}", "Delete dashboard"]] as const) {
      await user.keyboard(key);
      expect(document.activeElement?.textContent).toBe(want);
      expect(button.getAttribute("aria-expanded")).toBe("true");
      await user.keyboard("{Escape}");
      expect(document.activeElement).toBe(button);
    }
  });

  it("moves with the arrows (wrapping), Home, End and a letter; separators are skipped", async () => {
    const { user, button } = setup();
    await user.click(button);
    const at = () => document.activeElement?.textContent;
    expect(at()).toBe("Rename");
    await user.keyboard("{ArrowDown}");
    expect(at()).toBe("Duplicate");
    await user.keyboard("{End}");
    expect(at()).toBe("Delete dashboard");
    await user.keyboard("{ArrowDown}");
    expect(at()).toBe("Rename");
    await user.keyboard("{ArrowUp}");
    expect(at()).toBe("Delete dashboard");
    await user.keyboard("{Home}");
    expect(at()).toBe("Rename");
    await user.keyboard("d");
    expect(at()).toBe("Duplicate");
    expect(screen.getAllByRole("menuitem").every((i) => i.getAttribute("tabindex") === "-1")).toBe(true);
  });

  it("has items, a separator and a header outside the menu role", async () => {
    const { user, button } = setup();
    await user.click(button);
    const menu = screen.getByRole("menu", { name: "Dashboard actions" });
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Rename", "Duplicate", "Settings link", "Delete dashboard"]);
    expect(screen.getAllByRole("menuitem")[2]?.tagName).toBe("A");
    expect(menu.querySelector('[role="separator"]')).toBeTruthy();
    expect(menu.textContent).not.toContain("Ada");
    expect(screen.getByText("Ada")).toBeTruthy();
    expect(button.getAttribute("aria-controls")).toBe(menu.id);
  });

  it("choosing an item runs it, closes the menu and returns focus to the button", async () => {
    const onDelete = vi.fn();
    const { user, button } = setup(onDelete);
    await user.click(button);
    await user.click(screen.getByRole("menuitem", { name: "Delete dashboard" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("Enter on an item chooses it; Tab and a click outside close", async () => {
    const onDelete = vi.fn();
    const { user, button } = setup(onDelete);
    await user.click(button);
    await user.keyboard("{End}{Enter}");
    expect(onDelete).toHaveBeenCalledTimes(1);
    await user.click(button);
    await user.keyboard("{Tab}");
    expect(screen.queryByRole("menu")).toBeNull();
    await user.click(button);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("keepOpen leaves the menu open", async () => {
    const user = userEvent.setup();
    render(
      <Menu label="m">
        <MenuItem keepOpen>Copy link</MenuItem>
      </Menu>,
    );
    await user.click(screen.getByRole("button", { name: "m" }));
    await user.click(screen.getByRole("menuitem"));
    expect(screen.getByRole("menu")).toBeTruthy();
  });

  it("the text trigger is named by its text", () => {
    render(
      <Menu label="Account menu" trigger="text" text="Ada Lovelace">
        <MenuItem>Sign out</MenuItem>
      </Menu>,
    );
    expect(screen.getByRole("button", { name: "Ada Lovelace" })).toBeTruthy();
  });
});

describe("the icon of an item (dialog-notice)", () => {
  const order = (el: HTMLElement) => [...el.children].map((c) => (c.tagName.toLowerCase() === "svg" ? "svg" : c.className));
  function open() {
    render(
      <Menu label="Dashboard actions" defaultOpen>
        <MenuItem icon={<PencilIcon />}>Rename</MenuItem>
        <MenuItem icon={<TrashIcon />} tone="danger">Delete dashboard</MenuItem>
      </Menu>,
    );
    return { rename: screen.getByRole("menuitem", { name: "Rename" }), del: screen.getByRole("menuitem", { name: "Delete dashboard" }) };
  }

  it("a danger item has its label first and its trash-2 icon last, at the right end of the row", () => {
    const { del } = open();
    expect(order(del)).toEqual(["pl-menu-item__label", "svg"]);
    expect(del.querySelector("svg")?.getAttribute("class")).toContain("lucide-trash-2");
    expect(del.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("an item of the default tone has its icon before the label", () => {
    const { rename } = open();
    expect(order(rename)).toEqual(["svg", "pl-menu-item__label"]);
  });

  it("the label takes the free width, so the icon lands last, and both are status-error in the danger tone (and a danger link too)", () => {
    expect(declarations("menu.css", ".pl-menu-item__label")).toMatch(/flex: 1 1 0/);
    expect(declarations("menu.css", ".pl-menu-item")).toMatch(/gap: var\(--space-2\)/);
    expect(declarations("menu.css", ".pl-menu-item--danger")).toMatch(/color: var\(--color-status-error\)/);
    expect(declarations("menu.css", ".pl-menu-item--danger .pl-icon")).toMatch(/color: var\(--color-status-error\)/);
    render(<Menu label="m" defaultOpen><MenuItem href="#/x" icon={<TrashIcon />} tone="danger">Remove</MenuItem></Menu>);
    expect(order(screen.getByRole("menuitem", { name: "Remove" }))).toEqual(["pl-menu-item__label", "svg"]);
  });

  it("a highlighted or focused danger item keeps the surface-hover fill: there is no selected state", () => {
    expect(declarations("menu.css", ".pl-menu-item:hover")).toMatch(/background: var\(--color-surface-hover\)/);
    expect(readStyle("menu.css")).not.toMatch(/aria-selected|--selected/);
  });
});

describe("danger item and divider styles", () => {
  const css = readStyle("menu.css");
  it("danger uses status-error for the label and the icon", () => {
    expect(css).toMatch(/\.pl-menu-item--danger[^{]*\{[^}]*color: var\(--color-status-error\)/);
  });
  it("the divider is 1 px border-default with space-1 above and below", () => {
    expect(css).toMatch(/\.pl-menu-divider \{[^}]*height: 1px; margin: var\(--space-1\) 0; background: var\(--color-border-default\)/);
  });
  it("enters with the shift from the trigger and exits with a fade (motion.css), a fade only with reduced motion", () => {
    const motion = readStyle("motion.css");
    expect(motion).toMatch(/\.pl-menu__popover\[data-state="open"\][^{]*\{ animation: pl-in-rise var\(--motion-duration-base\)/);
    expect(motion).toMatch(/\.pl-menu__popover\[data-state="closed"\][^{]*\{ pointer-events: none; animation: pl-out-fade var\(--motion-duration-fast\)/);
    const reduced = motion.slice(motion.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toMatch(/\.pl-menu__popover\[data-state="open"\][^{]*\{ animation: pl-in-fade var\(--motion-duration-fast\)/);
  });
});

describe("Menu in the top layer (alerts-review-448)", () => {
  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
  });

  it("the popover is popover=manual and, with showPopover available, it is shown once and placed fixed below the trigger", async () => {
    const show = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "showPopover", { configurable: true, value: show });
    const { user, button } = setup();
    button.getBoundingClientRect = () => ({ left: 100, top: 20, right: 128, bottom: 48, width: 28, height: 28, x: 100, y: 20, toJSON: () => ({}) });
    await user.click(button);
    const pop = document.querySelector<HTMLElement>(".pl-menu__popover")!;
    expect(pop.getAttribute("popover")).toBe("manual");
    expect(show).toHaveBeenCalledTimes(1);
  });

  it("without the Popover API the menu shows as before, in the page, and keyboard and Escape work", async () => {
    const { user, button } = setup();
    await user.click(button);
    expect(document.querySelector(".pl-menu__popover")!.hasAttribute("popover")).toBe(false);
    expect(screen.getByRole("menuitem", { name: "Rename" })).toBe(document.activeElement);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  const size = (w: number, h: number) => {
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get: () => w });
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: () => h });
  };
  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, "offsetWidth");
    Reflect.deleteProperty(HTMLElement.prototype, "offsetHeight");
  });
  const rect = (left: number, top: number, w = 28, h = 28) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h, x: left, y: top, toJSON: () => ({}) });

  it("stays inside the viewport: the left edge is clamped for both alignments", async () => {
    Object.defineProperty(HTMLElement.prototype, "showPopover", { configurable: true, value: vi.fn() });
    size(200, 100);
    const { user, button } = setup();
    button.getBoundingClientRect = () => rect(10, 20); // align end: right 38 - 200 < 0
    await user.click(button);
    const pop = document.querySelector<HTMLElement>(".pl-menu__popover")!;
    expect(pop.style.left).toBe("0px");
    expect(pop.style.top).toBe("52px");
  });

  it("is placed from the trigger button, not from a root stretched by its parent (a flex row)", async () => {
    Object.defineProperty(HTMLElement.prototype, "showPopover", { configurable: true, value: vi.fn() });
    window.innerHeight = 600;
    size(200, 100);
    const { user, button } = setup();
    button.closest(".pl-menu")!.getBoundingClientRect = () => rect(300, 20, 28, 216); // the root, stretched to the row's height
    button.getBoundingClientRect = () => rect(300, 20);
    await user.click(button);
    expect(document.querySelector<HTMLElement>(".pl-menu__popover")!.style.top).toBe("52px"); // the button's bottom 48 + 4
  });

  it("opens above when it does not fit below, and caps its height and scrolls when it fits neither side", async () => {
    Object.defineProperty(HTMLElement.prototype, "showPopover", { configurable: true, value: vi.fn() });
    window.innerHeight = 600;
    size(200, 100);
    let r = setup();
    r.button.getBoundingClientRect = () => rect(300, 560);
    await r.user.click(r.button);
    let pop = document.querySelector<HTMLElement>(".pl-menu__popover")!;
    expect(pop.style.top).toBe("456px"); // 560 - 4 - 100
    expect(pop.style.maxHeight).toBe("");
    cleanup();
    size(200, 900);
    r = setup();
    r.button.getBoundingClientRect = () => rect(300, 200);
    await r.user.click(r.button);
    pop = document.querySelector<HTMLElement>(".pl-menu__popover")!;
    expect(pop.style.maxHeight).toBe("368px"); // below: 600 - 228 - 4 is larger than above: 200 - 4
    expect(pop.style.overflowY).toBe("auto");
    expect(pop.style.top).toBe("232px");
  });

  it("falls back to the in-page menu when showPopover throws", async () => {
    Object.defineProperty(HTMLElement.prototype, "showPopover", { configurable: true, value: () => { throw new Error("no"); } });
    const { user, button } = setup();
    await user.click(button);
    expect(document.querySelector(".pl-menu__popover")!.hasAttribute("popover")).toBe(false);
    expect(screen.getByRole("menuitem", { name: "Rename" })).toBeTruthy();
  });

  it("menu.css resets the [popover] styles", () => {
    expect(readStyle("menu.css")).toMatch(/\.pl-menu__popover\[popover\] \{ margin: 0; padding: 0; overflow: visible;/);
  });
});

describe("MenuItem leadingIcon (a type menu)", () => {
  it("draws the icon before the label, aria-hidden, and keeps the role and the name", () => {
    render(
      <Menu label="Add source" trigger="button" text="Add source" defaultOpen>
        <MenuItem leadingIcon={<FileTextIcon />}>CSV file</MenuItem>
        <MenuItem leadingIcon={<DatabaseIcon />}>PostgreSQL</MenuItem>
        <MenuItem leadingIcon={<DatabaseIcon />}>MySQL or MariaDB</MenuItem>
      </Menu>,
    );
    const rows = screen.getAllByRole("menuitem");
    expect(rows.map((r) => r.textContent)).toEqual(["CSV file", "PostgreSQL", "MySQL or MariaDB"]);
    for (const r of rows) {
      const lead = r.firstElementChild!;
      expect(lead.className).toBe("pl-menu-item__lead");
      expect(lead.getAttribute("aria-hidden")).toBe("true");
      expect(lead.querySelector("svg")).toBeTruthy();
      expect(r.children[1]!.className).toBe("pl-menu-item__label");
    }
    expect(screen.getByRole("menuitem", { name: "PostgreSQL" })).toBeTruthy();
  });

  it("in the danger tone: the leading icon first, the label, then the trash", () => {
    render(
      <Menu label="Actions" defaultOpen>
        <MenuItem tone="danger" leadingIcon={<DatabaseIcon />} icon={<TrashIcon />}>Delete source</MenuItem>
      </Menu>,
    );
    const kids = [...screen.getByRole("menuitem").children];
    expect(kids.map((k) => k.getAttribute("class"))).toEqual(["pl-menu-item__lead", "pl-menu-item__label", expect.stringContaining("lucide-trash")]);
  });

  it("colours: icon-muted, status-error in the danger tone; `icon` keeps icon-default", () => {
    expect(declarations("menu.css", ".pl-menu-item .pl-menu-item__lead .pl-icon")).toContain("color: var(--color-icon-muted)");
    expect(declarations("menu.css", ".pl-menu-item--danger .pl-menu-item__lead .pl-icon")).toContain("color: var(--color-status-error)");
    expect(declarations("menu.css", ".pl-menu-item .pl-icon")).toContain("color: var(--color-icon-default)");
  });

  it("off by default: an item with `icon` and no leadingIcon renders as before", () => {
    render(
      <Menu label="Actions" defaultOpen>
        <MenuItem icon={<PencilIcon />}>Rename</MenuItem>
        <MenuItem tone="danger" icon={<TrashIcon />}>Delete</MenuItem>
      </Menu>,
    );
    const [rename, del] = screen.getAllByRole("menuitem");
    expect(rename!.querySelector(".pl-menu-item__lead")).toBeNull();
    expect(rename!.firstElementChild!.getAttribute("class")).toContain("lucide-pencil");
    expect(del!.lastElementChild!.getAttribute("class")).toContain("lucide-trash");
  });
  it("onOpen fires once each time the menu opens, not when it closes", async () => {
    const onOpen = vi.fn();
    const user = userEvent.setup();
    render(
      <Menu label="Actions" onOpen={onOpen}>
        <MenuItem>Rename</MenuItem>
      </Menu>,
    );
    expect(onOpen).not.toHaveBeenCalled();
    const button = screen.getByRole("button", { name: "Actions" });
    await user.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
    await user.keyboard("{Escape}");
    expect(onOpen).toHaveBeenCalledTimes(1);
    await user.click(button);
    expect(onOpen).toHaveBeenCalledTimes(2);
  });
});
