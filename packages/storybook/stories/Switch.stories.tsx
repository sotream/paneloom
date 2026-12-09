import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Switch } from "@paneloom/design-system";
import { Box, Row, Stack } from "./frame.js";

const meta = { title: "Forms/Switch", id: "switch", component: Switch, parameters: { design: { figma: "Switch" } } } satisfies Meta<typeof Switch>;
export default meta;
type Story = StoryObj;

function Toggle({ initial, ...rest }: { initial: boolean; label: string; help?: string; disabled?: boolean }) {
  const [on, setOn] = useState(initial);
  return <Switch {...rest} checked={on} onChange={(e) => setOn(e.target.checked)} />;
}

/** Every state in a row: off, on, disabled off, disabled on. Space toggles it, Enter does nothing, a click on the label toggles it. For a setting that takes effect at once. */
export const States: Story = {
  render: () => (
    <Row>
      <Toggle initial={false} label="Off" />
      <Toggle initial label="On" />
      <Toggle initial={false} label="Disabled, off" disabled />
      <Toggle initial label="Disabled, on" disabled />
    </Row>
  ),
};

/** With a help line, which is the switch's description. */
export const WithHelp: Story = {
  render: () => (
    <Stack>
      <Box><Toggle initial={false} label="Send sample values to the model" help="A few example values of each column help the model write better queries." /></Box>
      <Box><Toggle initial label="Send category values" help="The distinct values of text columns with few values." /></Box>
    </Stack>
  ),
};
