import { CheckIcon, MixedIcon } from "./icons.js";

export type FilterOptionProps = {
  label: string;
  checked: boolean | "mixed";
  kind?: "value" | "selectAll" | "missing";
  /** The count of rows is drawn only when `showCount` is true. The Filter widget never has one. */
  count?: number;
  showCount?: boolean;
  active?: boolean;
  tabIndex?: number;
  onToggle(): void;
  onFocus?(): void;
  id?: string;
};

/** One row of a `FilterPopover`: a 16 px box, the text and, when asked for, a count. A button with `role="checkbox"`. */
export function FilterOption({ label, checked, kind = "value", count, showCount = false, tabIndex = -1, onToggle, onFocus, id }: FilterOptionProps) {
  return (
    <button
      type="button"
      id={id}
      role="checkbox"
      aria-checked={checked}
      tabIndex={tabIndex}
      className={`pl-filter-option pl-t-control pl-filter-option--${kind}`}
      onClick={onToggle}
      onFocus={onFocus}
      data-filter-row=""
    >
      <span className="pl-filter-box" data-checked={String(checked)} aria-hidden="true">
        {checked === true && <CheckIcon size={12} className="pl-icon" />}
        {checked === "mixed" && <MixedIcon size={12} className="pl-icon" />}
      </span>
      <span className="pl-filter-option__label">{label}</span>
      {showCount && count !== undefined && <span className="pl-filter-option__count">{count}</span>}
    </button>
  );
}
