import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

const cssMs = (name: string): number => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const n = parseFloat(v);
  return Number.isNaN(n) ? 0 : v.endsWith("ms") ? n : n * 1000;
};
const reduced = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The content under the top bar. On a change of `routeKey` the old content fades out over `--motion-duration-fast`, then the new content fades
 * in over `--motion-duration-base` with a 4 px rise (the CSS in `ui.css`; with reduced motion the entry is a fade over fast, no rise). The bar is
 * outside this component, so it stays mounted. The latest navigation wins: going back to the page that is still fading out stops the exit,
 * mounts that page again (its heading takes focus, as after any navigation) and enters it; another page in the meantime just restarts the exit. Where the tokens are not loaded (a test) the durations read as 0 and the content changes at once.
 */
export function RouteView({ routeKey, children }: { routeKey: string; children: ReactNode }) {
  const [shown, setShown] = useState(routeKey);
  const [phase, setPhase] = useState<"idle" | "exit" | "enter">("idle");
  const last = useRef(children);
  const [epoch, setEpoch] = useState(0);
  const leaving = routeKey !== shown;
  // the old content stays as it was last drawn while it fades out
  useLayoutEffect(() => {
    if (!leaving) last.current = children;
  });
  useEffect(() => {
    if (!leaving) return;
    const out = cssMs("--motion-duration-fast");
    if (out === 0) {
      setShown(routeKey);
      setPhase("idle");
      return;
    }
    setPhase("exit");
    const t = setTimeout(() => {
      setShown(routeKey);
      setPhase("enter");
    }, out);
    return () => clearTimeout(t);
  }, [leaving, routeKey]);
  // back to the page that was exiting: its exit timer is gone (the effect above cleaned it up), so end the exit here
  useEffect(() => {
    if (leaving || phase !== "exit") return;
    setEpoch((n) => n + 1);
    setPhase("enter");
  }, [leaving, phase]);
  useEffect(() => {
    if (phase !== "enter") return;
    const t = setTimeout(() => setPhase("idle"), cssMs(reduced() ? "--motion-duration-fast" : "--motion-duration-base"));
    return () => clearTimeout(t);
  }, [phase]);
  return (
    <div className="route-view" data-phase={phase}>
      {/* a new `shown` is a new mount even when a return to the page on screen arrives in the batch in which its exit ended (the page was then never replaced, and would not take focus) */}
      <Fragment key={`${epoch}:${shown}`}>{leaving ? last.current : children}</Fragment>
    </div>
  );
}
