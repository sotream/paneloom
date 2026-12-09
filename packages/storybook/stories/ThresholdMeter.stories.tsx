import type { Meta, StoryObj } from "@storybook/react-vite";
import { ThresholdMeter } from "@paneloom/design-system";
import { Frame } from "./frame.js";

const meta = {
  title: "Widgets/ThresholdMeter", id: "thresholdmeter",
  component: ThresholdMeter,
  parameters: { design: { figma: "ThresholdMeter" } },
  decorators: [
    (Story) => (
      <Frame cols={3} rows={1}>
        <Story />
      </Frame>
    ),
  ],
} satisfies Meta<typeof ThresholdMeter>;
export default meta;
type Story = StoryObj;

export const Below: Story = { args: { current: 62, limit: 80 } };
export const Above: Story = { args: { current: 91, limit: 80 } };
export const OtherUnit: Story = { args: { current: 340, limit: 300, unit: " ms", max: 500 } };
export const OverMax: Story = { args: { current: 700, limit: 300, unit: " ms", max: 500, limitText: "limit 300 ms" } };
