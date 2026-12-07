import type { Meta, StoryObj } from "@storybook/react-vite";
import { CopyButton } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "CopyButton", component: CopyButton, parameters: { design: { figma: "CopyButton" } } } satisfies Meta<typeof CopyButton>;
export default meta;
type Story = StoryObj;

export const Default: Story = { args: { label: "Copy for AI", getText: () => "select 1" } };

export const Sizes: Story = {
  render: () => (
    <Row>
      <CopyButton label="Copy SQL" size="sm" variant="ghost" getText={() => "select 1"} />
      <CopyButton label="Copy for AI" size="md" getText={() => "select 1"} />
    </Row>
  ),
};

const deny = () => Promise.reject(new Error("denied"));

/** Press the button with the clipboard refusing: "Couldn’t copy" in `status-error` stays next to it. */
export const Failed: Story = {
  render: () => (
    <Row>
      <CopyButton label="Copy SQL" getText={() => { Object.defineProperty(navigator, "clipboard", { value: { writeText: deny }, configurable: true }); return "select 1"; }} />
    </Row>
  ),
};

/** `quietFailure`: no text next to the button; the caller shows the message (Share). */
export const QuietFailure: Story = {
  render: () => (
    <Row>
      <CopyButton label="Copy link" quietFailure onFailed={() => undefined} getText={() => { Object.defineProperty(navigator, "clipboard", { value: { writeText: deny }, configurable: true }); return "select 1"; }} />
    </Row>
  ),
};
