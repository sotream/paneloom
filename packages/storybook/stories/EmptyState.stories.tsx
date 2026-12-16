import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, EmptyState, PlusIcon } from "@paneloom/design-system";

const meta = { title: "Feedback/EmptyState", id: "emptystate", component: EmptyState, parameters: { design: { figma: "EmptyState" } } } satisfies Meta<typeof EmptyState>;
export default meta;
type Story = StoryObj;

/** The anatomy, centred and at most 440 px wide: the illustration (440 × 240), 24 px, the heading in `heading` (16/24, weight 500), 4 px, the body in `body` and `text-muted`, 16 px, the actions. Switch the theme in the toolbar: the drawing follows it. */
export const DashboardsFirst: Story = {
  name: "Dashboards first",
  render: () => (
    <EmptyState illustration="paneloom-01" heading="Build your first dashboard" actions={<Button variant="primary">New dashboard</Button>}>
      Describe what you want to see. Paneloom picks the widgets and shows the query behind every number.
    </EmptyState>
  ),
};

/** An editor who is not an admin, with no source: no button, because only an admin can add a source. */
export const DashboardsNoData: Story = {
  name: "Dashboards no data",
  render: () => (
    <EmptyState illustration="paneloom-02" heading="No data yet">
      Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here.
    </EmptyState>
  ),
};

/** A viewer: the illustration, the heading and a line, no button. */
export const DashboardsViewer: Story = {
  name: "Dashboards viewer",
  render: () => (
    <EmptyState illustration="paneloom-03" heading="No dashboards yet">
      Dashboards your team creates will appear here.
    </EmptyState>
  ),
};

/** The admin's first run: "Connect Postgres" (primary) and "Upload CSV" (secondary), 24 px apart. */
export const Sources: Story = {
  render: () => (
    <EmptyState
      illustration="paneloom-04"
      heading="Add your data"
      actions={
        <>
          <Button variant="primary">Connect Postgres</Button>
          <Button>Upload CSV</Button>
        </>
      }
    >
      Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database.
    </EmptyState>
  ),
};

/** A person who is not an admin: no button. */
export const SourcesNoAccess: Story = {
  name: "Sources no access",
  render: () => (
    <EmptyState illustration="paneloom-02" heading="No sources yet">
      Ask an admin to connect a database or upload a CSV file.
    </EmptyState>
  ),
};

/** `page="alerts"`: `paneloom-05`, "No alerts yet", the body and "Open dashboards" (secondary). */
export const Alerts: Story = { render: () => <EmptyState page="alerts" onAction={() => undefined} /> };

/** Monitoring → Reports: `paneloom-06`, "No reports yet" and "New report". */
export const Reports: Story = {
  render: () => (
    <EmptyState illustration="paneloom-06" heading="No reports yet" actions={<Button icon={<PlusIcon />}>New report</Button>}>
      A report emails a dashboard&apos;s KPI cards on a schedule. Start one here or from a dashboard: ⋯ → Email report.
    </EmptyState>
  ),
};

/** The not-found screens (issue 907): `paneloom-09`, the heading, the text with its second sentence on a new line, one secondary button. */
export const NotFound: Story = {
  name: "Not found",
  render: () => (
    <EmptyState illustration="paneloom-09" heading="Can’t open this dashboard" actions={<Button>Go to dashboards</Button>}>
      <span style={{ display: "block" }}>It was deleted, or you don’t have access.</span>
      <span style={{ display: "block" }}>Ask the person who shared the link.</span>
    </EmptyState>
  ),
};

/** No results of a search: no illustration (it would jump in while the person types), the heading, the text and a secondary button. */
export const NoResults: Story = {
  name: "No results",
  render: () => (
    <EmptyState showIllustration={false} illustration="paneloom-01" heading="No dashboards found" actions={<Button>Clear search</Button>}>
      Nothing matches “invoices”. Try another word or a widget name.
    </EmptyState>
  ),
};

/** On a page the state is centred between the insets, not in a 960 px frame or a block as wide as a table: here a wide container with the 40 px inset at each side. */
export const CentredInAWideContainer: Story = {
  name: "Centred in a wide container",
  render: () => (
    <div style={{ width: "100%", boxSizing: "border-box", paddingInline: 40 }}>
      <EmptyState illustration="paneloom-06" heading="No reports yet" actions={<Button icon={<PlusIcon />}>New report</Button>}>
        A report emails a dashboard&apos;s KPI cards on a schedule. Start one here or from a dashboard: ⋯ → Email report.
      </EmptyState>
    </div>
  ),
};
