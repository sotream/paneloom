import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ForcedStates } from "./forced.js";
import { Stack } from "./frame.js";
import { ArrowUpIcon, Button, ChatActions, ChatEnded, ChatLog, ChatMessage, ChatNote, ChatOptions, ChatPanel, ChatSourceLine, ChatSummary, SearchableSelect, ChatTurn, ChatWorking, ChatTypeIcon, ChatWorkingDots, ChatWorkingMark, CloseIcon, FunnelIcon, MessageBox, PanelCloseIcon, ScopeChip, SparklesIcon, SquareIcon } from "@paneloom/design-system";

const meta = { title: "Chat", component: ChatPanel, parameters: { design: { figma: "ChatPanel" } } } satisfies Meta<typeof ChatPanel>;
export default meta;
type Story = StoryObj;

const tall = "calc(var(--layout-row-unit) * 6)";

const LOW = "Low confidence. The model was unsure about this widget. Check the query before relying on it.";

function Conversation() {
  return (
    <>
      <ChatTurn>
        <ChatMessage from="user" widget={{ title: "Revenue by month", type: "LineChart" }}>Monthly revenue by plan</ChatMessage>
        <ChatMessage from="assistant">
          <span>I added two widgets and changed one.</span>
          <ChatSummary
            rows={[
              { id: "a", title: "Revenue by month", action: "added", type: "LineChart" },
              { id: "b", title: "Revenue by plan", action: "added", type: "BarChart", assumption: LOW },
              { id: "c", title: "Plan", action: "changed", type: "Filter" },
            ]}
          />
          <ChatNote>Fixed an invalid answer before saving.</ChatNote>
          <ChatNote>Looked at 4 of 9 tables</ChatNote>
          <ChatActions version={2} onVersion={() => {}} onUndo={() => {}} />
        </ChatMessage>
      </ChatTurn>
      <ChatTurn>
        <ChatMessage from="user" author="Olena" widget={{ title: "Revenue by country", type: "BarChart" }}>Split it by region</ChatMessage>
        <ChatMessage from="assistant">
          <span>There is no “region” column. Which one did you mean?</span>
          <ChatOptions options={["city", "channel"]} onPick={() => {}} />
        </ChatMessage>
      </ChatTurn>
      <ChatTurn>
        <ChatMessage from="user">city</ChatMessage>
        <ChatMessage from="assistant">
          <ChatWorking />
        </ChatMessage>
      </ChatTurn>
    </>
  );
}

/** The change rows: the six type icons, the action words, an inert row (its widget is gone), the assumption line, and the actions line before and after Undo. */
export const Answer: Story = {
  render: () => (
    <div style={{ width: 340, padding: "var(--space-4)" }}>
      <ChatTurn>
        <ChatMessage from="assistant">
          <span>Here is what changed.</span>
          <ChatSummary
            rows={[
              { id: "k", title: "Revenue", action: "added", type: "KpiCard" },
              { id: "l", title: "Revenue by month", action: "changed", type: "LineChart" },
              { id: "b", title: "Sales by category", action: "added", type: "BarChart", assumption: LOW },
              { id: "t", title: "Top customers", action: "added", type: "DataTable" },
              { id: "f", title: "Channel", action: "added", type: "Filter" },
              { id: "s", title: "3 widgets", action: "removed", type: "Several", inert: true },
            ]}
          />
          <ChatActions version={7} onVersion={() => {}} onUndo={() => {}} />
        </ChatMessage>
      </ChatTurn>
      <ChatTurn>
        <ChatMessage from="assistant">
          <ChatSummary rows={[{ id: "x", title: "Revenue", action: "added", type: "KpiCard", inert: true }]} />
          <ChatActions version={7} onVersion={() => {}} undone />
        </ChatMessage>
      </ChatTurn>
    </div>
  ),
};

