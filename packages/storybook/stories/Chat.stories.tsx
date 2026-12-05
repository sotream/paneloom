import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ForcedStates } from "./forced.js";
import { Stack } from "./frame.js";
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
  return <MessageBox label="Message to Ask AI" placeholder="Describe the dashboard you want" value={value} onChange={setValue} onSend={() => setValue("")} caption="Visible to everyone with access to this dashboard." />;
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

/** The `leading` slot: the source trigger of the start screen sits inside the field at the bottom left, beside the arrow; no caption line under the box. */
export const WithLeading: Story = {
  render: () => (
    <div style={{ width: 640, maxWidth: "100%" }}>
      <MessageBox label="Message to Ask AI" placeholder="Describe the dashboard you want" value="" onChange={() => {}} onSend={() => {}} leading={<Button size="s" variant="ghost" icon={<SparklesIcon />}>Data source CRM</Button>} />
    </div>
  ),
};

function SendBox({ value, busy }: { value: string; busy?: boolean }) {
  return <MessageBox label="Message to Ask AI" placeholder="Describe the dashboard you want" value={value} onChange={() => {}} onSend={() => {}} busy={busy} />;
}

/**
 * The send button of the message box in its states (shown in both themes). Enabled: filled like a primary Button. Disabled (an empty message, or a turn is running): `aria-disabled`,
 * the pale `surface-inverse-disabled` fill and a muted arrow, a not-allowed cursor, no hover change, no press scale, no icon gesture; it stays focusable and its tooltip gives the reason
 * ("Type a request", "Waiting for the answer"). Hover and focus are forced here with a class; the real rules are in `chat.css`.
 */
export const SendButton: Story = {
  render: () => (
    <div style={{ width: 340 }}>
      <ForcedStates />
      <Stack>
        <div style={{ width: "100%" }}><SendBox value="Monthly revenue by plan" /></div>
        <div style={{ width: "100%" }} className="force-hover"><SendBox value="Monthly revenue by plan" /></div>
        <div style={{ width: "100%" }} className="force-focus"><SendBox value="Monthly revenue by plan" /></div>
        <div style={{ width: "100%" }}><SendBox value="" /></div>
        <div style={{ width: "100%" }} className="force-hover"><SendBox value="" /></div>
        <div style={{ width: "100%" }} className="force-focus"><SendBox value="" /></div>
        <div style={{ width: "100%" }}><SendBox value="Monthly revenue by plan" busy /></div>
      </Stack>
    </div>
  ),
};
