import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Combobox, ComboboxMenu, ComboboxOption, Dialog, DialogBody, FormField, SearchableSelect, type SelectOption } from "../src/index.js";

afterEach(cleanup);

const OPTIONS: SelectOption[] = [
  { value: "America/Sao_Paulo", label: "Sao Paulo", trailing: "UTC−3" },
  { value: "Europe/Lisbon", label: "Lisbon", trailing: "UTC+0" },
  { value: "Europe/London", label: "London", trailing: "UTC+0" },
  { value: "Europe/Kyiv", label: "Kyiv", trailing: "UTC+2", terms: ["Europe/Kiev"] },
  { value: "Asia/Kolkata", label: "Kolkata", trailing: "UTC+5:30" },
];
const text = (o: SelectOption) => `${o.label} · ${o.trailing}`;

function Box({ onChange = () => undefined, inDialog = false, onClose = () => undefined, extra = {} }: { onChange?: (v: string) => void; inDialog?: boolean; onClose?: () => void; extra?: Record<string, unknown> }) {
  const [value, setValue] = useState("Europe/Kyiv");
  const select = (
    <SearchableSelect
      label="Time zone"
      options={OPTIONS}
      value={value}
      onChange={(v) => (setValue(v), onChange(v))}
      valueText={text}
      suggested={["Europe/Kyiv"]}
      sectionLabels={{ suggested: "Your time zone", rest: "All time zones" }}
      searchLabel="Search time zones"
      noMatch={(q) => `No time zones match “${q}”.`}
      {...extra}
    />
  );
  return inDialog ? (
    <Dialog type="report" title="T" onClose={onClose}>
      <DialogBody>{select}</DialogBody>
    </Dialog>
  ) : (
    <div>
      {select}
      <button type="button">outside</button>
    </div>
  );
}
const trigger = () => screen.getByRole("button", { name: /^Time zone/ });
const search = () => screen.getByRole("combobox", { name: "Search time zones" });
const open = async (u: ReturnType<typeof userEvent.setup>) => u.click(trigger());
const names = () => screen.getAllByRole("option").map((o) => o.textContent);

