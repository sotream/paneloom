import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { Logo, useReducedMotion } from "@paneloom/design-system";
import { useMedia } from "../../hooks.js";
import { COMPACT_QUERY, COMPACT_SCALE, CUT_PAST_CARD, DESIGN_CARD_LEFT } from "./constants.js";
import { canAnimate, playEntrance, playLeave } from "./motion.js";
import { Threads, makeLoom } from "./threads.js";

export type FrameHandle = {
  /** The form leaves, the threads straighten (full view); resolves when it is done. */
  leave: () => Promise<void>;
  compact: boolean;
  reduced: boolean;
  /** True when the browser can run the animations (it cannot in a test DOM). */
  animates: boolean;
};

/**
 * The page of the sign-in and No access screens: the dark canvas with the threads, the card, and the entrance. In the full view the headline is on the canvas;
 * in the compact view the card opens with the logo block (`block`) and the threads are one still picture behind it.
 * The entrance starts when the font is ready (`document.fonts.ready`); under reduced motion everything is in its final place at once with a fade over `fast`.
 */
export function Frame({ children, handle, role, ready = true }: { children: ReactNode; handle?: Ref<FrameHandle>; role?: "form"; /** The form is in the card: the entrance starts when it is (it animates the live elements). */ ready?: boolean }) {
  const compact = useMedia(COMPACT_QUERY);
  const reduced = useReducedMotion();
  const root = useRef<HTMLElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [straight, setStraight] = useState(false);
  const [phase, setPhase] = useState<"pre" | "play" | "done">("pre");
  const [cardLeft, setCardLeft] = useState(DESIGN_CARD_LEFT);

  // the threads end CUT_PAST_CARD past the card's real left edge (measured from the canvas)
  useLayoutEffect(() => {
    if (compact) return;
    const measure = () => {
      const c = card.current?.getBoundingClientRect();
      const b = root.current?.querySelector(".signin-canvas")?.getBoundingClientRect();
      if (c && b && c.width > 0) setCardLeft(Math.round(c.left - b.left));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [compact]);

  useEffect(() => {
    const el = root.current;
    if (!el || !ready) return;
    if (reduced || !canAnimate(el)) {
      setPhase("done");
      return;
    }
    let live = true;
    let fontsReady: Promise<unknown> = Promise.resolve();
    if (typeof document !== "undefined" && "fonts" in document) fontsReady = document.fonts.ready;
    void fontsReady.then(() => {
      if (!live) return;
      setPhase("play");
      playEntrance(el, compact).done.then(() => live && setPhase("done"), () => undefined);
    });
    return () => {
      live = false;
    };
  }, [reduced, compact, ready]);

  useImperativeHandle(handle, () => ({
    compact,
    reduced,
    animates: !!root.current && canAnimate(root.current),
    leave: async () => {
      // the straightened frame: animated in the full view, at once under reduced motion (the CSS), never in the compact view
      setStraight(true);
      if (root.current && !reduced && canAnimate(root.current)) await playLeave(root.current, compact);
    },
  }), [compact, reduced]);

  const loom = makeLoom((compact ? DESIGN_CARD_LEFT : cardLeft) + CUT_PAST_CARD);
  const threads = <Threads loom={loom} scale={compact ? COMPACT_SCALE : 1} />;
  const cardBox = (
    <div ref={card} className="signin-card" role={role}>
      {children}
    </div>
  );
  return (
    <main ref={root} id="main" tabIndex={-1} className="signin" data-compact={compact} data-phase={phase} data-reduced={reduced} data-straight={straight}>
      <div className="force-dark signin-canvas">
        {compact ? (
          threads
        ) : (
          <>
            {threads}
            <div className="signin-logo">
              <Logo type="full" className="signin-logo-img" aria-hidden="true" />
            </div>
            <div className="signin-head">
              <p className="signin-headline pl-t-display">
                <span data-head>Every number,</span> <span data-head>traceable.</span>
              </p>
              <p className="signin-lead pl-t-body" data-head>
                Ask for a dashboard in your own words. Paneloom builds it from the design system and shows the query behind every number.
              </p>
            </div>
          </>
        )}
      </div>
      {compact ? <div className="signin-stage">{cardBox}</div> : cardBox}
    </main>
  );
}

/** The logo block that opens the card in the compact view (the logo, then the headline; no subtitle). */
export function CompactBlock() {
  return (
    <div className="signin-block" data-form-item="">
      <Logo type="full" className="signin-logo-img" aria-hidden="true" />
      <p className="signin-headline pl-t-display">Every number, traceable.</p>
    </div>
  );
}
