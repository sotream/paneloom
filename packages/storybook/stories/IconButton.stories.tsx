import type { Meta, StoryObj } from "@storybook/react-vite";
import { Pencil, Trash2 } from "lucide-react";
import { IconButton } from "@paneloom/design-system";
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
