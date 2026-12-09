import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { SearchField } from "@paneloom/design-system";
import { Box, Row } from "./frame.js";

const meta = { title: "Forms/SearchField", id: "searchfield", component: SearchField, parameters: { design: { figma: "SearchField" } } } satisfies Meta<typeof SearchField>;
export default meta;
type Story = StoryObj;

function Field({ initial = "", label = "Search dashboards and widgets" }: { initial?: string; label?: string }) {
  const [v, setV] = useState(initial);
  return <SearchField value={v} onChange={setV} placeholder={label} />;
}

/** The 32 px field (320 px in the Dashboards toolbar; the width is the container's): empty with the placeholder, and filled with the clear button. The clear button and Escape empty it and keep the focus in it. */
export const States: Story = {
  render: () => (
    <Row>
      <Box><Field /></Box>
      <Box><Field initial="invoices" /></Box>
    </Row>
  ),
};

/** A narrow container: the field shrinks with it. */
export const Narrow: Story = { render: () => <div style={{ width: 180 }}><Field initial="a long search text" /></div> };
