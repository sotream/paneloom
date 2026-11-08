import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, Tooltip, TOOLTIP_DELAY_MS } from "@paneloom/design-system";

const meta = { title: "Tooltip", component: Tooltip, parameters: { design: { figma: "Tooltip" } } } satisfies Meta<typeof Tooltip>;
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
