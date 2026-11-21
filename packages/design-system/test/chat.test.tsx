import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { ChatLog, ChatMessage, ChatOptions, ChatPanel, ChatSteps, ChatSummary, MessageBox, ScopeChip, sendDisabledReason } from "../src/index.js";

function Panel({ initial = false, unread = false, sheet = false }: { initial?: boolean; unread?: boolean; sheet?: boolean }) {
  const [collapsed, setCollapsed] = useState(initial);
  return (
    <ChatPanel collapsed={collapsed} onCollapsedChange={setCollapsed} unread={unread} sheet={sheet} footer={<span>footer</span>}>
      <ChatLog scrollKey={0}>log</ChatLog>
    </ChatPanel>
  );
}

describe("ChatPanel", () => {
  it("is a complementary region named Ask AI with a collapse button that says it is expanded", () => {
    render(<Panel />);
    expect(screen.getByRole("complementary", { name: "Ask AI" })).toBeTruthy();
    const b = screen.getByRole("button", { name: "Collapse Ask AI" });
    expect(b.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("log", { name: "Conversation" }).getAttribute("aria-live")).toBe("polite");
  });

  it("collapses to a strip with Open Ask AI (aria-expanded false), keeps the region and opens again", async () => {
    const user = userEvent.setup();
    const { container } = render(<Panel />);
    await user.click(screen.getByRole("button", { name: "Collapse Ask AI" }));
    const open = screen.getByRole("button", { name: "Open Ask AI" });
    expect(open.getAttribute("aria-expanded")).toBe("false");
    expect(container.querySelector(".pl-chat")?.getAttribute("data-collapsed")).toBe("true");
    expect(container.querySelector(".pl-chat__panel")?.hasAttribute("inert")).toBe(true);
    await user.click(open);
    expect(container.querySelector(".pl-chat")?.getAttribute("data-collapsed")).toBe("false");
    expect(screen.getByRole("button", { name: "Collapse Ask AI" })).toBeTruthy();
  });

  it("shows a dot on the strip only when an answer is unread", () => {
    const { rerender } = render(<Panel initial />);
    expect(screen.queryByRole("img", { name: "New answer" })).toBeNull();
    rerender(<Panel initial unread />);
    expect(screen.getByRole("img", { name: "New answer" })).toBeTruthy();
  });

  it("as a sheet, collapsed it renders nothing and its button says Close", () => {
    const first = render(<Panel sheet />);
    expect(screen.getByRole("button", { name: "Close Ask AI" })).toBeTruthy();
    expect(first.container.querySelector(".pl-chat")?.getAttribute("data-sheet")).toBe("true");
    first.unmount();
    const second = render(<Panel sheet initial />);
    expect(second.container.querySelector(".pl-chat")).toBeNull();
  });
});