/** Clarify options in the 340 px panel: a long one wraps inside the panel (a multi-line secondary `s` button, left-aligned), short ones share rows. */
export const ClarifyLongOption: Story = {
  render: () => (
    <div style={{ width: 340, padding: "var(--space-4)", boxSizing: "border-box" }}>
      <ChatMessage from="assistant">
        <span>Which one did you mean?</span>
        <ChatOptions options={["Count the leads that reached the qualified stage this quarter", "city", "channel"]} onPick={() => {}} />
      </ChatMessage>
    </div>
  ),
};

const ChangeSource = () => <SearchableSelect label="Data source" options={[{ value: "a", label: "Shop" }]} value="a" onChange={() => {}} searchLabel="Search sources" noMatch="No sources" trigger="button" triggerName="Change source" valueText={() => "Change source"} />;

/** The line under the latest answer: "Source: <name>" (cut in the middle when it does not fit) and the ghost `s` button "Change source" (the select with `trigger="button"`). */
export const SourceLine: Story = {
  render: () => (
    <div style={{ width: 340, padding: "var(--space-4)" }}>
      <ChatMessage from="assistant">
        <span>There is no such data in this source.</span>
        <ChatSourceLine text="Source: Shop" title="Shop">
          <ChangeSource />
        </ChatSourceLine>
      </ChatMessage>
      <ChatMessage from="assistant">
        <span>Which one did you mean?</span>
        <ChatOptions options={["city", "channel"]} onPick={() => {}} />
        <ChatSourceLine text="Source: quarterly_revenue_export_all_regions_final_reviewed_by_finance_2024-Q3_v12.csv" title="quarterly_revenue_export_all_regions_final_reviewed_by_finance_2024-Q3_v12.csv">
          <ChangeSource />
        </ChatSourceLine>
      </ChatMessage>
    </div>
  ),
};

/** A removal proposal: rows with no action word and the secondary button; an older one keeps its rows and has no button. */
export const Removal: Story = {
  render: () => (
    <div style={{ width: 340, padding: "var(--space-4)" }}>
      <ChatMessage from="assistant">
        <span>I can remove these two widgets.</span>
        <ChatSummary rows={[{ id: "a", title: "Revenue by month", type: "LineChart" }, { id: "b", title: "Top customers", type: "DataTable" }]} />
        <Button size="s">Remove 2 widgets</Button>
      </ChatMessage>
    </div>
  ),
};

function Box({ value: initial = "" }: { value?: string }) {
  const [value, setValue] = useState(initial);
  return <MessageBox label="Message to Ask AI" placeholder="Describe the dashboard you want" value={value} onChange={setValue} onSend={() => setValue("")} caption="Visible to everyone with access to this dashboard." />;
}

/** Expanded: 340 px, the log (user messages on the right on `surface-sunken`, answers with change rows, notes and the actions line), the scope chip and the box. */
export const Expanded: Story = {
  render: () => (
    <div style={{ height: tall }}>
      <ChatPanel collapsed={false} onCollapsedChange={() => {}} footer={<Box />} showScope scope={<ScopeChip title="Sales by category" type="BarChart" onOpen={() => {}} onClear={() => {}} />}>
        <ChatLog scrollKey={0}><Conversation /></ChatLog>
      </ChatPanel>
    </div>
  ),
};

/** One message: the conversation is anchored to the composer, as in messengers. The request sits just above the working line and the box, with the space above it. */
export const OneMessage: Story = {
  render: () => (
    <div style={{ height: tall }}>
      <ChatPanel collapsed={false} onCollapsedChange={() => {}} footer={<Box />}>
        <ChatLog scrollKey={0}>
          <ChatTurn>
            <ChatMessage from="user">Revenue per month</ChatMessage>
            <ChatMessage from="assistant"><ChatWorking /></ChatMessage>
          </ChatTurn>
        </ChatLog>
      </ChatPanel>
    </div>
  ),
};

