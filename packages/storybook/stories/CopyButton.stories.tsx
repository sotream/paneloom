import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, type ReactNode } from "react";
import { CopyButton } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "Actions/CopyButton", id: "copybutton", component: CopyButton, parameters: { design: { figma: "CopyButton" } } } satisfies Meta<typeof CopyButton>;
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

/** The clipboard refuses while the story is shown, and is put back after. */
function Denied({ children }: { children: ReactNode }) {
  useEffect(() => {
    const own = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("denied")) }, configurable: true });
    return () => {
      if (own) Object.defineProperty(navigator, "clipboard", own);
      else delete (navigator as { clipboard?: unknown }).clipboard;
    };
  }, []);
  return <Row>{children}</Row>;
}

/** Press the button with the clipboard refusing: "Couldn’t copy" in `status-error` stays next to it. */
export const Failed: Story = { render: () => <Denied><CopyButton label="Copy SQL" getText={() => "select 1"} /></Denied> };

/** `quietFailure`: no text next to the button; the caller shows the message (Share). */
export const QuietFailure: Story = { render: () => <Denied><CopyButton label="Copy link" quietFailure onFailed={() => undefined} getText={() => "select 1"} /></Denied> };
