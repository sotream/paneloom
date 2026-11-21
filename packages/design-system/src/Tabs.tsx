import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { CountBadge } from "./CountBadge.js";
import { useReducedMotion } from "./presence.js";

type Line = { left: number; width: number };

/** `count` and `countLabel` as on `NavItem`: a badge after the label when above 0, and ", <countLabel>" in the tab's name. */
export type TabItem = { id: string; label: string; count?: number; countLabel?: string };
export type TabsProps = { label: string; items: TabItem[]; value: string; onChange(id: string): void; children: ReactNode };

/** WAI-ARIA tabs: roving tabindex, ArrowLeft/Right wrap, Home/End, activation on focus. The children are the panel of the selected tab. */
export function Tabs({ label, items, value: chosen, onChange, children }: TabsProps) {
  // an unknown value falls back to the first tab, so there is always one tab stop and a labelled panel
  const value = items.some((t) => t.id === chosen) ? chosen : (items[0]?.id ?? chosen);
  const uid = useId();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const tabId = (id: string) => `${uid}-tab-${id}`;

  // one indicator for the row, placed under the selected tab; it is measured after every render (selection, items, counts)
  const list = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState<Line>();
  const reduced = useReducedMotion();
  // the indicator's transition starts after the first paint, so it is not animated on first render
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const measure = () => {
    const el = refs.current[value];
    const next = el ? { left: el.offsetLeft, width: el.offsetWidth } : undefined;
    setLine((t) => (t?.left === next?.left && t?.width === next?.width ? t : next));
  };
  useLayoutEffect(measure);
  // a tab's width changes with the window, a web font, or a count appearing: observe the tabs themselves
  useLayoutEffect(() => {
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : undefined;
    Object.values(refs.current).forEach((el) => el && ro?.observe(el));
    return () => ro?.disconnect();
  }, [items, value]);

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
    <div className="pl-tabs">
      <div ref={list} role="tablist" aria-label={label} className="pl-tabs__list" onKeyDown={onKeyDown}>
        {line && (
          // under reduced motion the indicator is re-keyed per tab: it does not slide, it mounts under the new tab and fades in (motion.css)
          <span
            key={reduced ? value : "bar"}
            className="pl-tabs__indicator"
            aria-hidden="true"
            data-ready={ready}
            style={{ transform: `translateX(${line.left}px)`, width: line.width }}
          />
        )}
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
      <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={tabId(value)} className="pl-tabs__panel">
        {children}
      </div>
    </div>
  );
}
