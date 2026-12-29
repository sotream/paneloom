import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { FilterTrigger } from "./FilterTrigger.js";
import { CheckIcon, InfoIcon } from "./icons.js";
import { MENU_ROWS } from "./filter.js";
import { usePresence } from "./presence.js";
import { MergedMarker, type MergedMarkerProps } from "./MergedMarker.js";

export type FilterChoice = { value: string; label: string; /** The label is a name a merge rule made (see `MergedMarker`): a multi-select row shows the marker; a single-select row shows it as a picture (no control inside an option), and the trigger has the marker beside it while that value is chosen. */ merged?: MergedMarkerProps };

export type FilterSelectProps = {
  /** A chat change row about this filter has the pointer or focus: the trigger shows a 2 px border in its own `border-control`. */
  peek?: boolean;
  label: string;
  /** The values, already in order. The first item "All" is added here. */
  options: readonly FilterChoice[];
  /** The chosen value, or undefined for "All". */
  value: string | undefined;
  onChange(value: string | undefined): void;
  /** Says why there is nothing to choose ("No values", "Loading"): the trigger is disabled. */
  unavailable?: string;
  /** A non-interactive last row of the open menu, for example "First 50 of 312 values". It is not an option. */
  note?: string | undefined;
  /** The borderless trigger (`FilterTrigger` `quiet`), named "<label>: <value>", with a menu as wide as its rows need. */
  quiet?: boolean;
  /** The menu opens under the trigger's right edge (a trigger at the right of a row). */
  menuEnd?: boolean;
  /** No "All" row: `value` is always one of `options` (a sort). */
  noAll?: boolean;
};

/**
 * A single choice: a `FilterTrigger` that opens a `FilterMenu` of `FilterMenuItem`s. Select-only combobox: the trigger keeps
 * the focus and names the highlighted option in `aria-activedescendant`; the menu is a `listbox` of `option`s.
 * A click or Enter chooses and closes; there is no footer and no Apply.
 */
export function FilterSelect({ label, options, value, onChange, unavailable, note, peek, quiet, menuEnd, noAll }: FilterSelectProps) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const presence = usePresence<HTMLDivElement>(open);
  const items: FilterChoice[] = noAll ? [...options] : [{ value: "", label: "All" }, ...options];
  const current = Math.max(0, items.findIndex((o) => (o.value === "" ? value === undefined : o.value === value)));
  const shown = value === undefined ? "All" : (options.find((o) => o.value === value)?.label ?? value);
  const optId = (i: number) => `${uid}-o${i}`;
  const chosenMerged = value === undefined ? undefined : options.find((o) => o.value === value)?.merged;

  const show = () => { setHi(current); setOpen(true); };
  const choose = (i: number) => {
    const it = items[i];
    setOpen(false);
    if (it && i !== current) onChange(it.value === "" ? undefined : it.value);
  };

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  useEffect(() => {
    if (open) document.getElementById(optId(hi))?.scrollIntoView?.({ block: "nearest" });
  }, [open, hi]);

  function onKeyDown(e: KeyboardEvent) {
    const k = e.key;
    if (!open) {
      if (k === "Enter" || k === " " || k === "ArrowDown" || k === "ArrowUp") { e.preventDefault(); show(); }
      return;
    }
    const last = items.length - 1;
    if (k === "ArrowDown") setHi(Math.min(hi + 1, last));
    else if (k === "ArrowUp") setHi(Math.max(hi - 1, 0));
    else if (k === "Home") setHi(0);
    else if (k === "End") setHi(last);
    else if (k === "Enter" || k === " ") choose(hi);
    else if (k === "Escape") setOpen(false);
    else if (k === "Tab") { setOpen(false); return; }
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const n = items.length;
      for (let d = 1; d <= n; d++) {
        const i = (hi + d) % n;
        if (items[i]?.label.toLowerCase().startsWith(k.toLowerCase())) { setHi(i); break; }
      }
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  return (
    <div className={["pl-filter", quiet && "pl-filter--quiet", menuEnd && "pl-filter--end"].filter(Boolean).join(" ")} ref={root}>
      <FilterTrigger
        label={label}
        peek={peek ?? false}
        quiet={quiet ?? false}
        value={unavailable ?? shown}
        applied={value !== undefined}
        open={open}
        disabled={unavailable !== undefined}
        role="combobox"
        aria-haspopup="listbox"
        aria-controls={`${uid}-list`}
        aria-activedescendant={open ? optId(hi) : undefined}
        aria-label={unavailable === undefined ? (quiet ? `${label}: ${shown}` : label) : `${label} ${unavailable}`}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      />
      {chosenMerged && <MergedMarker {...chosenMerged} />}
      {presence.mounted && (
        <div className="pl-filter-menu" ref={presence.ref} data-state={presence.state} onAnimationEnd={presence.onAnimationEnd} onMouseDown={(e) => e.preventDefault()}>
          <div
            id={`${uid}-list`}
            role="listbox"
            aria-label={label}
            aria-describedby={note ? `${uid}-note` : undefined}
            className="pl-filter-menu__list"
            style={{ maxHeight: `calc(${MENU_ROWS} * var(--size-control-m) + 2 * var(--space-1))` }}
          >
            {items.map((o, i) => (
              <div
                key={o.value}
                id={optId(i)}
                role="option"
                aria-selected={i === current}
                className={`pl-filter-menu-item ${quiet ? "pl-t-body" : "pl-t-control"}${i === hi ? " pl-filter-menu-item--highlighted" : ""}`}
                onMouseMove={() => { if (hi !== i) setHi(i); }}
                onClick={() => choose(i)}
              >
                <span className="pl-filter-menu-item__label">{o.label}</span>
                {o.merged && (
                  <>
                    {/* a picture of the marker: an option holds no control, so the words are part of the option's name */}
                    <button type="button" className="pl-merged-marker" disabled aria-hidden="true" tabIndex={-1}>
                      <InfoIcon />
                    </button>
                    <span className="pl-sr">
                      {o.merged.title ?? `Merged from ${o.merged.count ?? o.merged.spellings.length} ${(o.merged.count ?? o.merged.spellings.length) === 1 ? "spelling" : "spellings"}`}
                    </span>
                  </>
                )}
                {i === current && <CheckIcon />}
              </div>
            ))}
          </div>
          {note && <div id={`${uid}-note`} className="pl-filter-note pl-t-caption">{note}</div>}
        </div>
      )}
    </div>
  );
}
