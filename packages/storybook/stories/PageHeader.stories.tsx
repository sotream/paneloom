import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, Menu, MenuDivider, MenuItem, PageHeader, PlusIcon, TrashIcon } from "@paneloom/design-system";
import { Stack } from "./frame.js";

const meta = { title: "PageHeader", component: PageHeader, parameters: { design: { figma: "PageHeader" } } } satisfies Meta<typeof PageHeader>;
export default meta;
type Story = StoryObj;

const wide = { width: "calc(var(--layout-row-unit) * 8)", maxWidth: "100%" } as const;

/** `top`: the `h1` in `page-title` (24/32, weight 500) and, at the right, at most one page action as a secondary `m` button with a leading icon. Dashboards has none (New dashboard is in the bar); Sources has "Add source". */
export const Top: Story = {
  render: () => (
    <Stack>
      <div style={wide}><PageHeader title="Dashboards" /></div>
      <div style={wide}><PageHeader title="Sources" action={<Button icon={<PlusIcon />}>Add source</Button>} /></div>
    </Stack>
  ),
};

/** `nested`, 72 px high: the link to the parent above the title (the `chevron-left` icon and the name in `control` and `text-muted`), the title row with the "⋯" menu at its right, the meta row in `label` and `text-subtle`. */
export const Nested: Story = {
  render: () => (
    <div style={wide}>
      <PageHeader
        level="nested"
        title="Sales overview"
        parent={{ label: "Dashboards", href: "#/dashboards" }}
        menu={
          <Menu label="Dashboard actions">
            <MenuItem>Rename</MenuItem>
            <MenuItem>Duplicate</MenuItem>
            <MenuDivider />
            <MenuItem icon={<TrashIcon />} tone="danger">Delete dashboard</MenuItem>
          </Menu>
        }
        meta="Sales CRM · 7 widgets · Updated now"
      />
    </div>
  ),
};

/** A nested page with no action (View data): the "⋯" is not drawn. A long title wraps. */
export const NestedWithoutMenu: Story = {
  render: () => (
    <Stack>
      <div style={wide}><PageHeader level="nested" title="Shop orders" parent={{ label: "Sources", href: "#/sources" }} meta="CSV · 3,808 rows · 15 columns · UAH" /></div>
      <div style={{ width: "calc(var(--layout-row-unit) * 4)", maxWidth: "100%" }}>
        <PageHeader level="nested" title="Quarterly revenue and the biggest open deals by country and region" parent={{ label: "Dashboards", href: "#/dashboards" }} meta="Sales CRM · 7 widgets · Updated now" />
      </div>
    </Stack>
  ),
};
