import { useLayoutEffect, useRef, useState, useSyncExternalStore, type AnimationEvent, type RefObject } from "react";

/** True while a CSS animation is attached to the element. No stylesheet (a unit test) or `animation: none` means there is nothing to wait for. */
export function animates(el: Element | null): boolean {
  if (!el) return false;
  const name = getComputedStyle(el).animationName;
  return name !== "" && name !== "none";
}

const toMs = (t: string): number => {
  const n = parseFloat(t);
  return Number.isFinite(n) ? (t.trim().endsWith("ms") ? n : n * 1000) : Number.NaN;
};

/** How long the element's own exit animation takes: the longest duration plus its delay over the comma lists; the fast duration when that cannot be read. */
function exitMs(el: Element | null): number {
  if (!el) return fastMs();
  const style = getComputedStyle(el);
  const durations = style.animationDuration.split(",").map(toMs);
  const delays = style.animationDelay.split(",").map(toMs);
  const totals = durations.map((d, i) => d + (delays[i % delays.length] ?? 0)).filter((n) => Number.isFinite(n) && n > 0);
  return totals.length > 0 ? Math.max(...totals) : fastMs();
}

/** `--motion-duration-fast` in ms (120 when it cannot be read). */
function fastMs(): number {
  const v = typeof document === "undefined" ? "" : getComputedStyle(document.documentElement).getPropertyValue("--motion-duration-fast").trim();
  const n = parseFloat(v);
  return Number.isFinite(n) ? (v.endsWith("ms") ? n : v.endsWith("s") ? n * 1000 : 120) : 120;
}

export type Presence<T extends HTMLElement> = {
  /** Render the element while this is true. */
  mounted: boolean;
  /** Put on the element as `data-state`: the stylesheet starts the enter animation on `open` and the exit animation on `closed`. */
  state: "open" | "closed";
  ref: RefObject<T | null>;
  /** Put on the element: unmounts it when its exit animation ends (an animation of a child is ignored). */
  onAnimationEnd: (e: AnimationEvent) => void;
};

/**
 * Keeps an element mounted while its exit animation plays. Under reduced motion the exit is still an opacity animation, so `animationend`
 * fires and the same path works; with no animation at all the element goes at once.
 */
export function usePresence<T extends HTMLElement = HTMLElement>(open: boolean): Presence<T> {
  const [mounted, setMounted] = useState(open);
  const ref = useRef<T>(null);
  if (open && !mounted) setMounted(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (open || !mounted) return;
    if (!animates(el)) return setMounted(false);
    // `animationend` never fires when the animation is cancelled, an ancestor is display:none or the tab is hidden:
    // a cancel and a timer of the fast duration plus 100 ms unmount the element anyway.
    const done = () => setMounted(false);
    // animationcancel bubbles: a child's cancelled animation (a bar, a line draw) must not unmount the parent
    const cancelled = (e: Event) => e.target === el && done();
    el?.addEventListener("animationcancel", cancelled);
    const timer = setTimeout(done, exitMs(el) + 100);
    return () => {
      el?.removeEventListener("animationcancel", cancelled);
      clearTimeout(timer);
    };
  }, [open, mounted]);
  return {
    mounted: mounted || open,
    state: open ? "open" : "closed",
    ref,
    onAnimationEnd: (e) => {
      if (!open && e.target === e.currentTarget) setMounted(false);
    },
  };
}

const QUERY = "(prefers-reduced-motion: reduce)";
const reduced = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(QUERY).matches;
const subscribe = (on: () => void) => {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => undefined;
  const m = window.matchMedia(QUERY);
  m.addEventListener("change", on);
  return () => m.removeEventListener("change", on);
};

/** The user's `prefers-reduced-motion: reduce`, live. False where there is no `matchMedia`. */
export const useReducedMotion = (): boolean => useSyncExternalStore(subscribe, reduced, () => false);