describe("MessageBox", () => {
  function Box({ onSend, busy }: { onSend: () => void; busy?: boolean }) {
    const [v, setV] = useState("");
    return <MessageBox label="Message to Ask AI" value={v} onChange={setV} onSend={onSend} busy={busy} placeholder="Ask for a change" source="CRM" caption="Visible to everyone with access to this dashboard." />;
  }

  it("has a labelled textarea, the source under it, and the arrow button inside the field", () => {
    const { container } = render(<Box onSend={() => {}} />);
    const ta = screen.getByLabelText("Message to Ask AI");
    expect(ta.tagName).toBe("TEXTAREA");
    const lines = container.querySelectorAll(".pl-msgbox__lines > p");
    expect([...lines].map((l) => l.textContent)).toEqual(["Source: CRM", "Visible to everyone with access to this dashboard."]);
    expect(container.querySelector(".pl-msgbox__source-name")?.textContent).toBe("CRM");
    expect(ta.className).toContain("pl-t-body");
    expect(container.querySelector(".pl-msgbox__lines")?.className).toContain("pl-t-label");
    const send = screen.getByRole("button", { name: "Send" });
    expect(container.querySelector(".pl-msgbox__field")?.contains(send)).toBe(true);
    expect(send.getAttribute("aria-disabled")).toBe("true");
    expect((send as HTMLButtonElement).disabled).toBe(false);
  });

  it("Enter sends, Shift+Enter adds a line, an empty message is not sent", async () => {
    const onSend = vi.fn();
    const user = userEvent.setup();
    render(<Box onSend={onSend} />);
    const ta = screen.getByLabelText("Message to Ask AI") as HTMLTextAreaElement;
    await user.type(ta, "{Enter}");
    expect(onSend).not.toHaveBeenCalled();
    await user.type(ta, "one{Shift>}{Enter}{/Shift}two");
    expect(ta.value).toBe("one\ntwo");
    expect(onSend).not.toHaveBeenCalled();
    await user.type(ta, "{Enter}");
    expect(onSend).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(onSend).toHaveBeenCalledTimes(2);
  });

  it("does not send while a turn is running, and ignores the Enter of an IME composition", () => {
    const onSend = vi.fn();
    const { rerender } = render(<Box onSend={onSend} busy />);
    const ta = screen.getByLabelText("Message to Ask AI");
    fireEvent.change(ta, { target: { value: "hi" } });
    fireEvent.keyDown(ta, { key: "Enter" });
    expect(onSend).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Send" }).getAttribute("aria-disabled")).toBe("true");
    rerender(<Box onSend={onSend} />);
    fireEvent.keyDown(screen.getByLabelText("Message to Ask AI"), { key: "Enter", isComposing: true });
    expect(onSend).not.toHaveBeenCalled();
  });

  it("sendDisabledReason: the empty message wins over a running turn, nothing when it can send", () => {
    expect(sendDisabledReason({ empty: true })).toBe("Type a request");
    expect(sendDisabledReason({ empty: true, busy: true })).toBe("Type a request");
    expect(sendDisabledReason({ empty: false, busy: true })).toBe("Waiting for the answer");
    expect(sendDisabledReason({ empty: false })).toBeUndefined();
  });

  it("sendDisabledReason: no source chosen comes first, then the empty message", () => {
    expect(sendDisabledReason({ empty: false, noSource: true })).toBe("Choose a source first");
    expect(sendDisabledReason({ empty: true, noSource: true, busy: true })).toBe("Choose a source first");
  });

  it("no source chosen: the box is read-only with aria-disabled, keeps its text, and the send button is aria-disabled", () => {
    render(<MessageBox label="Message to Ask AI" value="carried" onChange={() => {}} onSend={() => {}} noSource />);
    const ta = screen.getByLabelText("Message to Ask AI") as HTMLTextAreaElement;
    expect(ta.readOnly).toBe(true);
    expect(ta.getAttribute("aria-disabled")).toBe("true");
    expect(ta.disabled).toBe(false);
    expect(ta.value).toBe("carried");
    expect(screen.getByRole("button", { name: "Send" }).getAttribute("aria-disabled")).toBe("true");
  });

  it("an empty or whitespace-only box: the button is aria-disabled, focusable, sends nothing, and its tooltip gives the reason, not Send", async () => {
    const onSend = vi.fn();
    const user = userEvent.setup();
    render(<Box onSend={onSend} />);
    const send = screen.getByRole("button", { name: "Send" });
    expect(send.getAttribute("aria-disabled")).toBe("true");
    await user.click(send);
    expect(onSend).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Message to Ask AI"), "  {Shift>}{Enter}{/Shift} ");
    expect(screen.getByRole("button", { name: "Send" }).getAttribute("aria-disabled")).toBe("true");
    send.focus();
    expect(document.activeElement).toBe(send);
    expect((await screen.findByRole("tooltip")).textContent).toBe("Type a request");
    expect(screen.queryByText("Send", { selector: '[role="tooltip"]' })).toBeNull();
  });

  it("a running turn: aria-disabled, the tooltip says Waiting for the answer, the text stays editable; a message enables it with the tooltip Send", async () => {
    const onSend = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<Box onSend={onSend} busy />);
    const ta = screen.getByLabelText("Message to Ask AI") as HTMLTextAreaElement;
    await user.type(ta, "hi");
    expect(ta.value).toBe("hi");
    const send = screen.getByRole("button", { name: "Send" });
    expect(send.getAttribute("aria-disabled")).toBe("true");
    send.focus();
    expect((await screen.findByRole("tooltip")).textContent).toBe("Waiting for the answer");
    await user.click(send);
    expect(onSend).not.toHaveBeenCalled();
    rerender(<Box onSend={onSend} />);
    const ready = screen.getByRole("button", { name: "Send" });
    expect(ready.hasAttribute("aria-disabled")).toBe(false);
    ready.blur();
    ready.focus();
    expect((await screen.findByRole("tooltip")).textContent).toBe("Send");
  });

  it("grows to 8 lines of 20 px (160 px), no more", () => {
    render(<Box onSend={() => {}} />);
    const ta = screen.getByLabelText("Message to Ask AI") as HTMLTextAreaElement;
    Object.defineProperty(ta, "scrollHeight", { configurable: true, get: () => 400 });
    fireEvent.change(ta, { target: { value: "x\n".repeat(10) } });
    expect(ta.style.height).toBe("160px");
    Object.defineProperty(ta, "scrollHeight", { configurable: true, get: () => 60 });
    fireEvent.change(ta, { target: { value: "x\ny\nz" } });
    expect(ta.style.height).toBe("60px");
  });
});

