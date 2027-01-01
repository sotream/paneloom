import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { ChatActions, ChatNote, ChatTurn, FunnelIcon, ChatEnded, ChatLog, ChatMessage, ChatOptions, ChatWorking, formatElapsed, ChatPanel, ChatSummary, MessageBox, ScopeChip, sendDisabledReason } from "../src/index.js";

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

  it("Escape closes the sheet and leaves the panel of a wide window open", () => {
    for (const sheet of [true, false]) {
      const { container, unmount } = render(<Panel sheet={sheet} />);
      fireEvent.keyDown(screen.getByText("footer"), { key: "Escape" });
      expect(container.querySelector(".pl-chat") === null).toBe(sheet);
      unmount();
    }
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
    return <MessageBox label="Message to Ask AI" value={v} onChange={setV} onSend={onSend} busy={busy} placeholder="Ask for a change" caption="Visible to everyone with access to this dashboard." />;
  }

  it("has a labelled textarea, the caption under it, and the arrow button inside the field", () => {
    const { container } = render(<Box onSend={() => {}} />);
    const ta = screen.getByLabelText("Message to Ask AI");
    expect(ta.tagName).toBe("TEXTAREA");
    const lines = container.querySelectorAll(".pl-msgbox__lines > p");
    expect([...lines].map((l) => l.textContent)).toEqual(["Visible to everyone with access to this dashboard."]);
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

  it("a leading node sits inside the field, before the arrow, and the box has no read-only state", () => {
    const { container } = render(<MessageBox label="Message to Ask AI" value="carried" onChange={() => {}} onSend={() => {}} leading={<button type="button">Data source Shop</button>} />);
    const field = container.querySelector(".pl-msgbox__field")!;
    expect(field.className).toContain("pl-msgbox__field--leading");
    expect(field.contains(screen.getByRole("button", { name: "Data source Shop" }))).toBe(true);
    const ta = screen.getByLabelText("Message to Ask AI") as HTMLTextAreaElement;
    expect(ta.readOnly).toBe(false);
    expect(ta.value).toBe("carried");
    expect(container.querySelector(".pl-msgbox__lines")).toBeNull();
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

describe("MessageBox while a turn runs (ask-ai-panel-states)", () => {
  function Running({ onSend, onStop, initial = "" }: { onSend: () => void; onStop: () => void; initial?: string }) {
    const [v, setV] = useState(initial);
    return <MessageBox label="Message to Ask AI" value={v} onChange={setV} onSend={onSend} running onStop={onStop} />;
  }

  it("the send button is Stop with or without text: named and tooltipped Stop, the 8 by 8 square, not aria-disabled", async () => {
    const onStop = vi.fn();
    const user = userEvent.setup();
    const { container, rerender } = render(<Running onSend={() => {}} onStop={onStop} />);
    const stop = screen.getByRole("button", { name: "Stop" });
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    expect(stop.hasAttribute("aria-disabled")).toBe(false);
    expect(stop.querySelector("span.pl-stop-square")).not.toBeNull();
    stop.focus();
    expect((await screen.findByRole("tooltip")).textContent).toBe("Stop");
    await user.click(stop);
    expect(onStop).toHaveBeenCalledTimes(1);
    rerender(<Running onSend={() => {}} onStop={onStop} initial="x" />);
    expect(container.querySelector(".pl-msgbox__field")?.contains(screen.getByRole("button", { name: "Stop" }))).toBe(true);
  });

  it("saving the first dashboard: Stop is aria-disabled and focusable with the tooltip Saving the dashboard, and a click does nothing", async () => {
    const onStop = vi.fn();
    const user = userEvent.setup();
    render(<MessageBox label="Message to Ask AI" value="x" onChange={() => {}} onSend={() => {}} running saving onStop={onStop} />);
    const stop = screen.getByRole("button", { name: "Stop" });
    expect(stop.getAttribute("aria-disabled")).toBe("true");
    expect(stop.hasAttribute("disabled")).toBe(false);
    stop.focus();
    expect((await screen.findByRole("tooltip")).textContent).toBe("Saving the dashboard");
    await user.click(stop);
    await user.keyboard("{Enter}");
    expect(onStop).not.toHaveBeenCalled();
  });

  it("Enter does nothing, Shift+Enter adds a line, and everything typed stays one draft", async () => {
    const onSend = vi.fn();
    const user = userEvent.setup();
    render(<Running onSend={onSend} onStop={() => {}} />);
    const ta = screen.getByLabelText("Message to Ask AI") as HTMLTextAreaElement;
    await user.type(ta, "also by month{Enter}more{Shift>}{Enter}{/Shift}end");
    expect(ta.value).toBe("also by monthmore\nend");
    expect(onSend).not.toHaveBeenCalled();
  });

  it("a conversation that is still loading (busy) keeps the Waiting for the answer reason and is not Stop", () => {
    render(<MessageBox label="Message to Ask AI" value="hi" onChange={() => {}} onSend={() => {}} busy />);
    expect(screen.getByRole("button", { name: "Send" }).getAttribute("aria-disabled")).toBe("true");
    expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
  });
});

describe("the working line and the ended states (ask-ai-panel-states)", () => {
  it("formats the counter: seconds under a minute, then minutes and seconds", () => {
    expect([4, 12, 59, 60, 65, 3600].map(formatElapsed)).toEqual(["4 s", "12 s", "59 s", "1 min 0 s", "1 min 5 s", "60 min 0 s"]);
  });

  it("shows the three dots and the words at once; the counter from 5 s, hidden from assistive technology; the local line from 10 s and only for a local model", () => {
    vi.useFakeTimers();
    try {
      const { container } = render(<><ChatWorking /><ChatWorking local /></>);
      const [plain, local] = [...container.querySelectorAll(".pl-working")] as HTMLElement[];
      expect(plain!.querySelectorAll(".pl-dots > i")).toHaveLength(3);
      expect(plain!.querySelector(".pl-working__line")?.className).toContain("pl-t-label");
      expect(plain!.textContent).toContain("Working on your request");
      act(() => void vi.advanceTimersByTime(4000));
      expect(container.querySelector(".pl-working__count")).toBeNull();
      act(() => void vi.advanceTimersByTime(8000));
      const count = plain!.querySelector(".pl-working__count")!;
      expect(count.textContent).toBe("· 12 s");
      expect(count.getAttribute("aria-hidden")).toBe("true");
      expect(plain!.querySelector(".pl-working__local")).toBeNull();
      expect(local!.querySelector(".pl-working__local")?.textContent).toBe("Using a free local model, so answers can take a while.");
      act(() => void vi.advanceTimersByTime(53000));
      expect(plain!.querySelector(".pl-working__count")?.textContent).toBe("· 1 min 5 s");
    } finally {
      vi.useRealTimers();
    }
  });

  it("the local line is not there before 10 s", () => {
    vi.useFakeTimers();
    try {
      const { container } = render(<ChatWorking local />);
      act(() => void vi.advanceTimersByTime(9000));
      expect(container.querySelector(".pl-working__local")).toBeNull();
      act(() => void vi.advanceTimersByTime(1000));
      expect(container.querySelector(".pl-working__local")).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("Stopped has no icon and a Retry icon button; a failure has the circle-alert and, where it cannot help, no Retry; an action sits beside Retry", async () => {
    const onRetry = vi.fn();
    const { container } = render(
      <>
        <ChatEnded tone="stopped" onRetry={onRetry}>Stopped. Nothing changed.</ChatEnded>
        <ChatEnded tone="error">Cut off.</ChatEnded>
        <ChatEnded tone="error" action={<button type="button">Send again</button>}>Changed.</ChatEnded>
      </>,
    );
    const [stopped, failed, again] = [...container.querySelectorAll(".pl-ended")] as HTMLElement[];
    expect(stopped!.querySelector("svg.pl-ended__icon")).toBeNull();
    expect(stopped!.querySelector(".pl-ended__text")?.className).toContain("pl-t-body");
    expect(failed!.querySelector("svg.lucide-circle-alert.pl-ended__icon")).not.toBeNull();
    expect(failed!.querySelector("button")).toBeNull();
    expect(failed!.querySelector("[role=alert]")).not.toBeNull();
    expect(again!.querySelector(".pl-ended__actions button")?.textContent).toBe("Send again");
    await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(stopped!.querySelector("svg.lucide-rotate-ccw")).not.toBeNull();
  });

  it("styles the working line and the ended states with tokens, and the dots stay still under reduced motion", () => {
    const text = readFileSync(resolve(import.meta.dirname, "../src/styles/chat.css"), "utf8");
    expect(text).toMatch(/\.pl-dots > i \{[^}]*width: 4px; height: 4px[^}]*background: var\(--color-accent-fill\)/);
    expect(text).toContain(".pl-dots { flex: none; display: inline-flex; align-items: center; gap: 2px; }");
    expect(text).toMatch(/\.pl-working__count \{ color: var\(--color-text-subtle\)/);
    expect(text).toMatch(/\.pl-ended__icon \{[^}]*color: var\(--color-status-error\)/);
    expect(text).toMatch(/\.pl-ended--stopped \.pl-ended__text \{ color: var\(--color-text-muted\)/);
    expect(text.slice(text.indexOf("@media (prefers-reduced-motion"))).toContain(".pl-dots > i:nth-child(3) { animation: none; }");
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

  it("a summary row reports its widget on hover and focus, and none on leave and blur", async () => {
    const on = vi.fn();
    const user = userEvent.setup();
    render(<ChatSummary rows={[{ id: "a", title: "Sales by category", action: "Added" }]} onHover={on} />);
    const row = screen.getByText("Sales by category").closest("li")!;
    await user.hover(row);
    expect(on).toHaveBeenLastCalledWith("a");
    await user.unhover(row);
    expect(on).toHaveBeenLastCalledWith(undefined);
    row.querySelector("button")!.focus();
    expect(on).toHaveBeenLastCalledWith("a");
    row.querySelector("button")!.blur();
    expect(on).toHaveBeenLastCalledWith(undefined);
  });

  it("a row draws its type icon, the action word and the assumption; Enter and click activate it; an inert row does nothing", async () => {
    const hover = vi.fn();
    const go = vi.fn();
    const user = userEvent.setup();
    render(<ChatSummary rows={[{ id: "f", title: "Channel", action: "added", type: "Filter", assumption: "Unsure." }, { id: "g", title: "Gone", action: "removed", type: "KpiCard", inert: true }]} onHover={hover} onActivate={go} />);
    const row = screen.getByText("Channel").closest("li")!;
    expect(row.querySelector("svg.lucide-funnel")).toBeTruthy();
    expect(row.querySelector(".pl-summary__action")?.textContent).toBe("added");
    expect(row.querySelector(".pl-summary__assumption")?.textContent).toBe("Unsure.");
    await user.click(row.querySelector("button")!);
    expect(go).toHaveBeenLastCalledWith("f");
    row.querySelector("button")!.focus();
    await user.keyboard("{Enter}");
    expect(go).toHaveBeenCalledTimes(2);
    const gone = screen.getByText("Gone").closest("li")!;
    expect(gone.querySelector("button")).toBeNull();
    await user.click(gone);
    await user.hover(gone);
    expect(go).toHaveBeenCalledTimes(2);
    expect(hover).not.toHaveBeenCalledWith("g");
  });

  it("the actions line: Version N opens History, Undo is an icon button, Undone takes its place", async () => {
    const version = vi.fn();
    const undo = vi.fn();
    const user = userEvent.setup();
    const { rerender, container } = render(<ChatActions version={7} onVersion={version} onUndo={undo} />);
    await user.click(screen.getByRole("button", { name: "Version 7" }));
    expect(version).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(undo).toHaveBeenCalledTimes(1);
    rerender(<ChatActions version={7} onVersion={version} onUndo={undo} undoDisabled />);
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(undo).toHaveBeenCalledTimes(1);
    rerender(<ChatActions version={7} onVersion={version} undone />);
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(container.textContent).toBe("Version 7 · Undone");
  });

  it("a note and a turn are plain wrappers", () => {
    const { container } = render(<ChatTurn><ChatNote>Fixed an invalid answer before saving.</ChatNote></ChatTurn>);
    expect(container.querySelector(".pl-turn .pl-chat-note.pl-t-caption")?.textContent).toBe("Fixed an invalid answer before saving.");
    expect(FunnelIcon).toBeTypeOf("function");
  });

  it("a long clarify option wraps inside its container instead of running past it", () => {
    const long = "Count the leads that reached the qualified stage this quarter";
    const { container } = render(<div style={{ width: 308 }}><ChatOptions options={[long, "city"]} onPick={() => {}} /></div>);
    const r = readFileSync(resolve(import.meta.dirname, "../src/styles/chat.css"), "utf8").split("\n").find((l) => l.startsWith(".pl-options .pl-button {")) ?? "";
    expect(r).toContain("white-space: normal");
    expect(r).toContain("max-width: 100%");
    expect(r).toContain("height: auto");
    expect(r).toContain("text-align: left");
    expect(container.querySelectorAll(".pl-options .pl-button")).toHaveLength(2);
  });

  it("clarify options are buttons that report the chosen one", async () => {
    const pick = vi.fn();
    render(<ChatOptions options={["city", "channel"]} onPick={pick} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "channel" }));
    expect(pick).toHaveBeenCalledWith("channel");
  });

  it("with notes every option is a ChatOption: two lines in its name, and the pick is the first", async () => {
    const pick = vi.fn();
    const { container } = render(<ChatOptions options={["Only without VAT", "Add them as stored"]} notes={["2,096 of 3,044 rows, Jan–Aug", "All 3,044 rows, mixed"]} onPick={pick} />);
    expect(container.querySelectorAll(".pl-options > .pl-chat-option")).toHaveLength(2);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Only without VAT 2,096 of 3,044 rows, Jan–Aug" }));
    await user.tab();
    await user.keyboard("{Enter}");
    expect(pick.mock.calls).toEqual([["Only without VAT"], ["Add them as stored"]]);
  });

  it("the scope chip names the widget and clears it", async () => {
    const clear = vi.fn();
    render(<ScopeChip title="Sales by category" onClear={clear} />);
    expect(screen.getByText("Sales by category")).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Clear selected widget Sales by category" }));
    expect(clear).toHaveBeenCalled();
  });

  it("the chip's glyph and title are one button that opens the widget; showScope gates the slot; a caption holds author, a separator and the widget", async () => {
    const open = vi.fn();
    const { container } = render(
      <>
        <ScopeChip title="Sales" type="BarChart" onOpen={open} onClear={() => {}} />
        <ChatPanel collapsed={false} onCollapsedChange={() => {}} scope={<i>chip</i>} footer={null}>x</ChatPanel>
        <ChatMessage from="user" author="Olena" widget={{ title: "Revenue", type: "BarChart" }}>hi</ChatMessage>
        <ChatMessage from="user" widget={{ title: "Own", type: "KpiCard" }}>hi</ChatMessage>
      </>,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Show Sales on the dashboard" }));
    expect(open).toHaveBeenCalled();
    expect(container.querySelector(".pl-chip svg")?.getAttribute("width")).toBe("16");
    expect(screen.queryByText("chip")).toBeNull();
    const [a, b] = Array.from(container.querySelectorAll(".pl-msg__caption"));
    expect(a!.textContent).toBe("Olena·Revenue");
    expect(a!.querySelector("svg")?.getAttribute("width")).toBe("12");
    expect(b!.textContent).toBe("Own");
  });
});

describe("the panel as drawn (app-shell, group 8)", () => {
  const css = readFileSync(resolve(import.meta.dirname, "../src/styles/chat.css"), "utf8");
  const rule = (sel: string) => css.split("\n").find((l) => l.startsWith(`${sel} {`)) ?? "";

  it("draws the send button on a surface-action-soft plate when it can send, with no plate and a border-strong arrow when aria-disabled (ask-ai-panel-states)", () => {
    const sel = (extra: string) => css.split("\n").filter((l) => l.startsWith(".pl-icon-button.pl-msgbox__send")).filter((l) => l.includes(extra)).join("\n");
    expect(css).toContain(".pl-icon-button.pl-msgbox__send { background: var(--color-surface-action-soft); color: var(--color-icon-default); }");
    expect(sel(":hover:not([aria-disabled=\"true\"])")).toContain("background: var(--color-surface-action-soft-hover)");
    expect(sel(":focus-visible:not([aria-disabled=\"true\"])")).toContain("background: var(--color-surface-action-soft-hover)");
    expect(css).not.toContain("surface-inverse");
    const off = css.split("\n").find((l) => l.startsWith(".pl-icon-button.pl-msgbox__send[aria-disabled=\"true\"],")) ?? "";
    expect(off).toContain("background: transparent; color: var(--color-border-strong); cursor: not-allowed;");
    for (const state of [":hover", ":focus-visible"]) expect(off).toContain(`[aria-disabled="true"]${state}`);
    expect(off).not.toContain("opacity");
    expect(rule(".pl-msgbox__input::placeholder")).toContain("color: var(--color-text-subtle)");
  });

  it("sizes the log, the summary row and the message text (review-fixes-3)", () => {
    expect(rule(".pl-chat__log")).toContain("padding: var(--space-4);");
    expect(rule(".pl-summary__row")).toContain("min-height: 24px;");
    expect(rule(".pl-summary__row")).toContain("margin: 0 -6px; padding: 0 6px;");
    expect(rule(".pl-summary__action")).toContain("color: var(--color-text-muted)");
    const { container } = render(<><ChatMessage from="user">Hi</ChatMessage></>);
    expect(container.querySelector(".pl-msg__text")?.className).toContain("pl-t-body");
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
