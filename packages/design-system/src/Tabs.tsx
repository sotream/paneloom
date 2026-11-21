import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { CountBadge } from "./CountBadge.js";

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
      <div role="tablist" aria-label={label} className="pl-tabs__list" onKeyDown={onKeyDown}>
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
