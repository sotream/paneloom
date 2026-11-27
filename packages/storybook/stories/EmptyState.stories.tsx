import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, DatabaseIcon, EmptyState, LayoutGridIcon, Logo } from "@paneloom/design-system";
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
        Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database.
      </EmptyState>
    </Stack>
  ),
};

/** Figma `page=dashboards-no-data`: an editor who is not an admin, with no source. The `database` tile and no button: only an admin can add a source. */
export const DashboardsNoData: Story = {
  name: "Dashboards no data",
  render: () => (
    <EmptyState icon={<DatabaseIcon />} heading="No data yet">
      Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here.
    </EmptyState>
  ),
};

/** Figma `page=dashboards-viewer`: a viewer. The `layout-grid` tile and no button. */
export const DashboardsViewer: Story = {
  name: "Dashboards viewer",
  render: () => (
    <EmptyState icon={<LayoutGridIcon />} heading="No dashboards yet">
      Dashboards your team creates will appear here.
    </EmptyState>
  ),
};

/** Figma `page=sources`: the admin's first run. `mark` (the animated P in the app) takes the icon's place with no 48 px tile, 16 px above the heading; `icon` and `mark` are never given together. */
export const SourcesFirstRun: Story = {
  name: "Sources first run",
  render: () => (
    <EmptyState
      mark={<div style={{ color: "var(--color-text-default)", height: 40 }}><Logo type="mark" height="100%" /></div>}
      heading="Add your data"
      actions={
        <>
          <Button variant="primary">Connect database</Button>
          <Button>Upload CSV file</Button>
        </>
      }
    >
      Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database.
    </EmptyState>
  ),
};

/** Figma `page=sources-no-access`: a person who is not an admin. The `database` tile, no button and no animated P (that is the admin's first run only). */
export const SourcesNoAccess: Story = {
  name: "Sources no access",
  render: () => (
    <EmptyState icon={<DatabaseIcon />} heading="No sources yet">
      Ask an admin to connect a database or upload a CSV file.
    </EmptyState>
  ),
};

/** `page="alerts"`: the Alerts page with no alert and no report: the bell in the 48 px tile, the heading, the body and "Open dashboards" (secondary). */
export const Alerts: Story = { render: () => <EmptyState page="alerts" onAction={() => undefined} /> };
