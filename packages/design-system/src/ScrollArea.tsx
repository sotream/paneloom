import { flushSync } from "react-dom";
import {
  useCallback,
  useLayoutEffect,
  useRef,
  type ElementType,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
} from "react";

export type ScrollAreaState = {
  /** More content follows below the visible part. */ more: boolean;
  /** The scrolling element. */ el: HTMLElement;
};

export type ScrollAreaProps = Omit<HTMLAttributes<HTMLElement>, "className"> & {
  /** The scrolling element: `div` (default) or `pre`. */
  as?: "div" | "pre";
  /** On the scrolling element (the frame, padding, height bound). */
  className?: string;
  /** Called with the state after the first layout and whenever it changes (a scroll, a resize, new content). */
  onState?: (state: ScrollAreaState) => void;
  /** The scrolling element, for the caller that measures it. */
  viewRef?: RefObject<HTMLElement | null>;
  children?: ReactNode;
};

/**
 * A scroll box with a visible cue: a thin scrollbar in its own track (`scrollbar-gutter: stable`) and a soft fade over the bottom edge only while more follows
 * (never over the end, never when everything fits, and it never takes a click). The scroll element keeps the props given here, so it can be a focusable named region.
 */
export function ScrollArea({
  as = "div",
  className,
  onState,
  viewRef,
  children,
  ...rest
}: ScrollAreaProps) {
  const own = useRef<HTMLElement | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const cb = useRef(onState);
  cb.current = onState;
  const setView = useCallback(
    (el: HTMLElement | null) => {
      own.current = el;
      if (viewRef) viewRef.current = el;
    },
    [viewRef],
  );
  useLayoutEffect(() => {
    const el = own.current;
    if (!el) return;
    // `sync`: from a scroll or a resize the caller's state is committed in this frame, so its note and the fade switch together
    const read = (sync: boolean) => {
      const more = el.scrollHeight - el.scrollTop - el.clientHeight > 1;
      const box = wrap.current;
      box?.setAttribute("data-more", String(more));
      // the fade ends before the scrollbar: its track is the view's width less what the content takes, less the borders
      box?.style.setProperty("--scroll-track", `${Math.max(0, el.offsetWidth - el.clientWidth - 2 * el.clientLeft)}px`);
      if (sync) flushSync(() => cb.current?.({ more, el }));
      else cb.current?.({ more, el });
    };
    const onScroll = () => read(true);
    // a caller that sized or placed the box after this effect asks for a new reading, so the first paint is right
    const onAsk = () => read(false);
    read(false);
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("pl-scroll-read", onAsk);
    if (typeof ResizeObserver === "undefined") return () => (el.removeEventListener("scroll", onScroll), el.removeEventListener("pl-scroll-read", onAsk));
    const observer = new ResizeObserver(onScroll);
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);
    return () => {
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("pl-scroll-read", onAsk);
      observer.disconnect();
    };
  }, [as, setView]);
  const View = as as ElementType;
  return (
    <div className="pl-scroll" ref={wrap} data-more="false">
      <View
        {...rest}
        ref={setView}
        className={className === undefined ? "pl-scroll__view" : `pl-scroll__view ${className}`}
      >
        {children}
      </View>
      <span className="pl-scroll__fade" aria-hidden="true" />
    </div>
  );
}
