import type { Meta, StoryObj } from "@storybook/react-vite";
import { Delta } from "@paneloom/design-system";
import { Stack } from "./frame.js";

const meta = { title: "Widgets/Delta", id: "delta", component: Delta, parameters: { design: { figma: "Delta" } } } satisfies Meta<typeof Delta>;
export default meta;
type Story = StoryObj;

export const Polarity: Story = {
  render: () => (
    <Stack>
      {(["higher_is_better", "lower_is_better", "neutral"] as const).map((polarity) => (
        <div key={polarity}>
          <p className="pl-t-caption">{polarity}</p>
          <Stack>
            <Delta current={120} previous={100} polarity={polarity} comparison="vs Sep" />
            <Delta current={80} previous={100} polarity={polarity} comparison="vs Sep" />
          </Stack>
        </div>
      ))}
    </Stack>
  ),
};

export const Flat: Story = { args: { current: 100.2, previous: 100, comparison: "vs Sep" } };
export const NoComparison: Story = { args: { current: 100 } };
export const PreviousZero: Story = { args: { current: 12, previous: 0, unit: " users", polarity: "higher_is_better", comparison: "vs Sep" } };
export const TableCell: Story = { args: { current: 120, previous: 100, polarity: "higher_is_better", comparison: "vs Sep", showComparison: false } };
