import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Calendar, CalendarDay, ChevronLeftIcon, ChevronRightIcon, DateFilterPopover, DateRangeFilter, dates } from "@paneloom/design-system";
import { Row, Stack } from "./frame.js";

const meta = { title: "DateFilter", parameters: { design: { figma: "DateFilterPopover" } } } satisfies Meta;
export default meta;
type Story = StoryObj;

const TODAY = "2026-03-26";
const BOUNDS = { min: "2026-01-03", max: "2026-03-25" };

export const DayKinds: Story = {
  render: () => (
    <Row>
      {(["default", "today", "outsideData", "inRange", "rangeStart", "rangeEnd", "rangeSingle"] as const).map((k) => (
        <CalendarDay key={k} day={12} kind={k} />
      ))}
    </Row>
  ),
};

export const CalendarRange: Story = { render: () => <Calendar range={{ from: "2026-03-02", to: "2026-03-22" }} bounds={BOUNDS} today={TODAY} onPick={() => undefined} /> };

export const PopoverCustomRange: Story = {
  render: () => (
    <DateFilterPopover label="Date" value={{ from: "2026-03-02", to: "2026-03-22" }} bounds={BOUNDS} dataCaption="Data covers 3 Jan – 25 Mar 2026" today={TODAY} onApply={() => undefined} onCancel={() => undefined} />
  ),
};

export const PopoverPresetApplied: Story = {
  render: () => (
    <DateFilterPopover label="Date" value={{ preset: "last_30_days", ...dates.presetRange("last_30_days", TODAY)! }} bounds={BOUNDS} dataCaption="Data covers 3 Jan – 25 Mar 2026" today={TODAY} onApply={() => undefined} onCancel={() => undefined} />
  ),
};

export const PopoverNothingChosen: Story = {
  render: () => <DateFilterPopover label="Date" value={undefined} bounds={BOUNDS} dataCaption="Data covers 3 Jan – 25 Mar 2026" today={TODAY} onApply={() => undefined} onCancel={() => undefined} />,
};

function Trigger({ initial }: { initial?: dates.DateRangeValue }) {
  const [v, setV] = useState(initial);
  return <div style={{ minHeight: 440 }}><DateRangeFilter label="Date" value={v} onChange={setV} bounds={BOUNDS} dataCaption="Data covers 3 Jan – 25 Mar 2026" today={TODAY} /></div>;
}

export const Triggers: Story = {
  render: () => (
    <Stack>
      <Trigger />
      <Trigger initial={{ preset: "last_7_days", ...dates.presetRange("last_7_days", TODAY)! }} />
      <Trigger initial={{ from: "2026-03-02", to: "2026-03-22" }} />
    </Stack>
  ),
};

export const MonthIcons: Story = { render: () => <Row><ChevronLeftIcon /><ChevronRightIcon /></Row> };
