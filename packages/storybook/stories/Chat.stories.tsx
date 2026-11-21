import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ForcedStates } from "./forced.js";
import { ArrowUpIcon, Button, ChatLog, ChatMessage, ChatOptions, ChatPanel, ChatSteps, ChatSummary, CloseIcon, MessageBox, PanelCloseIcon, ScopeChip, SparklesIcon } from "@paneloom/design-system";

const meta = { title: "Chat", component: ChatPanel, parameters: { design: { figma: "ChatPanel" } } } satisfies Meta<typeof ChatPanel>;
export default meta;
type Story = StoryObj;

const tall = "calc(var(--layout-row-unit) * 6)";

function Conversation() {
  return (
    <>
      <ChatMessage from="user">Monthly revenue by plan</ChatMessage>
      <ChatMessage from="assistant">
        <span>I added two widgets.</span>
        <ChatSteps steps={[{ label: "Read your request", done: true }, { label: "Built and checked 2 widgets", done: true }, { label: "Saved version 2", done: true }]} />
        <ChatSummary rows={[{ id: "a", title: "Revenue by month", action: "Added" }, { id: "b", title: "Revenue by plan", action: "Added" }]} />
        <Button size="s">Undo</Button>
      </ChatMessage>
      <ChatMessage from="user">Split it by region</ChatMessage>
      <ChatMessage from="assistant">
        <span>There is no “region” column. Which one did you mean?</span>
        <ChatOptions options={["city", "channel"]} onPick={() => {}} />
      </ChatMessage>
      <ChatMessage from="user">city</ChatMessage>
      <ChatMessage from="assistant">
        <ChatSteps steps={[{ label: "Reading your request", done: false }]} />
      </ChatMessage>
    </>
  );
}

function Box({ value: initial = "" }: { value?: string }) {
  const [value, setValue] = useState(initial);
  return <MessageBox label="Message to Ask AI" placeholder="Describe the dashboard you want" value={value} onChange={setValue} onSend={() => setValue("")} source="CRM" caption="Visible to everyone with access to this dashboard." />;
}

/** Expanded: 340 px, the log (user messages on the right on `surface-sunken`, answers with steps, summary and Undo), the scope chip and the box. */
export const Expanded: Story = {
  render: () => (
    <div style={{ height: tall }}>
      <ChatPanel collapsed={false} onCollapsedChange={() => {}} footer={<><ScopeChip title="Sales by category" onClear={() => {}} /><Box /></>}>
        <ChatLog scrollKey={0}><Conversation /></ChatLog>
      </ChatPanel>
    </div>
  ),
};

/** Collapsed: a 48 px strip with one icon button; the dot says an answer arrived meanwhile. */
export const Collapsed: Story = {
  render: () => (
    <div style={{ display: "flex", gap: "var(--layout-gutter)", height: tall }}>
      {[false, true].map((unread) => (
        <ChatPanel key={String(unread)} collapsed onCollapsedChange={() => {}} unread={unread} footer={null}>
          <ChatLog scrollKey={0}>{null}</ChatLog>
        </ChatPanel>
      ))}
    </div>
  ),
};

/** The box grows to 8 lines (160 px), then scrolls; the arrow stays inside the field. */
export const LongMessage: Story = {
  render: () => (
    <div style={{ width: 340 }}>
      <Box value={Array.from({ length: 10 }, (_, i) => `Line ${i + 1}`).join("\n")} />
    </div>
  ),
};

/** The icons of the panel (Lucide `sparkles`, `panel-left-close`, `arrow-up`, `x`). */
export const Icons: Story = {
  render: () => (
    <div style={{ display: "flex", gap: "var(--layout-gutter)", color: "var(--color-icon-default)" }}>
      <SparklesIcon />
      <PanelCloseIcon />
      <ArrowUpIcon />
      <CloseIcon />
    </div>
  ),
};

/** The send button: enabled, hovered, focused with the keyboard, and disabled because the box is empty ("Type a request"). Hover and focus are forced with the classes of `forced.tsx`; both themes come from the toolbar. */
export const SendButton: Story = {
  name: "MessageBox send button",
  render: () => {
    const states = [
      { name: "Enabled", value: "Monthly revenue", className: undefined },
      { name: "Hover", value: "Monthly revenue", className: "force-hover" },
      { name: "Focus visible", value: "Monthly revenue", className: "force-focus" },
      { name: "Disabled", value: "", className: undefined },
    ];
    return (
      <>
        <ForcedStates />
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--layout-gutter)", alignItems: "flex-start" }}>
          {states.map((s) => (
            <div key={s.name} style={{ width: 340 }}>
              <p className="pl-t-label" style={{ margin: "0 0 var(--space-2)", color: "var(--color-text-muted)" }}>{s.name}</p>
              <div className={s.className}>
                <Box value={s.value} />
              </div>
            </div>
          ))}
        </div>
      </>
    );
  },
};
