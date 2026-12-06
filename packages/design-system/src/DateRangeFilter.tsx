import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { DateFilterPopover, type DateFilterPopoverProps } from "./DateFilterPopover.js";
import { FilterTrigger } from "./FilterTrigger.js";
import { usePresence } from "./presence.js";
import { presetLabel, rangeText, type DateRangeValue } from "./date.js";

export type DateRangeFilterProps = Pick<DateFilterPopoverProps, "label" | "bounds" | "dataCaption" | "today"> & {
  /** The applied value; `undefined` is "Per widget": each widget keeps the period the AI chose. */
  value: DateRangeValue | undefined;
  onChange(value: DateRangeValue | undefined): void;
  /** A chat change row about this filter has the pointer or focus: the trigger shows a 2 px border in its own `border-control`. */
  peek?: boolean;
};

/** The trigger "<label>  Per widget" (or the preset's name, or "2 – 22 Mar 2026") and its `DateFilterPopover`: a non-modal dialog, closed by Esc, a click outside and Tab out. */
export function DateRangeFilter({ label, value, onChange, bounds, dataCaption, today, peek }: DateRangeFilterProps) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const presence = usePresence<HTMLDivElement>(open);
  const text = value === undefined ? "Per widget" : value.preset ? presetLabel(value.preset) : rangeText(value.from, value.to);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const close = (back: boolean) => { setOpen(false); if (back) trigger.current?.focus(); };
  function onKey(e: KeyboardEvent) {
    if (!open && (e.key === "Enter" || e.key === " " || e.key === "ArrowDown")) { e.preventDefault(); setOpen(true); }
  }
  return (
    <div className="pl-filter pl-date-filter" ref={root} onBlur={(e) => { if (open && !root.current?.contains(e.relatedTarget as Node | null)) setOpen(false); }}>
      <FilterTrigger
        ref={trigger}
        label={label}
        peek={peek ?? false}
        value={text}
        applied={value !== undefined}
        open={open}
        aria-haspopup="dialog"
        aria-controls={`${uid}-pop`}
        aria-label={`${label} ${text}`}
        onClick={() => (open ? close(false) : setOpen(true))}
        onKeyDown={onKey}
      />
      {presence.mounted && (
        <div id={`${uid}-pop`} className="pl-date-popover-anchor" ref={presence.ref} data-state={presence.state} onAnimationEnd={presence.onAnimationEnd}>
          <DateFilterPopover
            label={label}
            value={value}
            bounds={bounds}
            dataCaption={dataCaption}
            today={today}
            onApply={(v) => { onChange(v); close(true); }}
            onCancel={() => close(true)}
          />
        </div>
      )}
    </div>
  );
}
