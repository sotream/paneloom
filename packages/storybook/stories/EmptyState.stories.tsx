import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, DatabaseIcon, EmptyState, LayoutGridIcon } from "@paneloom/design-system";
import { Stack } from "./frame.js";

const meta = { title: "EmptyState", component: EmptyState, parameters: { design: { figma: "EmptyState" } } } satisfies Meta<typeof EmptyState>;
export default meta;
type Story = StoryObj;

/** The two pages the designer drew: a 48 px tile (`surface-sunken`, `radius-widget`, a 24 px `icon-muted` icon), 16 px below it the heading in `heading` (16/24, weight 500), 4 px under it one line in `body` and `text-muted`, 16 px below those the actions; at most 440 px wide and left-aligned. Dashboards has one primary button; Sources a primary and a secondary. */
export const Pages: Story = {
  render: () => (
    <Stack>
      <EmptyState icon={<LayoutGridIcon />} heading="Build your first dashboard" actions={<Button variant="primary">New dashboard</Button>}>
        Describe what you want to see. Paneloom picks the widgets and shows the query behind every number.
      </EmptyState>
      <EmptyState
        icon={<DatabaseIcon />}
        heading="Add your data"
        actions={
          <>
            <Button variant="primary">Upload CSV</Button>
            <Button>Connect PostgreSQL</Button>
          </>
        }
      >
        Upload a CSV or connect PostgreSQL. Paneloom only reads it: nothing is changed in your database.
      </EmptyState>
    </Stack>
  ),
};

/** The Dashboards page with no source: the action becomes "Add your data" and goes to Sources. A person who cannot act sees the heading and a line and no button. */
export const NoSourceAndNoRole: Story = {
  render: () => (
    <Stack>
      <EmptyState icon={<LayoutGridIcon />} heading="Add your data" actions={<Button variant="primary">Add your data</Button>}>
        Upload a CSV or connect PostgreSQL. Paneloom only reads it: nothing is changed in your database.
      </EmptyState>
      <EmptyState icon={<DatabaseIcon />} heading="No data source yet">
        Ask an admin to connect one.
      </EmptyState>
    </Stack>
  ),
};

/** No `icon`: no tile. The first-run Sources page shows the animated P above it instead. */
export const WithoutIcon: Story = {
  render: () => (
    <EmptyState heading="No sources yet">Ask an admin to connect a database or upload a CSV file.</EmptyState>
  ),
};

/** `page="alerts"`: the Alerts page with no alert and no report: the bell in the 48 px tile, the heading, the body and "Open dashboards" (secondary). */
export const Alerts: Story = { render: () => <EmptyState page="alerts" onAction={() => undefined} /> };
