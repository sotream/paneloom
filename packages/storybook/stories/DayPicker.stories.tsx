import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { DayPicker, DayToggle } from "@paneloom/design-system";
import { Box, Column, Row } from "./frame.js";

const meta = { title: "Forms/DayPicker", id: "daypicker", component: DayPicker, parameters: { design: { figma: "DayPicker" } } } satisfies Meta<typeof DayPicker>;
export default meta;
type Story = StoryObj;

function Picker({ start }: { start: number[] }) {
  const [days, setDays] = useState(start);
  return <DayPicker value={days} onChange={setDays} />;
}

/** Mon–Fri, one day (pressing it does nothing: the last day stays), and data that arrived with no day ("Pick at least one day"). Seven buttons with `aria-pressed`, named by the full day, in a group labelled "Days". */
export const States: Story = {
  render: () => (
    <Box>
      <Column>
        <Picker start={[1, 2, 3, 4, 5]} />
        <Picker start={[1]} />
        <Picker start={[]} />
      </Column>
    </Box>
  ),
};

/** A DayToggle's states: unselected, hover (forced, `surface-hover`), selected, focus (forced). 30 px high, the label in `control`. */
export const Toggle: Story = {
  render: () => (
    <>
      <style>{`
        .force-hover .pl-day { background: var(--color-surface-hover); color: var(--color-text-default); }
        .force-focus .pl-day { box-shadow: var(--effect-focus-ring-surface); }
      `}</style>
      <Row>
        {[["", false], ["force-hover", false], ["", true], ["force-focus", false], ["force-focus", true]].map(([cls, on], i) => (
          <div key={i} className={cls as string} style={{ display: "flex", width: "var(--layout-row-unit)" }}>
            <DayToggle short="Mon" name="Monday" pressed={on as boolean} onPress={() => undefined} />
          </div>
        ))}
      </Row>
    </>
  ),
};
