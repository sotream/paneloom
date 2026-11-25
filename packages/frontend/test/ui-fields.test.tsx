import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { createRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { FileInput, PasswordInput, SelectInput, Switch, TextArea, TextInput } from "../src/ui/index.js";

describe("the field wrappers of ui", () => {
  it("TextInput: a labelled input, the hint, then the error in place of it, required, ref forwarded", () => {
    const ref = createRef<HTMLInputElement>();
    const { rerender } = render(<TextInput ref={ref} label="Key" required help="A hint." />);
    const input = screen.getByLabelText("Key");
    expect(ref.current).toBe(input);
    expect(input.getAttribute("aria-required")).toBe("true");
    expect(screen.getByText("A hint.").closest("p")!.id).toBe(input.getAttribute("aria-describedby"));
    rerender(<TextInput ref={ref} label="Key" required help="A hint." error="Bad key." />);
    expect(screen.queryByText("A hint.")).toBeNull();
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Bad key.").closest("p")!.id).toBe(input.getAttribute("aria-describedby"));
    expect(document.querySelector("[role=alert]")).toBeNull();
  });

  it("optional puts '(optional)' in the name", () => {
    render(<TextInput label="Schema" optional />);
    expect(screen.getByRole("textbox", { name: "Schema (optional)" })).toBeTruthy();
  });

  it("PasswordInput: masked, autocomplete as given, the noun in the button name, the reveal is hidden on submit", async () => {
    const user = userEvent.setup();
    render(
      <form onSubmit={(e) => e.preventDefault()}>
        <PasswordInput label="Access token" autoComplete="off" noun="token" />
        <button type="submit">Go</button>
      </form>,
    );
    const input = screen.getByLabelText("Access token") as HTMLInputElement;
    expect(input.type).toBe("password");
    expect(input.getAttribute("autocomplete")).toBe("off");
    await user.click(screen.getByRole("button", { name: "Show token" }));
    expect(input.type).toBe("text");
    await user.click(screen.getByRole("button", { name: "Go" }));
    expect(input.type).toBe("password");
  });

  it("SelectInput draws the chevron after the select, hidden from assistive technology, inside span.pl-select", () => {
    render(
      <SelectInput label="Role">
        <option>Viewer</option>
      </SelectInput>,
    );
    const sel = screen.getByLabelText("Role");
    const wrap = sel.parentElement!;
    expect(wrap.tagName).toBe("SPAN");
    expect(wrap.className).toBe("pl-select");
    const chevron = sel.nextElementSibling!;
    expect(chevron.tagName.toLowerCase()).toBe("svg");
    expect(chevron.getAttribute("aria-hidden")).toBe("true");
    expect(chevron.getAttribute("width")).toBe("16");
  });

  it("SelectInput readOnly renders a focusable readonly input with the option's text: no select, no chevron", () => {
    const { container } = render(
      <SelectInput label="Dashboard" readOnly value="d1" onChange={() => {}}>
        <option value="d0">Other</option>
        <option value="d1">Shop sales</option>
      </SelectInput>,
    );
    const el = screen.getByLabelText("Dashboard") as HTMLInputElement;
    expect(el.tagName).toBe("INPUT");
    expect(el.readOnly).toBe(true);
    expect(el.value).toBe("Shop sales");
    expect(el.className).toContain("pl-field-native--readonly");
    expect(container.querySelector("select, svg, .pl-select")).toBeNull();
  });

  it("TextArea and SelectInput are native elements in the field style, with the same wiring and no state attribute", () => {
    render(
      <>
        <TextArea label="Columns to hide" help="One per line." error="Too many." />
        <SelectInput label="Role" help="Pick one.">
          <option>Viewer</option>
        </SelectInput>
      </>,
    );
    const ta = screen.getByLabelText("Columns to hide");
    expect(ta.tagName).toBe("TEXTAREA");
    expect(ta.className).toContain("pl-field-native");
    expect(ta.getAttribute("aria-invalid")).toBe("true");
    expect(ta.hasAttribute("state")).toBe(false);
    const sel = screen.getByLabelText("Role");
    expect(sel.tagName).toBe("SELECT");
    expect(sel.className).toContain("pl-field-native");
    expect(sel.getAttribute("aria-invalid")).toBeNull();
    expect(sel.getAttribute("aria-required")).toBeNull();
    expect(screen.getByText("Pick one.")).toBeTruthy();
  });

  it("FileInput: the zone is a group named by the label, the error is the line under it and the input is invalid", async () => {
    const onFiles = vi.fn();
    const user = userEvent.setup();
    render(<FileInput label="CSV file" required accept=".csv,text/csv" error="Choose a CSV file to upload." onFiles={onFiles} />);
    const input = screen.getByLabelText("CSV file", { selector: "input" }) as HTMLInputElement;
    expect(input.type).toBe("file");
    expect(input.accept).toBe(".csv,text/csv");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("group", { name: "CSV file" })).toBeTruthy();
    await user.upload(input, new File(["a\n"], "a.csv", { type: "text/csv" }));
    expect(onFiles).toHaveBeenCalledOnce();
    expect(onFiles.mock.calls[0]![0]).toHaveLength(1);
  });

  it("Switch is the design-system switch: a native checkbox with role switch, Space toggles, the help describes it", async () => {
    const user = userEvent.setup();
    function Demo() {
      const [on, setOn] = useState(false);
      return <Switch label="Send sample values" help="Up to 5 values." checked={on} onChange={(e) => setOn(e.target.checked)} />;
    }
    render(<Demo />);
    const sw = screen.getByRole("switch", { name: "Send sample values" }) as HTMLInputElement;
    expect(sw.type).toBe("checkbox");
    expect(sw.checked).toBe(false);
    sw.focus();
    await user.keyboard(" ");
    expect(sw.checked).toBe(true);
    await user.keyboard("{Enter}");
    expect(sw.checked).toBe(true);
    expect(sw.getAttribute("aria-describedby")).toBeTruthy();
  });
});
