import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { LevelSelect, type Level } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "Product/LevelSelect", id: "levelselect", component: LevelSelect, parameters: { design: { figma: "LevelSelect" } } } satisfies Meta<typeof LevelSelect>;
export default meta;
type Story = StoryObj;

function One({ initial, disabled, defaultOpen }: { initial: Level; disabled?: boolean; defaultOpen?: boolean }) {
  const [v, setV] = useState<Level>(initial);
  return <LevelSelect label="Level for Finn Larsen" value={v} onChange={setV} disabled={disabled} defaultOpen={defaultOpen} />;
}

/** The button shows the level and a chevron; disabled, it opens nothing. */
export const Closed: Story = { render: () => <Row><One initial="view" /><One initial="manage" /><One initial="edit" disabled /></Row> };
/** Open: the current level has the check mark; hover or focus "Can manage" for "Can edit and share". */
export const Open: Story = { render: () => <div style={{ minHeight: 160 }}><One initial="edit" defaultOpen /></div> };
