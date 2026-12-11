import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState } from "react";
import { Button, Popover, Tooltip, TOOLTIP_DELAY_MS } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "Feedback/Tooltip", id: "tooltip", component: Tooltip, parameters: { design: { figma: "Tooltip" } } } satisfies Meta<typeof Tooltip>;
export default meta;
type Story = StoryObj;

/** Hover for 500 ms, or focus with the keyboard. Esc closes it. */
export const Default: Story = {
  render: () => (
    <div style={{ paddingTop: "var(--space-8)" }}>
      <Tooltip text={`Shown after ${TOOLTIP_DELAY_MS} ms of hover`}>
        <Button variant="secondary">Hover or focus me</Button>
      </Tooltip>
    </div>
  ),
};

export const EmptyText: Story = {
  render: () => (
    <Tooltip text="">
      <Button variant="secondary">Empty text renders no tooltip</Button>
    </Tooltip>
  ),
};

/** A long text wraps inside 240 px, nothing is cut. */
export const LongText: Story = {
  render: () => (
    <div style={{ paddingTop: "var(--space-8)" }}>
      <Tooltip text="Created from “Show me monthly revenue by country for the last two years, split by product line and sales channel”" open>
        <Button variant="secondary">Long text</Button>
      </Tooltip>
    </div>
  ),
};

function Floating({ above = false }: { above?: boolean }) {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(true);
  return (
    <div style={{ minHeight: 160, display: "flex", alignItems: above ? "flex-end" : "flex-start" }}>
      <button ref={anchor} type="button" className="pl-button pl-button--secondary pl-button--s pl-t-control" aria-expanded={open} onClick={() => setOpen(!open)}>Anchor</button>
      <Popover open={open} anchor={anchor} label="A small floating panel">
        <p className="pl-t-label" style={{ margin: 0 }}>A small floating panel</p>
        <p className="pl-t-caption" style={{ margin: 0, color: "var(--color-text-muted)" }}>It sits in the top layer, so no widget clips it, and it is not a tooltip: it may be read with the pointer or the keyboard.</p>
      </Popover>
    </div>
  );
}

/** `Popover`: a small floating panel placed in the browser's top layer like a menu: below its anchor by `space-1`, above it when there is no room below, `space-2` from the window's edge. */
export const PopoverPanel: Story = { render: () => <Floating /> };

/** The same panel opens above its anchor when the anchor is at the bottom of the window. */
export const PopoverAbove: Story = { render: () => <Row><Floating above /></Row> };
