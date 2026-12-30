import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { CountBadge } from "./CountBadge.js";
import { useReducedMotion } from "./presence.js";

type Line = { left: number; width: number };

/** `count` and `countLabel` as on `NavItem`: a badge after the label when above 0, and ", <countLabel>" in the tab's name. */
export type TabItem = { id: string; label: string; count?: number; countLabel?: string };
export type TabsProps = {
  label: string;
  items: TabItem[];
  value: string;
  onChange(id: string): void;
  /** The tab bar of a page (48 px, 16 px vertical padding on the tabs); the default is the 40 px bar of the inspector. */
  page?: boolean;
  children: ReactNode;
};

/** WAI-ARIA tabs: roving tabindex, ArrowLeft/Right wrap, Home/End, activation on focus. The children are the panel of the selected tab. */
export function Tabs({ label, items, value: chosen, onChange, page, children }: TabsProps) {
  // an unknown value falls back to the first tab, so there is always one tab stop and a labelled panel
  const value = items.some((t) => t.id === chosen) ? chosen : (items[0]?.id ?? chosen);
  const uid = useId();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const tabId = (id: string) => `${uid}-tab-${id}`;

  // one indicator for the row, under the selected tab; measured after every render (selection, items, counts)
  const list = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState<Line>();
  const reduced = useReducedMotion();
  // only a change of selection moves the indicator: `moving` is set in the render that changes `value` (so a re-keyed indicator is created already
  // moving, for the reduced fade) and cleared when its transition ends. Other re-measures (resize, a font, a count) apply at once.
  const [moved, setMoved] = useState(value);
  const [moving, setMoving] = useState(false);
  if (value !== moved) {
    setMoved(value);
    setMoving(true);
  }
  const lineRef = useRef<Line | undefined>(undefined);
  const bar = useRef<HTMLSpanElement>(null);
  const measure = () => {
    const el = refs.current[value];
    // a tab that is not drawn (hidden, zero width) gives no line: the indicator stays hidden until it can be measured
    // fractional (the tab's text width is fractional; offsetLeft and offsetWidth round)
    const next = el && el.offsetWidth > 0 && list.current ? { left: el.getBoundingClientRect().left - list.current.getBoundingClientRect().left + list.current.scrollLeft, width: el.getBoundingClientRect().width } : undefined;
    // the first measure is a mount, not a move: nothing slides in from the edge
    if (!lineRef.current && next) setMoving(false);
    lineRef.current = next;
    // applied to the node now as well as in state: a re-measure from the ResizeObserver (a font, a resize) lands in the frame it is seen, not a render later
    if (bar.current && next) {
      bar.current.style.transform = `translateX(${next.left}px)`;
      bar.current.style.width = `${next.width}px`;
      bar.current.style.visibility = "";
    }
    setLine((t) => (t?.left === next?.left && t?.width === next?.width ? t : next));
  };
  useLayoutEffect(measure);
  // a scrolling row (below 640 px) brings the selected tab into view; only the row scrolls, never the page
  useLayoutEffect(() => {
    const el = refs.current[value];
    const row = list.current;
    if (!el || !row) return;
    if (el.offsetLeft + el.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = el.offsetLeft + el.offsetWidth - row.clientWidth;
    else if (el.offsetLeft < row.scrollLeft) row.scrollLeft = el.offsetLeft;
  }, [value, items.map((t) => t.id).join()]);
  // a tab's width changes with the window, a web font, or a count appearing: observe the tabs themselves
  const itemsKey = items.map((t) => t.id).join();
  useLayoutEffect(() => {
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : undefined;
    Object.values(refs.current).forEach((el) => el && ro?.observe(el));
    return () => ro?.disconnect();
  }, [itemsKey, value]);

  function onKeyDown(e: KeyboardEvent) {
    const i = items.findIndex((t) => t.id === value);
    const n = items.length;
    const to = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    const next = items[to];
    if (!next) return;
    e.preventDefault();
    onChange(next.id);
    refs.current[next.id]?.focus();
  }

  return (
    <div className={page ? "pl-tabs pl-tabs--page" : "pl-tabs"}>
      <div className="pl-tabs__bar">
      <div ref={list} role="tablist" aria-label={label} className="pl-tabs__list" onKeyDown={onKeyDown}>
        {/* always one element; without a measure it is hidden with no geometry, and it moves only with a line (data-moving) */}
        {/* under reduced motion the indicator is re-keyed per tab: it does not slide, it mounts under the new tab and its colour fades in (motion.css) */}
        <span
          ref={bar}
          key={reduced ? value : "bar"}
          className="pl-tabs__indicator"
          aria-hidden="true"
          data-moving={moving && line !== undefined}
          onTransitionEnd={(e) => {
            if (e.target === e.currentTarget && e.propertyName === (reduced ? "background-color" : "transform")) setMoving(false);
          }}
          style={line ? { transform: `translateX(${line.left}px)`, width: line.width } : { visibility: "hidden" }}
        />
        {items.map((t) => (
          <button
            key={t.id}
            ref={(el) => { refs.current[t.id] = el; }}
            type="button"
            role="tab"
            id={tabId(t.id)}
            aria-selected={t.id === value}
            aria-controls={`${uid}-panel`}
            tabIndex={t.id === value ? 0 : -1}
            className="pl-tabs__tab pl-t-control"
            onClick={() => onChange(t.id)}
          >
            <span>
              {t.label}
              {(t.count ?? 0) > 0 && t.countLabel !== undefined && <span className="pl-tabs__need">{`, ${t.countLabel}`}</span>}
            </span>
            {(t.count ?? 0) > 0 && <CountBadge count={t.count ?? 0} className="pl-tabs__count" />}
          </button>
        ))}
      </div>
      </div>
      <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={tabId(value)} className="pl-tabs__panel">
        {children}
      </div>
    </div>
  );
}
