import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, Tooltip, TOOLTIP_DELAY_MS } from "@paneloom/design-system";

const meta = { title: "Feedback/Tooltip", id: "tooltip", component: Tooltip, parameters: { design: { figma: "Tooltip" } } } satisfies Meta<typeof Tooltip>;
export default meta;
type Story = StoryObj;

/** Hover for 500 ms, or focus with the keyboard. Esc closes it. */
export const Default: Story = {
  render: () => (
    <div style={{ paddingTop: "var(--space-8)" }}>
      <Tooltip text={`Shown after ${TOOLTIP_DELAY_MS} ms of hover`}>
        <Button variant="secondary">Hover or focus me</Button>
      </Tooltip>
    </div>
  ),
};

export const EmptyText: Story = {
  render: () => (
    <Tooltip text="">
      <Button variant="secondary">Empty text renders no tooltip</Button>
    </Tooltip>
  ),
};

/** A long text wraps inside 240 px, nothing is cut. */
export const LongText: Story = {
  render: () => (
    <div style={{ paddingTop: "var(--space-8)" }}>
      <Tooltip text="Created from “Show me monthly revenue by country for the last two years, split by product line and sales channel”" open>
        <Button variant="secondary">Long text</Button>
      </Tooltip>
    </div>
  ),
};
