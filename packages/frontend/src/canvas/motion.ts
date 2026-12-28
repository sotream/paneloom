import { useEffect, useRef, useState, type MutableRefObject, type RefObject } from "react";

/** How long the wash of a widget changed through the chat is held, in ms. The designer's value; it has no motion token, so it is here and not in a stylesheet. */
export const HIGHLIGHT_HOLD_MS = 1200;
/** The stagger has at most five positions (steps 0 to 4): the delay is min(i, 4) x 60 ms, at most 240 ms. */
export const MAX_STAGGER_STEP = 4;

/**
 * The stagger step of each widget. `ready` lists, in layout order (row, then column), the widgets that have data; the ones that are not in `known` yet
 * became ready in this same frame and take the steps 0, 1, 2, 3, 4, 4, ... in order. A widget that has a step keeps it, and one that becomes ready later starts at 0.
 */
export function staggerSteps(ready: readonly string[], known: ReadonlyMap<string, number>): Map<string, number> {
  const steps = new Map(known);
  let next = 0;
  for (const id of ready) if (!steps.has(id)) steps.set(id, Math.min(next++, MAX_STAGGER_STEP));
  return steps;
}

export type Enter = "rise" | "fade" | undefined;

/**
 * How a widget's content appears each time it has data: `rise` (fade and a 4 px rise) the first time, `fade` when it has data again after a new query.
 * The answer holds for as long as the data stays, so a re-render never restarts the animation; without data there is none.
 */
export function useEnter(shown: boolean): Enter {
  const seen = useRef(false);
  const mode = useRef<Enter>(undefined);
  if (!shown) mode.current = undefined;
  else if (mode.current === undefined) mode.current = seen.current ? "fade" : "rise";
  useEffect(() => {
    if (shown) seen.current = true;
  }, [shown]);
  return mode.current;
}

/**
 * Whether the chart that mounts now plays its first draw: only the first time this widget has a chart with data (the flag `drawn` lives in the
 * widget's view state: not stored, gone with the widget). A new query, a filter, a refine, a sort, a switch to the table and back, or a resize draws nothing.
 * `shown` is false while the chart is not on screen (the table is, or there is no data); the answer then resets for the next mount.
 */
export function useDrawOnce(drawn: MutableRefObject<boolean>, shown: boolean): boolean {
  const decided = useRef<boolean | undefined>(undefined);
  if (!shown) decided.current = undefined;
  else if (decided.current === undefined) decided.current = !drawn.current;
  useEffect(() => {
    if (shown) drawn.current = true;
  }, [shown, drawn]);
  return decided.current === true;
}

/** Whether at least half of the element has been seen in the window at this moment. Without `IntersectionObserver` it counts as in view. */
export function useInView(ref: RefObject<Element | null>): boolean {
  const [inView, setInView] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || !ref.current) return;
    const o = new IntersectionObserver((entries) => setInView(entries[entries.length - 1]!.intersectionRatio >= 0.5), { threshold: 0.5 });
    o.observe(ref.current);
    return () => o.disconnect();
  }, [ref]);
  return inView;
}

/**
 * The wash of a widget changed through the chat: `in`, held HIGHLIGHT_HOLD_MS after it has faded in, then `out`, then nothing. `trigger` counts the changes;
 * the wash starts when the widget has its new data (`ready`), not when the change was made. The shell reports the end of each fade through `onEnd`.
 */
export function useHighlight(trigger: number, ready: boolean) {
  const [phase, setPhase] = useState<"in" | "out">();
  const handled = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (trigger > handled.current && ready) {
      handled.current = trigger;
      clearTimeout(timer.current);
      setPhase("in");
    }
  }, [trigger, ready]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onEnd = (ended: "in" | "out") => {
    if (ended === "in") timer.current = setTimeout(() => setPhase("out"), HIGHLIGHT_HOLD_MS);
    else setPhase(undefined);
  };
  return { phase, onEnd };
}
