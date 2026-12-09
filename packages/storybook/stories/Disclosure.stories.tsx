import type { Meta, StoryObj } from "@storybook/react-vite";
import { Disclosure, FormField, TextField } from "@paneloom/design-system";
import { Box, Column } from "./frame.js";

const meta = { title: "Feedback/Disclosure", id: "disclosure", component: Disclosure, parameters: { design: { figma: "Disclosure" } } } satisfies Meta<typeof Disclosure>;
export default meta;
type Story = StoryObj;

const fields = (
  <FormField label="Trigger after" help="One odd reading won't notify anyone.">
    {(c) => <TextField {...c} defaultValue="1 check in a row" />}
  </FormField>
);

/** Collapsed and open: a 28 px row that is one button (`aria-expanded`), a 16 px chevron in `icon-muted`, the label in `body-strong` and a summary in `label` / `text-subtle`. Open, the fields follow `space-4` below, with no frame or indent. Enter or Space toggles it. */
export const States: Story = {
  render: () => (
    <Box>
      <Column>
        <Disclosure label="Advanced" summary="1 check · quiet for 1 h · no data is an error">{fields}</Disclosure>
        <Disclosure label="Advanced" summary="1 check · quiet for 1 h · no data is an error" open onOpenChange={() => undefined}>{fields}</Disclosure>
        <Disclosure label="Advanced">{fields}</Disclosure>
      </Column>
    </Box>
  ),
};

/** Keyboard focus, forced for the picture: the surface focus ring. */
export const Focus: Story = {
  render: () => (
    <Box>
      <style>{`.force-focus .pl-disclosure__row { box-shadow: var(--effect-focus-ring-surface); }`}</style>
      <div className="force-focus">
        <Disclosure label="Advanced" summary="Checks in a row, quiet time, no data">{fields}</Disclosure>
      </div>
    </Box>
  ),
};
