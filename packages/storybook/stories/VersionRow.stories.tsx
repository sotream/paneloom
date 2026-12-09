import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { VersionGroup, VersionRow } from "@paneloom/design-system";

const meta = { title: "Product/VersionRow", id: "versionrow", component: VersionRow, parameters: { design: { figma: "VersionRow" } } } satisfies Meta<typeof VersionRow>;
export default meta;
type Story = StoryObj;

const noop = () => undefined;
/** The width of the list dialog's body (480 px box, 20 px padding). */
const Box = ({ children }: { children: ReactNode }) => <div style={{ width: "calc(var(--size-dialog-form) - var(--space-5) * 2)", maxWidth: "100%" }}>{children}</div>;

/** The newest version: "Current" in the 84 px right area, no button. */
export const Current: Story = { render: () => <Box><VersionGroup day="Today"><VersionRow text="Sorted “Revenue by country” largest first" meta="AI · 14:02" current /></VersionGroup></Box> };
/** An older version: ghost `s` "Restore" with the undo icon. */
export const Restorable: Story = { render: () => <Box><VersionGroup day="Today"><VersionRow text="Changed “Title”" meta="You · 13:58" onRestore={noop} /></VersionGroup></Box> };
/** The version just restored, unchanged since: "Restored" in the 84 px area in place of the button (same style as "Current"). */
export const Restored: Story = {
  render: () => (
    <Box>
      <VersionGroup day="Today">
        <VersionRow text="Restored the version from 14 Nov, 13:58" meta="You · 14:05" current />
        <VersionRow text="Changed “Title”" meta="You · 13:58" restored />
        <VersionRow text="Saved" meta="Ana · 13:40" onRestore={noop} />
      </VersionGroup>
    </Box>
  ),
};
/** The restore runs: "Restoring…" without the icon, disabled. */
export const Restoring: Story = { render: () => <Box><VersionGroup day="Today"><VersionRow text="Changed “Title”" meta="You · 13:58" onRestore={noop} restoring /></VersionGroup></Box> };
/** Another row is restoring: the button stays "Restore" and is disabled. */
export const Disabled: Story = { render: () => <Box><VersionGroup day="Today"><VersionRow text="Changed “Title”" meta="You · 13:58" onRestore={noop} disabled /></VersionGroup></Box> };
/** A long name: up to two lines with "…", the meta and Restore on the first line; hover or focus the row for the full text. */
export const LongName: Story = {
  render: () => (
    <Box>
      <VersionGroup day="Today">
        <VersionRow text="Created from “Show me monthly revenue by country for the last two years, split by product line and sales channel”" meta="AI · 14:02" onRestore={noop} />
        <VersionRow text="Saved" meta="Ana · 13:40" onRestore={noop} />
      </VersionGroup>
    </Box>
  ),
};
/** One line (44 px) under two lines (64 px). */
export const TwoLines: Story = {
  render: () => (
    <Box>
      <VersionGroup day="Today">
        <VersionRow text="Refined: “show without cancelled and returned, grouped by month”" meta="AI · 14:02" onRestore={noop} />
        <VersionRow text="Saved" meta="Ana · 13:40" onRestore={noop} />
      </VersionGroup>
    </Box>
  ),
};
/** A holder below edit: nothing in the right area, the meta ends in the same column. */
export const NoRestore: Story = {
  render: () => (
    <Box>
      <VersionGroup day="Today">
        <VersionRow text="Saved" meta="You · 14:02" current />
        <VersionRow text="Saved" meta="Ana · 13:40" />
      </VersionGroup>
    </Box>
  ),
};
