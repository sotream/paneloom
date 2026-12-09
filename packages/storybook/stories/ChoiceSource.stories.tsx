import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChoiceSource } from "@paneloom/design-system";
import { Row, Stack } from "./frame.js";

const meta = { title: "Product/ChoiceSource", id: "choicesource", component: ChoiceSource, parameters: { design: { figma: "ChoiceSource" } } } satisfies Meta<typeof ChoiceSource>;
export default meta;
type Story = StoryObj;

export const Default: Story = { args: { who: "ai" } };

export const Sources: Story = {
  render: () => (
    <Row>
      <ChoiceSource who="ai" />
      <ChoiceSource who="you" />
    </Row>
  ),
};

export const CustomLabel: Story = {
  render: () => (
    <Stack>
      <ChoiceSource who="you" label="Set by Ana" />
      <ChoiceSource who="you" label="Set manually" />
    </Stack>
  ),
};

/** A label longer than the badge can show is cut with an ellipsis; the full text is in its `title`. */
export const LongLabel: Story = {
  render: () => (
    <div style={{ width: "10rem" }}>
      <ChoiceSource who="you" label="Set by Alexandrina Montgomery-Featherstonehaugh" />
    </div>
  ),
};
