import type { Meta, StoryObj } from "@storybook/react-vite";
import { Illustration, type IllustrationName } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "Foundations/Illustrations", id: "emptystate" } satisfies Meta;
export default meta;
type Story = StoryObj;

const all: IllustrationName[] = ["paneloom-01", "paneloom-02", "paneloom-03", "paneloom-04", "paneloom-05", "paneloom-06", "paneloom-07", "paneloom-08", "paneloom-09"];

/** The nine illustrations at their sizes (01 to 06 and 09 are 440 × 240, 07 720 × 320, 08 240 × 160); the toolbar's theme switches light and dark. */
export const Illustrations: Story = {
  render: () => (
    <Row>
      {all.map((name) => (
        <Illustration key={name} name={name} />
      ))}
    </Row>
  ),
};
