import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Radio, RadioOption } from "@paneloom/design-system";
import { Row, Stack } from "./frame.js";

const meta = { title: "Forms/Radio", id: "radio", component: Radio, parameters: { design: { figma: "Radio" } } } satisfies Meta<typeof Radio>;
export default meta;
type Story = StoryObj;

const noop = () => undefined;

/** The bare circle: unchecked, checked, and disabled in each state. Keyboard focus draws the ring of `TextField`. */
export const States: Story = {
  render: () => (
    <Row>
      <Radio aria-label="unchecked" name="a" defaultChecked={false} />
      <Radio aria-label="checked" name="b" defaultChecked />
      <Radio aria-label="disabled" name="c" disabled />
      <Radio aria-label="disabled checked" name="d" disabled defaultChecked />
    </Row>
  ),
};

/** A group is a `fieldset` with a `legend`; the arrow keys move between options. */
function Group() {
  const [v, setV] = useState("restricted");
  return (
    <fieldset style={{ border: 0, margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "var(--space-3)", width: 360, maxWidth: "100%" }}>
      <legend className="pl-t-label" style={{ color: "var(--color-text-muted)", padding: 0, marginBottom: "var(--space-3)" }}>Who can open it</legend>
      <RadioOption name="mode" value="open" checked={v === "open"} onChange={setV} label="Everyone in Paneloom" description="Anyone whose role allows it can open this dashboard." />
      <RadioOption name="mode" value="restricted" checked={v === "restricted"} onChange={setV} label="Only people on the list" description="Admins and the people below can open it. Nobody else sees that it exists." />
    </fieldset>
  );
}
export const Options: Story = { render: () => <Group /> };

/** A disabled option keeps its description readable (the source of a dashboard is restricted). */
export const OptionDisabled: Story = {
  render: () => (
    <Stack>
      <RadioOption name="x" value="open" checked={false} onChange={noop} label="Everyone in Paneloom" description="This dashboard’s source is restricted, so the dashboard stays restricted." disabled />
      <RadioOption name="x" value="restricted" checked onChange={noop} label="Only people on the list" description="Admins and the people below can open it." />
    </Stack>
  ),
};
