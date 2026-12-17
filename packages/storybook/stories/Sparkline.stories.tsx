import type { Meta, StoryObj } from "@storybook/react-vite";
import { Sparkline } from "@paneloom/design-system";
import { Frame } from "./frame.js";

const meta = {
  title: "Widgets/Sparkline", id: "sparkline",
  component: Sparkline,
  parameters: { design: { figma: "Sparkline" } },
  decorators: [
    (Story) => (
      <Frame cols={3} rows={1}>
        <Story />
      </Frame>
    ),
  ],
} satisfies Meta<typeof Sparkline>;
export default meta;
type Story = StoryObj;

export const Series: Story = { args: { values: [4, 6, 5, 8, 7, 11, 10, 14] } };
export const MissingValue: Story = { args: { values: [4, 6, null, 8, 7, 11, 10, 14] } };
export const Empty: Story = { args: { values: [] } };
/** The last period is partial: the segment into it is dashed and its end is a hollow dot, as on LineChart. */
export const PartialEnd: Story = { args: { values: [32, 38, 44], partialEnd: true } };
