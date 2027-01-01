import type { ReactNode, RefObject } from "react";
import { hasPopover, useTopLayer } from "./popover.js";
import { usePresence } from "./presence.js";

export type PopoverProps = {
  /** Shown while true; it leaves with the exit animation. */
  open: boolean;
  /** The element the panel hangs from: below it by `space-1`, above it when there is no room below, `space-2` from the window's edge. */
  anchor: RefObject<HTMLElement | null>;
  /** The accessible name of the panel. */
  label: string;
  id?: string;
  /** A press in the panel moves the focus to it (not a tab stop), so an owner that closes on focus leaving stays open and the text can be selected. */
  focusable?: boolean;
  children: ReactNode;
};

/**
 * A small floating panel (not a tooltip: it may be read with the pointer or the keyboard and does not take focus). It is placed in the browser's top layer
 * (`popover="manual"`, the way `Menu` places its list), so the widget that holds the anchor cannot clip it and it floats over its neighbours. Where the Popover API is missing
 * (a test DOM) it stays in the page, placed by its stylesheet. The caller owns the open state and the events.
 */
export function Popover({ open, anchor, label, id, focusable, children }: PopoverProps) {
  const presence = usePresence<HTMLDivElement>(open);
  useTopLayer(presence.ref, anchor, "start", presence.mounted, 8);
  if (!presence.mounted) return null;
  return (
    <div ref={presence.ref} id={id} role="group" aria-label={label} {...(hasPopover() && { popover: "manual" })} data-state={presence.state} onAnimationEnd={presence.onAnimationEnd} className="pl-popover" {...(focusable && { tabIndex: -1 })}>
      {children}
    </div>
  );
}

