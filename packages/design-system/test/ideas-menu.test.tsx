import { useRef } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatOptions, IdeasMenu, MessageBox, sendDisabledReason, type IdeasMenuProps } from "../src/index.js";

afterEach(cleanup);

const rows = (...t: string[]) => t.map((text, i) => ({ id: `o${i}`, text, type: ["KpiCard", "LineChart", "BarChart", "DataTable"][i % 4]! }));
function Menu(p: Partial<IdeasMenuProps>) {
  const anchor = useRef<HTMLDivElement>(null);
  return (
    <div ref={anchor}>
      <IdeasMenu anchor={anchor} open activeId="o0" onActiveChange={() => {}} onPick={() => {}} sections={[{ label: "Numbers", rows: rows("Total amount") }, { label: "Tables", rows: [{ id: "o1", text: "Latest orders", type: "DataTable" }] }]} query="" status="rows" id="ideas" {...p} />
    </div>
  );
}

describe("IdeasMenu", () => {
  it("sections are groups in a listbox named Ideas, a row is an option named by its text with its id, one is selected", () => {
    render(<Menu />);
    const list = screen.getByRole("listbox", { name: "Ideas" });
    expect(list.id).toBe("ideas");
    expect(within(list).getAllByRole("group").map((g) => g.textContent)).toEqual(["NumbersTotal amount", "TablesLatest orders"]);
    const options = within(list).getAllByRole("option");
    expect(options.map((o) => [o.id, o.getAttribute("aria-selected"), o.getAttribute("title")])).toEqual([["o0", "true", "Total amount"], ["o1", "false", "Latest orders"]]);
    // the type icon is decorative
    expect(options[0]!.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("a flat list has no group; a click picks the row and does not take focus", () => {
    const onPick = vi.fn();
    render(<Menu sections={[{ rows: rows("Total amount", "Amount per month") }]} query="am" onPick={onPick} />);
    expect(screen.queryAllByRole("group")).toHaveLength(0);
    const row = screen.getByRole("option", { name: "Amount per month" });
    expect(fireEvent.mouseDown(row)).toBe(false); // prevented: the field keeps focus
    fireEvent.click(row);
    expect(onPick).toHaveBeenCalledWith({ id: "o1", text: "Amount per month", type: "LineChart" });
  });

  it("a message is no listbox and is read politely; loading has its own status", () => {
    const { rerender } = render(<Menu sections={[]} status="No ideas match “xyz”. Enter sends it as typed." query="xyz" />);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.queryByRole("option")).toBeNull();
    expect(screen.getByRole("status").getAttribute("aria-live")).toBe("polite");
    expect(screen.getByRole("status").textContent).toContain("No ideas match “xyz”");
    rerender(<Menu sections={[]} status="loading" />);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("Loading ideas…");
  });

  it("closed it renders nothing", () => {
    render(<Menu open={false} />);
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});

describe("the send button and the ideas state of MessageBox", () => {
  it("sendDisabledReason: an ideas menu with rows comes after busy and before nothing", () => {
    expect(sendDisabledReason({ empty: false, ideasOpen: true })).toBe("Pick an idea");
    expect(sendDisabledReason({ empty: false, busy: true, ideasOpen: true })).toBe("Waiting for the answer");
    expect(sendDisabledReason({ empty: true, ideasOpen: true })).toBe("Type a request");
    expect(sendDisabledReason({ empty: false, ideasOpen: false })).toBeUndefined();
  });

  it("with rows open the field has the combobox attributes and Send is aria-disabled; without them it has none", () => {
    const onSend = vi.fn();
    const { rerender } = render(<MessageBox label="Message" value="/rev" onChange={() => {}} onSend={onSend} ideasOpen activeId="o1" listboxId="ideas" />);
    const field = screen.getByLabelText("Message");
    expect([field.getAttribute("aria-activedescendant"), field.getAttribute("aria-controls"), field.getAttribute("aria-autocomplete"), field.getAttribute("aria-haspopup"), field.getAttribute("role")]).toEqual(["o1", "ideas", "list", "listbox", null]);
    const send = screen.getByRole("button", { name: "Send" });
    expect(send.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(send);
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onSend).not.toHaveBeenCalled();
    rerender(<MessageBox label="Message" value="/rev" onChange={() => {}} onSend={onSend} />);
    for (const a of ["aria-activedescendant", "aria-controls", "aria-autocomplete", "aria-haspopup"]) expect(field.hasAttribute(a), a).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it("the Ideas button is a ghost icon button with the lightbulb; the handler's prevented key is not Enter's", () => {
    const onIdeas = vi.fn();
    const onSend = vi.fn();
    render(<MessageBox label="Message" value="x" onChange={() => {}} onSend={onSend} onIdeas={onIdeas} textareaProps={{ onKeyDown: (e) => e.key === "Enter" && e.preventDefault() }} />);
    const button = screen.getByRole("button", { name: "Ideas" });
    expect(button.querySelector(".pl-gesture--lightbulb")).not.toBeNull();
    fireEvent.click(button);
    expect(onIdeas).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByLabelText("Message"), { key: "Enter" });
    expect(onSend).not.toHaveBeenCalled();
  });
});

describe("ChatOptions with More ideas", () => {
  it("a ghost More ideas button with the lightbulb follows the options", () => {
    const onMore = vi.fn();
    render(<ChatOptions options={["Total amount"]} onPick={() => {}} onMoreIdeas={onMore} />);
    const more = screen.getByRole("button", { name: "More ideas" });
    expect(more.className).toContain("pl-button--ghost");
    expect(more.querySelector(".pl-gesture--lightbulb")).not.toBeNull();
    fireEvent.click(more);
    expect(onMore).toHaveBeenCalled();
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Total amount", "More ideas"]);
  });
});
