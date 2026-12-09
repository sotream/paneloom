import type { Meta, StoryObj } from "@storybook/react-vite";
import { TextField } from "@paneloom/design-system";
import { Box, Row } from "./frame.js";

const meta = { title: "Forms/TextField", id: "textfield", component: TextField, parameters: { design: { figma: "TextField" } } } satisfies Meta<typeof TextField>;
export default meta;
type Story = StoryObj;

/** Every state in a row: default, filled, error, error filled, disabled. Hover (border `icon-muted`) and keyboard focus (the Button's ring; in error a 2 px `status-error` border and no ring) are shown by the pointer and the Tab key. The message line of an error is the `FormField`'s. */
export const States: Story = {
  render: () => (
    <Row>
      <Box><TextField aria-label="Default" placeholder="Placeholder" /></Box>
      <Box><TextField aria-label="Filled" defaultValue="Sales by region" /></Box>
      <Box><TextField aria-label="Error" state="error" placeholder="Placeholder" /></Box>
      <Box><TextField aria-label="Error, filled" state="error" defaultValue="CRM" /></Box>
      <Box><TextField aria-label="Disabled" disabled defaultValue="Sales by region" /></Box>
      <Box><TextField aria-label="Disabled, empty" disabled placeholder="Placeholder" /></Box>
    </Row>
  ),
};

/** Focused, for the look of the ring and, in error, the 2 px border. */
export const Focused: Story = {
  render: () => (
    <Row>
      <Box><TextField aria-label="Focused" autoFocus defaultValue="Sales by region" /></Box>
    </Row>
  ),
};
