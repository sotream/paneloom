import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";

export type SegmentedOption = { value: string; label: string };
export type SegmentedControlProps = {
  /** The visible label of the group; it is also the group's accessible name. */
  label: string;
  options: SegmentedOption[];
  value: string;
  onChange(value: string): void;
  disabled?: boolean;
  /** Placed right after the label on the same row, for example a pin toggle. */
  labelEnd?: ReactNode;
  /** The label is not drawn (another text names the control, as the label of a `SettingsRow`); it stays the accessible name. */
  hideLabel?: boolean;
};

/**
 * A `radiogroup` of 2 to 4 segments, one selected. Roving tabindex (the selected segment is the one tab stop), arrows
 * move and select (wrapping), Home and End go to the ends. A value that is not an option leaves the first segment as the tab stop.
 */
export function SegmentedControl({ label, options, value, onChange, disabled = false, labelEnd, hideLabel = false }: SegmentedControlProps) {
  const uid = useId();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const selected = options.some((o) => o.value === value) ? value : undefined;
  const stop = selected ?? options[0]?.value;

  function onKeyDown(e: KeyboardEvent) {
    if (disabled) return;
    const i = Math.max(0, options.findIndex((o) => o.value === (selected ?? stop)));
    const n = options.length;
    const to =
      e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % n
      : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i - 1 + n) % n
      : e.key === "Home" ? 0
      : e.key === "End" ? n - 1
      : -1;
    const next = options[to];
    if (!next) return;
    e.preventDefault();
    // focus first: a caller that disables the control while it saves then finds focus on the new segment
    refs.current[next.value]?.focus();
    if (next.value !== value) onChange(next.value);
  }

  return (
    <div className="pl-segmented">
      <div className="pl-segmented__head">
        <span id={`${uid}-label`} className={`pl-segmented__label pl-t-label${hideLabel ? " pl-sr" : ""}`}>{label}</span>
        {labelEnd}
      </div>
      <div role="radiogroup" aria-labelledby={`${uid}-label`} aria-disabled={disabled || undefined} className="pl-segmented__group" onKeyDown={onKeyDown}>
        {options.map((o) => (
          <button
            key={o.value}
            ref={(el) => { refs.current[o.value] = el; }}
            type="button"
            role="radio"
            aria-checked={o.value === selected}
            tabIndex={o.value === stop ? 0 : -1}
            disabled={disabled}
            className="pl-segmented__option pl-t-control"
            onClick={() => { if (o.value !== value) onChange(o.value); }}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
