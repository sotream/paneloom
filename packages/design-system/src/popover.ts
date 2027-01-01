import { useLayoutEffect, type RefObject } from "react";

/** The browser has the Popover API (a test DOM has not: there the popup stays in the page, placed by its stylesheet). */
export const hasPopover = () => typeof HTMLElement !== "undefined" && typeof HTMLElement.prototype.showPopover === "function";

/**
 * Puts an open popup in the browser's top layer (`popover="manual"` on the element) and places it from its anchor's box with `position: fixed`, `space-1` below it
 * (above when it does not fit and there is more room there), following scroll and resize. `fit`: as wide as the anchor and under its left edge; `start`: its own width, left edges lined up; `end`: its right edge
 * lines up with the anchor's right edge. `margin` keeps that many px between the popup and each side of the window. Like `Menu`, which does the same for its list.
 * `pin`: the popup sits above the anchor (the ideas menu of a message field), and only goes below when the room above is less than 3 rows (96 px) and the room below, in the visible
 * viewport, is larger; it is at most the room on its side less `reserve` px. It hangs from the anchor's top (`bottom`), so a list that gets shorter stays on the field; `key` places it again when its content changed.
 */
export function useTopLayer(popup: RefObject<HTMLElement | null>, anchor: RefObject<HTMLElement | null>, align: "fit" | "start" | "end", active = true, margin = 0, pin: { reserve: number; key?: unknown } | undefined = undefined) {
  useLayoutEffect(() => {
    const el = popup.current;
    if (!active || !el || typeof el.showPopover !== "function") return;
    try {
      if (!el.matches(":popover-open")) el.showPopover();
    } catch {
      el.removeAttribute("popover");
      return;
    }
    const place = () => {
      const t = anchor.current?.getBoundingClientRect();
      if (!t) return;
      const gap = 4; // space-1
      if (align === "fit") el.style.width = `${t.width}px`;
      el.style.maxHeight = "";
      const { offsetWidth: w, offsetHeight: h } = el;
      if (pin) {
        const visible = window.visualViewport?.height ?? window.innerHeight;
        const roomAbove = t.top - gap;
        const roomBelow = visible - t.bottom - gap;
        const below = roomAbove < 96 && roomBelow > roomAbove;
        const space = Math.max(0, (below ? roomBelow : roomAbove) - pin.reserve);
        if (h > space) el.style.maxHeight = `${space}px`;
        el.style.position = "fixed";
        el.style.margin = "0";
        el.style.right = "auto";
        el.style.top = below ? `${t.bottom + gap}px` : "auto";
        el.style.bottom = below ? "auto" : `${window.innerHeight - t.top + gap}px`;
        el.style.left = `${Math.max(margin, Math.min(t.left, window.innerWidth - w - margin))}px`;
        return;
      }
      const room = { below: window.innerHeight - t.bottom - gap, above: t.top - gap };
      const above = h > room.below && room.above > room.below;
      const space = Math.max(0, above ? room.above : room.below);
      if (h > space) el.style.maxHeight = `${space}px`;
      const shown = Math.min(h, space);
      el.style.position = "fixed";
      el.style.margin = "0";
      el.style.right = "auto";
      el.style.bottom = "auto";
      el.style.top = `${above ? t.top - gap - shown : t.bottom + gap}px`;
      const left = align === "end" ? t.right - w : t.left;
      el.style.left = `${Math.max(margin, Math.min(left, window.innerWidth - w - margin))}px`;
    };
    place();
    // the anchor also moves with no scroll or resize of its own (the page lays out again after a window resize): it is followed frame by frame while open
    const boxOf = () => {
      const t = anchor.current?.getBoundingClientRect();
      return t ? `${t.left},${t.top},${t.width},${t.height}` : "";
    };
    let seen = boxOf();
    let frame = requestAnimationFrame(function follow() {
      const now = boxOf();
      if (now !== seen) {
        seen = now;
        place();
      }
      frame = requestAnimationFrame(follow);
    });
    // a scroll inside the popup (its own list) must not place it again: that resets its max-height and the list loses its scroll position
    const onScroll = (e: Event) => {
      if (!(e.target instanceof Node && el.contains(e.target))) place();
    };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    // the on-screen keyboard shrinks the visible viewport, not the window
    const vv = pin ? window.visualViewport : null;
    vv?.addEventListener("resize", place);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
      vv?.removeEventListener("resize", place);
    };
  }, [popup, anchor, align, active, margin, pin?.reserve, pin?.key]);
}
