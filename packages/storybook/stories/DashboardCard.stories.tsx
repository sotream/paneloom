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
 * The three states the designer drew, 384 px wide at three columns. The card is its thumbnail: no frame, no padding, no fill; under it, 12 px below, the name row (28 px, the title in `title`, one line with an ellipsis, the "⋯" at the right) and one meta line in `label` and `text-subtle`.
 * Default has no "⋯" where there is a pointer. Hover (forced here with a class): the thumbnail takes `border-strong` and `shadow-popover`, the "⋯" shows (with a mouse the thumbnail also tilts, see Tilt). Focus (forced): `focus-ring-canvas` on the thumbnail; the "⋯" shows.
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

/** A dashboard with no widget: the dashed thumbnail with "No widgets yet", and the meta line says "No widgets yet" in place of the count. */
export const Empty: Story = {
  render: () => (
    <div style={width}>{card({ name: "Untitled dashboard", widgets: [], widgetCount: 0, updated: "just now", menu: menu("Untitled dashboard") })}</div>
  ),
};

/** Widgets that no longer fit their source (after a replaced file): one more line under the meta line, the `triangle-alert` icon at 12 px in `status-warning` and "2 widgets need editing" ("1 widget needs editing"). It is text, not a button: the card stays one link. With none, or for a person who cannot edit, there is no line and no space. */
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

/** A restricted dashboard: the `LockIcon` (12 px) and "Restricted · " start the meta line. */
export const Restricted: Story = {
  render: () => (
    <Row>
      <div style={width}>{card({ restricted: true, source: "Sales CRM", updated: "2 h ago" })}</div>
    </Row>
  ),
};

/** A search matched inside the widgets: one more line under the meta line, in `label` and `text-default`, one line with an ellipsis. */
export const WithMatch: Story = {
  render: () => (
    <Row>
      <div style={width}>{card({ match: "KPI: Revenue, Orders", source: "Sales CRM", updated: "2 h ago" })}</div>
      <div style={width}>{card({ match: "KPI: Revenue, Orders, Margin, Refunds, Churn, Signups · Line chart: Revenue by month, Orders by week", source: "Sales CRM", updated: "2 h ago" })}</div>
    </Row>
  ),
};
