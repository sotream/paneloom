import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "./Button.js";
import { Calendar, type CalendarProps } from "./Calendar.js";
import { CheckIcon } from "./icons.js";
import { PRESETS, presetRange, rangeSummary, type DateRangeValue, type PresetId } from "./date.js";

export type DateFilterPopoverProps = {
  label: string;
  /** What is applied now (nothing is "Per widget"). */
  value: DateRangeValue | undefined;
  bounds?: CalendarProps["bounds"];
  /** "Data covers 3 Jan – 25 Mar 2026"; leave out while the bounds are unknown. */
  dataCaption?: string | undefined;
  /** The viewer's day, an ISO day: the presets are counted from it. */
  today: string;
  /** A preset applies at once, a custom range on "Apply"; `undefined` is "Per widget". */
  onApply(value: DateRangeValue | undefined): void;
  onCancel(): void;
};

/**
 * The popover of the date filter: the presets on the left (a listbox, one choice applies and closes), a one-month calendar on the right with the data's
 * bounds under it, and a footer with a summary, "Cancel" and "Apply". A custom range is two clicks and "Apply": after the first click the summary says
 * "Pick an end date" and "Apply" is disabled; a click before the start swaps the ends.
 */
export function DateFilterPopover({ label, value, bounds, dataCaption, today, onApply, onCancel }: DateFilterPopoverProps) {
  const [draft, setDraft] = useState<{ from?: string; to?: string }>(value ? { from: value.from, to: value.to } : {});
  const applied: PresetId | "custom" = value?.preset ?? (value ? "custom" : "per_widget");
  const [stop, setStop] = useState(() => Math.max(0, PRESETS.findIndex((p) => p.id === applied)));
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.querySelectorAll<HTMLElement>("[role=option]")[stop]?.focus();
  }, []);

  const pick = (iso: string) =>
    setDraft((d) => {
      if (d.from === undefined || d.to !== undefined) return { from: iso };
      return iso < d.from ? { from: iso, to: d.from } : { from: d.from, to: iso };
    });
  const choose = (id: PresetId) => {
    const r = presetRange(id, today);
    onApply(r ? { preset: id, ...r } : undefined);
  };
  function key(e: KeyboardEvent) {
    const k = e.key;
    const n = PRESETS.length;
    const to = k === "ArrowDown" ? Math.min(stop + 1, n - 1) : k === "ArrowUp" ? Math.max(stop - 1, 0) : k === "Home" ? 0 : k === "End" ? n - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    setStop(to);
    list.current?.querySelectorAll<HTMLElement>("[role=option]")[to]?.focus();
  }
  const complete = draft.from !== undefined && draft.to !== undefined;
  const summary = complete ? rangeSummary(draft.from!, draft.to!) : draft.from !== undefined ? "Pick an end date" : "Pick a start date";
  return (
    <div role="dialog" aria-label={label} className="pl-date-popover" onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); onCancel(); } }}>
      <div className="pl-date-popover__body">
        <div ref={list} role="listbox" aria-label="Presets" className="pl-date-presets" onKeyDown={key}>
          {PRESETS.map((p, i) => (
            <div
              key={p.id}
              role="option"
              aria-selected={p.id === applied}
              tabIndex={i === stop ? 0 : -1}
              className="pl-date-preset pl-t-control"
              onFocus={() => setStop(i)}
              onClick={() => choose(p.id)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(p.id); } }}
            >
              <span className="pl-date-preset__label">{p.label}</span>
              {p.id === applied && <CheckIcon />}
            </div>
          ))}
        </div>
        <div className="pl-date-popover__right">
          <Calendar range={draft} bounds={bounds} today={today} onPick={pick} />
          {dataCaption && <p className="pl-date-popover__note pl-t-label">{dataCaption}</p>}
        </div>
      </div>
      <div className="pl-date-popover__footer">
        <span className="pl-date-popover__summary pl-t-label" aria-live="polite">{summary}</span>
        <Button variant="secondary" size="s" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" size="s" disabled={!complete} onClick={() => complete && onApply({ from: draft.from!, to: draft.to! })}>Apply</Button>
      </div>
    </div>
  );
}
