import type { Meta, StoryObj } from "@storybook/react-vite";
import { LayoutThumbnail, type ThumbnailWidget } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "Product/LayoutThumbnail", id: "layoutthumbnail", component: LayoutThumbnail, parameters: { design: { figma: "LayoutThumbnail" } } } satisfies Meta<typeof LayoutThumbnail>;
export default meta;
type Story = StoryObj;

const w = (x: number, y: number, ww: number, h: number, type: string): ThumbnailWidget => ({ x, y, w: ww, h, type });
/** 384 px: the card of a 1200 page at three columns. */
const card = { width: 384, maxWidth: "100%" } as const;
const mixed = [w(0, 0, 6, 2, "KpiCard"), w(6, 0, 6, 2, "KpiCard"), w(0, 2, 7, 4, "LineChart"), w(7, 2, 5, 4, "BarChart")];
const product = [w(0, 0, 4, 2, "KpiCard"), w(4, 0, 4, 2, "KpiCard"), w(8, 0, 4, 2, "KpiCard"), w(0, 2, 12, 4, "LineChart")];
const single = [w(0, 0, 12, 4, "BarChart")];
const table = [w(0, 0, 4, 2, "KpiCard"), w(4, 0, 8, 2, "LineChart"), w(0, 2, 12, 4, "DataTable")];

/** The layout as a schematic, 16:10 (384 × 240 here), each widget a cell at its place on the 12-column grid in the glyph of its component, on `surface-sunken` with a 1 px `border-default`. No data, no text; hidden from assistive technology. */
export const Default: Story = {
  render: () => (
    <div style={card}>
      <LayoutThumbnail widgets={mixed} />
    </div>
  ),
};

/** The designer's five examples: mixed, product, single, table, and the empty variant. The glyphs: `KpiCard` a label bar and a value bar, `LineChart` a polyline, `BarChart` bars that shorten downwards, `DataTable` a header bar and row bars. */
export const Examples: Story = {
  render: () => (
    <Row>
      {[mixed, product, single, table].map((widgets, i) => (
        <div key={i} style={card}>
          <LayoutThumbnail widgets={widgets} />
        </div>
      ))}
      <div style={card}>
        <LayoutThumbnail widgets={[]} />
      </div>
    </Row>
  ),
};

/** The empty variant, for a dashboard with no widget: five dashed `border-strong` outlines at 70% behind a centred label with the `LayoutGridIcon` and "No widgets yet". */
export const Empty: Story = {
  render: () => (
    <div style={card}>
      <LayoutThumbnail widgets={[]} />
    </div>
  ),
};

/** What the scaling does. A one-row layout is drawn from the top at the height of a row of a three-row one; a long layout is scaled down to fit, up to 12 rows (the next story shows more); a `Filter` is not drawn; a widget of an unknown type is an empty cell. The icons `DatabaseIcon` (a database source) and `LayoutGridIcon` (the empty label) are used by the cards and the empty states. */
export const Scaling: Story = {
  render: () => (
    <Row>
      <div style={card}><LayoutThumbnail widgets={[w(0, 0, 4, 1, "KpiCard"), w(4, 0, 4, 1, "KpiCard"), w(8, 0, 4, 1, "KpiCard")]} /></div>
      <div style={card}><LayoutThumbnail widgets={[w(0, 0, 12, 1, "Filter"), w(0, 1, 6, 4, "BarChart"), w(6, 1, 6, 4, "DataTable")]} /></div>
      <div style={card}><LayoutThumbnail widgets={[w(0, 0, 4, 2, "KpiCard"), w(4, 0, 4, 2, "KpiCard"), w(8, 0, 4, 2, "KpiCard"), w(0, 2, 12, 5, "LineChart"), w(0, 7, 12, 6, "DataTable"), w(0, 13, 12, 6, "BarChart")]} /></div>
      <div style={card}><LayoutThumbnail widgets={[w(0, 0, 6, 3, "Mystery"), w(6, 0, 6, 3, "KpiCard")]} /></div>
    </Row>
  ),
};

/** A tall layout: a `Filter` row (not drawn, its row closes) and KPI cells of one, two and three rows among 11 drawn rows, each 16 px high. The three KPI states by cell height: value-only (16 px, the value bar centred), tight (36 px, paddings shrunk, label and value kept) and full (56 px, 10 px paddings). Every glyph lies inside its cell and no bar ends within 4 px of the cell's bottom edge. */
export const Tall: Story = {
  render: () => (
    <div style={card}>
      <LayoutThumbnail
        widgets={[
          w(0, 0, 12, 1, "Filter"),
          w(0, 1, 4, 1, "KpiCard"), w(4, 1, 4, 2, "KpiCard"), w(8, 1, 4, 3, "KpiCard"),
          w(0, 4, 8, 4, "LineChart"), w(8, 4, 4, 4, "BarChart"),
          w(0, 8, 12, 4, "DataTable"),
        ]}
      />
    </div>
  ),
};

/** More than 12 rows: the rows keep the height they have in a 12-row layout, the frame's bottom edge cuts the drawing and cells wholly below it are not drawn. */
export const Large: Story = {
  render: () => (
    <div style={card}>
      <LayoutThumbnail widgets={[w(0, 0, 4, 2, "KpiCard"), w(4, 0, 4, 2, "KpiCard"), w(8, 0, 4, 2, "KpiCard"), w(0, 2, 8, 4, "LineChart"), w(8, 2, 4, 4, "BarChart"), w(0, 6, 12, 5, "DataTable"), w(0, 11, 6, 4, "BarChart"), w(6, 11, 6, 4, "LineChart"), w(0, 15, 12, 5, "DataTable")]} />
    </div>
  ),
};