/** Collapsed: a 48 px strip with one icon button; one dot says an answer arrived meanwhile, three dots on a plate say the AI works. */
export const Collapsed: Story = {
  render: () => (
    <div style={{ display: "flex", gap: "var(--layout-gutter)", height: tall }}>
      {[{}, { unread: true }, { working: true }].map((flags, i) => (
        <ChatPanel key={i} collapsed onCollapsedChange={() => {}} {...flags} footer={null}>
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

/** The icons of the panel (Lucide `sparkles`, `panel-left-close`, `arrow-up`, `square`, `x`, and `funnel`, the mark of a Filter in a change row). */
export const Icons: Story = {
  render: () => (
    <div style={{ display: "flex", gap: "var(--layout-gutter)", color: "var(--color-icon-default)" }}>
      <SparklesIcon />
      <PanelCloseIcon />
      <ArrowUpIcon />
      <SquareIcon />
      <CloseIcon />
      <FunnelIcon />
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

function SendBox({ value, busy, running }: { value: string; busy?: boolean; running?: boolean }) {
  return <MessageBox label="Message to Ask AI" placeholder="Describe the dashboard you want" value={value} onChange={() => {}} onSend={() => {}} busy={busy} running={running} onStop={() => {}} />;
}

/**
 * The send button of the message box in its looks (shown in both themes). Something to send: a `surface-action-soft` plate and an `icon-default` arrow; hover and focus fill
 * `surface-action-soft-hover` and the arrow lifts 2 px. Empty (or a conversation still loading): `aria-disabled`, no plate, the arrow in `border-strong`, a not-allowed cursor, no hover
 * change, no press scale, no icon gesture; it stays focusable and its tooltip gives the reason ("Type a request", "Waiting for the answer"). A running turn: Stop, the same plate with the
 * 8 by 8 square (radius 1.5) in `icon-default`, which shrinks to 0.8 on hover and focus. Hover and focus are forced here with a class; the real rules are in `chat.css`.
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
        <div style={{ width: "100%" }}><SendBox value="Monthly revenue by plan" running /></div>
        <div style={{ width: "100%" }} className="force-hover"><SendBox value="" running /></div>
        <div style={{ width: "100%" }} className="force-focus"><SendBox value="" running /></div>
      </Stack>
    </div>
  ),
};

/** While the AI works: the three working dots and "Working on your request" (`label`, `text-muted`); from 5 s the counter (`text-subtle`); a local model adds the second line from 10 s. */
export const Working: Story = {
  render: () => (
    <Stack>
      <ChatWorkingDots />
      <ChatMessage from="user">Monthly revenue by plan</ChatMessage>
      <ChatMessage from="assistant"><ChatWorking /></ChatMessage>
      <ChatMessage from="assistant"><ChatWorking local /></ChatMessage>
    </Stack>
  ),
};

/** The type glyphs at 16 (chip, change rows) and 12 (a scoped message), and the working mark (three dots on a plate). */
export const TypeGlyphs: Story = {
  render: () => (
    <Stack>
      <div style={{ display: "flex", gap: "var(--space-2)" }}>
        {["KpiCard", "LineChart", "BarChart", "DataTable", "Filter"].flatMap((t) => [<ChatTypeIcon key={t} type={t} />, <ChatTypeIcon key={`${t}-12`} type={t} size={12} />])}
      </div>
      <div style={{ position: "relative", height: 24 }}>
        <ChatWorkingMark />
      </div>
    </Stack>
  ),
};

/** After Stop and after a failure: "Stopped. Nothing changed." in `text-muted`; a failure with the red `circle-alert` and the text in `text-default`; Retry only where trying again can help; `version_changed` offers "Send again". */
export const Ended: Story = {
  render: () => (
    <div style={{ width: 340 }}>
      <Stack>
        <ChatEnded tone="stopped" onRetry={() => {}}>Stopped. Nothing changed.</ChatEnded>
        <ChatEnded tone="error" onRetry={() => {}}>The model did not answer in time. Try again.</ChatEnded>
        <ChatEnded tone="error">The answer was too long for the model and was cut off. Ask for less, or one thing at a time.</ChatEnded>
        <ChatEnded tone="error">Remote models are not allowed. Allow them in <a href="#/settings">Settings</a>.</ChatEnded>
        <ChatEnded tone="error" action={<Button size="s" variant="secondary">Send again</Button>}>The dashboard changed meanwhile, so your message was not sent. It’s back in the field.</ChatEnded>
      </Stack>
    </div>
  ),
};
