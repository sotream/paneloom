import type { Meta, StoryObj } from "@storybook/react-vite";
import { CountBadge } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "Feedback/CountBadge", id: "countbadge", component: CountBadge, parameters: { design: { figma: "CountBadge" } } } satisfies Meta<typeof CountBadge>;
export default meta;
type Story = StoryObj;

export const Default: Story = { args: { count: 3 } };

/** The count mark: 3, 99 as it is, and "99+" from 100. At 0 nothing is drawn. Both themes follow the app's. */
export const Counts: Story = {
  render: () => (
    <Row>
      <CountBadge count={3} />
      <CountBadge count={99} />
      <CountBadge count={140} />
    </Row>
  ),
};
