import type { Meta, StoryObj } from "@storybook/react-vite";
import { CopyButton } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "CopyButton", component: CopyButton, parameters: { design: { figma: "CopyButton" } } } satisfies Meta<typeof CopyButton>;
export default meta;
type Story = StoryObj;

export const Default: Story = { args: { label: "Copy for AI", getText: () => "select 1" } };

export const Sizes: Story = {
  render: () => (
    <Row>
      <CopyButton label="Copy SQL" size="sm" variant="ghost" getText={() => "select 1"} />
      <CopyButton label="Copy for AI" size="md" getText={() => "select 1"} />
    </Row>
  ),
};
