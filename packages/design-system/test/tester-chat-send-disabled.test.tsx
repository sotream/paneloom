import { act, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { MessageBox } from "../src/index.js";

/*
 * Black-box tests of chat-send-disabled, written by the tester from the spec only (chat-panel "Message box" and its
 * scenarios). The send button is found inside `.pl-msgbox__field` (the spec fixes its place; it is named "Send", the reason is the
 * tooltip). Computed styles are checked in packages/storybook/test/tester-storybook-checks.test.ts.
 */
function Box({ onSend, busy, initial = "" }: { onSend: () => void; busy?: boolean; initial?: string }) {
  const [v, setV] = useState(initial);
  return <MessageBox label="Message to Ask AI" value={v} onChange={setV} onSend={onSend} busy={busy} placeholder="Ask for a change" caption="note" leading={<button type="button">Data source CRM</button>} />;
}
const sendBtn = (c: HTMLElement) => c.querySelector(".pl-msgbox__field button[aria-label=\"Send\"]") as HTMLButtonElement;
const ta = () => screen.getByLabelText("Message to Ask AI") as HTMLTextAreaElement;

// the tooltip is the public Tooltip: role="tooltip", shown at once on keyboard focus, linked by aria-describedby; the name stays "Send"
function expectDisabledLook(b: HTMLButtonElement, tip: string) {
  expect(b.getAttribute("aria-disabled")).toBe("true");
  expect(b.disabled).toBe(false);
  expect(b.hasAttribute("disabled")).toBe(false);
  expectNameAndTip(b, tip);
}
function expectNameAndTip(b: HTMLButtonElement, tip: string) {
  expect(screen.getByRole("button", { name: "Send" })).toBe(b);
  act(() => b.focus());
  expect(document.activeElement).toBe(b);
  const t = screen.getByRole("tooltip");
  expect(t.textContent).toBe(tip);
  expect(b.getAttribute("aria-describedby")).toBe(t.id);
  act(() => b.blur());
}

describe("send button, disabled", () => {
  for (const [label, text] of [["empty", ""], ["spaces only", "   "], ["spaces and line breaks", " \n \n  "]] as const) {
    it(`${label}: aria-disabled, focusable, tooltip "Type a request", click and Enter send nothing`, async () => {
      const onSend = vi.fn();
      const { container } = render(<Box onSend={onSend} />);
      fireEvent.change(ta(), { target: { value: text } });
      const b = sendBtn(container);
      expectDisabledLook(b, "Type a request");
      await userEvent.setup().click(b);
      fireEvent.click(b);
      fireEvent.keyDown(ta(), { key: "Enter" });
      fireEvent.keyDown(b, { key: "Enter" });
      expect(onSend).not.toHaveBeenCalled();
    });
  }

  it("busy with text: aria-disabled, tooltip \"Waiting for the answer\", nothing sent, the text stays editable", async () => {
    const onSend = vi.fn();
    const { container } = render(<Box onSend={onSend} busy initial="hello" />);
    const b = sendBtn(container);
    expectDisabledLook(b, "Waiting for the answer");
    await userEvent.setup().click(b);
    fireEvent.keyDown(ta(), { key: "Enter" });
    expect(onSend).not.toHaveBeenCalled();
    expect(ta().disabled).toBe(false);
    expect(ta().readOnly).toBe(false);
    await userEvent.setup().type(ta(), " more");
    expect(ta().value).toBe("hello more");
  });

  it("both empty and busy: \"Type a request\" comes first", () => {
    const { container } = render(<Box onSend={() => {}} busy />);
    expectDisabledLook(sendBtn(container), "Type a request");
  });

  it("the reason follows the state: clearing the text of a busy box changes \"Waiting for the answer\" to \"Type a request\"", () => {
    const { container } = render(<Box onSend={() => {}} busy initial="hi" />);
    expectDisabledLook(sendBtn(container), "Waiting for the answer");
    fireEvent.change(ta(), { target: { value: "" } });
    expectDisabledLook(sendBtn(container), "Type a request");
  });
});

describe("send button, enabled", () => {
  it("a typed character: no aria-disabled, tooltip \"Send\", a click sends once", async () => {
    const onSend = vi.fn();
    const { container } = render(<Box onSend={onSend} />);
    const user = userEvent.setup();
    await user.type(ta(), "a");
    const b = sendBtn(container);
    expect(b.hasAttribute("aria-disabled") && b.getAttribute("aria-disabled") !== "false").toBe(false);
    expect(b.disabled).toBe(false);
    expectNameAndTip(b, "Send");
    await user.click(b);
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it("typing then deleting back to nothing disables it again with \"Type a request\"", async () => {
    const { container } = render(<Box onSend={() => {}} />);
    const user = userEvent.setup();
    await user.type(ta(), "a");
    await user.clear(ta());
    expectDisabledLook(sendBtn(container), "Type a request");
  });

  it("Enter in the box sends once when there is text", async () => {
    const onSend = vi.fn();
    render(<Box onSend={onSend} />);
    await userEvent.setup().type(ta(), "x{Enter}");
    expect(onSend).toHaveBeenCalledTimes(1);
  });
});

// chat-panel "Message box": no `source` / `noSource` prop; an optional `leading` node inside the field and an optional caption
describe("leading and caption", () => {
  it("the leading node is drawn inside the field; the caption is optional", () => {
    const { container, rerender } = render(<MessageBox label="Message" value="" onChange={() => {}} onSend={() => {}} leading={<button type="button">Data source CRM</button>} />);
    expect(container.querySelector(".pl-msgbox__field")?.contains(screen.getByRole("button", { name: "Data source CRM" }))).toBe(true);
    expect(container.textContent).not.toContain("note");
    rerender(<MessageBox label="Message" value="" onChange={() => {}} onSend={() => {}} caption="note" />);
    expect(screen.getByText("note")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Data source CRM" })).toBeNull();
  });
});
