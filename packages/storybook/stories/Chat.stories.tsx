import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState, type ReactNode } from "react";
import { ForcedStates } from "./forced.js";
import { Stack } from "./frame.js";
import { IdeasMenu, type IdeaRow, type IdeasSection, Button, ChatActions, ChatEnded, ChatLog, ChatMessage, ChatNote, ChatOption, ChatOptions, ChatPanel, ChatRemoveRow, ChatSourceLine, ChatSummary, SearchableSelect, ChatTurn, ChatWorking, ChatTypeIcon, ChatWorkingDots, ChatWorkingMark, CloseIcon, ChevronRightIcon, FindingActions, FindingCard, FindingLine, FindingSummary, RowFindingCard, ValueCard, MessageBox, PencilIcon, ScopeChip, SparklesIcon, differenceNote } from "@paneloom/design-system";

const meta = { title: "Product/Chat", id: "chat", component: ChatPanel, parameters: { design: { figma: "ChatPanel" } } } satisfies Meta<typeof ChatPanel>;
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

/** Answers that cover different rows: every one is a `ChatOption` with its coverage on the second line, one under the other, as wide as the chat. */
export const AnswersWithCoverage: Story = {
  render: () => (
    <div style={{ width: 340, padding: "var(--space-4)", boxSizing: "border-box" }}>
      <ChatMessage from="assistant">
        <span>The amount column mixes sales with and without VAT. Which basis should the sales use?</span>
        <ChatOptions
          options={["Only amounts without VAT", "Only amounts with VAT", "Add them as stored"]}
          notes={["2,096 of 3,044 rows, Jan–Aug", "948 of 3,044 rows, Sep–Dec", "All 3,044 rows, mixed"]}
          onPick={() => {}}
        />
      </ChatMessage>
    </div>
  ),
  globals: { theme: "side-by-side" },
};

/** `ChatOption` at rest, with the pointer over it, with the focus ring, and with texts that wrap (never cut). Hover and focus are forced with a class; the real rules are those of a secondary `Button`. */
export const AnswerStates: Story = {
  render: () => (
    <div style={{ width: 340, padding: "var(--space-4)", boxSizing: "border-box" }}>
      <ForcedStates />
      <Stack>
        <div style={{ width: "100%" }}><ChatOption label="Only amounts without VAT" note="2,096 of 3,044 rows, Jan–Aug" onPick={() => {}} /></div>
        <div style={{ width: "100%" }} className="force-hover"><ChatOption label="Only amounts without VAT" note="2,096 of 3,044 rows, Jan–Aug" onPick={() => {}} /></div>
        <div style={{ width: "100%" }} className="force-focus"><ChatOption label="Only amounts without VAT" note="2,096 of 3,044 rows, Jan–Aug" onPick={() => {}} /></div>
        <div style={{ width: "100%" }}><ChatOption label="Only amounts of invoices that were issued without VAT to customers abroad" note="1,204,096 of 13,044,218 rows, Nov 2025–Feb 2026" onPick={() => {}} /></div>
      </Stack>
    </div>
  ),
  globals: { theme: "side-by-side" },
};

const ChangeSource = () => <SearchableSelect label="Data source" options={[{ value: "a", label: "Shop" }]} value="a" onChange={() => {}} searchLabel="Search sources" noMatch="No sources" trigger="button" triggerName="Change source" valueText={() => "Change source"} />;

/** The row under the latest answer: the ghost `s` button "Change source" with its chevron (the select with `trigger="button"`). */
export const SourceLine: Story = {
  render: () => (
    <div style={{ width: 340, padding: "var(--space-4)" }}>
      <ChatMessage from="assistant">
        <span>There is no such data in this source.</span>
        <ChatSourceLine>
          <ChangeSource />
        </ChatSourceLine>
      </ChatMessage>
      <ChatMessage from="assistant">
        <span>Which one did you mean?</span>
        <ChatOptions options={["city", "channel"]} onPick={() => {}} />
        <ChatSourceLine>
          <ChangeSource />
        </ChatSourceLine>
      </ChatMessage>
    </div>
  ),
};

