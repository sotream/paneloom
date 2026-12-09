import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { SegmentedControl, type SegmentedControlProps } from "@paneloom/design-system";
import { Row, Stack } from "./frame.js";

const meta = { title: "Forms/SegmentedControl", id: "segmentedcontrol", component: SegmentedControl, parameters: { design: { figma: "SegmentedControl" } } } satisfies Meta<typeof SegmentedControl>;
export default meta;
type Story = StoryObj;

const OPTIONS = [
  { value: "higher_is_better", label: "Higher is better" },
  { value: "lower_is_better", label: "Lower is better" },
  { value: "neutral", label: "Neutral" },
];

function Controlled(props: Omit<SegmentedControlProps, "value" | "onChange"> & { initial: string }) {
  const { initial, ...rest } = props;
  const [value, setValue] = useState(initial);
  return <SegmentedControl {...rest} value={value} onChange={setValue} />;
}

export const Default: Story = { render: () => <Controlled label="Which change is good" options={OPTIONS} initial="higher_is_better" /> };

/** `hideLabel`: the label is not drawn (another text names the control) but stays its accessible name. 32 px high, one 1 px `border-control`, no fill; the selected segment is `accent-wash`. */
export const HiddenLabel: Story = { render: () => <Controlled hideLabel label="Which change is good" options={OPTIONS} initial="neutral" /> };

export const States: Story = {
  render: () => (
    <Stack>
      <Controlled label="Selected: first" options={OPTIONS} initial="higher_is_better" />
      <Controlled label="Selected: last" options={OPTIONS} initial="neutral" />
      <Controlled label="Disabled" options={OPTIONS} initial="lower_is_better" disabled />
    </Stack>
  ),
};

export const TwoOptions: Story = {
  render: () => (
    <Row>
      <Controlled label="Sort" options={[{ value: "value_desc", label: "Largest first" }, { value: "natural", label: "Natural order" }]} initial="value_desc" />
    </Row>
  ),
};
