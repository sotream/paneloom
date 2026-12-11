import { ContractPage } from "./contract.js";
import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, CloseIcon, FilterBar, FilterMultiSelect, FilterOption, FilterSelect, FilterTrigger } from "@paneloom/design-system";
import { Row, Stack } from "./frame.js";

const meta = { title: "Widgets/Filter", id: "filter", parameters: { design: { figma: "FilterTrigger" } } } satisfies Meta;
export default meta;
type Story = StoryObj;

const OWNERS = ["ann", "bob", "cy", "dee"].map((v) => ({ value: v, label: v }));
const PLANS = ["Enterprise", "Free", "Pro", "Team"].map((v) => ({ value: v, label: v }));
const MANY = Array.from({ length: 12 }, (_, i) => ({ value: `Region ${i + 1}`, label: `Region ${i + 1}` }));

function One({ initial, options = OWNERS, label = "Owner", note }: { initial?: string; options?: typeof OWNERS; label?: string; note?: string }) {
  const [v, setV] = useState<string | undefined>(initial);
  return <FilterSelect label={label} options={options} value={v} onChange={setV} note={note} />;
}
function Several({ initial = [], label = "Plan", note }: { initial?: string[]; label?: string; note?: string }) {
  const [v, setV] = useState<string[]>(initial);
  return <FilterMultiSelect label={label} options={PLANS} value={v} onApply={setV} note={note} />;
}

/** The AI contract: what the model is told about this widget, read from the catalog entry, with the widget in its default state beside it. */
export const Contract: Story = { render: () => <ContractPage name="Filter"><FilterTrigger label="Owner" value="All" /></ContractPage> };

export const TriggerStates: Story = {
  render: () => (
    <Stack>
      <Row><FilterTrigger label="Owner" value="All" /><FilterTrigger label="Owner" value="ann" applied /></Row>
      <Row><FilterTrigger label="Owner" value="All" open /><FilterTrigger label="Owner" value="ann" applied open /></Row>
      <Row><FilterTrigger label="Country" value="No values" disabled /></Row>
    </Stack>
  ),
};

export const SingleChoice: Story = { render: () => <div style={{ minHeight: 220 }}><One initial="bob" /></div>, parameters: { docs: { description: { story: "Click to open: a menu, no footer, the check on the current value." } } } };

const SOURCES = ["Sales CRM", "Shop DB"].map((v) => ({ value: v, label: v }));
const SORTS = [{ value: "updated", label: "Last updated" }, { value: "name", label: "Name A\u2013Z" }];
function Quiet() {
  const [src, setSrc] = useState<string | undefined>();
  const [sort, setSort] = useState("updated");
  return (
    <div style={{ minHeight: 160, width: 420, display: "flex", justifyContent: "space-between" }}>
      <FilterSelect quiet label="Source" options={SOURCES} value={src} onChange={setSrc} />
      <FilterSelect quiet menuEnd noAll label="Sort" options={SORTS} value={sort} onChange={(v) => setSort(v ?? "updated")} />
    </div>
  );
}

/** The borderless look of the Dashboards toolbar: no fill and no border at rest, `surface-hover` on hover and while open; a label, a value and a chevron, named "Source: All"; the menu is the same single choice. */
export const Quiet_: Story = { name: "Quiet", render: () => <Quiet /> };

export const SingleChoiceLongList: Story = { render: () => <div style={{ minHeight: 320 }}><One options={MANY} label="Region" /></div> };

export const SeveralValues: Story = { render: () => <div style={{ minHeight: 320 }}><Several initial={["Free", "Pro"]} /></div> };

export const Options: Story = {
  render: () => (
    <Stack>
      <div style={{ width: 280 }}>
        <FilterOption kind="selectAll" label="Select all" checked="mixed" onToggle={() => undefined} />
        <FilterOption label="Pro" checked onToggle={() => undefined} />
        <FilterOption label="Free" checked={false} onToggle={() => undefined} />
        <FilterOption label="With a count (never used by the Filter widget)" checked={false} count={12} showCount onToggle={() => undefined} />
      </div>
    </Stack>
  ),
};

export const Bar: Story = {
  render: () => (
    <FilterBar note="Applies to 2 of 3 widgets" onReset={() => undefined}>
      <One initial="ann" />
      <Several initial={["Pro", "Team"]} />
    </FilterBar>
  ),
};

export const CutList: Story = { render: () => <div style={{ minHeight: 360 }}><One options={MANY} label="Region" note="Showing first 12 values, A–Z" /></div> };

export const CutListSeveralValues: Story = { render: () => <div style={{ minHeight: 360 }}><Several note="Showing first 4 values, A–Z" /></div> };

/** The ring of a button inside the popover: a gap in the popover's own colour (Apply takes the focus when the story opens, with the ring shown on :focus, since a story cannot press Tab). */
export const PopoverFocus: Story = {
  render: () => (
    <div className="pl-filter-popover" style={{ position: "static" }}>
      <div className="pl-filter-popover__footer">
        <span className="pl-filter-popover__summary pl-t-label">2 of 4 selected</span>
        <Button variant="ghost" size="s" icon={<CloseIcon />}>Clear</Button>
        <Button variant="primary" size="s" data-focus-ring autoFocus>Apply</Button>
      </div>
    </div>
  ),
};

/** An enum column lists its values in the enum's order (new, qualified, won, lost), not alphabetically: the app orders the options, the component shows them as given. */
export const EnumOrder: Story = {
  render: () => <div style={{ minHeight: 220 }}><One label="Stage" options={["new", "qualified", "won", "lost"].map((v) => ({ value: v, label: v }))} /></div>,
};

const KYIV_SPELLINGS = [{ value: "Kyiv", rows: 5 }, { value: "kyiv", rows: 3 }, { value: "KYIV", rows: 2 }, { value: "Kyiv ", rows: 1 }];

/** A row of the multi-select whose label a merge rule made: the (i) marker follows the label, beside the row's checkbox button (a button cannot hold a button). */
export const MergedOption: Story = {
  render: () => (
    <div style={{ width: 280, padding: "var(--space-1) 0", background: "var(--color-surface-popover)", border: "1px solid var(--color-border-strong)", borderRadius: "var(--radius-widget)" }}>
      <FilterOption label="Kyiv" checked merged={{ spellings: KYIV_SPELLINGS }} onToggle={() => {}} />
      <FilterOption label="Lviv" checked={false} onToggle={() => {}} />
    </div>
  ),
};

/** The select filter: a merged option shows the (i) as a picture (an option holds no control) and says merged in its name; the chosen merged value has the marker beside the trigger. */
export const MergedChoice: Story = {
  render: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
      <FilterSelect label="City" options={[{ value: "Kyiv", label: "Kyiv", merged: { spellings: KYIV_SPELLINGS } }, { value: "Lviv", label: "Lviv" }]} value="Kyiv" onChange={() => {}} />
    </div>
  ),
};