/** A removal proposal: rows with no action word and the secondary button at the right of the panel (the main action last, as in the app's dialogs); an older one keeps its rows and has no button. */
export const Removal: Story = {
  render: () => (
    <div style={{ width: 340, padding: "var(--space-4)" }}>
      <ChatMessage from="assistant">
        <span>I can remove these two widgets.</span>
        <ChatSummary rows={[{ id: "a", title: "Revenue by month", type: "LineChart" }, { id: "b", title: "Top customers", type: "DataTable" }]} />
        <ChatRemoveRow>
          <Button size="s">Remove 2 widgets</Button>
        </ChatRemoveRow>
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

/** The `leading` slot: the source trigger of the start screen sits inside the field at the bottom left, beside the arrow, with the Ideas button after it; no caption line under the box. */
export const WithLeading: Story = {
  render: () => (
    <div style={{ width: 640, maxWidth: "100%" }}>
      <MessageBox label="Message to Ask AI" placeholder="Describe the dashboard you want" value="" onChange={() => {}} onSend={() => {}} onIdeas={() => {}} leading={<Button size="s" variant="ghost" icon={<SparklesIcon />}>Data source CRM</Button>} />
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

// ---- findings of spellings of one value (value-merge-chat): the cards, the buttons, the result and the review ----
const KYIV = [{ value: "Kyiv", rows: 5 }, { value: "kyiv", rows: 3 }, { value: "KYIV", rows: 2 }, { value: "Kyiv ", rows: 1 }];
const NEW_YORK = [{ value: "New York", rows: 9 }, { value: "New  York", rows: 2 }];
const STATUS_A = [{ value: "Open", rows: 6 }, { value: "open", rows: 2 }];
const STATUS_B = [{ value: "Closed", rows: 4 }, { value: "CLOSED", rows: 1 }];
const STATUS_C = [{ value: "Won", rows: 8 }, { value: "won ", rows: 1 }];
const rowsText = (n: number) => `${n} rows`;
const panel = (children: ReactNode) => <div style={{ width: 340, padding: "var(--space-4)" }}>{children}</div>;

/** The three buttons of a full card: `Keep separate` and `Edit name` as ghost buttons on the left, the main action `Merge` last, at the right (secondary). */
const Buttons = ({ main = "Merge" }: { main?: string }) => (
  <FindingActions>
    <Button variant="ghost" size="s" icon={<CloseIcon />}>Keep separate</Button>
    <Button variant="ghost" size="s" icon={<PencilIcon />}>Edit name</Button>
    <Button size="s">{main}</Button>
  </FindingActions>
);

/** Frame 1. One group: the header with its rows, a chip per spelling with its count (the one with a trailing space in quotes, monospace), one note line and the row of buttons. */
export const Finding: Story = {
  render: () => panel(
    <ChatMessage from="assistant">
      <span>In “city” I found 4 spellings of one value. Merge them?</span>
      <FindingCard lead="4 spellings" name="Kyiv" rows={rowsText(11)} spellings={KYIV} note={differenceNote(KYIV.map((v) => v.value))}>
        <Buttons />
      </FindingCard>
    </ChatMessage>,
  ),
};

/** A finding about unusual rows: the question, then the card with a sentence and three actions. */
export const FindingRows: Story = {
  render: () => panel(
    <ChatMessage from="assistant">
      <span>3 tickets are dated 5–7 Jan 2027. Exclude them?</span>
      <RowFindingCard title="After today" rows="3 of 8,978 rows" text="Excluding them changes the numbers in this dashboard and 1 other. The rows stay in your file, so you can include them again.">
        <FindingActions>
          <Button variant="ghost" size="s">Show rows</Button>
          <Button variant="ghost" size="s">Keep</Button>
          <Button variant="secondary" size="s">Exclude</Button>
        </FindingActions>
      </RowFindingCard>
    </ChatMessage>,
  ),
};

/** One value of a merge, step 2 of "Merge with…" on the Value rules page. */
export const MergeValue: Story = {
  render: () => <ValueCard name="Kyiv" rows={rowsText(11)} spellings={KYIV} />,
};

/** A suggestion of a model (value-synonyms): the same card and buttons, the note line says it is a judgement (for review by the designer). */
export const FindingSuggested: Story = {
  render: () => panel(
    <ChatMessage from="assistant">
      <span>In “city” I found 3 spellings of one value. Merge them?</span>
      <FindingCard lead="3 spellings" name="Kyiv" rows={rowsText(7)} spellings={[{ value: "Kyiv", rows: 3 }, { value: "Kiev", rows: 2 }, { value: "Київ", rows: 2 }]} note="Suggested by AI. These may be the same place.">
        <Buttons />
      </FindingCard>
    </ChatMessage>,
  ),
};

/** The double space of “New  York” shows as a wider gap inside the quotes. The note names the one difference. */
export const FindingInvisible: Story = {
  render: () => panel(
    <ChatMessage from="assistant">
      <span>In “city” I found 2 spellings of one value. Merge them?</span>
      <FindingCard lead="2 spellings" name="New York" rows={rowsText(11)} spellings={NEW_YORK} note={differenceNote(NEW_YORK.map((v) => v.value))}>
        <Buttons />
      </FindingCard>
    </ChatMessage>,
  ),
};

/** Frame 2. Three groups fit in the panel: one card each with its own buttons, then `Merge all 3`. */
export const FindingThreeGroups: Story = {
  render: () => panel(
    <ChatMessage from="assistant">
      <span>In “status” I found 3 groups of spellings of one value. Merge them?</span>
      {[["Open", STATUS_A], ["Closed", STATUS_B], ["Won", STATUS_C]].map(([name, v]) => (
        <FindingCard key={name as string} lead="2 spellings" name={name as string} rows={rowsText((v as typeof STATUS_A).reduce((n, x) => n + x.rows, 0))} spellings={v as typeof STATUS_A} note={differenceNote((v as typeof STATUS_A).map((x) => x.value))}>
          <Buttons />
        </FindingCard>
      ))}
      <FindingActions><Button size="s">Merge all 3</Button></FindingActions>
    </ChatMessage>,
  ),
};

/** Frame 8. `Edit name` opens the field “Name shown on charts” inside the card, prefilled, with `Cancel` and `Merge`; there is no dialog. An invalid name keeps `Merge` disabled. */
export const FindingEditName: Story = {
  render: () => (
    <Stack>
      {panel(
        <FindingCard lead="4 spellings" name="Kyiv" rows={rowsText(11)} spellings={KYIV} note={differenceNote(KYIV.map((v) => v.value))} edit={{ value: "Kyiv", onChange: () => {}, onCancel: () => {}, onSubmit: () => {} }} />,
      )}
      {panel(
        <FindingCard lead="4 spellings" name="Kyiv" rows={rowsText(11)} spellings={KYIV} edit={{ value: "", error: "Enter a name of 1 to 100 characters.", onChange: () => {}, onCancel: () => {}, onSubmit: () => {} }} />,
      )}
    </Stack>
  ),
};

/** Frames 3 and 7. 4 to 20 groups: compact cards with no per-group buttons, “9 more groups · 74 rows to change”, and `Keep separate`, `Review each`, `Merge all 12`. */
export const FindingCompact: Story = {
  render: () => panel(
    <ChatMessage from="assistant">
      <span>In “status” I found 12 groups of spellings of one value. Merge them?</span>
      {[["Open", STATUS_A], ["Closed", STATUS_B], ["Won", STATUS_C]].map(([name, v]) => (
        <FindingCard key={name as string} variant="compact" lead="2 spellings" name={name as string} rows={rowsText((v as typeof STATUS_A).reduce((n, x) => n + x.rows, 0))} spellings={v as typeof STATUS_A} />
      ))}
      <FindingLine>9 more groups · 74 rows to change</FindingLine>
      <FindingActions>
        <Button variant="ghost" size="s" icon={<CloseIcon />}>Keep separate</Button>
        <Button variant="ghost" size="s" icon={<ChevronRightIcon />}>Review each</Button>
        <Button size="s">Merge all 12</Button>
      </FindingActions>
    </ChatMessage>,
  ),
};

/** Frames 9 and 10. More than 20 groups: one summary card with the share of rows affected, the three largest groups, “and 44 more”, the limit line, and `Keep separate`, `Review top 5`, `Merge all 47`. With the engine's cap: “50+ groups”. */
export const FindingSummaryCard: Story = {
  render: () => (
    <Stack>
      {panel(
        <FindingSummary headline="47 groups · 1,204 rows · 13%" top={[{ title: "“Kyiv”", meta: "4 spellings · 50 rows" }, { title: "“Lviv”", meta: "3 spellings · 41 rows" }, { title: "“Odesa”", meta: "3 spellings · 37 rows" }]} more="and 44 more" limit="Counted over the groups found in the first 100,000 rows.">
          <FindingActions>
            <Button variant="ghost" size="s" icon={<CloseIcon />}>Keep separate</Button>
            <Button variant="ghost" size="s" icon={<ChevronRightIcon />}>Review top 5</Button>
            <Button size="s">Merge all 47</Button>
          </FindingActions>
        </FindingSummary>,
      )}
      {panel(
        <FindingSummary headline="50+ groups · 2,310 rows · 25% of the rows read" top={[{ title: "“Kyiv”", meta: "4 spellings · 50 rows" }]} more="and 47 more" limit="The numbers are for the 50 groups read, not for the whole column." />,
      )}
    </Stack>
  ),
};

/** The review: each pick leaves a quiet line (`label`, `text-muted`, no card) and the next group appears under it as a full card; `Review top 5` ends with what is left and `Merge the rest` / `Keep separate`. */
export const FindingReview: Story = {
  render: () => (
    <Stack>
      {panel(
        <ChatMessage from="assistant">
          <FindingLine>Merged 4 spellings as “Kyiv”.</FindingLine>
          <FindingLine>Kept “status” spellings separate.</FindingLine>
          <FindingCard lead="2 spellings" name="Lviv" rows={rowsText(11)} spellings={NEW_YORK} note={differenceNote(NEW_YORK.map((v) => v.value))}>
            <Buttons />
          </FindingCard>
        </ChatMessage>,
      )}
      {panel(
        <ChatMessage from="assistant">
          <FindingLine>Merged 4 spellings as “Kyiv”.</FindingLine>
          <FindingLine>42 groups left, 530 rows to change.</FindingLine>
          <FindingActions>
            <Button variant="ghost" size="s" icon={<CloseIcon />}>Keep separate</Button>
            <Button size="s">Merge the rest</Button>
          </FindingActions>
        </ChatMessage>,
      )}
    </Stack>
  ),
};

/** Frames 4 and 6. A pick is the person's message; the answer is composed from what was applied, with a change row that has no widget behind it (inert), then Version N and Undo as for any change. */
export const FindingResult: Story = {
  render: () => panel(
    <ChatTurn>
      <ChatMessage from="user">Merge</ChatMessage>
      <ChatMessage from="assistant">
        <span>Merged 4 spellings of “city” as “Kyiv”.</span>
        <ChatSummary rows={[{ id: "r", title: "city · 4 spellings — merged", inert: true }]} />
        <ChatActions version={7} onVersion={() => {}} onUndo={() => {}} />
      </ChatMessage>
    </ChatTurn>,
  ),
};

/** Frame 5. After Replace file a new spelling comes back as a one-row finding with `Keep separate` and `Add to “Kyiv”`. */
export const FindingNewSpelling: Story = {
  render: () => panel(
    <ChatMessage from="assistant">
      <span>You replaced the file. Your rule for “city” still applies. 1 new spelling appeared: “KYIV ” (3 rows)</span>
      <FindingCard lead="1 new spelling" name="Kyiv" rows={rowsText(3)} spellings={[{ value: "KYIV ", rows: 3 }]} note={differenceNote(["KYIV "])}>
        <FindingActions>
          <Button variant="ghost" size="s" icon={<CloseIcon />}>Keep separate</Button>
          <Button size="s">Add to “Kyiv”</Button>
        </FindingActions>
      </FindingCard>
    </ChatMessage>,
  ),
};

/** A viewer, or an older finding: the card shows and has no buttons. */
export const FindingNoButtons: Story = {
  render: () => panel(
    <ChatMessage from="assistant">
      <span>In “city” I found 4 spellings of one value. Merge them?</span>
      <FindingCard lead="4 spellings" name="Kyiv" rows={rowsText(11)} spellings={KYIV} note={differenceNote(KYIV.map((v) => v.value))} />
    </ChatMessage>,
  ),
};

/** The panel with a finding last: its row of buttons keeps 16 px (`space-4`) above the divider of the message box. */
export const FindingInPanel: Story = {
  render: () => (
    <div style={{ height: "calc(var(--layout-row-unit) * 6)" }}>
      <ChatPanel
        collapsed={false}
        onCollapsedChange={() => {}}
        footer={<MessageBox label="Message to Ask AI" placeholder="Ask for a change" value="" onChange={() => {}} onSend={() => {}} caption="Visible to everyone with access to this dashboard." />}
      >
        <ChatLog scrollKey={0}>
          <ChatTurn>
            <ChatMessage from="user">Sort by revenue</ChatMessage>
            <ChatMessage from="assistant"><span>Sorted by revenue.</span></ChatMessage>
          </ChatTurn>
          <ChatMessage from="assistant">
            <span>In “city” I found 4 spellings of one value. Merge them?</span>
            <FindingCard lead="4 spellings" name="Kyiv" rows={rowsText(11)} spellings={KYIV} note={differenceNote(KYIV.map((v) => v.value))}>
              <Buttons />
            </FindingCard>
          </ChatMessage>
        </ChatLog>
      </ChatPanel>
    </div>
  ),
};

// ---- the ideas menu of the message field (ask-ai-ideas-menu)

const ideaRow = (id: string, text: string, type: "KpiCard" | "LineChart" | "BarChart" | "DataTable"): IdeaRow => ({ id, text, type });
const IDEAS_SECTIONS: IdeasSection[] = [
  { label: "Numbers", rows: [ideaRow("n1", "Total amount", "KpiCard"), ideaRow("n2", "Total quantity", "KpiCard")] },
  { label: "Trends", rows: [ideaRow("t1", "Amount per month", "LineChart"), ideaRow("t2", "Quantity per month", "LineChart")] },
  { label: "Breakdowns", rows: [ideaRow("b1", "Amount by status", "BarChart"), ideaRow("b2", "Quantity by status", "BarChart"), ideaRow("b3", "Amount by region", "BarChart")] },
  { label: "Tables", rows: [ideaRow("d1", "Latest orders", "DataTable")] },
];
const FLAT: IdeasSection[] = [{ rows: [ideaRow("n1", "Total amount", "KpiCard"), ideaRow("t1", "Amount per month", "LineChart"), ideaRow("b1", "Amount by status", "BarChart")] }];
const LONG: IdeasSection[] = [{ rows: [ideaRow("l1", "Average order value by month and by sales channel for the last two years, compared with the same period before", "LineChart"), ideaRow("l2", "Total amount", "KpiCard")] }];
const MANY: IdeasSection[] = [{ label: "Breakdowns", rows: Array.from({ length: 30 }, (_, i) => ideaRow(`m${i}`, `Amount by column ${i + 1}`, "BarChart")) }];

/** The menu above a real `MessageBox`, as the panel and the start screen mount it: the room above is `gap` px, so a small one flips the menu below the field. */
function IdeasHarness({ sections, status = "rows", query = "", value = "/", width, gap = 340, active }: { sections: IdeasSection[]; status?: string; query?: string; value?: string; width?: number; gap?: number; active?: string }) {
  const field = useRef<HTMLDivElement>(null);
  const [activeId, setActive] = useState<string | undefined>(active ?? sections[0]?.rows[0]?.id);
  const [text, setText] = useState(value);
  const rows = status === "rows";
  return (
    <div style={{ width: width ?? "100%", maxWidth: "100%", paddingTop: gap, paddingBottom: gap === 340 ? 0 : 340 }}>
      <MessageBox
        label="Message to Ask AI"
        placeholder="Ask for a change, or type / for ideas"
        value={text}
        onChange={setText}
        onSend={() => {}}
        onIdeas={() => {}}
        fieldRef={field}
        ideasOpen={rows}
        activeId={rows ? activeId : undefined}
        listboxId="ideas-story"
        ideasMenu={<IdeasMenu anchor={field} open activeId={activeId} onActiveChange={setActive} onPick={(r) => setText(r.text)} sections={sections} query={query} status={status} id="ideas-story" />}
      />
    </div>
  );
}

/** Nothing typed after "/": sections by widget type (Numbers `hash`, Trends `chart-line`, Breakdowns `chart-bar`, Tables `table-2`), the first row active. */
export const IdeasMenuSections: Story = { render: () => <IdeasHarness sections={IDEAS_SECTIONS} /> };

/** With text: one flat list of the matches, no section label, the first match active. */
export const IdeasMenuFlatList: Story = { render: () => <IdeasHarness sections={FLAT} value="/am" query="am" /> };

/** No match: only the message, no listbox; Enter sends the text as typed. */
export const IdeasMenuNoMatch: Story = { render: () => <IdeasHarness sections={[]} value="/xyz" query="xyz" status="No ideas match “xyz”. Enter sends it as typed." /> };

/** Ideas still loading. */
export const IdeasMenuLoading: Story = { render: () => <IdeasHarness sections={[]} status="loading" /> };

/** A source with no idea, or a failed read. */
export const IdeasMenuNoIdeas: Story = { render: () => <IdeasHarness sections={[]} status="No ideas for this source. Enter sends it as typed." /> };

/** A long row is cut on one line with an ellipsis; the whole text is its `title`. */
export const IdeasMenuLongRow: Story = { render: () => <IdeasHarness sections={LONG} /> };

/** 30 rows: the list is 256 px high (8 rows) and scrolls; the active row stays in view. */
export const IdeasMenuThirtyRows: Story = { render: () => <IdeasHarness sections={MANY} active="m12" /> };

/** The 340 px panel: the menu is as wide as the field (308 px) and above it. */
export const IdeasMenuPanel340: Story = { render: () => <IdeasHarness sections={IDEAS_SECTIONS} width={340} /> };

/** A 320 px window: the menu is as wide as the field and inside the viewport, rows on one line. */
export const IdeasMenuNarrow320: Story = { render: () => <IdeasHarness sections={LONG.concat(IDEAS_SECTIONS)} width={288} /> };

/** Little room above the field (under 3 rows): the menu opens below it. */
export const IdeasMenuLittleRoomAbove: Story = { render: () => <IdeasHarness sections={IDEAS_SECTIONS} gap={40} /> };

/** The clarifying question with no options of its own: three ideas of the source and the ghost "More ideas" with `lightbulb`. */
export const ClarifyingQuestionIdeas: Story = {
  render: () => (
    <div style={{ width: 340, maxWidth: "100%" }}>
      <ChatMessage from="assistant">
        <span>Which column do you mean?</span>
        <ChatOptions options={["Total amount", "Total quantity", "Amount per month"]} onPick={() => {}} onMoreIdeas={() => {}} />
      </ChatMessage>
    </div>
  ),
};
