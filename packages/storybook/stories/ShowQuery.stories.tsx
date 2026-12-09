import type { Meta, StoryObj } from "@storybook/react-vite";
import { ShowQuery } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "Actions/ShowQuery", id: "showquery", component: ShowQuery, parameters: { design: { figma: "ShowQuery" } } } satisfies Meta<typeof ShowQuery>;
export default meta;
type Story = StoryObj;

export const Forms: Story = {
  render: () => (
    <Row>
      <ShowQuery label size="s" />
      <ShowQuery label size="m" />
      <ShowQuery label={false} />
    </Row>
  ),
};

export const Expanded: Story = {
  render: () => (
    <Row>
      <ShowQuery expanded />
      <ShowQuery label={false} expanded />
    </Row>
  ),
};

export const Disabled: Story = {
  render: () => (
    <Row>
      <ShowQuery disabled />
      <ShowQuery label={false} disabled />
    </Row>
  ),
};
