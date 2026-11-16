import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

const cssMs = (name: string): number => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const n = parseFloat(v);
  return Number.isNaN(n) ? 0 : v.endsWith("ms") ? n : n * 1000;
};
const reduced = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The content under the top bar. On a change of `routeKey` the old content fades out over `--motion-duration-fast`, then the new content fades
 * in over `--motion-duration-base` with a 4 px rise (the CSS in `ui.css`; with reduced motion the entry is a fade over fast, no rise). The bar is
 * outside this component, so it stays mounted. Where the tokens are not loaded (a test) the durations read as 0 and the content changes at once.
 */
export function RouteView({ routeKey, children }: { routeKey: string; children: ReactNode }) {
  const [shown, setShown] = useState(routeKey);
  const [phase, setPhase] = useState<"idle" | "exit" | "enter">("idle");
  const last = useRef(children);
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
  useEffect(() => {
    if (phase !== "enter") return;
    const t = setTimeout(() => setPhase("idle"), cssMs(reduced() ? "--motion-duration-fast" : "--motion-duration-base"));
    return () => clearTimeout(t);
  }, [phase]);
  return (
    <div className="route-view" data-phase={phase}>
      {leaving ? last.current : children}
    </div>
  );
}
