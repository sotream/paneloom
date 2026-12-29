import type { Meta, StoryObj } from "@storybook/react-vite";
import { DashboardCard, Menu, MenuDivider, MenuItem, TrashIcon, type ThumbnailWidget } from "@paneloom/design-system";
import { ForcedStates } from "./forced.js";
import { Row } from "./frame.js";

const meta = { title: "Product/DashboardCard", id: "dashboardcard", component: DashboardCard, parameters: { design: { figma: "DashboardCard" } } } satisfies Meta<typeof DashboardCard>;
export default meta;
type Story = StoryObj;

const w = (x: number, y: number, ww: number, h: number, type: string): ThumbnailWidget => ({ x, y, w: ww, h, type });
const mixed = [w(0, 0, 6, 2, "KpiCard"), w(6, 0, 6, 2, "KpiCard"), w(0, 2, 7, 4, "LineChart"), w(7, 2, 5, 4, "BarChart")];
const width = { width: 384, maxWidth: "100%" } as const;

const menu = (name: string) => (
  <Menu label={`Actions for ${name}`}>
    <MenuItem>Rename</MenuItem>
    <MenuItem>Duplicate</MenuItem>
    <MenuItem>Copy link</MenuItem>
    <MenuDivider />
    <MenuItem icon={<TrashIcon />} tone="danger">Delete dashboard</MenuItem>
  </Menu>
);
const card = (extra: Partial<React.ComponentProps<typeof DashboardCard>> = {}) => (
  <DashboardCard name="Sales pipeline" href="#/dashboards/d1" widgets={mixed} widgetCount={4} source="Shop orders" updated="today" menu={menu("Sales pipeline")} {...extra} />
);

/**
 * The three states the designer drew, 384 px wide at three columns. The card is framed like a source card; inside, the thumbnail and, 12 px below, two lines: the name with the update time at the right, the source with the widget count at the right. The "⋯" is at the top right of the thumbnail.
 * Default has no "⋯" where there is a pointer. Hover (forced here with a class): the card takes `border-strong` and `shadow-popover`, the "⋯" shows (with a mouse the thumbnail also tilts, see Tilt). Focus (forced): `focus-ring-canvas` on the card; the "⋯" shows.
 */
export const States: Story = {
  render: () => (
    <Row>
      <ForcedStates />
      <div style={width}>{card()}</div>
      <div style={width} className="force-hover">{card()}</div>
      <div style={width} className="force-focus">{card()}</div>
    </Row>
  ),
};

/** The tilt, forced for the picture at the top right corner (7 degrees on both axes, 2 % growth) with the metallic rim; the text under the thumbnail stays still. Live, it follows a mouse only and is off for touch, a pen, keyboard focus and reduced motion. */
export const Tilt: Story = {
  render: () => (
    <Row>
      <ForcedStates />
      <div style={{ ...width, "--pl-tilt-x": "7deg", "--pl-tilt-y": "7deg", "--pl-rim-angle": "45deg" } as React.CSSProperties} className="force-hover force-tilt">
        {card()}
      </div>
    </Row>
  ),
};

/** A dashboard with no widget: the dashed thumbnail with "No widgets yet", and nothing at the right of the second line. */
export const Empty: Story = {
  render: () => (
    <div style={width}>{card({ name: "Untitled dashboard", widgets: [], widgetCount: 0, updated: "just now", menu: menu("Untitled dashboard") })}</div>
  ),
};

/** Widgets that no longer fit their source (after a replaced file): in place of the count, the `triangle-alert` icon at 12 px and "2 of 4 need editing" ("1 widget needs editing"), in `status-warning`. It is text, not a button: the card stays one link. With none, or for a person who cannot edit, the count stays. */
export const NeedsEditing: Story = {
  render: () => (
    <Row>
      <div style={width}>{card({ needsEditing: 2 })}</div>
      <div style={width}>{card({ needsEditing: 1, match: "KPI: Revenue" })}</div>
    </Row>
  ),
};

/** A long title is cut with an ellipsis on one line; the whole card is one link (Tab to it and press Enter), and the "⋯" is a sibling of the link, not inside it. Rename in place replaces the link with an input. */
export const LongTitleAndRename: Story = {
  render: () => (
    <Row>
      <div style={width}>{card({ name: "Quarterly revenue and the biggest open deals by country and region" })}</div>
      <div style={width}>{card({ renaming: <input aria-label="Dashboard name" defaultValue="Sales pipeline" style={{ flex: 1, minWidth: 0 }} /> })}</div>
    </Row>
  ),
};

/** In the page's grid: columns of at least 320 px, `space-7` between columns and `space-8` between rows (`pl-card-grid--dashboards`), three of about 379 px in a 1200 page. */
export const InTheGrid: Story = {
  render: () => (
    <div style={{ width: "var(--layout-max-page)", maxWidth: "100%" }}>
      <div className="pl-card-grid pl-card-grid--dashboards">
        {["Sales pipeline", "Customer health", "Support load", "Revenue by region", "Churn"].map((name, i) => (
          <div key={name}>{card({ name, href: `#/dashboards/d${i}`, menu: menu(name), widgets: i === 4 ? [] : mixed, widgetCount: i === 4 ? 0 : 4 })}</div>
        ))}
      </div>
    </div>
  ),
};

/** The page's grid at any width: the grid takes the width of its frame (`width: 100%`) and has ten cards; the layout check gives it the page's room (the window minus two 40 px insets) at 1024 to 2560 px. */
export const WideGrid: Story = {
  render: () => (
    <div style={{ width: "100%" }}>
      <div className="pl-card-grid pl-card-grid--dashboards">
        {Array.from({ length: 10 }, (_, i) => {
          const name = `Dashboard ${i + 1}`;
          return <div key={name}>{card({ name, href: `#/dashboards/d${i}`, menu: menu(name), widgets: mixed, widgetCount: 4 })}</div>;
        })}
      </div>
    </div>
  ),
};

/** A restricted dashboard: the `LockIcon` (12 px) follows the name, its tooltip and accessible name are "Restricted". */
export const Restricted: Story = {
  render: () => (
    <Row>
      <div style={width}>{card({ restricted: true, source: "Sales CRM", updated: "2 h ago" })}</div>
    </Row>
  ),
};

/** A search matched inside the widgets: a third line, in `label` and `text-default`, one line with an ellipsis. */
export const WithMatch: Story = {
  render: () => (
    <Row>
      <div style={width}>{card({ match: "KPI: Revenue, Orders", source: "Sales CRM", updated: "2 h ago" })}</div>
      <div style={width}>{card({ match: "KPI: Revenue, Orders, Margin, Refunds, Churn, Signups · Line chart: Revenue by month, Orders by week", source: "Sales CRM", updated: "2 h ago" })}</div>
    </Row>
  ),
};

/** The narrowest card (320 px), restricted with widgets to fix and long names: two lines, the whole time and warning, the name ends with an ellipsis, the source is cut in the middle. */
export const RestrictedToFixNarrow: Story = {
  render: () => (
    <div style={{ width: 320, maxWidth: "100%" }}>
      {card({ name: "Quarterly revenue and the biggest open deals by country", source: "Sales pipeline export from the old CRM, all regions 2026-12-27", restricted: true, needsEditing: 2, updated: "27 Dec 2025" })}
    </div>
  ),
};
