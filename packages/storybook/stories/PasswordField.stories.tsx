import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef } from "react";
import { PasswordField } from "@paneloom/design-system";
import { Box, Row } from "./frame.js";

const meta = { title: "Forms/PasswordField", id: "passwordfield", component: PasswordField, parameters: { design: { figma: "PasswordField" } } } satisfies Meta<typeof PasswordField>;
export default meta;
type Story = StoryObj;

/** Presses the eye button once the story is on screen, so the shown state can be looked at. */
function Revealed({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.querySelector("button")?.click(), []);
  return <div ref={ref}>{children}</div>;
}

/** The button's `EyeIcon` draws and erases its slash (`shown`). Masked, shown, error and disabled. The value is a plain sentence: it is shown, so it must not look like a secret. */
export const States: Story = {
  render: () => (
    <Row>
      <Box><PasswordField aria-label="Masked" autoComplete="off" defaultValue="sample text" /></Box>
      <Box><Revealed><PasswordField aria-label="Shown" autoComplete="off" defaultValue="sample text" /></Revealed></Box>
      <Box><PasswordField aria-label="Empty" autoComplete="off" placeholder="Paste it here" /></Box>
      <Box><PasswordField aria-label="Error" autoComplete="off" state="error" defaultValue="sample text" /></Box>
      <Box><PasswordField aria-label="Disabled" autoComplete="off" disabled defaultValue="sample text" /></Box>
      <Box><PasswordField aria-label="Token" autoComplete="off" noun="token" defaultValue="sample text" /></Box>
    </Row>
  ),
};
