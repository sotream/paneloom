import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useReducedMotion } from "./presence.js";

export type AppNavProps = {
  /** The brand: the design-system `Logo` (`type="full"`, 28 px) in a wrapper that sets `icon-muted`. */
  logo: ReactNode;
  /** The `NavItem`s. The one with `selected` gets the moving line. Leave it out and no navigation is drawn (the app shows the links elsewhere, for example in a menu on a narrow window). */
  links?: ReactNode;
  /** Right after the links, `space-7` from the last one: the primary New dashboard button. */
  primary?: ReactNode;
  /** At the right: the theme toggle, the account control. */
  actions?: ReactNode;
  /** The accessible name of the links' navigation. Default "Main". */
  linksLabel?: string;
};

type Line = { left: number; width: number };

/**
 * The top bar: a `banner` 56 px high on `surface-default` with a 1 px `border-default` bottom line and `layout-page-inset` at its sides; the logo, a 32 px gap, the links, a 32 px gap,
 * the primary action, a spacer, the actions. One 2 px `accent-fill` line on the bar's bottom edge, as wide as the selected link, moves between the links over the fast duration; with reduced motion it does
 * not slide: it fades out and in again at its new place. With no selected link (Settings) it is not shown.
 */
export function AppNav({ logo, links, primary, actions, linksLabel = "Main" }: AppNavProps) {
  const nav = useRef<HTMLElement>(null);
  const [target, setTarget] = useState<Line>();
  // with reduced motion the line shown stays at the old place while it fades out, then takes the target and fades in
  const reduced = useReducedMotion();
  const [shown, setShown] = useState<Line>();
  const moving = reduced && shown !== undefined && target !== undefined && (shown.left !== target.left || shown.width !== target.width);
  useEffect(() => {
    if (!moving) setShown(target);
  }, [moving, target]);
  const line = reduced ? shown : target;
  // the line is placed without a transition on load; it moves only after the first paint
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(r);
  }, []);
  // measured after every render: the links are the caller's, so a change of the current one is only seen here
  useLayoutEffect(() => {
    const a = nav.current?.querySelector<HTMLElement>('[aria-current="page"]');
    const next = a ? { left: a.offsetLeft, width: a.offsetWidth } : undefined;
    setTarget((t) => (t?.left === next?.left && t?.width === next?.width ? t : next));
  });
  useLayoutEffect(() => {
    const measure = () => {
      const a = nav.current?.querySelector<HTMLElement>('[aria-current="page"]');
      setTarget(a ? { left: a.offsetLeft, width: a.offsetWidth } : undefined);
    };
    window.addEventListener("resize", measure);
    // a web font arriving changes the width of a link without a window resize
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : undefined;
    nav.current?.querySelectorAll("a").forEach((a) => ro?.observe(a));
    return () => {
      window.removeEventListener("resize", measure);
      ro?.disconnect();
    };
  }, []);
  return (
    <header className="pl-appnav">
      <div className="pl-appnav__logo pl-t-title">{logo}</div>
      {links !== undefined && links !== null && (
        <nav ref={nav} className="pl-appnav__links" aria-label={linksLabel}>
          {links}
          <span
            className="pl-appnav__line"
            aria-hidden="true"
            data-on={line ? "true" : "false"}
            data-ready={ready}
            data-fading={moving}
            onAnimationEnd={() => moving && setShown(target)}
            style={line ? { transform: `translateX(${line.left}px)`, width: line.width } : undefined}
          />
        </nav>
      )}
      {primary}
      <div className="pl-appnav__actions">{actions}</div>
    </header>
  );
}
