import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { animates } from "@paneloom/design-system";

/**
 * A chart and its table, one at a time: when the view changes the old one stays out of the flow, fading out, while the new one fades in on top
 * (no query is run). The new one is never held back; the old one is only a picture (`aria-hidden`, `inert`). Both are rendered by `children`, a pure function of the view.
 */
export function ViewSwap({ table, children }: { table: boolean; children: (table: boolean) => ReactNode }) {
  const [shown, setShown] = useState(table);
  const [leaving, setLeaving] = useState<boolean>();
  const [switched, setSwitched] = useState(false);
  if (table !== shown) {
    setLeaving(shown);
    setShown(table);
    setSwitched(true);
  }
  const ghost = useRef<HTMLDivElement>(null);
  // no animation to wait for (no stylesheet): the old view goes at once
  useLayoutEffect(() => {
    if (leaving !== undefined && !animates(ghost.current)) setLeaving(undefined);
  }, [leaving]);
  return (
    <div className="view-swap">
      <div key={String(shown)} className={switched ? "view-swap__view pl-appear pl-appear--fade" : "view-swap__view"}>
        {children(shown)}
      </div>
      {leaving !== undefined && (
        <div className="view-swap__view pl-leave" ref={ghost} aria-hidden="true" inert onAnimationEnd={(e) => e.target === e.currentTarget && setLeaving(undefined)}>
          {children(leaving)}
        </div>
      )}
    </div>
  );
}
