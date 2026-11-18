import type { Meta, StoryObj } from "@storybook/react-vite";
import { LayoutThumbnail, type ThumbnailWidget } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "LayoutThumbnail", component: LayoutThumbnail, parameters: { design: { figma: "Layout thumbnail" } } } satisfies Meta<typeof LayoutThumbnail>;
export default meta;
type Story = StoryObj;

const w = (x: number, y: number, ww: number, h: number, type: string): ThumbnailWidget => ({ x, y, w: ww, h, type });
const sales = [w(0, 0, 3, 2, "KpiCard"), w(3, 0, 3, 2, "KpiCard"), w(6, 0, 6, 4, "LineChart"), w(0, 2, 6, 4, "BarChart"), w(0, 6, 12, 5, "DataTable")];
const card = { width: "calc(var(--layout-row-unit) * 4)" } as const;

/** The icons `DatabaseIcon` (a database source) and `LayoutGridIcon` (the empty thumbnail's label) belong to the shell's cards and empty states. The widgets as `border-strong` rectangles at their grid places on a `surface-sunken` drawing with a 1 px `border-default` outline, with the icon of their type: KPI, line chart, bar chart, table, filter. No data, no text. */
export const Default: Story = {
  render: () => (
    <div style={card}>
      <LayoutThumbnail widgets={sales} />
    </div>
  ),
};

export const Variants: Story = {
  render: () => (
    <Row>
      <div style={card}><LayoutThumbnail widgets={[w(0, 0, 3, 2, "KpiCard"), w(0, 2, 12, 4, "LineChart")]} /></div>
      <div style={card}><LayoutThumbnail widgets={[w(0, 0, 12, 1, "Filter"), w(0, 1, 6, 4, "BarChart"), w(6, 1, 6, 4, "DataTable")]} /></div>
      <div style={card}><LayoutThumbnail widgets={[w(0, 0, 4, 2, "KpiCard"), w(4, 0, 4, 2, "KpiCard"), w(8, 0, 4, 2, "KpiCard"), w(0, 2, 12, 5, "LineChart"), w(0, 7, 12, 6, "DataTable"), w(0, 13, 12, 6, "BarChart")]} /></div>
      <div style={card}><LayoutThumbnail widgets={[]} /></div>
    </Row>
  ),
};
