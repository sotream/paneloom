import type { Meta, StoryObj } from "@storybook/react-vite";
import { WidgetDragChip } from "@paneloom/design-system";
import { Stack } from "./frame.js";

const meta = { title: "WidgetDragChip", component: WidgetDragChip, parameters: { design: { figma: "WidgetDragChip (899:5359)" } } } satisfies Meta<typeof WidgetDragChip>;
export default meta;
type Story = StoryObj;

/** What the pointer carries while a widget is moved: the type icon and the title, one line. It is hidden from assistive technology (the canvas announces the move). */
export const Types: Story = {
  render: () => (
    <Stack>
      <WidgetDragChip title="Revenue" component="KpiCard" />
      <WidgetDragChip title="Signups over time" component="LineChart" />
      <WidgetDragChip title="Deals by stage" component="BarChart" />
      <WidgetDragChip title="Latest orders" component="DataTable" />
    </Stack>
  ),
};

/** A long title is cut with “…” at 240 px. */
export const LongTitle: Story = {
  render: () => <WidgetDragChip title="Monthly recurring revenue by plan and region over the last year" component="LineChart" />,
};
