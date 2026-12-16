import type { Meta, StoryObj } from "@storybook/react-vite";
import { Logo } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "Foundations/Logo", id: "logo", component: Logo, parameters: { design: { figma: "Logo" } } } satisfies Meta<typeof Logo>;
export default meta;
type Story = StoryObj;

/** The designer's handwritten logo, one component for both themes (switch the theme in the toolbar). `full` is the word with its two orange tips, `mark` the P alone. The word is `currentColor`: the wrapper sets `icon-muted` (a warm grey in both themes). The orange is FA6006 (250, 96, 6) in both themes and is not a token. The caller sets the height: 28 px in the top bar; the compact sign-in card passes the same 28 px. The accessible name is "Paneloom". */
export const Types: Story = {
  render: () => (
    <Row>
      <div style={{ color: "var(--color-icon-muted)", height: 28 }}><Logo type="full" height="100%" /></div>
      <div style={{ color: "var(--color-icon-muted)", height: 28 }}><Logo type="mark" height="100%" /></div>
    </Row>
  ),
};