describe("SearchableSelect", () => {
  it("the trigger is a button named by the label and the value, with listbox popup state", async () => {
    render(<Box />);
    const t = trigger();
    expect(t.tagName).toBe("BUTTON");
    expect(t.getAttribute("aria-haspopup")).toBe("listbox");
    expect(t.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByRole("button", { name: "Time zone Kyiv · UTC+2" })).toBe(t);
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it.each([["{Enter}"], [" "], ["{ArrowDown}"], ["{ArrowUp}"]])("opens with %s, focus in the empty search field, aria-controls names the list", async (key) => {
    const u = userEvent.setup();
    render(<Box />);
    trigger().focus();
    await u.keyboard(key);
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(search());
    expect((search() as HTMLInputElement).value).toBe("");
    expect(trigger().getAttribute("aria-controls")).toBe(screen.getByRole("listbox").id);
  });

  it("opens by a click; disabled opens nothing", async () => {
    const u = userEvent.setup();
    const { unmount } = render(<Box />);
    await open(u);
    expect(search()).toBeTruthy();
    unmount();
    render(<Box extra={{ disabled: true }} />);
    await u.click(trigger());
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("with no query: the sections, no value twice, the chosen row active and checked", async () => {
    const u = userEvent.setup();
    render(<Box />);
    await open(u);
    const groups = screen.getAllByRole("group");
    expect(groups.map((g) => g.getAttribute("aria-labelledby") && document.getElementById(g.getAttribute("aria-labelledby")!)?.textContent)).toEqual(["Your time zone", "All time zones"]);
    expect(names()).toEqual(["KyivUTC+2", "Sao PauloUTC−3", "LisbonUTC+0", "LondonUTC+0", "KolkataUTC+5:30"]);
    const kyiv = screen.getByRole("option", { name: /^Kyiv/ });
    expect(search().getAttribute("aria-activedescendant")).toBe(kyiv.id);
    expect(kyiv.getAttribute("aria-selected")).toBe("true");
    expect(kyiv.querySelector("svg")).toBeTruthy();
    expect(screen.getByRole("option", { name: /^Lisbon/ }).getAttribute("aria-selected")).toBe("false");
    // every row keeps the check slot
    expect(document.querySelectorAll(".pl-option__check")).toHaveLength(5);
    expect(screen.getByRole("listbox").getAttribute("aria-label")).toBe("Time zone");
  });

  it("typing gives a flat list, the first match active, and changes nothing", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<Box onChange={onChange} />);
    await open(u);
    await u.type(search(), "lon");
    expect(screen.queryAllByRole("group")).toHaveLength(0);
    expect(names()).toEqual(["LondonUTC+0"]);
    expect(search().getAttribute("aria-activedescendant")).toBe(screen.getByRole("option").id);
    expect(trigger().textContent).toBe("Kyiv · UTC+2");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("the default match: label, value or a term, case-insensitively, in options order", async () => {
    const u = userEvent.setup();
    render(<Box />);
    await open(u);
    await u.type(search(), "KIEV");
    expect(names()).toEqual(["KyivUTC+2"]);
    await u.clear(search());
    await u.type(search(), "europe/");
    expect(names()).toEqual(["LisbonUTC+0", "LondonUTC+0", "KyivUTC+2"]);
  });

  it("a caller's match", async () => {
    const u = userEvent.setup();
    render(<Box extra={{ match: (o: SelectOption, q: string) => q === "+2" && o.trailing === "UTC+2" }} />);
    await open(u);
    await u.type(search(), "+2");
    expect(names()).toEqual(["KyivUTC+2"]);
  });

  it("no match: only the message, no listbox, no option; the keys change nothing", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<Box onChange={onChange} />);
    await open(u);
    await u.type(search(), "  xyz ");
    expect(screen.getByText("No time zones match “xyz”.")).toBeTruthy();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    await u.keyboard("{ArrowDown}{Enter}");
    expect(onChange).not.toHaveBeenCalled();
    expect(trigger().textContent).toBe("Kyiv · UTC+2");
  });

  it("ArrowDown then Enter chooses the second result; onChange once; focus returns to the trigger", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<Box onChange={onChange} />);
    await open(u);
    await u.type(search(), "eu");
    expect(names()).toEqual(["LisbonUTC+0", "LondonUTC+0", "KyivUTC+2"]);
    await u.keyboard("{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("Europe/London");
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(document.activeElement).toBe(trigger());
    expect(trigger().textContent).toBe("London · UTC+0");
  });

  it("a click on a row chooses it like Enter; the current value calls nothing", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<Box onChange={onChange} />);
    await open(u);
    await u.click(screen.getByRole("option", { name: /^Lisbon/ }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("Europe/Lisbon");
    expect(document.activeElement).toBe(trigger());
    await open(u);
    await u.keyboard("{Enter}"); // the chosen row is the active one
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("hover makes a row the only active one", async () => {
    const u = userEvent.setup();
    render(<Box />);
    await open(u);
    await u.hover(screen.getByRole("option", { name: /^Lisbon/ }));
    const lisbon = screen.getByRole("option", { name: /^Lisbon/ });
    expect(search().getAttribute("aria-activedescendant")).toBe(lisbon.id);
    expect(document.querySelectorAll("[data-active]")).toHaveLength(1);
    expect(lisbon.hasAttribute("data-active")).toBe(true);
  });

  it("Escape closes with no change, focus on the trigger, and does not reach a Dialog; a second Escape is the dialog's", async () => {
    const u = userEvent.setup();
    const onClose = vi.fn();
    const onChange = vi.fn();
    render(<Box inDialog onClose={onClose} onChange={onChange} />);
    await open(u);
    await u.type(search(), "par");
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(document.activeElement).toBe(trigger());
    expect(onClose).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    await u.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("a fresh query on each open", async () => {
    const u = userEvent.setup();
    render(<Box />);
    await open(u);
    await u.type(search(), "par");
    await u.keyboard("{Escape}");
    await open(u);
    expect((search() as HTMLInputElement).value).toBe("");
    expect(screen.getAllByRole("group")).toHaveLength(2);
  });

  it("Tab and a click outside close with no change", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<Box onChange={onChange} />);
    await open(u);
    await u.tab();
    expect(screen.queryByRole("combobox")).toBeNull();
    await open(u);
    await u.click(screen.getByRole("button", { name: "outside" }));
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("the field's links: the id and the description reach the trigger", () => {
    render(
      <FormField label="Time zone" help="Hint" id="tz">
        {(c) => <SearchableSelect label="Time zone" options={OPTIONS} value="Europe/Kyiv" onChange={() => undefined} searchLabel="s" noMatch="none" id={c.id} aria-describedby={c["aria-describedby"]} aria-invalid={c["aria-invalid"]} />}
      </FormField>,
    );
    expect(document.getElementById("tz")!.tagName).toBe("BUTTON");
    expect(document.getElementById("tz")!.getAttribute("aria-describedby")).toBe("tz-line");
  });
});

describe("ComboboxOption trailing and selected", () => {
  it("a Combobox without the props is unchanged: no check slot, no trailing, aria-selected is the active row", () => {
    render(
      <Combobox label="Add" value="" onValueChange={() => undefined} open onOpenChange={() => undefined}>
        <ComboboxMenu>
          <ComboboxOption onSelect={() => undefined}>One</ComboboxOption>
          <ComboboxOption onSelect={() => undefined}>Two</ComboboxOption>
        </ComboboxMenu>
      </Combobox>,
    );
    const box = screen.getByRole("combobox");
    fireEvent.keyDown(box, { key: "ArrowDown" });
    const [one, two] = screen.getAllByRole("option");
    expect(one!.getAttribute("aria-selected")).toBe("true");
    expect(two!.getAttribute("aria-selected")).toBe("false");
    expect(within(one!).queryByText("", { selector: ".pl-option__check" })).toBeNull();
    expect(document.querySelector(".pl-option__check, .pl-option__trailing")).toBeNull();
  });
});

describe("SelectMenu placement", () => {
  it("keeps space-4 (16 px) from both sides of a 375 px window", async () => {
    const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
    const saved = { showPopover: proto["showPopover"], offsetWidth: Object.getOwnPropertyDescriptor(proto, "offsetWidth"), matches: Element.prototype.matches };
    proto["showPopover"] = () => undefined;
    Object.defineProperty(proto, "offsetWidth", { configurable: true, get: () => 280 });
    Object.defineProperty(proto, "offsetHeight", { configurable: true, get: () => 100 });
    Element.prototype.matches = function (this: Element, s: string) { return s === ":popover-open" ? false : saved.matches.call(this, s); } as typeof Element.prototype.matches;
    const rect = (left: number) => () => ({ left, right: left + 280, width: 280, top: 0, bottom: 32, x: left, y: 0, height: 32, toJSON: () => ({}) }) as DOMRect;
    const spy = vi.spyOn(HTMLButtonElement.prototype, "getBoundingClientRect");
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 375 });
    try {
      const u = userEvent.setup();
      for (const [at, want] of [[95, 79], [-10, 16]] as const) {
        spy.mockImplementation(rect(at));
        const { unmount } = render(<Box />);
        await u.click(trigger());
        const menu = document.querySelector<HTMLElement>(".pl-select-menu")!;
        expect(parseFloat(menu.style.left)).toBe(want);
        unmount();
      }
    } finally {
      spy.mockRestore();
      if (saved.showPopover === undefined) delete proto["showPopover"]; else proto["showPopover"] = saved.showPopover;
      delete proto["offsetWidth"];
      delete proto["offsetHeight"];
      Element.prototype.matches = saved.matches;
    }
  });
});

describe("SearchableSelect leading", () => {
  const leading = { value: "", label: "None — show plain numbers" };
  const extra = { leading, valueText: (o: SelectOption) => (o.value === "" ? o.label : text(o)) };
  const opts = () => screen.getAllByRole("option").map((o) => o.textContent);

  it("is the first row, in no group, and ArrowUp from the first row reaches it", async () => {
    const u = userEvent.setup();
    render(<Box extra={extra} />);
    await open(u);
    expect(opts()[0]).toBe("None — show plain numbers");
    const row = screen.getAllByRole("option")[0]!;
    expect(row.closest('[role="group"]')).toBeNull();
    expect(screen.getByRole("group", { name: "Your time zone" })).toBeTruthy();
    await u.keyboard("{ArrowUp}");
    expect(search().getAttribute("aria-activedescendant")).toBe(row.id);
  });

  it("is never a result", async () => {
    const u = userEvent.setup();
    render(<Box extra={extra} />);
    await open(u);
    await u.type(search(), "plain");
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    await u.clear(search());
    await u.type(search(), "lis");
    expect(opts()).toEqual(["LisbonUTC+0"]);
  });

  it("is chosen with Enter, shows its text, and is checked on the next opening", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<Box extra={extra} onChange={onChange} />);
    await open(u);
    await u.keyboard("{ArrowUp}{Enter}");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("");
    expect(trigger().textContent).toContain("None — show plain numbers");
    await open(u);
    const row = screen.getAllByRole("option")[0]!;
    expect(row.getAttribute("aria-selected")).toBe("true");
    expect(search().getAttribute("aria-activedescendant")).toBe(row.id);
  });

  it("changes nothing without it: no row before the first section", async () => {
    const u = userEvent.setup();
    render(<Box />);
    await open(u);
    expect(opts()[0]).toBe("KyivUTC+2");
  });
});

describe("SearchableSelect suggested order", () => {
  it("lists the suggested rows in the order of `suggested`, not of `options`", async () => {
    const u = userEvent.setup();
    render(<Box extra={{ suggested: ["Asia/Kolkata", "Europe/Lisbon", "America/Sao_Paulo"] }} />);
    await open(u);
    const group = screen.getByRole("group", { name: "Your time zone" });
    expect(within(group).getAllByRole("option").map((o) => o.textContent)).toEqual(["KolkataUTC+5:30", "LisbonUTC+0", "Sao PauloUTC−3"]);
  });
});

describe("SearchableSelect disabled options", () => {
  const TERMS: SelectOption[] = [
    { value: "30", label: "30 days" },
    { value: "90", label: "90 days", disabled: true, description: "Longer than your own token." },
    { value: "180", label: "180 days" },
  ];
  it("shows the hint, marks the row aria-disabled, ignores a click, and the arrow keys skip it", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<SearchableSelect label="Expires" options={TERMS} value="30" onChange={onChange} searchLabel="Search" noMatch="None" />);
    await u.click(screen.getByRole("button", { name: /^Expires/ }));
    const off = screen.getByRole("option", { name: /90 days/ });
    expect(off.getAttribute("aria-disabled")).toBe("true");
    expect(off.textContent).toContain("Longer than your own token.");
    await u.click(off);
    expect(onChange).not.toHaveBeenCalled();
    await u.keyboard("{ArrowDown}");
    await u.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith("180");
  });
});
