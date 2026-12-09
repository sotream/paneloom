import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Button, Dialog, DialogBody, Notice, VersionGroup, VersionRow } from "@paneloom/design-system";
import { Stack } from "./frame.js";
import { Stage } from "./stage.js";

const meta = { title: "Product/Version history", id: "dialog", component: Dialog } satisfies Meta<typeof Dialog>;
export default meta;
type Story = StoryObj;

/** Version history (`type="list"`, 480 px): no footer, focus on Close, Esc and the scrim close it; the body is at most 372 px high and scrolls. */
const noop = () => undefined;
type Day = { day: string; rows: [string, string][] };
const MANY: Day[] = [
  { day: "Today", rows: [["Restored the version from 15 Nov, 14:02", "You · 15:20"], ["Sorted “Revenue by country” largest first", "AI · 14:02"], ["Changed “Title”", "You · 13:58"]] },
  { day: "Yesterday", rows: [["Saved", "Ana · 17:12"], ["Created from “Monthly revenue by country”", "AI · 09:30"]] },
  { day: "15 Nov", rows: [["Saved", "Ana · 14:02"], ["Saved", "13:12"]] },
  { day: "15 Nov 2025", rows: [["Created", "You · 10:00"], ["Saved", "You · 09:41"], ["Saved", "You · 09:30"]] },
];

function List({ days, restoring, restored, failed, close }: { days: Day[]; restoring?: number; restored?: number; failed?: boolean; close: () => void }) {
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
              return <VersionRow key={i} text={text} meta={meta} current={i === 0} restored={restored === i} onRestore={i === 0 ? undefined : noop} restoring={restoring === i} disabled={restoring !== undefined} />;
            })}
          </VersionGroup>
        ))}
      </DialogBody>
    </Dialog>
  );
}


/** State A: one version, the current row, no Restore. */
export const ListSingleVersion: Story = { render: () => <Stage make={(close) => <List days={[{ day: "Today", rows: [["Created from “Monthly revenue by country”", "AI · 14:02"]] }]} close={close} />} /> };
/** State B: many days; the body is 372 px high and scrolls. */
export const ListManyDays: Story = { render: () => <Stage make={(close) => <List days={MANY} close={close} />} /> };
/** State C: a restore runs; that button reads "Restoring…" and every other is disabled. */
export const ListRestoring: Story = { render: () => <Stage make={(close) => <List days={MANY} restoring={2} close={close} />} /> };
/** State D: the restore failed; the error Notice is the first block of the body. */
export const ListRestoreFailed: Story = { render: () => <Stage make={(close) => <List days={MANY} failed close={close} />} /> };
/** State F: the dashboard was just restored; the restored row reads "Restored" in place of the button. */
export const ListRestored: Story = { render: () => <Stage make={(close) => <List days={MANY} restored={2} close={close} />} /> };
/** A phone frame: a stage 375 px wide inside its 1 px border, so the box is 343 px (full width with 16 px margins) and every row keeps one line, at any viewport. */
export const ListPhone: Story = {
  render: () => (
    <Stack>
      <div style={{ width: 377, maxWidth: "100%" }}>
        <Stage make={(close) => <List days={MANY} close={close} />} />
      </div>
    </Stack>
  ),
};
/** The scrim of the real thing: it fills the viewport (no stage), so the layout check can open the list at 375 px. */
function ViewportPage() {
  const [open, setOpen] = useState(true);
  return (
    <>
      {!open && <Button onClick={() => setOpen(true)}>Open the dialog</Button>}
      {open && <List days={MANY} close={() => setOpen(false)} />}
    </>
  );
}
export const ListViewport: Story = { render: () => <ViewportPage /> };
