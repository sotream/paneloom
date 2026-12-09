import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChartBarIcon, HashIcon, IdeaCard, type IdeaType } from "@paneloom/design-system";
import { Stack } from "./frame.js";

const meta = { title: "Product/IdeaCard", id: "ideacard", component: IdeaCard } satisfies Meta<typeof IdeaCard>;
export default meta;
type Story = StoryObj;

const none = () => undefined;
const width = { width: 360, maxWidth: "100%" } as const;
const TEXTS: Record<IdeaType, string> = {
  KpiCard: "Total revenue this month",
  LineChart: "Orders per day over the last 90 days",
  BarChart: "Top 10 customers by revenue",
  DataTable: "Latest 50 orders with customer and status",
};

/** One card per widget type: a glyph tile (`hash`, `chart-line`, `chart-bar`, `table-2`) and the request on one line. The toolbar's theme switches light and dark. */
export const Types: Story = {
  render: () => (
    <Stack>
      {(Object.keys(TEXTS) as IdeaType[]).map((type) => (
        <div key={type} style={width}>
          <IdeaCard type={type} text={TEXTS[type]} onSelect={none} />
        </div>
      ))}
    </Stack>
  ),
};

/** The glyphs themselves: `HashIcon` for a KPI card, `ChartBarIcon` for the bar chart (ours draws horizontal bars, so not `chart-column`). */
export const Glyphs: Story = {
  render: () => (
    <div style={{ display: "flex", gap: "var(--space-4)" }}>
      <HashIcon />
      <ChartBarIcon />
    </div>
  ),
};

/** A long text is cut with an ellipsis on one line; the whole text is the `title`. */
export const LongText: Story = {
  render: () => (
    <div style={width}>
      <IdeaCard type="LineChart" text="Average order value by month and by sales channel for the last two years, compared with the same period before" onSelect={none} />
    </div>
  ),
};

/** The 2 x 2 group of the start screen. */
export const Group: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "var(--space-3)", width: 720, maxWidth: "100%" }}>
      {(Object.keys(TEXTS) as IdeaType[]).map((type) => (
        <IdeaCard key={type} type={type} text={TEXTS[type]} onSelect={none} />
      ))}
    </div>
  ),
};
