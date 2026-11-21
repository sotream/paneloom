import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { Button, Dialog, DialogBody, Notice, VersionGroup, VersionRow } from "@paneloom/design-system";
import { Stack } from "./frame.js";

const meta = { title: "VersionRow", component: VersionRow, parameters: { design: { figma: "VersionRow" } } } satisfies Meta<typeof VersionRow>;
export default meta;
type Story = StoryObj;

const noop = () => undefined;
/** The width of the list dialog's body (480 px box, 20 px padding). */
const Box = ({ children }: { children: ReactNode }) => <div style={{ width: "calc(var(--size-dialog-form) - var(--space-5) * 2)", maxWidth: "100%" }}>{children}</div>;

/** The newest version: "Current" in the 84 px right area, no button. */
export const Current: Story = { render: () => <Box><VersionGroup day="Today"><VersionRow text="Sorted “Revenue by country” largest first" meta="AI · 14:02" current /></VersionGroup></Box> };
/** An older version: ghost `s` "Restore" with the undo icon. */
export const Restorable: Story = { render: () => <Box><VersionGroup day="Today"><VersionRow text="Changed “Title”" meta="You · 13:58" onRestore={noop} /></VersionGroup></Box> };
/** The restore runs: "Restoring…" without the icon, disabled. */
export const Restoring: Story = { render: () => <Box><VersionGroup day="Today"><VersionRow text="Changed “Title”" meta="You · 13:58" onRestore={noop} restoring /></VersionGroup></Box> };
/** Another row is restoring: the button stays "Restore" and is disabled. */
export const Disabled: Story = { render: () => <Box><VersionGroup day="Today"><VersionRow text="Changed “Title”" meta="You · 13:58" onRestore={noop} disabled /></VersionGroup></Box> };
/** A long name: one line with "…", the meta whole; hover or focus the row for the full text. */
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

type Day = { day: string; rows: [string, string][] };
const MANY: Day[] = [
  { day: "Today", rows: [["Restored the version from Nov 15, 14:02", "You · 15:20"], ["Sorted “Revenue by country” largest first", "AI · 14:02"], ["Changed “Title”", "You · 13:58"]] },
  { day: "Yesterday", rows: [["Saved", "Ana · 17:12"], ["Created from “Monthly revenue by country”", "AI · 09:30"]] },
  { day: "Nov 15", rows: [["Saved", "Ana · 14:02"], ["Saved", "13:12"]] },
  { day: "Nov 15, 2025", rows: [["Created", "You · 10:00"], ["Saved", "You · 09:41"], ["Saved", "You · 09:30"]] },
];

function List({ days, restoring, failed, close }: { days: Day[]; restoring?: number; failed?: boolean; close: () => void }) {
  let n = 0;
  return (
    <Dialog type="list" title="Version history" onClose={close}>
      <DialogBody>
        {failed && (
          <Notice tone="error" title="Couldn’t restore this version">
            The dashboard wasn’t changed. Check your connection and try again.
          </Notice>
        )}
        {days.map((d) => (
          <VersionGroup key={d.day} day={d.day}>
            {d.rows.map(([text, meta]) => {
              const i = n++;
              return <VersionRow key={i} text={text} meta={meta} current={i === 0} onRestore={i === 0 ? undefined : noop} restoring={restoring === i} disabled={restoring !== undefined} />;
            })}
          </VersionGroup>
        ))}
      </DialogBody>
    </Dialog>
  );
}

/** The stage of the Dialog stories: the transform makes it the containing block of the fixed scrim. */
function Stage({ children }: { children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div style={{ position: "relative", transform: "translateZ(0)", overflow: "hidden", boxSizing: "border-box", height: "calc(var(--layout-row-unit) * 9)", background: "var(--color-surface-canvas)", border: "1px solid var(--color-border-default)" }}>
      {!open && (
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Button onClick={() => setOpen(true)}>Open the dialog</Button>
        </div>
      )}
      {open && children(() => setOpen(false))}
    </div>
  );
}

/** State A: one version, the current row, no Restore. Focus is on Close; Escape and the scrim close it. */
export const ListSingleVersion: Story = { render: () => <Stage>{(close) => <List days={[{ day: "Today", rows: [["Created from “Monthly revenue by country”", "AI · 14:02"]] }]} close={close} />}</Stage> };
/** State B: many days; the body is 372 px high and scrolls. */
export const ListManyDays: Story = { render: () => <Stage>{(close) => <List days={MANY} close={close} />}</Stage> };
/** State C: a restore runs; that button reads "Restoring…" and every other is disabled. */
export const ListRestoring: Story = { render: () => <Stage>{(close) => <List days={MANY} restoring={2} close={close} />}</Stage> };
/** State D: the restore failed; the error Notice is the first block of the body. */
export const ListRestoreFailed: Story = { render: () => <Stage>{(close) => <List days={MANY} failed close={close} />}</Stage> };
/** A phone: 375 px wide, the box is 343 px, every row keeps one line. */
export const ListPhone: Story = {
  render: () => (
    <Stack>
      <div style={{ width: 375, maxWidth: "100%" }}>
        <Stage>{(close) => <List days={MANY} close={close} />}</Stage>
      </div>
    </Stack>
  ),
};
