import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { RECIPIENT_MESSAGES, RecipientChip, RecipientsField } from "@paneloom/design-system";
import { Box, Column, Row } from "./frame.js";

const meta = { title: "Forms/RecipientsField", id: "recipientsfield", component: RecipientsField, parameters: { design: { figma: "RecipientsField" } } } satisfies Meta<typeof RecipientsField>;
export default meta;
type Story = StoryObj;

function Field({ start, allowedDomains, error, invalidIndexes }: { start: string[]; allowedDomains?: string[]; error?: string; invalidIndexes?: number[] }) {
  const [list, setList] = useState(start);
  return <RecipientsField value={list} onChange={setList} {...(allowedDomains && { allowedDomains })} {...(error && { error })} {...(invalidIndexes && { invalidIndexes })} />;
}

/** Empty, with two addresses, and with ten (the limit). Enter, comma, space or a paste add chips; Backspace in the empty input selects the last chip, a second removes it; a duplicate is merged. */
export const States: Story = {
  render: () => (
    <Box>
      <Column>
        <Field start={[]} />
        <Field start={["ops@example.test", "cfo@example.test"]} />
        <Field start={Array.from({ length: 10 }, (_, i) => `team${i + 1}@example.test`)} />
      </Column>
    </Box>
  ),
};

/** The three messages: not a plain address (an `invalid` chip), a domain this server does not send to, and a server refusal of one address (`/recipients/1`). */
export const Messages: Story = {
  render: () => (
    <Box>
      <Column>
        <Field start={["ops@example.test", "cfo@example"]} />
        <Field start={["ops@example.test", "cfo@example.org"]} allowedDomains={["example.test"]} />
        <Field start={["ops@example.test", "cfo@example.test"]} error={RECIPIENT_MESSAGES.domains(["example.test"])} invalidIndexes={[1]} />
      </Column>
    </Box>
  ),
};

/** Focus, forced for the picture: `accent-fill` border and the open ring. */
export const Focus: Story = {
  render: () => (
    <Box>
      <style>{`.force-focus .pl-recipients { border-color: var(--color-accent-fill); box-shadow: var(--effect-open-ring); }`}</style>
      <div className="force-focus">
        <Field start={["ops@example.test"]} />
      </div>
    </Box>
  ),
};

/** RecipientChip: default, `invalid` (a 1 px `status-error` border inside) and selected by Backspace. 24 px, a 20 px remove button named "Remove <address>". */
export const Chip: Story = {
  render: () => (
    <Row>
      <RecipientChip address="ops@example.test" onRemove={() => undefined} />
      <RecipientChip address="cfo@example" invalid onRemove={() => undefined} />
      <RecipientChip address="ops@example.test" selected onRemove={() => undefined} />
    </Row>
  ),
};
