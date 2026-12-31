import { usePresence } from "./presence.js";
import { isScriptFocus } from "./scriptFocus.js";
import { hasPopover } from "./popover.js";
import { cloneElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactElement } from "react";
import { createPortal } from "react-dom";

export const TOOLTIP_DELAY_MS = 500;
/** The distance to the trigger (`space-1`) and the least distance to the window's edge. */
const GAP = 4;
const EDGE = 8;

/** The tooltips of a `group` that want to show, in the order they asked: only the last one of a group is drawn. */
const asking: { id: string; group: string }[] = [];
const watchers = new Set<() => void>();
const watch = (f: () => void) => (watchers.add(f), () => void watchers.delete(f));
function useOnly(id: string, group: string, wants: boolean): boolean {
  useLayoutEffect(() => {
    if (!wants) return;
    const me = { id, group };
    asking.push(me);
    watchers.forEach((f) => f());
    return () => {
      asking.splice(asking.indexOf(me), 1);
      watchers.forEach((f) => f());
    };
  }, [id, group, wants]);
  const last = useSyncExternalStore(watch, () => asking.findLast((a) => a.group === group)?.id === id, () => false);
  return wants && last;
}

/**
 * Where the bubble goes, in window coordinates: centred above the trigger, below it when there is no room above, kept EDGE px inside the window
 * (a bubble wider than the window starts at the edge). `side` says which side it ended on.
 */
export function placeTooltip(anchor: { left: number; top: number; width: number; height: number }, bubble: { width: number; height: number }, win: { width: number; height: number }): { left: number; top: number; side: "top" | "bottom" } {
  const above = anchor.top - GAP - bubble.height;
  const side = above >= EDGE || anchor.top + anchor.height + GAP + bubble.height > win.height - EDGE ? "top" : "bottom";
  const top = side === "top" ? above : anchor.top + anchor.height + GAP;
  const left = anchor.left + anchor.width / 2 - bubble.width / 2;
  return { left: Math.max(EDGE, Math.min(left, win.width - EDGE - bubble.width)), top: Math.max(EDGE, top), side };
}

export type TooltipProps = {
  /** The short text; a "\n" starts a new line (the tooltip then grows to the lines). Empty text renders no tooltip. */
  text: string;
  /** Shows the bubble while true, as hover and focus do (a row that describes its cut name when focus is anywhere in it). */
  open?: boolean;
  /** The one element the tooltip describes. It gets `aria-describedby` while the tooltip is shown. */
  children: ReactElement<{ "aria-describedby"?: string }>;
  /** With empty text, still render the anchor, so the child keeps its place in the tree when the text comes and goes (a reason that is cut only at some widths). */
  anchor?: boolean;
  /** Tooltips of one group never show at once: the latest takes over, the one before returns when it closes. */
  group?: string;
};

/**
 * Shown above the trigger after 500 ms of hover, at once on keyboard focus; closed on leave, blur and Esc. The bubble is rendered in a portal in
 * `document.body` with `position: fixed`, so no clipping ancestor (the widget frame, a scroll box) can cut it; it follows the trigger on scroll and resize.
 */
export function Tooltip({ text, open: forced = false, anchor: keepAnchor = false, group, children }: TooltipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const pressed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const presence = usePresence<HTMLSpanElement>(useOnly(id, group ?? id, text !== "" && (open || forced)));
  const anchor = useRef<HTMLSpanElement>(null);
  const bubble = presence.ref;
  const mounted = presence.mounted;

  // Placed from the trigger's box through the CSSOM (a style attribute in the markup is blocked by the CSP). Before paint, so it never shows at 0,0.
  const place = useCallback(() => {
    const a = anchor.current;
    const b = bubble.current;
    if (!a || !b) return;
    const { left, top, side } = placeTooltip(a.getBoundingClientRect(), b.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight });
    b.style.left = `${left}px`;
    b.style.top = `${top}px`;
    b.dataset["side"] = side;
    // a bubble outside the app root (document.body) takes the theme of the trigger's nearest data-theme (a side-by-side view sets it on a wrapper)
    const theme = a.closest("[data-theme]")?.getAttribute("data-theme");
    if (theme) b.setAttribute("data-theme", theme);
  }, [bubble]);
  useLayoutEffect(() => {
    if (!mounted) return;
    // in the top layer too, so that a tooltip of an option of a popup (a level list) is not covered by it; shown after the popup, it is above it
    const el = bubble.current;
    if (el && typeof el.showPopover === "function") {
      try {
        if (!el.matches(":popover-open")) el.showPopover();
      } catch {
        el.removeAttribute("popover");
      }
    }
    place();
    window.addEventListener("scroll", place, true); // capture: a scroll of any ancestor
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [mounted, place]);

  const clear = useCallback(() => {
    if (timer.current !== undefined) clearTimeout(timer.current);
    timer.current = undefined;
  }, []);
  const close = useCallback(() => {
    clear();
    setOpen(false);
  }, [clear]);
  useEffect(() => clear, [clear]);
  // Esc from anywhere: a tooltip opened by the mouse has no focus inside it
  useEffect(() => {
    if (!open) return;
    const onEsc = (e: globalThis.KeyboardEvent) => void (e.key === "Escape" && close());
    document.addEventListener("keydown", onEsc, true);
    return () => document.removeEventListener("keydown", onEsc, true);
  }, [open, close]);

  if (text === "") return keepAnchor ? <span className="pl-tooltip-anchor">{children}</span> : children;

  // Focus that follows a pointer press is not keyboard focus: the hover rule applies there.
  const onFocus = () => {
    if (pressed.current || isScriptFocus()) return;
    clear();
    setOpen(true);
  };
  return (
    <span
      ref={anchor}
      className="pl-tooltip-anchor"
      onPointerEnter={() => {
        clear();
        timer.current = setTimeout(() => setOpen(true), TOOLTIP_DELAY_MS);
      }}
      onPointerLeave={close}
      onFocus={onFocus}
      onPointerDown={() => {
        pressed.current = true;
        close();
      }}
      onBlur={() => {
        pressed.current = false;
        close();
      }}
      onKeyDown={() => {
        pressed.current = false;
      }}
    >
      {open ? cloneElement(children, { "aria-describedby": id }) : children}
      {mounted &&
        createPortal(
          <span role="tooltip" id={id} ref={presence.ref} {...(hasPopover() && { popover: "manual" })} data-state={presence.state} onAnimationEnd={presence.onAnimationEnd} className={text.includes("\n") ? "pl-tooltip pl-tooltip--lines pl-t-label" : "pl-tooltip pl-t-label"}>
            {text.includes("\n") ? text.split("\n").map((line, i) => <span key={i}>{line}</span>) : text}
          </span>,
          document.body,
        )}
    </span>
  );
}
