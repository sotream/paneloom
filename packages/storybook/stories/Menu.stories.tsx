import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { DatabaseIcon, FileTextIcon, LinkIcon, Menu, MenuDivider, MenuItem, PencilIcon, PlusIcon, TrashIcon } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "Actions/Menu", id: "menu", component: Menu, parameters: { design: { figma: "Menu" } } } satisfies Meta<typeof Menu>;
export default meta;
type Story = StoryObj;

function CopyLink() {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <MenuItem icon={<LinkIcon />} keepOpen onSelect={() => setCopied(true)}>
      {copied ? "Copied" : "Copy link"}
    </MenuItem>
  );
}

/** The dashboard's "⋯" menu: Delete is last, after a divider, in the danger tone with `trash-2`. Open it with Enter, Space or the arrow keys. */
export const DashboardActions: Story = {
  render: () => (
    <div style={{ height: "calc(var(--layout-row-unit) * 3)", display: "flex", justifyContent: "flex-end" }}>
      <Menu label="Dashboard actions">
        <MenuItem icon={<PencilIcon />}>Rename</MenuItem>
        <MenuItem>Duplicate</MenuItem>
        <CopyLink />
        <MenuDivider />
        <MenuItem icon={<TrashIcon />} tone="danger">Delete dashboard</MenuItem>
      </Menu>
    </div>
  ),
};

/** The account menu: a text trigger, a header that is not an action (name and role), links and actions. */
export const AccountMenu: Story = {
  render: () => (
    <div style={{ height: "calc(var(--layout-row-unit) * 3)", display: "flex", justifyContent: "flex-end" }}>
      <Menu label="Account menu" trigger="text" text="Ada Lovelace" header={<><div>Ada Lovelace</div><div>Editor</div><div>Signed in with an access token</div></>}>
        <MenuItem href="#/settings/general">Settings</MenuItem>
        <MenuItem>Sign out</MenuItem>
      </Menu>
    </div>
  ),
};

/** A page action that opens a list: `trigger="button"` is a secondary `m` button with the icon before its label and a chevron after it (Sources: "Add source"). */
export const AddSource: Story = {
  render: () => (
    <div style={{ height: "calc(var(--layout-row-unit) * 3)", display: "flex", justifyContent: "flex-end" }}>
      <Menu label="Add source" trigger="button" text="Add source" icon={<PlusIcon />}>
        <MenuItem>Upload CSV</MenuItem>
        <MenuItem>Connect PostgreSQL</MenuItem>
      </Menu>
    </div>
  ),
};

/** A type menu: each item is a type, so it has a `leadingIcon` in `icon-muted` (`file-text` for a CSV file, `database` for a database). Open by default. */
export const TypeMenu: Story = {
  render: () => (
    <div style={{ height: "calc(var(--layout-row-unit) * 3)", display: "flex", justifyContent: "flex-end" }}>
      <Menu label="Add source" trigger="button" text="Add source" icon={<PlusIcon />} defaultOpen>
        <MenuItem leadingIcon={<FileTextIcon />}>CSV file</MenuItem>
        <MenuItem leadingIcon={<DatabaseIcon />}>PostgreSQL</MenuItem>
        <MenuItem leadingIcon={<DatabaseIcon />}>MySQL or MariaDB</MenuItem>
      </Menu>
    </div>
  ),
};

/** Items that cannot be used are left out; a menu with one group has no divider. */
export const ViewerActions: Story = {
  render: () => (
    <Row>
      <Menu label="Dashboard actions" align="start">
        <CopyLink />
        <MenuItem>Copy for AI</MenuItem>
        <MenuItem>Version history</MenuItem>
      </Menu>
    </Row>
  ),
};

/** Open, for the accessibility check and for looking at the danger item and the divider: the list is a `menu`, the header is outside it. */
export const Open: Story = {
  render: () => (
    <Row>
      <div style={{ width: "calc(var(--layout-row-unit) * 3)", height: "calc(var(--layout-row-unit) * 4)", display: "flex", justifyContent: "flex-end" }}>
        <Menu label="Dashboard actions" defaultOpen>
          <MenuItem>Rename</MenuItem>
          <MenuItem>Duplicate</MenuItem>
          <MenuItem>Copy link</MenuItem>
          <MenuDivider />
          <MenuItem icon={<TrashIcon />} tone="danger">Delete dashboard</MenuItem>
        </Menu>
      </div>
      <div style={{ width: "calc(var(--layout-row-unit) * 3)", height: "calc(var(--layout-row-unit) * 4)", display: "flex", justifyContent: "flex-end" }}>
        <Menu label="Account menu" trigger="text" text="Ada Lovelace" header={<><div>Ada Lovelace</div><div>Editor</div></>} defaultOpen>
          <MenuItem href="#/settings/general">Settings</MenuItem>
          <MenuItem>Sign out</MenuItem>
        </Menu>
      </div>
    </Row>
  ),
};
