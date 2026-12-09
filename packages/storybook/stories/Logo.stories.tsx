import type { Meta, StoryObj } from "@storybook/react-vite";
import { Logo } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "Foundations/Logo", id: "logo", component: Logo, parameters: { design: { figma: "Logo" } } } satisfies Meta<typeof Logo>;
export default meta;
type Story = StoryObj;

/** The designer's logo, one component for both themes (switch the theme in the toolbar). `full` is the mark and the word, `mark` the P only. The dark parts are `currentColor` (here `text-default`); the red part is the brand red in both themes. The caller sets the height: 20 px in the bar and in the compact sign-in card. The accessible name is "Paneloom". */
export const Types: Story = {
  render: () => (
    <Row>
      <div style={{ color: "var(--color-text-default)", height: 20 }}><Logo type="full" height="100%" /></div>
      <div style={{ color: "var(--color-text-default)", height: 20 }}><Logo type="mark" height="100%" /></div>
      <div style={{ color: "var(--color-text-default)", height: 40 }}><Logo type="full" height="100%" /></div>
    </Row>
  ),
};
