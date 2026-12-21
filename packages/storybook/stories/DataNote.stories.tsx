import type { Meta, StoryObj } from "@storybook/react-vite";
import { DataNote } from "@paneloom/design-system";
import { Stack } from "./frame.js";

const meta = { title: "Widgets/DataNote", id: "datanote", component: DataNote, parameters: { design: { figma: "DataNote" } } } satisfies Meta<typeof DataNote>;
export default meta;
type Story = StoryObj;

const noop = () => undefined;
const wide = { width: "calc(var(--layout-row-unit) * 1.5 * 4)", maxWidth: "100%" } as const;
const narrow = { width: "calc(var(--layout-row-unit) * 1.5 * 2)", maxWidth: "100%" } as const;

/** A summary with one action, a summary alone, and a summary too long for its line. */
export const Variants: Story = {
  render: () => (
    <Stack>
      <div style={wide}>
        <DataNote summary="Top 7 of 16 countries; the rest summed as Other" action={{ label: "Show all", onClick: noop }} />
      </div>
      <div style={wide}>
        <DataNote summary="All 12 months shown" />
      </div>
      <div style={narrow}>
        <DataNote summary="Showing 8 of 3,412 accounts · sorted by MRR · 4 columns hidden" action={{ label: "Show 25 more", onClick: noop }} />
      </div>
    </Stack>
  ),
};

/** Two or more notes collapsed into one line when the room is below the minimum: focusable, the tooltip lists each note on its own line. */
export const Collapsed: Story = {
  render: () => (
    <div style={narrow}>
      <DataNote summary="Last month is partial · data until 25 Mar · 9 of 3,436 rows have no MRR, $" detail={"Last month is partial · data until 25 Mar\n9 of 3,436 rows have no MRR, $"} />
    </div>
  ),
};
