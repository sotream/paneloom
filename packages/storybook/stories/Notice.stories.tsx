import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, Dialog, DialogFooter, Notice, type NoticeTone } from "@paneloom/design-system";
import { Stack } from "./frame.js";

const meta = { title: "Feedback/Notice", id: "notice", component: Notice, parameters: { design: { figma: "Notice" } } } satisfies Meta<typeof Notice>;
export default meta;
type Story = StoryObj;

/** The width of the designer's symbols (440 px), never wider than the story. */
const Wide = ({ children }: { children: React.ReactNode }) => <div style={{ width: "calc(var(--layout-row-unit) * 6.1)", maxWidth: "100%" }}>{children}</div>;

const TEXT: Record<NoticeTone, [string, string]> = {
  info: ["Sample values are off", "AI sees only table and column names. Turn them on in Settings to help it read the data."],
  success: ["Connected", "paneloom_reader can read 12 tables. Nothing was changed in the database."],
  warning: ["Some widgets could not be built", "3 of 4 widgets are ready. “Delivery time” needs a numeric column; ask again in the chat."],
  error: ["Couldn’t connect", "Password authentication failed for user “analyst”. Check the password, then test again."],
};
const TONES = Object.keys(TEXT) as NoticeTone[];

/** The four tones with a title: a 2 px left edge and a 16 px icon in the tone colour on `surface-sunken`, the text in `text-default` and `text-muted` whatever the tone. `info` and `error` share an icon (`CircleAlertIcon`) and differ by the edge, the role and the words; the icons are `CircleAlertIcon`, `CheckIcon` and `TriangleAlertIcon` (warning). */
export const WithTitle: Story = {
  render: () => (
    <Stack>
      {TONES.map((tone) => (
        <Wide key={tone}>
          <Notice tone={tone} title={TEXT[tone][0]}>{TEXT[tone][1]}</Notice>
        </Wide>
      ))}
    </Stack>
  ),
};

/** The four tones without a title: only the message, aligned with the icon's top. */
export const WithoutTitle: Story = {
  render: () => (
    <Stack>
      {TONES.map((tone) => (
        <Wide key={tone}>
          <Notice tone={tone}>{TEXT[tone][1]}</Notice>
        </Wide>
      ))}
    </Stack>
  ),
};

/** `role="none"` for static text that is on the page when it loads: the look of its tone, no role (a screen reader does not announce it). */
export const StaticText: Story = {
  render: () => (
    <Wide>
      <Notice role="none">The list is cut: the source has more tables than are shown.</Notice>
    </Wide>
  ),
};

/** A long message and a word that cannot break: the text column takes the free width and breaks long words; nothing sticks out. */
export const LongMessage: Story = {
  render: () => (
    <Stack>
      <Wide>
        <Notice tone="error" title="Couldn’t read this file">
          The first row must name the columns. Row 1 has 3 empty names, and the file has more than 200 columns: remove the columns you do not need, save the file again and choose it once more. If the file comes from a spreadsheet, export it as CSV with a comma, a semicolon or a tab as the separator.
        </Notice>
      </Wide>
      <Wide>
        <Notice tone="warning">postgresql://reader@db.internal.example.com:5432/analytics_with_a_very_long_database_name_that_does_not_fit_in_the_box_at_all</Notice>
      </Wide>
    </Stack>
  ),
};

/** Four widths, from the narrowest column to a page: the notice takes the width of its container. */
export const Widths: Story = {
  render: () => (
    <Stack>
      {["calc(var(--layout-row-unit) * 2.5)", "calc(var(--layout-row-unit) * 4)", "calc(var(--layout-row-unit) * 6.1)", "100%"].map((w) => (
        <div key={w} style={{ width: w, maxWidth: "100%" }}>
          <Notice tone="warning" title="Some widgets could not be built">3 of 4 widgets are ready.</Notice>
        </div>
      ))}
    </Stack>
  ),
};

/** In a dialog the notice is a block of the box: full width, `space-4` from the blocks around it. */
export const InsideDialog: Story = {
  render: () => (
    <div style={{ position: "relative", transform: "translateZ(0)", overflow: "hidden", height: "calc(var(--layout-row-unit) * 6)", background: "var(--color-surface-canvas)", border: "1px solid var(--color-border-default)" }}>
      <Dialog type="danger" title="Delete “Orders”?" onClose={() => undefined}>
        <p>This removes the connection. This can’t be undone.</p>
        <Notice tone="error">The source could not be deleted. Try again.</Notice>
        <DialogFooter>
          <Button>Cancel</Button>
          <Button variant="danger">Delete source</Button>
        </DialogFooter>
      </Dialog>
    </div>
  ),
};
