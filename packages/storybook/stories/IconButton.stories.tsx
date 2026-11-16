import type { Meta, StoryObj } from "@storybook/react-vite";
import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { IconButton, MoonIcon, PinFilledIcon, PinIcon, SortAscIcon, SortDescIcon, SunIcon, UndoIcon } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "IconButton", component: IconButton, parameters: { design: { figma: "IconButton" } } } satisfies Meta<typeof IconButton>;
export default meta;
type Story = StoryObj;

export const Default: Story = { args: { icon: <Pencil size={16} aria-hidden="true" />, "aria-label": "Edit" } };

export const States: Story = {
  render: () => (
    <Row>
      <IconButton icon={<Pencil size={16} aria-hidden="true" />} aria-label="Edit" />
      <IconButton icon={<Pencil size={16} aria-hidden="true" />} aria-label="Edit (pressed)" pressed />
      <IconButton icon={<Trash2 size={16} aria-hidden="true" />} aria-label="Delete (disabled)" disabled />
    </Row>
  ),
};

/** A pin toggle: the name is fixed and `aria-pressed` carries the state, while the tooltip says what the state means. */
function PinToggle({ field, initial }: { field: string; initial: boolean }) {
  const [pinned, setPinned] = useState(initial);
  return (
    <IconButton
      icon={pinned ? <PinFilledIcon /> : <PinIcon />}
      aria-label={`Pin ${field}`}
      pressed={pinned}
      tooltip={pinned ? "Pinned: AI won't change this" : "Not pinned: AI can change this"}
      onClick={() => setPinned(!pinned)}
    />
  );
}

export const PinAndUndo: Story = {
  render: () => (
    <Row>
      <PinToggle field="Title" initial={false} />
      <PinToggle field="Which change is good" initial />
      <IconButton icon={<UndoIcon />} aria-label="Undo: Pinned Title" />
      <IconButton icon={<UndoIcon />} aria-label="Undo: nothing to undo" disabled tooltip="Nothing to undo." />
    </Row>
  ),
};

/** The direction toggle of "Sort by": the icon shows the present direction, the tooltip says it in words. */
export const SortDirection: Story = {
  render: () => (
    <Row>
      <IconButton icon={<SortDescIcon />} aria-label="Sort direction: highest first" tooltip="Highest first" />
      <IconButton icon={<SortAscIcon />} aria-label="Sort direction: lowest first" tooltip="Lowest first" />
    </Row>
  ),
};

/** The theme toggle of the top bar: a moon in the light theme, a sun in the dark one; the name says what a press does. */
export const ThemeToggle: Story = {
  render: () => (
    <Row>
      <IconButton icon={<MoonIcon />} aria-label="Switch to dark theme" />
      <IconButton icon={<SunIcon />} aria-label="Switch to light theme" />
    </Row>
  ),
};