describe("the conversation parts", () => {
  it("a message enters with the enter class only when asked", () => {
    const { container } = render(<><ChatMessage from="user" enter>hi</ChatMessage><ChatMessage from="assistant">hello</ChatMessage></>);
    const [u, a] = [...container.querySelectorAll(".pl-msg")];
    expect(u?.className).toContain("pl-msg--user");
    expect(u?.className).toContain("pl-msg--enter");
    expect(a?.className).not.toContain("pl-msg--enter");
  });

  it("a step is a pulsing dot until it is done, then a check", () => {
    const { container } = render(<ChatSteps steps={[{ label: "Read your request", done: true }, { label: "Building", done: false }]} />);
    const [done, working] = [...container.querySelectorAll(".pl-step")];
    expect(done?.querySelector(".pl-step__check")).toBeTruthy();
    expect(done?.querySelector(".pl-step__dot")).toBeNull();
    expect(working?.querySelector(".pl-step__dot")).toBeTruthy();
    expect(working?.textContent).toContain("working");
  });

  it("a summary row reports its widget on hover and focus, and none on leave and blur", async () => {
    const on = vi.fn();
    const user = userEvent.setup();
    render(<ChatSummary rows={[{ id: "a", title: "Sales by category", action: "Added" }]} onHover={on} />);
    const row = screen.getByText("Sales by category").closest("li")!;
    await user.hover(row);
    expect(on).toHaveBeenLastCalledWith("a");
    await user.unhover(row);
    expect(on).toHaveBeenLastCalledWith(undefined);
    row.focus();
    expect(on).toHaveBeenLastCalledWith("a");
    row.blur();
    expect(on).toHaveBeenLastCalledWith(undefined);
  });

  it("clarify options are buttons that report the chosen one", async () => {
    const pick = vi.fn();
    render(<ChatOptions options={["city", "channel"]} onPick={pick} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "channel" }));
    expect(pick).toHaveBeenCalledWith("channel");
  });

  it("the scope chip names the widget and clears it", async () => {
    const clear = vi.fn();
    render(<ScopeChip title="Sales by category" onClear={clear} />);
    expect(screen.getByText("Sales by category")).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Clear selected widget Sales by category" }));
    expect(clear).toHaveBeenCalled();
  });
});

describe("the panel as drawn (app-shell, group 8)", () => {
  const css = readFileSync(resolve(import.meta.dirname, "../src/styles/chat.css"), "utf8");
  const rule = (sel: string) => css.split("\n").find((l) => l.startsWith(`${sel} {`)) ?? "";

  it("draws the send button filled when it can send, pale and inert when aria-disabled, with the existing tokens only (chat-send-disabled)", () => {
    const sel = (extra: string) => css.split("\n").filter((l) => l.startsWith(".pl-icon-button.pl-msgbox__send")).filter((l) => l.includes(extra)).join("\n");
    expect(css).toContain(".pl-icon-button.pl-msgbox__send { background: var(--color-surface-inverse); color: var(--color-icon-inverse); }");
    expect(sel(":hover:not([aria-disabled=\"true\"]) {")).toContain("background: var(--color-surface-inverse-hover)");
    const off = css.split("\n").find((l) => l.startsWith(".pl-icon-button.pl-msgbox__send[aria-disabled=\"true\"],")) ?? "";
    expect(off).toContain("background: var(--color-surface-inverse-disabled); color: var(--color-text-muted); cursor: not-allowed;");
    for (const state of [":hover", ":focus-visible"]) expect(off).toContain(`[aria-disabled="true"]${state}`);
    expect(off).not.toContain("opacity");
    expect(rule(".pl-msgbox__input::placeholder")).toContain("color: var(--color-text-subtle)");
  });

  it("sizes the log, the steps, the summary row and the message text (review-fixes-3)", () => {
    expect(rule(".pl-chat__log")).toContain("padding: var(--space-4);");
    expect(rule(".pl-summary__row")).toContain("padding: 6px 10px;");
    expect(rule(".pl-summary__action")).toContain("color: var(--color-text-muted)");
    const { container } = render(<><ChatMessage from="user">Hi</ChatMessage><ChatSteps steps={[{ label: "Query", done: true }]} /></>);
    expect(container.querySelector(".pl-msg__text")?.className).toContain("pl-t-body");
    expect(container.querySelector(".pl-steps")?.className).toContain("pl-t-label");
  });

  it("has a 48 px header, space-4 before the title and space-3 after the button", () => {
    const r = rule(".pl-chat__header");
    expect(r).toContain("height: 48px");
    expect(r).toContain("padding: 0 var(--space-3) 0 var(--space-4)");
  });

  it("has a composer with space-4 around it and space-3 above, and a 72 px box", () => {
    expect(rule(".pl-chat__footer")).toContain("padding: var(--space-3) var(--space-4) var(--space-4)");
    expect(rule(".pl-msgbox__field")).toContain("min-height: 72px");
    expect(css).toContain(".pl-msgbox__input::placeholder { color: var(--color-text-subtle); }");
  });

  it("puts the unread dot on the corner of the strip's button, 8 px, accent-fill", () => {
    const r = rule(".pl-chat__unread");
    expect(r).toContain("width: 8px");
    expect(r).toContain("top: calc(var(--pl-chat-inset) - 4px)");
    expect(r).toContain("right: calc(var(--pl-chat-inset) - 4px)");
    expect(r).toContain("var(--color-accent-fill)");
    expect(css).toContain("--pl-chat-inset: calc((48px - var(--size-control-s)) / 2)");
  });

  it("draws no source line when the box has no source (a select is above it)", () => {
    const { container } = render(<MessageBox label="m" value="" onChange={() => {}} onSend={() => {}} caption="note" />);
    expect(container.querySelector(".pl-msgbox__source")).toBeNull();
    expect(container.querySelector(".pl-msgbox__caption")?.textContent).toBe("note");
  });
});
