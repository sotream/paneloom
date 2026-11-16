import { useLayoutEffect, useRef, useState, useSyncExternalStore, type AnimationEvent, type RefObject } from "react";

/** True while a CSS animation is attached to the element. No stylesheet (a unit test) or `animation: none` means there is nothing to wait for. */
export function animates(el: Element | null): boolean {
  if (!el) return false;
  const name = getComputedStyle(el).animationName;
  return name !== "" && name !== "none";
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
    if (!open && mounted && !animates(ref.current)) setMounted(false);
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
