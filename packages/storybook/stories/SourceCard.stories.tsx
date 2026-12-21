import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, Menu, MenuDivider, MenuItem, Notice, PlusIcon, SourceCard, TrashIcon } from "@paneloom/design-system";
import { ForcedStates } from "./forced.js";
import { Row } from "./frame.js";

const meta = { title: "Product/SourceCard", id: "sourcecard", component: SourceCard, parameters: { design: { figma: "SourceCard" } } } satisfies Meta<typeof SourceCard>;
export default meta;
type Story = StoryObj;

const width = { width: 384, maxWidth: "100%" } as const;
const menu = (name: string, csv: boolean) => (
  <Menu label={`Actions for ${name}`}>
    <MenuItem>Rename</MenuItem>
    <MenuItem>Currency</MenuItem>
    {csv && <MenuItem>Replace file</MenuItem>}
    <MenuDivider />
    <MenuItem icon={<TrashIcon />} tone="danger">Delete source</MenuItem>
  </Menu>
);
const create = (name: string) => (
  <Button size="s" icon={<PlusIcon />} aria-label={`Create dashboard on ${name}`}>
    Create dashboard
  </Button>
);
type Extra = Partial<React.ComponentProps<typeof SourceCard>>;
/** The link's accessible name contains the visible name, whatever the story renames. */
const named = (props: React.ComponentProps<typeof SourceCard>) => <SourceCard {...props} linkLabel={`View data of ${props.name}`} />;
const csv = (extra: Extra = {}) =>
  named({ name: "Shop orders", type: "csv", href: "#/sources/s1", meta: ["CSV · 3,808 rows · 15 columns · UAH", "Updated today · Used in 2 dashboards"], menu: menu("Shop orders", true), action: create("Shop orders"), ...extra });
const postgres = (extra: Extra = {}) =>
  named({ name: "Sales CRM", type: "postgres", href: "#/sources/s2", meta: ["PostgreSQL · 12 tables · USD", "Connected 3 days ago · Used in 1 dashboard"], menu: menu("Sales CRM", false), action: create("Sales CRM"), ...extra });

/**
 * The six states the designer drew, 384 px wide, at least 200 px high: `surface-default`, a 1 px `border-default`, `radius-widget`, `space-5` padding, `space-4` between the rows. The top row is the 32 px type tile (`FileTextIcon` for a CSV,
 * `DatabaseIcon` for PostgreSQL, 16 px `icon-muted` on `surface-sunken`) and the "⋯" (shown on hover and on focus within the card, always where there is no hover); then the name in `title`, two meta lines in `label` and `text-subtle`, and the Create dashboard button.
 * Hover (forced with a class): `border-strong`, `shadow-popover`, the 1.5 px metallic rim round the whole card (the same ring as a dashboard card's thumbnail, its angle following the mouse; touch and reduced motion: border and shadow only) and the "⋯", the same as a dashboard card; a source card never tilts or scales. Focus: see the Focus story. `new`: `accent-wash` over the card, which fades over `slow` × 5 (held, then gone, with reduced motion).
 */
export const States: Story = {
  render: () => (
    <Row>
      <ForcedStates />
      <div style={width}>{csv()}</div>
      <div style={width} className="force-hover">{csv()}</div>
      <div style={width}>{csv({ isNew: true })}</div>
      <div style={width}>{postgres()}</div>
      <div style={width} className="force-hover">{postgres()}</div>
      <div style={width}>{postgres({ isNew: true })}</div>
    </Row>
  ),
};

const field = (name: string) => <input aria-label="Source name" defaultValue={name} style={{ flex: 1, minWidth: 0 }} />;
/** Renaming in place (issue 1080; Figma `state=renaming`): the name is an input in the link's place, and the "⋯" stays visible while it has focus, as on hover. */
export const Renaming: Story = {
  render: () => (
    <Row>
      <div style={width} className="force-hover">{csv({ renaming: field("Shop orders") })}</div>
      <div style={width} className="force-hover">{postgres({ renaming: field("Sales CRM") })}</div>
    </Row>
  ),
};

/** Keyboard focus (forced): `focus-ring-canvas` on the card, like a dashboard card; the "⋯" shows. */
export const Focus: Story = {
  render: () => (
    <Row>
      <ForcedStates />
      <div style={width} className="force-focus">{csv()}</div>
    </Row>
  ),
};

/** A viewer's card: no "⋯" and no Create dashboard button. A long name is cut on one line. A connection's warning (`role_can_create`) stays in the card as a `warning` Notice under the meta lines. The card is one link: the name, "View data of <name>", stretched over it. */
export const ViewerLongNameAndWarning: Story = {
  render: () => (
    <Row>
      <div style={width}>{csv({ menu: undefined, action: undefined })}</div>
      <div style={width}>{postgres({ name: "Sales CRM of the European region, read replica", menu: undefined, action: undefined })}</div>
      <div style={width}>{postgres({ notice: <Notice tone="warning">This role can create tables.</Notice> })}</div>
    </Row>
  ),
};

/** The same grid as the dashboard cards: columns of at least 320 px, a `space-6` gap. */
export const InTheGrid: Story = {
  render: () => (
    <div style={{ width: "var(--layout-max-page)", maxWidth: "100%" }}>
      <div className="pl-card-grid">
        {csv()}
        {postgres()}
        {csv({ name: "Customers", isNew: true })}
      </div>
    </div>
  ),
};

/** The Sources grid at any width: the grid takes the width of its frame (`width: 100%`) and has ten cards; the layout check gives it the page's room at 1024 to 2560 px. */
export const WideGrid: Story = {
  render: () => (
    <div style={{ width: "100%" }}>
      <div className="pl-card-grid">
        {Array.from({ length: 10 }, (_, i) => {
          const name = `Shop orders ${i + 1}`;
          return <div key={name}>{csv({ name, menu: menu(name, true), action: create(name) })}</div>;
        })}
      </div>
    </div>
  ),
};
