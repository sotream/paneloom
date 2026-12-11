import {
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
  useLayoutEffect(() => {
    const el = own.current;
    if (!el) return;
    const read = () => {
      const more = el.scrollHeight - el.scrollTop - el.clientHeight > 1;
      wrap.current?.setAttribute("data-more", String(more));
      cb.current?.({ more, el });
    };
    read();
    el.addEventListener("scroll", read, { passive: true });
    if (typeof ResizeObserver === "undefined") return () => el.removeEventListener("scroll", read);
    const observer = new ResizeObserver(read);
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);
    return () => {
      el.removeEventListener("scroll", read);
      observer.disconnect();
    };
  });
  const View = as as ElementType;
  return (
    <div className="pl-scroll" ref={wrap} data-more="false">
      <View
        {...rest}
        ref={(el: HTMLElement | null) => {
          own.current = el;
          if (viewRef) viewRef.current = el;
        }}
        className={className === undefined ? "pl-scroll__view" : `pl-scroll__view ${className}`}
      >
        {children}
      </View>
      <span className="pl-scroll__fade" aria-hidden="true" />
    </div>
  );
}
