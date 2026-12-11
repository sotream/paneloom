import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "./Button.js";
import { CloseIcon } from "./icons.js";
import { FilterOption } from "./FilterOption.js";
import { FilterTrigger } from "./FilterTrigger.js";
import { MENU_ROWS, triggerValue } from "./filter.js";
import type { FilterChoice } from "./FilterSelect.js";
import { usePresence } from "./presence.js";

export type FilterMultiSelectProps = {
  /** A chat change row about this filter has the pointer or focus: the trigger shows a 2 px border in its own `border-control`. */
  peek?: boolean;
  label: string;
  /** The values, already in order. */
  options: readonly FilterChoice[];
  /** The chosen values (applied). */
  value: readonly string[];
  /** Called with the draft when "Apply" is pressed. */
  onApply(value: string[]): void;
  /** Says why there is nothing to choose ("No values", "Loading"): the trigger is disabled. */
  unavailable?: string;
  /** A non-interactive row above the footer, for example "First 50 of 312 values". It is not a row of the list. */
  note?: string | undefined;
};

/**
 * Several values: a `FilterTrigger` that opens a 280 px `FilterPopover`, a non-modal dialog with "Select all", one row
 * per value and a footer with "Clear" and "Apply". Changes are a draft until "Apply"; Esc, a click outside and Tab
 * leaving the popover discard it. The rows are one tab stop (roving focus).
 */
export function FilterMultiSelect({ label, options, value, onApply, unavailable, note, peek }: FilterMultiSelectProps) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const presence = usePresence<HTMLDivElement>(open);
  const [draft, setDraft] = useState<string[]>([]);
  const [stop, setStop] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const rows = options.length + 1; // "Select all" is row 0
  const chosen = options.filter((o) => value.includes(o.value)).map((o) => o.label);
  const text = unavailable ?? triggerValue(chosen, options.length);

  const rowEls = () => [...(list.current?.querySelectorAll<HTMLElement>("[data-filter-row]") ?? [])];
  const focusRow = (i: number) => { setStop(i); rowEls()[i]?.focus(); };
  const show = () => {
    const at = options.findIndex((o) => value.includes(o.value));
    const first = at < 0 ? 0 : at + 1;
    setDraft([...value]);
    setStop(first);
    setOpen(true);
  };
  const close = (back: boolean) => { setOpen(false); if (back) trigger.current?.focus(); };

  useEffect(() => { if (open) rowEls()[stop]?.focus(); }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const all = options.length > 0 && draft.length === options.length;
  const toggle = (v: string) => setDraft((d) => (d.includes(v) ? d.filter((x) => x !== v) : [...d, v]));
  const toggleAll = () => setDraft(all ? [] : options.map((o) => o.value));
  const apply = () => { onApply(options.filter((o) => draft.includes(o.value)).map((o) => o.value)); close(true); };

  function onTriggerKey(e: KeyboardEvent) {
    if (!open && (e.key === "Enter" || e.key === " " || e.key === "ArrowDown")) { e.preventDefault(); show(); }
    else if (open && e.key === "Escape") { e.preventDefault(); close(true); }
  }
  function onPopoverKey(e: KeyboardEvent) {
    const k = e.key;
    if (k === "Escape") { e.preventDefault(); close(true); return; }
    const onRow = (e.target as HTMLElement).hasAttribute("data-filter-row");
    if (!onRow) return;
    if (k === "ArrowDown") focusRow(Math.min(stop + 1, rows - 1));
    else if (k === "ArrowUp") focusRow(Math.max(stop - 1, 0));
    else if (k === "Home") focusRow(0);
    else if (k === "End") focusRow(rows - 1);
    else if (k === "Enter") apply();
    else return;
    e.preventDefault();
  }

  return (
    <div
      className="pl-filter"
      ref={root}
      onBlur={(e) => { if (open && !root.current?.contains(e.relatedTarget as Node | null)) setOpen(false); }}
    >
      <FilterTrigger
        ref={trigger}
        label={label}
        peek={peek ?? false}
        value={text}
        applied={chosen.length > 0}
        open={open}
        disabled={unavailable !== undefined}
        aria-haspopup="dialog"
        aria-controls={`${uid}-pop`}
        aria-label={`${label} ${text}`}
        onClick={() => (open ? close(false) : show())}
        onKeyDown={onTriggerKey}
      />
      {presence.mounted && (
        <div id={`${uid}-pop`} role="dialog" aria-label={label} className="pl-filter-popover" ref={presence.ref} data-state={presence.state} onAnimationEnd={presence.onAnimationEnd} onKeyDown={onPopoverKey}>
          <div role="group" aria-label={label} aria-describedby={note ? `${uid}-note` : undefined} className="pl-filter-popover__list" ref={list} style={{ maxHeight: `calc(${MENU_ROWS} * var(--size-control-m) + var(--size-control-m))` }}>
            <FilterOption kind="selectAll" label="Select all" checked={all ? true : draft.length > 0 ? "mixed" : false} tabIndex={stop === 0 ? 0 : -1} onToggle={toggleAll} onFocus={() => setStop(0)} />
            <div className="pl-filter-popover__divider" role="separator" />
            {options.map((o, i) => (
              <FilterOption key={o.value} label={o.label} checked={draft.includes(o.value)} tabIndex={stop === i + 1 ? 0 : -1} merged={o.merged} onToggle={() => toggle(o.value)} onFocus={() => setStop(i + 1)} />
            ))}
          </div>
          {note && <div id={`${uid}-note`} className="pl-filter-note pl-t-caption">{note}</div>}
          <div className="pl-filter-popover__footer">
            <span className="pl-filter-popover__summary pl-t-label" aria-live="polite">{draft.length === 0 ? "None selected" : `${draft.length} of ${options.length} selected`}</span>
            <Button variant="ghost" size="s" icon={<CloseIcon />} onClick={() => setDraft([])}>Clear</Button>
            <Button variant="primary" size="s" onClick={apply}>Apply</Button>
          </div>
        </div>
      )}
    </div>
  );
}
